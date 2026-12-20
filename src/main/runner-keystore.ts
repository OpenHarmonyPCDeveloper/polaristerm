/**
 * 工位令牌与注册票据的保管处：系统的关键资产存储（Asset Store Kit）。
 *
 * 内嵌的 Runner 以身份通道模式运行时（`--identity-fd`，Runner 协议 1.3），令牌不再写进应用数据目录里的文件：
 * Runner 经通道向主进程要，主进程从这里取出交给它。数据目录里只剩不含密钥的登记记录。
 *
 * 关键资产存储的约束（官方文档「新增关键资产(C/C++)」）：一条资产的明文最多 1024 字节；名称带 DATA_LABEL 的
 * 附属信息不加密，不能放令牌。所以一份内容超过一条的容量时，在这里分成几条存，每条的别名是 `ohpcd-runner.<名字>.<序号>`：
 *   第 0 条：第一行是「批次 总条数」，后面是第一段内容
 *   第 n 条：第一行是「批次」，后面是第 n 段内容
 * 批次是一次写入的随机编号。读的时候每一条的批次都要对得上，对不上（写到一半被打断）就当作没有这份内容。
 * 写的时候第 0 条最后写——它记着总条数，读到它才算一套完整的内容。
 *
 * 原生模块（native/asset-store/asset_store.c）只负责单条的写入、读出、删除，随 HAP 打包在 libs/arm64/libohasset.so。
 * 加载方式与 RDP 原生模块相同（src/main/rdp-bridge.ts）。本机开发与测试里没有这个模块：测试用替身（setKeystoreAddon）。
 */
import * as fs from 'fs'
import { randomBytes } from 'crypto'

/** 原生模块导出的函数（出错时抛出 Error：code 是服务的结果码，说明文字里不带内容） */
export interface AssetStoreAddon {
  put(alias: string, text: string): void
  /** 没有这条资产时返回 null。原生模块的回调直接返回空指针时，这里是 undefined：调用方一律按「没有」处理 */
  get(alias: string): string | null
  /** 返回删除前有没有这条资产 */
  del(alias: string): number
  /** 自检：写入、读出、删除一条测试资产；0 表示可用，否则是服务的结果码 */
  probe(): number
  /**
   * 删除一条确定不存在的测试资产，返回服务的结果码（0 = 删除成功，24000002 = 没有这条资产）；要在 probe() 之后调用。
   * 只用来在设备上确认 del 的判断依据。旧版本的原生模块没有这个函数
   */
  delMissing?(): number
  /**
   * 把当前进程设成不可转储；0 表示成功，否则是系统的错误码。旧版本的原生模块没有这个函数
   */
  setNonDumpable?(): number
}

/** 一份内容的保管接口：名字取 identity（工位身份）或 ticket（注册票据） */
export interface SecretStore {
  /** 取出内容；没有返回 null。密钥库出问题时抛出异常（说明文字里不带内容） */
  get(kind: string): string | null
  put(kind: string, text: string): void
  del(kind: string): void
}

const ALIAS_PREFIX = 'ohpcd-runner.'
/** 每一段正文的上限：一条明文最多 1024 字节，减去第一行的批次信息 */
const CHUNK_BYTES = 896
/** 一份内容最多分成多少条（896 × 64 字节，远大于身份与票据的长度） */
const MAX_RECORDS = 64
/** 一份内容的长度的上限：与录入票据时的上限一致 */
const MAX_TEXT = 65536

const CANDIDATES = [
  '/data/storage/el1/bundle/libs/arm64/libohasset.so',
  '/data/storage/el1/bundle/libs/arm64-v8a/libohasset.so',
  '/data/storage/el1/bundle/libs/libohasset.so',
  '/data/storage/el1/bundle/electron/libs/arm64-v8a/libohasset.so',
]

/** 把一段文字按 UTF-8 字节数切成几段：不在一个字符中间断开 */
function splitText(text: string): string[] {
  const out: string[] = []
  let buf = ''
  let bytes = 0
  for (const ch of text) {
    const n = Buffer.byteLength(ch, 'utf8')
    if (bytes + n > CHUNK_BYTES && buf) {
      out.push(buf)
      buf = ''
      bytes = 0
    }
    buf += ch
    bytes += n
  }
  out.push(buf)
  return out
}

function aliasOf(kind: string, index: number): string {
  return `${ALIAS_PREFIX}${kind}.${index}`
}

/** 基于原生模块的保管处 */
export class AssetSecretStore implements SecretStore {
  private readonly addon: AssetStoreAddon

  constructor(addon: AssetStoreAddon) {
    this.addon = addon
  }

  get(kind: string): string | null {
    /* 没有这一条时原生模块返回 null；它直接返回空指针时这里是 undefined。不是字符串就当作没有——
       2026-12-10 真机上第一次就出在这里：原生模块在没有这条资产时返回了 undefined，这里只认 null */
    const head = this.addon.get(aliasOf(kind, 0))
    if (typeof head !== 'string') return null
    const nl = head.indexOf('\n')
    if (nl < 0) return null
    const [batch, count] = head.slice(0, nl).split(' ')
    const n = Number.parseInt(count || '', 16)
    if (!/^[0-9a-f]{16}$/.test(batch || '') || !Number.isInteger(n) || n < 1 || n > MAX_RECORDS) return null
    let text = head.slice(nl + 1)
    for (let i = 1; i < n; i++) {
      const rec = this.addon.get(aliasOf(kind, i))
      if (typeof rec !== 'string') return null
      const at = rec.indexOf('\n')
      if (at < 0 || rec.slice(0, at) !== batch) return null
      text += rec.slice(at + 1)
    }
    return text
  }

