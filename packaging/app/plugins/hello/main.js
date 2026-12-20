/* Hello 示例插件 — 演示命令执行 + terminal.write 权限桥 */
exports.greet = function (api, args) {
  var who = (args && args[0]) || 'PolarisTerm'
  return '你好，' + String(who) + '！这是来自内置插件的问候。'
}

exports.about = function (api) {
  api.log('about called')
  return '插件系统：vm 沙箱隔离运行，权限白名单（terminal.write/ui.*/git.engine/db.engine），命令在主进程执行并审计。'
}
