// 工位令牌与注册票据的保管处（关键资产存储）：node --test tests/unit/runner-keystore.test.mjs
// 原生模块换成一个按同样约束行事的替身（一条明文 1–1024 字节、名称最长 256 字节），
// 核对分条保存、读到一半的内容不算数、覆盖后旧内容清掉、自检不过时给出原因。
import assert from 'node:assert/strict'
import test from 'node:test'
import { AssetSecretStore, assetErrorCode, keystoreDelMissingCode, markProcessNonDumpable, openKeystore, setKeystoreAddon } from '../../src/main/runner-keystore.ts'

/** 原生模块的替身：put 时按关键资产存储的约束检查，记下每次调用 */
function fakeAddon() {
  const map = new Map()
  const calls = []
  return {
    map,
    calls,
    put(alias, text) {
      const n = Buffer.byteLength(text, 'utf8')
      if (n < 1 || n > 1024) throw Object.assign(new Error('secret must be 1..1024 bytes'), { code: '24000002' })
      if (Buffer.byteLength(alias, 'utf8') > 256) throw new Error('alias too long')
      calls.push(['put', alias, n])
      map.set(alias, text)
    },
    get(alias) { return map.has(alias) ? map.get(alias) : null },
    del(alias) { return map.delete(alias) ? 1 : 0 },
    probe() { return 0 },
  }
}

const aliases = (addon) => [...addon.map.keys()]
  .filter((k) => k.startsWith('ohpcd-runner.identity.'))
  .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()))

test('短内容：一条资产，原样取回；名称、条数都对得上', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  store.put('identity', ' hello ')
  assert.equal(store.get('identity'), ' hello ')
  assert.deepEqual(aliases(addon), ['ohpcd-runner.identity.0'])
  assert.equal(addon.calls.length, 1)
  assert.equal(store.get('ticket'), null, 'nothing stored under another name')
  store.put('ticket', 'T')
  assert.equal(store.get('ticket'), 'T')
  assert.equal(store.get('identity'), ' hello ', 'the two names do not share records')
})

test('长内容：按字节分条保存，不在字符中间断开；每条都不超过 1024 字节', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  // 多字节字符混排：每个字符 3–4 字节
  const text = '令牌🔑ab-'.repeat(700)
  assert.ok(Buffer.byteLength(text, 'utf8') > 4096)
  store.put('identity', text)
  const names = aliases(addon)
  assert.ok(names.length >= 5, `split into ${names.length} records`)
  assert.deepEqual(names, names.map((_, i) => `ohpcd-runner.identity.${i}`), 'records are numbered without gaps')
  for (const [, , bytes] of addon.calls) assert.ok(bytes <= 1024, `record of ${bytes} bytes`)
  assert.equal(store.get('identity'), text)
})

test('覆盖：新内容更长或更短都读回新内容，上一次多出来的条目清掉', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  const long = 'x'.repeat(3000)
  store.put('identity', long)
  const longCount = aliases(addon).length
  assert.ok(longCount > 1)
  store.put('identity', 'short')
  assert.equal(store.get('identity'), 'short')
  assert.deepEqual(aliases(addon), ['ohpcd-runner.identity.0'], 'records of the longer value are removed')
  store.put('identity', long)
  assert.equal(store.get('identity'), long)
  assert.equal(aliases(addon).length, longCount)
})

test('写到一半的内容不算数：缺一条、或者批号对不上，都当作没有', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  store.put('identity', 'y'.repeat(3000))
  const names = aliases(addon)
  // 缺了后面的一条（第 0 条是最后写的，它在就说明当时写完了；之后被删掉一条）
  addon.map.delete(names[2])
  assert.equal(store.get('identity'), null)
  // 批号对不上：这一条是另一次写入留下的
  store.put('identity', 'z'.repeat(3000))
  const second = addon.map.get(names[1])
  const other = store.get('identity')
  assert.equal(other.length, 3000)
  const lines = second.split('\n')
  addon.map.set(names[1], 'ffffffffffffffff\n' + lines.slice(1).join('\n'))
  assert.equal(store.get('identity'), null)
  // 第 0 条坏了（没有总条数这一行）
  addon.map.set(names[0], 'no header')
  assert.equal(store.get('identity'), null)
})

test('删除：这一份的条目全部删掉，别的名字不受影响', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  store.put('identity', 'y'.repeat(3000))
  store.put('ticket', 'T')
  store.del('identity')
  assert.equal(store.get('identity'), null)
  assert.deepEqual(aliases(addon), [])
  assert.equal(store.get('ticket'), 'T')
  // 没有内容时删除不出错
  store.del('identity')
  assert.equal(store.get('identity'), null)
})

test('内容过长的存不进去，也不留下写了一半的条目', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  const store = new AssetSecretStore(addon)
  assert.throws(() => store.put('identity', 'x'.repeat(65537)), /内容过长/)
  assert.deepEqual(aliases(addon), [])
})