  put(kind: string, text: string): void {
    if (Buffer.byteLength(text, 'utf8') > MAX_TEXT) throw new Error('内容过长')
    const parts = splitText(text)
    if (parts.length > MAX_RECORDS) throw new Error('内容过长')
    const batch = randomBytes(8).toString('hex')
    /* 第 0 条最后写：它记着总条数 */
    for (let i = parts.length - 1; i >= 1; i--) this.addon.put(aliasOf(kind, i), batch + '\n' + parts[i])
    this.addon.put(aliasOf(kind, 0), `${batch} ${parts.length.toString(16)}\n${parts[0]}`)
    /* 上一次写得更长的话，后面几条是旧内容：清掉 */
    for (let i = parts.length; i < parts.length + 8; i++) {
      if (this.addon.del(aliasOf(kind, i)) === 0) break
    }
  }

  del(kind: string): void {
    /* 先删第 0 条：读到的人从这一条才知道一共有几条，它没了就不成一套 */
    this.addon.del(aliasOf(kind, 0))
    let misses = 0
    for (let i = 1; i <= MAX_RECORDS + 8 && misses < 4; i++) {
      misses = this.addon.del(aliasOf(kind, i)) ? 0 : misses + 1
    }
  }
}

let addonOverride: AssetStoreAddon | null | undefined
/** 最近一次自检时顺带测到的：删除一条不存在的资产，服务返回的结果码；没有测时为 null */
let delMissingCode: number | null = null

/** 测试用：换一个替身（null = 当作本机没有这个模块）；不传参数恢复成真实加载 */
export function setKeystoreAddon(addon: AssetStoreAddon | null | undefined): void {
  addonOverride = addon
}

/**
 * 自检时顺带测到的一件事：删除一条不存在的资产时服务返回的结果码（0 = 删除成功，24000002 = 没有这条资产）。
 * del 按这个结果判断删除前有没有这条资产。没有测到时为 null：原生模块没有这个函数，或者调用出错
 */
export function keystoreDelMissingCode(): number | null {
  return delMissingCode
}

/** 打开系统的关键资产存储；用不了时返回原因（给界面看，不带路径与内容） */
export function openKeystore(): { store: SecretStore | null; reason: string } {
  delMissingCode = null
  let addon: AssetStoreAddon | null = null
  if (addonOverride !== undefined) {
    addon = addonOverride
  } else {
    addon = loadAddon()
    if (!addon) return { store: null, reason: '本机没有可用的关键资产存储模块' }
  }
  if (!addon) return { store: null, reason: '本机没有可用的关键资产存储模块' }
  let rc = -1
  try {
    rc = addon.probe()
  } catch (e) {
    return { store: null, reason: '关键资产存储自检没有完成' + assetErrorCode(e) }
  }
  if (rc !== 0) return { store: null, reason: '关键资产存储自检未通过（结果码 ' + rc + '）' }
  /* 自检做完，测试资产已经不在了：现在删它，看服务返回什么。测不成不影响使用 */
  if (typeof addon.delMissing === 'function') {
    try { delMissingCode = addon.delMissing() } catch { delMissingCode = null }
  }
  return { store: new AssetSecretStore(addon), reason: '' }
}

/** 关键资产存储模块抛出的错误：code 是服务的结果码。返回「（结果码 n）」，没有结果码时返回空串 */
export function assetErrorCode(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code
  return typeof code === 'string' && /^\d+$/.test(code) ? '（结果码 ' + code + '）' : ''
}

/**
 * 把主进程设成不可转储。设置之后，同一个系统身份的其它进程读不到主进程 `/proc/<进程号>/` 下的环境变量、内存映射、
 * 打开的文件，也不能对主进程使用 ptrace。主进程经身份通道保管着工位令牌与票据；Runner 自己已经这样设置。
 * 返回 0 表示设置成功；本机没有这个模块、模块没有这个函数、调用出错时返回 null——只影响这一层防护，不影响别的功能
 */
export function markProcessNonDumpable(): number | null {
  let addon: AssetStoreAddon | null
  try {
    addon = addonOverride !== undefined ? addonOverride : loadAddon()
  } catch {
    return null
  }
  if (!addon || typeof addon.setNonDumpable !== 'function') return null
  try {
    const rc = addon.setNonDumpable()
    return Number.isInteger(rc) ? rc : null
  } catch {
    return null
  }
}

let loaded: AssetStoreAddon | null | undefined

/** 模块文件在运行期间不会变：加载一次，之后用同一个 */
function loadAddon(): AssetStoreAddon | null {
  if (loaded !== undefined) return loaded
  loaded = loadAddonNow()
  return loaded
}

function loadAddonNow(): AssetStoreAddon | null {
  for (const p of CANDIDATES) {
    try {
      if (!fs.existsSync(p)) continue
      const mod = { exports: {} as Record<string, unknown> }
      process.dlopen(mod as never, p)
      const x = mod.exports as Partial<AssetStoreAddon>
      if (typeof x?.put === 'function' && typeof x?.get === 'function' && typeof x?.del === 'function' && typeof x?.probe === 'function') {
        return x as AssetStoreAddon
      }
      return null
    } catch {
      /* 这一个位置加载不了：换下一个候选位置 */
    }
  }
  return null
}
