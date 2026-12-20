/* hello-plugin main.js — runs inside the plugin vm sandbox; the ONLY surface
   available is the `aiterm` api object (permission-gated) + sandboxed console.
   Nothing else from the main process leaks in. */
function sayHello(aiterm, args) {
  var who = (args && args[0]) || 'world'
  aiterm.terminal.write('\r\n\x1b[32m[hello-plugin] 你好，' + who + '！本消息来自沙箱插件。\x1b[0m\r\n')
  aiterm.ui.toast('hello-plugin：已向终端问好')
  aiterm.log('sayHello who=' + who)
  return 'ok:' + who
}

/* sandbox demo: reaching for main-process globals must fail */
function probeSandbox() {
  try {
    /* eslint-disable-next-line no-undef */
    if (typeof require === 'function') return 'leak:require'
    /* eslint-disable-next-line no-undef */
    if (typeof process === 'object') return 'leak:process'
  } catch (e) { /* untouched refs are simply undefined in the vm context */ }
  return 'sandbox-clean'
}

module.exports = { sayHello: sayHello, probeSandbox: probeSandbox }
