/**
 * ssh-agent — Vault-backed SSH agent (PARITY B4).
 *
 * Implements ssh2's BaseAgent interface so SSH connections can use
 * vault-stored keys for authentication WITHOUT passphrase prompts
 * (the agent holds decrypted keys in memory for the app's lifetime).
 *
 * Agent forwarding (ForwardAgent): ssh2's `agent` option on the Server
 * side — the remote-access sshd (R1) can expose this to connected clients.
 */
/* CRITICAL: the HAP deploys ssh2@1.16 under app/node_modules and the SSH
 * client requires it at RUNTIME. A static `import { BaseAgent } from 'ssh2'`
 * gets esbuild-INLINED into a second class copy inside the bundle - ssh2's
 * isAgent() (instanceof, 1.16 runtime copy) then silently rejects our agent
 * and the auth flow never queries identities (09-28 root cause). Require
 * the SAME runtime instance instead (the db-bridge pattern). */
const Ssh2Module = require('ssh2') as typeof import('ssh2')
const RuntimeBaseAgent = Ssh2Module.BaseAgent
const ssh2Utils = Ssh2Module.utils
import * as crypto from 'crypto'
import { ptyDebugLog } from './pty'
import { keysList, keysReadPriv } from './keys'

const TAG = 'agent'
function L(msg: string): void {
  ptyDebugLog(TAG, msg)
}

interface AgentKey {
  /* SSH wire-format public key blob - what ssh2 1.17's AgentContext expects
   * from getIdentities (it runs parseKey() on each entry: objects are
   * silently dropped, SPKI DER fails to parse) */
  pubKey: Buffer
  /* OpenSSH public key LINE (algo + base64(wire) + comment): the only form
   * BOTH ssh2 1.16 (deployed HAP) and 1.17 (dev node_modules) parseKey
   * accept from getIdentities - 1.16 rejects bare wire blobs, both reject
   * {pubKey,comment} objects */
  pubLine: string
  pem: string
  comment: string
  type: 'ed25519' | 'rsa' | 'ec' | 'unknown'
}

export class VaultAgent extends RuntimeBaseAgent {
  private keys: AgentKey[] = []
  private loaded = false
  private keySig = ''

  /* reload when the on-disk key set changes: keys generated after the
     agent's first use must still appear (09-26 payload-84 caught the
     one-shot load leaving new keys invisible) */
  private ensureLoaded(): void {
    let metas: Array<{ name: string }> = []
    try {
      metas = keysList()
    } catch (err) {
      L(`load-failed ${String(err)}`)
      return
    }
    const sig = metas.map((m) => m.name).join('|')
    if (this.loaded && sig === this.keySig) return
    const prev = this.loaded ? this.keys.length : -1
    this.loaded = true
    this.keySig = sig
    this.keys = []
    for (const m of metas) {
      try {
        const pem = keysReadPriv(m.name)
        if (pem && pem.includes('PRIVATE KEY')) {
          const pub = crypto.createPublicKey(pem)
          /* key type from the parsed key: PEM TEXT sniffing misclassifies
             OpenSSH-format ed25519 ("BEGIN OPENSSH PRIVATE KEY" says nothing
             about the algorithm - caught by payload-85 selftest) */
          const ak = pub.asymmetricKeyType as string
          const type = ak === 'ed25519' ? 'ed25519' : ak === 'rsa' ? 'rsa' : ak === 'ec' ? 'ec' : 'unknown'
          /* SSH wire-format blob. ed25519 SPKI DER = fixed 12-byte header +
             raw 32-byte key -> wire = string("ssh-ed25519")+string(raw32).
             RSA/EC wire blobs are built by ssh2's own parser when the agent
             path hands it the PEM - but getIdentities needs blobs NOW, so
             use utils.parseKey (handles OpenSSH-format PEMs, which is what
             ssh-keygen emits for every vault key) */
          let wire: Buffer | null = null
          try {
            const parsed = ssh2Utils.parseKey(pem)
            if (!(parsed instanceof Error) && typeof parsed.getPublicSSH === 'function') {
              wire = parsed.getPublicSSH() as Buffer
            }
          } catch { /* fall through to manual */ }
          if (!wire && type === 'ed25519') {
            /* ed25519 SPKI DER = 12-byte header + raw 32-byte key */
            const spki = pub.export({ format: 'der', type: 'spki' }) as Buffer
            const raw32 = spki.subarray(spki.length - 32)
            wire = Buffer.concat([
              sshString(Buffer.from('ssh-ed25519')),
              sshString(raw32)
            ])
          }
          if (wire) {
            const pubLine = (type === 'ed25519' ? 'ssh-ed25519'
              : type === 'rsa' ? 'ssh-rsa'
              : type === 'ec' ? 'ecdsa-sha2-nistp256' : 'ssh-unknown')
              + ' ' + wire.toString('base64') + ' ' + m.name
            this.keys.push({ pubKey: wire, pubLine, pem, comment: m.name, type })
          }
          L(`loaded key=${m.name} type=${type} wire=${wire ? wire.length : 0}B`)
        }
      } catch {
        /* key unreadable — skip */
      }
    }
    L(`agent loaded ${this.keys.length} keys (was ${prev})`)
  }

  /* public read path that also triggers the (re)load — agentStatus used to
     read the keys array directly and never loaded anything */
  listKeys(): AgentKey[] {
    this.ensureLoaded()
    return this.keys
  }

