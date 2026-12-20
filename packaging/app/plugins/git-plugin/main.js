/* git-plugin main.js — sandboxed; reaches the isomorphic-git engine only
   through the permission-gated aiterm.git namespace (host-side, path-clamped
   to userData/repos/**). Panel HTML is static markup: interactions go through
   data-plugincmd buttons that the host dispatches back into these commands. */
var REPO = 'demo'

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function openPanel(aiterm) {
  aiterm.ui.openPanel('git.main')
  return 'opening'
}

async function cmdInitDemo(aiterm) {
  await aiterm.git.init(REPO)
  await aiterm.git.writeFile(REPO, 'README.md', '# demo repo\n\npolaristerm git-plugin 演示仓库\n')
  aiterm.ui.toast('Git：演示仓库已初始化')
  return await collect(REPO)
}

async function cmdRefresh(aiterm) {
  return await collect(REPO)
}

async function cmdStage(aiterm, args) {
  var file = args && args[0] ? args[0] : '.'
  await aiterm.git.add(REPO, file)
  return await collect(REPO)
}

async function cmdCommit(aiterm, args) {
  var msg = (args && args[0]) || 'update from git-plugin'
  var st = await aiterm.git.status(REPO)
  if (!st.length) throw new Error('没有可提交的变更（先暂存）')
  var r = await aiterm.git.commit(REPO, msg)
  aiterm.ui.toast('Git：已提交 ' + r.sha)
  return await collect(REPO, msg)
}

async function collect(repo, msg) {
  var rows = await aiterm.git.status(repo)
  var hist = await aiterm.git.log(repo, 15)
  var br = { current: '', list: [] }
  try { br = await aiterm.git.branches(repo) } catch (e) { /* no commits yet */ }
  return { path: repo, rows: rows, log: hist, msg: msg || '', branches: br }
}

/* C5: one-tap branch checkout (chip in the branch bar) */
async function cmdCheckout(aiterm, args) {
  var name = args && args[0]
  if (!name) throw new Error('分支名不能为空')
  await aiterm.git.checkout(REPO, name)
  aiterm.ui.toast('Git：已切换到 ' + name)
  return await collect(REPO)
}

/* C5: workdir-vs-HEAD diff for one file (LCS line diff, host-side) */
async function cmdDiff(aiterm, args) {
  var file = args && args[0]
  if (!file) throw new Error('文件不能为空')
  var st = await collect(REPO)
  var diff = await aiterm.git.diffFile(REPO, file)
  st.diff = { file: file, text: diff.text || '', added: diff.added, removed: diff.removed }
  return st
}

/* renderPanel(aiterm, state) -> static HTML for the host panel shell;
   with empty state it self-collects (the host awaits async renderers) */