test('打开保管处：原生模块自检通过才可用；不可用时给出原因，原因里带结果码', (t) => {
  t.after(() => setKeystoreAddon(undefined))
  const addon = fakeAddon()
  setKeystoreAddon(addon)
  const ok = openKeystore()
  assert.equal(ok.reason, '')
  assert.ok(ok.store)
  ok.store.put('identity', 'abc')
  assert.equal(ok.store.get('identity'), 'abc')
  assert.equal(addon.calls.length, 1, 'the probe uses its own test asset, not the identity records')
  // 自检给出结果码
  setKeystoreAddon({ ...addon, probe: () => 24000002 })
  const rc = openKeystore()
  assert.equal(rc.store, null)
  assert.ok(rc.reason.includes('24000002'), rc.reason)
  // 自检没完成（原生模块抛出错误）
  setKeystoreAddon({ ...addon, probe: () => { throw Object.assign(new Error('query failed'), { code: '24000003' }) } })
  const thrown = openKeystore()
  assert.equal(thrown.store, null)
  assert.ok(thrown.reason.includes('24000003'), thrown.reason)
  assert.equal(thrown.reason.includes('query failed'), false, 'the raw error text is not shown')
  // 本机没有这个模块
  setKeystoreAddon(null)
  const none = openKeystore()
  assert.equal(none.store, null)
  assert.ok(none.reason)
})

test('原生模块在没有这条资产时返回 undefined：也当作没有，不抛错（2026-12-10 真机上遇到的情形）', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  // 旧版本的原生模块在没有这条资产时回调返回空指针，JavaScript 拿到的是 undefined
  addon.get = (alias) => (addon.map.has(alias) ? addon.map.get(alias) : undefined)
  const store = new AssetSecretStore(addon)
  assert.equal(store.get('identity'), null)
  assert.equal(store.get('ticket'), null)
  store.put('identity', 'y'.repeat(3000))
  assert.equal(store.get('identity'), 'y'.repeat(3000))
  // 后面的一条没有了：同样当作没有
  addon.map.delete('ohpcd-runner.identity.2')
  assert.equal(store.get('identity'), null)
})

test('删除不存在的资产时服务也返回成功（del 一律返回 1）：覆盖与删除照样正确，循环会结束', (t) => {
  const addon = fakeAddon()
  t.after(() => setKeystoreAddon(undefined))
  addon.del = (alias) => { addon.map.delete(alias); return 1 }
  const store = new AssetSecretStore(addon)
  store.put('identity', 'x'.repeat(3000))
  store.put('identity', 'short')
  assert.equal(store.get('identity'), 'short')
  assert.deepEqual(aliases(addon), ['ohpcd-runner.identity.0'], 'records of the longer value are removed')
  store.del('identity')
  assert.deepEqual(aliases(addon), [])
  // 什么都没有时删除：不出错
  store.del('identity')
  store.del('ticket')
  assert.equal(store.get('ticket'), null)
})

test('自检之后记下「删除一条不存在的资产」时服务返回的结果码；原生模块没有这个函数、或者自检没通过时不测', (t) => {
  t.after(() => setKeystoreAddon(undefined))
  const addon = fakeAddon()
  let asked = 0
  assert.equal(keystoreDelMissingCode(), null, 'nothing is recorded before a self-check')
  setKeystoreAddon({ ...addon, delMissing: () => { asked++; return 24000002 } })
  assert.ok(openKeystore().store)
  assert.equal(asked, 1, 'asked once, after the self-check')
  assert.equal(keystoreDelMissingCode(), 24000002)
  setKeystoreAddon(addon)
  assert.ok(openKeystore().store)
  assert.equal(keystoreDelMissingCode(), null, 'the addon has no such function')
  setKeystoreAddon({ ...addon, probe: () => 24000002, delMissing: () => { asked++; return 0 } })
  assert.equal(openKeystore().store, null)
  assert.equal(asked, 1, 'not asked when the self-check fails')
  assert.equal(keystoreDelMissingCode(), null)
})

test('原因里的结果码：只写服务返回的结果码，错误原文不写', () => {
  assert.equal(assetErrorCode(Object.assign(new Error('query failed'), { code: '24000004' })), '（结果码 24000004）')
  assert.equal(assetErrorCode(new TypeError("Cannot read properties of undefined (reading 'indexOf')")), '')
  assert.equal(assetErrorCode({ code: 'ASSET_USAGE' }), '')
  assert.equal(assetErrorCode(null), '')
  assert.equal(assetErrorCode(undefined), '')
})

test('把主进程设成不可转储：模块有这个调用时返回它的结果；没有模块、没有这个调用、调用出错时返回 null，不影响打开关键资产存储', (t) => {
  t.after(() => setKeystoreAddon(undefined))
  const addon = fakeAddon()
  setKeystoreAddon({ ...addon, setNonDumpable: () => 0 })
  assert.equal(markProcessNonDumpable(), 0)
  setKeystoreAddon({ ...addon, setNonDumpable: () => 1 })
  assert.equal(markProcessNonDumpable(), 1, 'the system refused: its errno is passed on')
  setKeystoreAddon(addon)
  assert.equal(markProcessNonDumpable(), null, 'the addon has no such function')
  setKeystoreAddon({ ...addon, setNonDumpable: () => { throw new Error('prctl failed') } })
  assert.equal(markProcessNonDumpable(), null)
  setKeystoreAddon({ ...addon, setNonDumpable: () => 'no' })
  assert.equal(markProcessNonDumpable(), null, 'not a number: not treated as a result')
  setKeystoreAddon(null)
  assert.equal(markProcessNonDumpable(), null, 'no module on this machine')
  setKeystoreAddon({ ...addon, setNonDumpable: () => 0 })
  assert.ok(openKeystore().store, 'the store still opens afterwards')
})
