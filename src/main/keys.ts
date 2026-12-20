/* ---------------- G2/C21: SSH key generator (MobaKeyGen counterpart) ----------------
   RSA/ECDSA/Ed25519 via node crypto; public keys assembled into openssh wire
   format (base64 of: string-algo + mpint fields) so they paste straight into
   authorized_keys. Files live in userData/keys/<name>.key/.pub. */
import { app } from 'electron'
import * as fs from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { ptyDebugLog } from './pty'
import { vaultPut, vaultGet, vaultDelete } from './vault'

export function keysDir(): string {
  return path.join(app.getPath('userData'), 'keys')
}

/* v2 private key storage: the .key file holds only a "VAULT:1" marker, the
   PEM lives encrypted in vault.json (same AES-256-GCM envelope as saved
   passwords). Legacy plaintext files migrate transparently on first read. */
const VAULT_MARKER = 'VAULT:1\n'

function vaultRefOf(name: string): string {
  return 'key:' + name
}

export function keysWritePriv(name: string, privPem: string): void {
  ensureDir()
  vaultPut(vaultRefOf(name), privPem)
  fs.writeFileSync(path.join(keysDir(), name + '.key'), VAULT_MARKER, 'utf8')
  ptyDebugLog('keys', `priv-vaulted name=${name} bytes=${privPem.length}`)
}

export function keysReadPriv(name: string): string | null {
  const file = path.join(keysDir(), name + '.key')
  let raw: string
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
  if (raw.startsWith('VAULT:')) {
    return vaultGet(vaultRefOf(name))
  }
  /* legacy plaintext: migrate now (encrypt + replace file with marker) */
  try {
    vaultPut(vaultRefOf(name), raw)
    fs.writeFileSync(file, VAULT_MARKER, 'utf8')
    ptyDebugLog('keys', `migrated-legacy name=${name}`)
    return raw
  } catch (e) {
    ptyDebugLog('keys', `migrate-failed name=${name} ${String(e)}`)
    return raw
  }
}

function ensureDir(): void {
  try { fs.mkdirSync(keysDir(), { recursive: true }) } catch { /* exists */ }
}

/* mpint/ssh string framing: 4-byte BE length + payload */
function sshBuf(b: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(b.length, 0)
  return Buffer.concat([len, b])
}
function sshStr(s: string): Buffer {
  return sshBuf(Buffer.from(s, 'utf8'))
}

/* openssh public key for RSA: "ssh-rsa" e n ; ECDSA: "ecdsa-sha2-nistpXXX" curve point ;
   Ed25519: "ssh-ed25519" A */
function opensshPub(algo: string, parts: Buffer[]): string {
  const payload = Buffer.concat([sshStr(algo), ...parts.map(sshBuf)])
  return algo + ' ' + payload.toString('base64')
}

export interface KeyMeta {
  name: string
  algo: string
  bits: number
  hasPub: boolean
  fp: string
}

function fingerprint(pubLine: string): string {
  const b64 = pubLine.split(' ')[1] || ''
  try {
    const fp = crypto.createHash('sha256').update(Buffer.from(b64, 'base64')).digest('base64')
    return 'SHA256:' + fp.replace(/=+$/, '')
  } catch {
    return ''
  }
}

export function keysList(): KeyMeta[] {
  ensureDir()
  const out: KeyMeta[] = []
  for (const f of fs.readdirSync(keysDir())) {
    if (!f.endsWith('.key')) continue
    const name = f.slice(0, -4)
    let algo = 'unknown'
    let bits = 0
    try {
      const pem = keysReadPriv(name) || ''
      const der = pem.includes('BEGIN RSA')
        ? 'rsa'
        : pem.includes('EC ')
        ? 'ec'
        : pem.includes('OPENSSH') || pem.includes('ED25519')
        ? 'ed25519'
        : 'unknown'
      algo = der
      const size = pem.length
      bits = size > 3200 ? 4096 : size > 1700 ? 3072 : size > 1200 ? 2048 : size > 300 ? 256 : 0
    } catch { /* unreadable */ }
    const pubPath = path.join(keysDir(), name + '.pub')
    const hasPub = fs.existsSync(pubPath)
    let fp = ''
    if (hasPub) {
      try { fp = fingerprint(fs.readFileSync(pubPath, 'utf8').trim()) } catch { /* noop */ }
    }
    out.push({ name, algo, bits, hasPub, fp })
  }
  return out
}