async function renderPanel(aiterm, state) {
  var s = state || {}
  if (!s.rows && !s.log) {
    try { s = await collect(REPO, s.msg) } catch (e) { /* no repo yet -> init hint below */ }
  }
  var html = ''
  html += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">'
  html += '<span style="font-family:var(--font-mono);font-size:12px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="git-repo-path">repos/' + esc(s.path || REPO) + '</span>'
  html += '<button data-plugincmd="git:init-demo" class="ssh-btn" style="font-size:11px">初始化演示</button>'
  html += '<button data-plugincmd="git:refresh" class="ssh-btn" style="font-size:11px">刷新</button>'
  html += '</div>'
  if (!s.rows && !s.log) {
    html += '<div class="sess-empty" style="padding:14px 4px">尚未打开仓库。点「初始化演示」在 userData/repos/' + esc(REPO) + ' 建一个测试仓库。</div>'
    return html
  }
  /* C5: branch bar - branches are one-tap checkout chips */
  if (s.branches && s.branches.list && s.branches.list.length) {
    html += '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin:4px 0 8px;font-size:11px">'
    html += '<span style="color:var(--ui-muted)">分支：</span>'
    s.branches.list.forEach(function (b) {
      var cur = b === s.branches.current
      html += '<button data-plugincmd="git:checkout" data-args="' + esc(b) + '" class="ssh-btn" style="font-size:11px;padding:1px 8px' + (cur ? ';border-color:var(--ui-accent);color:var(--ui-accent)' : '') + '">' + esc(b) + (cur ? ' ✓' : '') + '</button>'
    })
    html += '</div>'
  }
  /* diff viewer (from a git:diff action) */
  if (s.diff && s.diff.text) {
    html += '<div style="font-size:11px;color:var(--ui-muted);margin:6px 0 2px">改动：' + esc(s.diff.file) + '（+' + (s.diff.added || 0) + ' / -' + (s.diff.removed || 0) + '）</div>'
    html += '<pre style="font-family:var(--font-mono);font-size:11px;line-height:1.5;max-height:34vh;overflow:auto;background:var(--ui-bg2);border:1px solid var(--ui-border);border-radius:4px;padding:8px;margin:0 0 8px;white-space:pre-wrap">' + esc(s.diff.text) + '</pre>'
  }
  html += '<div style="font-size:11px;color:var(--ui-muted);margin:6px 0 4px">变更（' + (s.rows ? s.rows.length : 0) + '）</div>'
  if (s.rows && s.rows.length) {
    s.rows.forEach(function (r) {
      html += '<div style="display:flex;align-items:center;gap:6px;padding:3px 0;font-size:12px">'
      html += '<span style="font-family:var(--font-mono);color:var(--ui-accent);width:18px">' + esc(r.s) + '</span>'
      html += '<span style="font-family:var(--font-mono);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.file) + '</span>'
      html += '<button data-plugincmd="git:diff" data-args="' + esc(r.file) + '" class="ssh-btn" style="font-size:11px;padding:1px 8px">Diff</button>'
      html += '<button data-plugincmd="git:stage" data-args="' + esc(r.file) + '" class="ssh-btn" style="font-size:11px;padding:1px 8px">暂存</button>'
      html += '</div>'
    })
  } else {
    html += '<div style="font-size:12px;color:var(--ui-muted);padding:2px 0">（工作区干净）</div>'
  }
  html += '<div style="display:flex;gap:6px;margin:10px 0 4px">'
  html += '<input id="pgit-msg" title="pgit-msg" placeholder="提交说明…" class="ntx-input" style="font-size:12px" value="' + esc(s.msg || '') + '">'
  html += '<button data-plugincmd="git:commit" data-args-from="pgit-msg" class="ssh-btn ssh-primary" style="font-size:12px">提交</button>'
  html += '</div>'
  html += '<div style="font-size:11px;color:var(--ui-muted);margin:10px 0 4px">历史</div>'
  if (s.log && s.log.length) {
    s.log.forEach(function (c) {
      html += '<div style="display:flex;gap:6px;padding:3px 0;font-size:12px;align-items:baseline">'
      html += '<span style="font-family:var(--font-mono);color:var(--ui-accent)">' + esc(c.sha) + '</span>'
      html += '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c.message) + '</span>'
      html += '<span style="font-size:11px;color:var(--ui-muted);flex-shrink:0">' + esc(c.when) + '</span>'
      html += '</div>'
    })
  } else {
    html += '<div style="font-size:12px;color:var(--ui-muted)">（尚无提交）</div>'
  }
  return html
}

/* tab contribution (M7): full-history view, deeper than the panel's 15 */
async function renderTab(aiterm, state) {
  var s = state || {}
  var repo = s.path || REPO
  var hist = []
  try { hist = await aiterm.git.log(repo, 100) } catch (e) { /* no repo */ }
  var html = ''
  html += '<div style="font-size:13px;font-weight:600;margin-bottom:10px">提交历史（最近 ' + hist.length + ' 条）</div>'
  if (!hist.length) {
    html += '<div class="sess-empty">（无提交——先在 Git 面板初始化演示仓库）</div>'
    return html
  }
  hist.forEach(function (c) {
    html += '<div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--ui-border);font-size:12px;align-items:baseline">'
    html += '<span style="font-family:var(--font-mono);color:var(--ui-accent);flex-shrink:0">' + esc(c.sha) + '</span>'
    html += '<span style="flex:1">' + esc(c.message) + '</span>'
    html += '<span style="color:var(--ui-muted);font-size:11px;flex-shrink:0">' + esc(c.when) + '</span>'
    html += '</div>'
  })
  return html
}

module.exports = {
  openPanel: openPanel,
  cmdInitDemo: cmdInitDemo,
  cmdRefresh: cmdRefresh,
  cmdStage: cmdStage,
  cmdCommit: cmdCommit,
  cmdCheckout: cmdCheckout,
  cmdDiff: cmdDiff,
  renderPanel: renderPanel,
  renderTab: renderTab
}
