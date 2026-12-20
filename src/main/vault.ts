import { app, safeStorage } from 'electron'
import { ptyDebugLog } from './pty'

// M4-SESS-07 凭据保险库。
// 鸿蒙 CPF 运行时大概率没有系统 keychain, safeStorage 可能退化为 basic_text(明文)。
// 策略: 启动时探测 safeStorage 后端; 若拿到真实 OS 级后端则直接用,
// 否则退化为"设备密钥文件"(master.key 随机生成, 存应用沙箱 userData 下,
// 依赖沙箱隔离 + 文件权限)。两种模式都走同一 AES-256-GCM 载荷格式
// (safeStorage 模式下载荷是 safeStorage.encryptString 的输出)。
// 所有行为经 [vault] 埋点进 pty-debug.log 供 E2E 断言。

const crypto = require('node:crypto') as typeof import('node:crypto')
const fs = require('node:fs') as typeof import('node:fs')
const path = require('node:path')

type VaultMode = 'safeStorage' | 'devkey'

interface VaultItem {
  iv?: string
  tag?: string
  data: string
}

interface VaultFile {
  v: 1
  mode: VaultMode
  items: Record<string, VaultItem>
}

let mode: VaultMode = 'devkey'
let devKey: Buffer | null = null
let vaultPath = ''
let masterPath = ''

function log(msg: string): void {
  ptyDebugLog('vault', msg)
}

function readJson(file: string): unknown | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function writeJson(file: string, obj: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8')
  fs.renameSync(tmp, file)
}

function loadDevKey(): Buffer {
  try {
    const b = fs.readFileSync(masterPath)
    if (b.length === 32) return b
  } catch {
    /* not exist -> generate */
  }
  const k = crypto.randomBytes(32)
  fs.mkdirSync(path.dirname(masterPath), { recursive: true })
  fs.writeFileSync(masterPath, k)
  log('devkey generated')
  return k
}

export function vaultInit(): void {
  try {
    vaultPath = path.join(app.getPath('userData'), 'vault.json')
    masterPath = path.join(app.getPath('userData'), 'master.key')
    let backend = 'unavailable'
    try {
      backend = String(safeStorage.getSelectedStorageBackend())
    } catch (e) {
      backend = 'error:' + String(e).slice(0, 40)
    }
    const available = (() => {
      try {
        return safeStorage.isEncryptionAvailable()
      } catch {
        return false
      }
    })()
    // 鸿蒙 CPF 实测: isEncryptionAvailable()=true 但 backend 接口缺失、decryptString 失败。
    // 声明不可信 -> 做行为探测: encrypt+decrypt 往返真通过才启用 safeStorage。
    let useSafe = false
    if (available) {
      try {
        const ct = safeStorage.encryptString('vault-probe')
        useSafe = safeStorage.decryptString(ct) === 'vault-probe'
      } catch {
        useSafe = false
      }
    }
    mode = useSafe ? 'safeStorage' : 'devkey'
    if (mode === 'devkey') devKey = loadDevKey()
    log(`probe available=${available} backend=${backend}`)
    log(`init mode=${mode}${useSafe ? '' : ' (fallback devkey)'}`)

    // 自检: put/get roundtrip
    const ref = '__selftest'
    vaultPut(ref, 'vault-roundtrip-' + crypto.randomBytes(4).toString('hex'))
    const got = vaultGet(ref)
    vaultDelete(ref)
    log('roundtrip ' + (got && got.startsWith('vault-roundtrip-') ? 'ok' : 'FAIL'))
  } catch (err) {
    log('init failed ' + String(err))
  }
}

function seal(plain: string): VaultItem {
  if (mode === 'safeStorage') {
    return { data: safeStorage.encryptString(plain).toString('base64') }
  }
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', devKey as Buffer, iv)
  const enc = Buffer.concat([c.update(Buffer.from(plain, 'utf8')), c.final()])
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: enc.toString('base64') }
}

function open(item: VaultItem): string | null {
  try {
    if (mode === 'safeStorage' || !item.iv) {
      return safeStorage.decryptString(Buffer.from(item.data, 'base64'))
    }
    const d = crypto.createDecipheriv('aes-256-gcm', devKey as Buffer, Buffer.from(item.iv, 'base64'))
    d.setAuthTag(Buffer.from(item.tag as string, 'base64'))   /* AES-GCM 的条目同时有 iv 和 tag，上面只检查了 iv */
    return Buffer.concat([d.update(Buffer.from(item.data, 'base64')), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

function withItems(fn: (items: Record<string, VaultItem>) => void): void {
  const f = (readJson(vaultPath) as VaultFile | null) ?? { v: 1, mode, items: {} }
  if (!f.items) f.items = {}
  fn(f.items)
  writeJson(vaultPath, f)
}

function readItems(): Record<string, VaultItem> {
  const f = readJson(vaultPath) as VaultFile | null
  return (f && f.items) || {}
}

export function vaultPut(ref: string, plain: string): void {
  withItems((items) => {
    items[ref] = seal(plain)
  })
  log('put ref=' + ref)
}

export function vaultGet(ref: string): string | null {
  const item = readItems()[ref]
  if (!item) {
    log('get ref=' + ref + ' miss')
    return null
  }
  const v = open(item)
  log('get ref=' + ref + ' ' + (v === null ? 'FAIL' : 'ok'))
  return v
}

export function vaultDelete(ref: string): void {
  withItems((items) => {
    delete items[ref]
  })
  log('delete ref=' + ref)
}

/* W49 credential vault UI: list refs (no plaintext), mode, count */
export function vaultList(): Array<{ ref: string; mode: string }> {
  try {
    const items = readItems()
    return Object.keys(items).filter((k) => !k.startsWith('__')).map((k) => ({
      ref: k,
      mode
    }))
  } catch {
    return []
  }
}

export function vaultMode(): string {
  return mode
}