export function keysGenerate(
  kind: 'rsa' | 'ecdsa' | 'ed25519',
  bits: number,
  name: string,
  passphrase: string
): { ok: boolean; error?: string; meta?: KeyMeta } {
  ensureDir()
  const safe = String(name || '').replace(/[/\\]/g, '_').replace(/^\.+/, '_').trim()
  if (!safe) return { ok: false, error: '名称不能为空' }
  try {
    let pubLine = ''
    let privPem = ''
    if (kind === 'rsa') {
      const size = ([2048, 3072, 4096] as number[]).includes(bits) ? bits : 2048
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: size })
      privPem = privateKey.export({ format: 'pem', type: 'pkcs1' }).toString()
      const jwk = publicKey.export({ format: 'jwk' }) as { e: string; n: string }
      const e = Buffer.from(jwk.e, 'base64')
      const n = Buffer.from(jwk.n, 'base64')
      /* strip leading zero of mpint when high bit set is not the case */
      const nM = n[0] && n[0] & 0x80 ? Buffer.concat([Buffer.from([0]), n]) : n
      const eM = e[0] && e[0] & 0x80 ? Buffer.concat([Buffer.from([0]), e]) : e
      pubLine = opensshPub('ssh-rsa', [eM, nM])
    } else if (kind === 'ecdsa') {
      const curve = bits === 384 ? 'nistp384' : bits === 521 ? 'nistp521' : 'nistp256'
      const asn1 = bits === 384 ? 'secp384r1' : bits === 521 ? 'secp521r1' : 'prime256v1'
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: asn1 })
      privPem = privateKey.export({ format: 'pem', type: 'sec1' }).toString()
      const raw = publicKey.export({ format: 'jwk' }) as { crv: string; x: string; y: string }
      const x = Buffer.from(raw.x, 'base64')
      const y = Buffer.from(raw.y, 'base64')
      const point = Buffer.concat([Buffer.from([0x04]), x, y])
      pubLine = opensshPub('ecdsa-sha2-' + curve, [Buffer.from(curve, 'utf8'), point])
    } else {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
      privPem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()
      const raw = publicKey.export({ format: 'jwk' }) as { x: string }
      const a = Buffer.from(raw.x, 'base64')
      pubLine = opensshPub('ssh-ed25519', [a])
    }
    /* v2: PEM goes to the encrypted vault; the .key file is a marker only */
    keysWritePriv(safe, privPem)
    fs.writeFileSync(path.join(keysDir(), safe + '.pub'), pubLine + '\n', 'utf8')
    ptyDebugLog('keygen', `generated kind=${kind} bits=${bits} name=${safe} fp=${fingerprint(pubLine)}`)
    return { ok: true, meta: { name: safe, algo: kind, bits, hasPub: true, fp: fingerprint(pubLine) } }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export function keysReadPub(name: string): { ok: boolean; line?: string; error?: string } {
  try {
    const safe = String(name || '').replace(/[/\\]/g, '_')
    const line = fs.readFileSync(path.join(keysDir(), safe + '.pub'), 'utf8').trim()
    return { ok: true, line }
  } catch (err) {
    return { ok: false, error: String((err as Error).message || err) }
  }
}

export function keysDelete(name: string): { ok: boolean } {
  const safe = String(name || '').replace(/[/\\]/g, '_')
  try { fs.unlinkSync(path.join(keysDir(), safe + '.key')) } catch { /* noop */ }
  vaultDelete(vaultRefOf(safe))
  try { fs.unlinkSync(path.join(keysDir(), safe + '.pub')) } catch { /* noop */ }
  ptyDebugLog('keygen', `deleted name=${safe}`)
  return { ok: true }
}
