// 主机密钥记录里的算法：node --test tests/unit/ssh-hostkey.test.mjs
// 第三十四个包真机核对时看到：服务器用的是 ed25519 密钥，记录里的算法却写着 ssh-rsa。
import assert from 'node:assert/strict'
import test from 'node:test'

const { hostKeyAlgo } = await import('../../src/main/ssh-hostkey.ts')

/* 照 SSH 公钥的格式拼一份：算法名、密钥的内容各是一个 string（4 字节长度加内容） */
const blob = (name, ...parts) => {
  const string = (buf) => {
    const head = Buffer.alloc(4)
    head.writeUInt32BE(buf.length)
    return Buffer.concat([head, buf])
  }
  return Buffer.concat([string(Buffer.from(name, 'utf8')), ...parts.map(string)])
}

test('The key type is read from the start of the host public key', () => {
  assert.equal(hostKeyAlgo(blob('ssh-ed25519', Buffer.alloc(32, 7))), 'ssh-ed25519')
  assert.equal(hostKeyAlgo(blob('ecdsa-sha2-nistp256', Buffer.alloc(8), Buffer.alloc(8))), 'ecdsa-sha2-nistp256')
  assert.equal(hostKeyAlgo(blob('ssh-rsa', Buffer.alloc(3), Buffer.alloc(3))), 'ssh-rsa')
})

test('Data that does not start with a key type gives an empty string', () => {
  assert.equal(hostKeyAlgo(Buffer.alloc(0)), '')
  assert.equal(hostKeyAlgo(Buffer.alloc(3)), '')
  assert.equal(hostKeyAlgo(Buffer.from([0, 0, 0, 0])), '')
  /* 写着的长度超出数据本身 */
  assert.equal(hostKeyAlgo(Buffer.from([0, 0, 0, 9, 1, 2, 3])), '')
})
