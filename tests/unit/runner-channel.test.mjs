// Runner 的身份通道（主进程一端）：node --test tests/unit/runner-channel.test.mjs
// 用本机回环上的一对真实套接字：一端交给 IdentityChannel，另一端扮演 Runner。
// 核对四条报文的应答、按顺序应答、不该回的不回、一行过长时关掉通道、对端关掉时记下原因。
import assert from 'node:assert/strict'
import net from 'node:net'
import test from 'node:test'
import { IdentityChannel, MAX_CHANNEL_LINE } from '../../src/main/runner-channel.ts'

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 一对已连接的套接字：host 交给通道，runner 这一端由测试扮演 */
async function pair() {
  let connected
  const server = net.createServer((sock) => connected(sock))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const host = net.connect(server.address().port, '127.0.0.1')
  const runner = await new Promise((resolve) => { connected = resolve })
  await new Promise((resolve) => host.once('connect', resolve))
  const close = async () => {
    host.destroy()
    runner.destroy()
    await new Promise((resolve) => server.close(resolve))
  }
  return { host, runner, close }
}

/** 扮演 Runner 的这一端：发请求、按顺序收应答（先到的应答先收着，等测试来取） */
function runnerSide(sock) {
  let buf = ''
  const inbox = []
  const waiting = []
  const take = () => {
    if (inbox.length) return Promise.resolve(inbox.shift())
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { reject(new Error('no answer within 3 s')) }, 3000)
      waiting.push((line) => { clearTimeout(timer); resolve(line) })
    })
  }
  sock.setEncoding('utf8')
  sock.on('data', (text) => {
    buf += text
    let nl = buf.indexOf('\n')
    while (nl >= 0) {
      const line = buf.slice(0, nl)
      buf = buf.slice(nl + 1)
      nl = buf.indexOf('\n')
      if (!line.trim()) continue
      const parsed = JSON.parse(line)
      const next = waiting.shift()
      if (next) next(parsed)
      else inbox.push(parsed)
    }
  })
  const send = (req) => sock.write(JSON.stringify(req) + '\n')
  const answer = () => take()
  return { send, answer, inbox }
}

test('四条报文：问什么答什么，应答带回同一个编号', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const calls = []
  const identity = { worker_id: 'w-1', worker_token: 'SECRET-TOKEN-VALUE' }
  const ops = {
    load: () => { calls.push('load'); return identity },
    save: (id) => { calls.push('save'); assert.deepEqual(id, identity) },
    clear: () => { calls.push('clear') },
    ticket: () => { calls.push('ticket'); return 'TICKET-VALUE' },
  }
  const logs = []
  const ch = new IdentityChannel(host, ops, (line) => logs.push(line))
  const r = runnerSide(runner)
  r.send({ id: 1, op: 'load' })
  assert.deepEqual(await r.answer(), { id: 1, ok: true, identity })
  r.send({ id: 2, op: 'save', identity })
  assert.deepEqual(await r.answer(), { id: 2, ok: true })
  r.send({ id: 3, op: 'clear' })
  assert.deepEqual(await r.answer(), { id: 3, ok: true })
  r.send({ id: 4, op: 'ticket' })
  assert.deepEqual(await r.answer(), { id: 4, ok: true, ticket: 'TICKET-VALUE' })
  assert.deepEqual(calls, ['load', 'save', 'clear', 'ticket'])
  assert.deepEqual(ch.seen, ['load', 'save', 'clear', 'ticket'])
  assert.equal(ch.closed, '')
  // 日志只记操作名与结果，不记内容
  assert.ok(logs.some((l) => l.includes('load') && l.includes('ok=true')))
  assert.equal(logs.some((l) => l.includes('SECRET-TOKEN-VALUE') || l.includes('TICKET-VALUE')), false)
})

test('没有身份、没有票据时答 null；保存完才应答', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  let saved = null
  const ops = {
    load: () => null,
    save: (id) => { saved = id },
    clear: () => { saved = null },
    ticket: () => null,
  }
  new IdentityChannel(host, ops)
  const r = runnerSide(runner)
  r.send({ id: 7, op: 'load' })
  assert.deepEqual(await r.answer(), { id: 7, ok: true, identity: null })
  r.send({ id: 8, op: 'ticket' })
  assert.deepEqual(await r.answer(), { id: 8, ok: true, ticket: null })
  r.send({ id: 9, op: 'save', identity: { worker_id: 'w-2' } })
  assert.deepEqual(await r.answer(), { id: 9, ok: true })
  assert.deepEqual(saved, { worker_id: 'w-2' })
})

test('按收到的顺序应答：几条请求一起到达时，逐条处理，顺序不变', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const order = []
  const ops = {
    load: () => { order.push('load'); return null },
    save: (id) => { order.push('save') },
    clear: () => { order.push('clear') },
    ticket: () => { order.push('ticket'); return null },
  }
  new IdentityChannel(host, ops)
  const r = runnerSide(runner)
  runner.write('{"id":1,"op":"clear"}\n{"id":2,"op":"save","identity":{"worker_id":"w"}}\n{"id":3,"op":"load"}\n{"id":4,"op":"ticket"}\n')
  assert.deepEqual(await r.answer(), { id: 1, ok: true })
  assert.deepEqual(await r.answer(), { id: 2, ok: true })
  assert.deepEqual(await r.answer(), { id: 3, ok: true, identity: null })
  assert.deepEqual(await r.answer(), { id: 4, ok: true, ticket: null })
  assert.deepEqual(order, ['clear', 'save', 'load', 'ticket'])
})