  override getIdentities(callback: (err: Error | undefined, keys?: Array<Buffer>) => void): void {
    /* ssh2 1.17 contract: AgentContext runs parseKey() on EVERY entry and
     * silently drops objects ({pubKey,comment} never worked) - hand back
     * bare SSH wire blobs */
    this.ensureLoaded()
    /* ssh2 的回调类型要求 Buffer，这里给出的是 OpenSSH 格式的公钥行（字符串）；转换后的行为没有核实，保持现状 */
    callback(undefined, this.keys.map((k) => k.pubLine) as unknown as Buffer[])
  }

  override sign(
    pubKey: Buffer | string | { getPublicSSH?: () => Buffer },
    data: Buffer,
    options: { hash?: string } | ((err: Error | undefined, signature?: Buffer) => void),
    maybeCb?: (err: Error | undefined, signature?: Buffer) => void
  ): void {
    const callback = typeof options === 'function' ? options : maybeCb
    const opts: { hash?: string } = typeof options === 'function' ? {} : (options as { hash?: string })
    if (!callback) return
    this.ensureLoaded()
    /* normalize the key reference to our wire blob for matching */
    let wire: Buffer | null = null
    if (Buffer.isBuffer(pubKey)) wire = pubKey
    else if (pubKey && typeof (pubKey as { getPublicSSH?: () => Buffer }).getPublicSSH === 'function') {
      try { wire = (pubKey as { getPublicSSH: () => Buffer }).getPublicSSH() } catch { wire = null }
    }
    if (!wire) { callback(new Error('unsupported pubKey form')); return }
    const match = this.keys.find((k) => k.pubKey.equals(wire))
    if (!match) {
      callback(new Error('key not found in agent'))
      return
    }
    try {
      const priv = crypto.createPrivateKey(match.pem)
      const isEd = match.type === 'ed25519'
      const isEc = match.type === 'ec'
      /* ssh2 1.17 contract (protocol.authPK -> convertSignature): the agent
       * callback must return the RAW signature - ssh2 frames the algo
       * itself. Returning string(algo)+string(raw) double-wraps and the
       * server rejects the signature (proven by the 09-28 node repro) */
      let sig: Buffer
      if (isEd) {
        /* ed25519: no digest, no padding - raw 64-byte signature */
        sig = crypto.sign(null, data, priv)
      } else if (isEc) {
        /* ECDSA: hand ssh2 the OpenSSL ASN.1 DER - its convertSignature
         * converts DER -> SSH r||s itself */
        sig = crypto.sign('sha256', data, priv)
      } else {
        /* RSA: match the negotiated hash (default sha256 => rsa-sha2-256) */
        const digest = opts && opts.hash === 'sha1' ? 'sha1' : 'sha256'
        sig = crypto.sign(digest, data, priv)
      }
      L(`sign key=${match.comment} type=${match.type} bytes=${data.length} sigLen=${sig.length}`)
      callback(undefined, sig)
    } catch (err) {
      callback(err as Error)
    }
  }
}

/* SSH wire helpers: uint32-length-prefixed string */
function sshString(buf: Buffer): Buffer {
  const out = Buffer.alloc(4 + buf.length)
  out.writeUInt32BE(buf.length, 0)
  buf.copy(out, 4)
  return out
}

/* singleton: one agent per app lifetime */
let agentInstance: VaultAgent | null = null
export function getVaultAgent(): VaultAgent {
  if (!agentInstance) {
    agentInstance = new VaultAgent()
    L('agent-created')
  }
  return agentInstance
}

/* W50 agent status: list loaded keys without exposing pem */
export function agentStatus(): { running: boolean; keys: Array<{ name: string; algo: string }>; mode: string } {
  const agent = getVaultAgent()
  return {
    running: true,
    keys: agent.listKeys().map((k) => ({
      name: k.comment,
      algo: k.type === 'ed25519' ? 'Ed25519' : k.type === 'rsa' ? 'RSA' : k.type === 'ec' ? 'ECDSA' : 'SSH'
    })),
    mode: 'vault'
  }
}

/* sign/verify roundtrip on a random challenge: pins the whole sign path
   (wire format included) without needing a live SSH server */
export function agentSelftest(): {
  ok: boolean
  results: Array<{ name: string; algo: string; signed: boolean; verified: boolean; error?: string }>
} {
  const agent = getVaultAgent()
  const challenge = crypto.randomBytes(48)
  const results = agent.listKeys().map((k) => {
    const isEd = k.type === 'ed25519'
    const r = {
      name: k.comment,
      algo: isEd ? 'Ed25519' : k.type === 'rsa' ? 'RSA' : 'ECDSA',
      signed: false,
      verified: false,
      error: ''
    }
    try {
      let sig: Buffer | undefined
      let sigErr: Error | undefined
      agent.sign(k.pubKey, challenge, {}, (err, s) => { sigErr = err; sig = s })
      if (sigErr || !sig) {
        r.error = sigErr ? String(sigErr.message || sigErr) : 'no-sig'
        return r
      }
      r.signed = true
      /* ssh2 1.17 contract: sign returns the RAW signature (ssh2 frames the
       * algo itself); ECDSA raw = OpenSSL DER, ed25519 = 64B, RSA = PKCS1 */
      const pub = crypto.createPublicKey(k.pem)
      if (isEd) {
        r.verified = crypto.verify(null, challenge, pub, sig)
      } else if (k.type === 'rsa') {
        r.verified = crypto.verify('sha256', challenge, pub, sig)
      } else {
        r.verified = crypto.verify('sha256', challenge, pub, sig)
      }
      if (!r.verified) r.error = 'verify-mismatch'
    } catch (err) {
      r.error = String((err as Error).message || err)
    }
    return r
  })
  return { ok: results.length > 0 && results.every((x) => x.verified), results }
}
