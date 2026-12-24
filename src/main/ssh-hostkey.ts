/* SSH 主机密钥的记录（known_hosts）要用到的纯函数，不依赖连接库，主进程（ssh.ts）和测试都用它。 */

/** 主机公钥的原始数据开头是密钥的类型（SSH 的 string：4 字节长度加内容），例如 ssh-ed25519、ecdsa-sha2-nistp256、ssh-rsa；读不出来时返回空字符串 */
export function hostKeyAlgo(key: Buffer): string {
  if (key.length < 4) return ''
  const len = key.readUInt32BE(0)
  if (len === 0 || len > key.length - 4) return ''
  return key.subarray(4, 4 + len).toString('utf8')
}