test('不认识的请求不回：不是 JSON、不是对象、没有编号；之后的正常请求照常应答', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  let answered = 0
  const ops = { load: () => { answered++; return null }, save: () => {}, clear: () => {}, ticket: () => null }
  const logs = []
  new IdentityChannel(host, ops, (line) => logs.push(line))
  const r = runnerSide(runner)
  runner.write('not json\n\n   \n"x"\n42\nnull\n{"op":"load"}\n{"id":"7","op":"load"}\n{"id":1.5,"op":"load"}\n')
  await pause(300)
  assert.equal(answered, 0, 'malformed requests never reach the store')
  assert.ok(logs.some((l) => l.includes('not JSON')), 'malformed JSON is noted in the log')
  assert.ok(logs.some((l) => l.includes('without an id')), 'requests without an id are noted in the log')
  r.send({ id: 5, op: 'load' })
  assert.deepEqual(await r.answer(), { id: 5, ok: true, identity: null })
  assert.equal(answered, 1)
})

test('不认识的操作、保管处出错：答 ok=false，说明文字不带内容', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const ops = {
    load: () => { throw new Error('关键资产存储读不出来') },
    save: (id) => { throw Object.assign(new Error('关键资产存储写不进'), { code: '24000002' }) },
    clear: () => {},
    ticket: () => { throw new Error('x'.repeat(500)) },
  }
  const logs = []
  new IdentityChannel(host, ops, (line) => logs.push(line))
  const r = runnerSide(runner)
  r.send({ id: 1, op: 'teleport' })
  assert.deepEqual(await r.answer(), { id: 1, ok: false, error: '不认识的操作' })
  r.send({ id: 2, op: 'load' })
  assert.deepEqual(await r.answer(), { id: 2, ok: false, error: '关键资产存储读不出来' })
  r.send({ id: 3, op: 'save', identity: { worker_id: 'w' } })
  const a3 = await r.answer()
  assert.equal(a3.ok, false)
  assert.equal(a3.error, '关键资产存储写不进', 'the error code is not part of the text')
  r.send({ id: 4, op: 'ticket' })
  const a4 = await r.answer()
  assert.equal(a4.ok, false)
  assert.equal(a4.error.length, 200, 'long error text is cut to 200 characters')
})

test('主进程这一端不会自己往通道里写', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const ops = { load: () => null, save: () => {}, clear: () => {}, ticket: () => null }
  new IdentityChannel(host, ops)
  let got = ''
  runner.on('data', (text) => { got += text })
  await pause(300)
  assert.equal(got, '')
})

test('一行超过 64 KiB：不管有没有换行，都不是 Runner 发来的报文，关掉通道', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const ops = { load: () => null, save: () => {}, clear: () => {}, ticket: () => null }
  const logs = []
  const ch = new IdentityChannel(host, ops, (line) => logs.push(line))
  const ended = new Promise((resolve) => runner.on('end', resolve))
  runner.write('{"id":1,"op":"load","x":"' + 'a'.repeat(MAX_CHANNEL_LINE + 100) + '"}\n')
  await ended
  assert.equal(ch.closed, 'oversize')
  assert.ok(logs.some((l) => l.includes('identity channel closed: oversize')))
})

test('一行在上限之内（多字节字符按字节算）：照常应答', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  let saved = null
  const ops = { load: () => null, save: (id) => { saved = id }, clear: () => {}, ticket: () => null }
  const ch = new IdentityChannel(host, ops)
  const r = runnerSide(runner)
  const filler = '令'.repeat(20000)
  r.send({ id: 1, op: 'save', identity: { worker_id: 'w', note: filler } })
  assert.deepEqual(await r.answer(), { id: 1, ok: true })
  assert.equal(saved.note, filler)
  assert.equal(ch.closed, '')
})

test('Runner 那一端把通道关了：记下原因，之后不再往里写', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  const ops = { load: () => null, save: () => {}, clear: () => {}, ticket: () => null }
  const logs = []
  const ch = new IdentityChannel(host, ops, (line) => logs.push(line))
  runner.end()
  for (let i = 0; i < 50 && !ch.closed; i++) await pause(50)
  assert.ok(['end', 'close'].includes(ch.closed), 'closed reason: ' + ch.closed)
  assert.ok(logs.some((l) => l.includes('identity channel closed: ' + ch.closed)))
})

test('通道关了以后才处理到的请求：不去动保管处，也不往通道里写', async (t) => {
  const { host, runner, close } = await pair()
  t.after(close)
  let loads = 0
  const ops = { load: () => { loads++; return null }, save: () => {}, clear: () => {}, ticket: () => null }
  const ch = new IdentityChannel(host, ops)
  let writes = 0
  const realWrite = host.write.bind(host)
  host.write = (...args) => { writes++; return realWrite(...args) }
  runner.end()
  for (let i = 0; i < 50 && !ch.closed; i++) await pause(50)
  assert.ok(ch.closed, 'closed reason: ' + ch.closed)
  // 套接字关了以后本不会再有数据进来；这里直接模拟「关了之后才轮到一条请求」的情形
  host.emit('data', '{"id":1,"op":"load"}\n')
  await pause(150)
  assert.equal(loads, 0, 'the store is not touched for a request that arrives after the channel closed')
  assert.equal(writes, 0, 'nothing is written to a closed channel')
})
