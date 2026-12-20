/* db-plugin main.js — sandboxed; SQL engine reachable only via the
   permission-gated aiterm.db namespace (host-side, result-capped 1000 rows,
   20s statement timeout). Panel interactions flow through data-plugincmd
   buttons; the connect form uses data-args-allinputs (all inputs by id). */

var state = {
  connected: false,
  connId: 0,
  info: '',
  tables: [],
  sql: '',
  result: null,   /* {ok, columns, rows, rowCount, ms, error} */
  msg: ''
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function openPanel(aiterm) {
  aiterm.ui.openPanel('db.main')
  return 'opening'
}

/* demo: self-test — connect to a smoke Postgres and query one table. The connection fields are the same as
   db:connect; the arguments override the defaults, which name no address outside this computer */
async function cmdDemo(aiterm, args) {
  var d = {}
  try { d = JSON.parse(args && args[0] ? args[0] : '{}') } catch (e) { /* plain */ }
  var r = await cmdConnect(aiterm, [JSON.stringify(Object.assign({
    'db-driver': 'pg', 'db-host': '127.0.0.1', 'db-port': '15432',
    'db-user': 'polaris', 'db-pass': '', 'db-name': 'polaris'
  }, d))])
  if (!state.connected) return state
  var q = await aiterm.db.query(state.connId, "select id, name, value from polaris_demo order by id limit 10")
  state.result = q
  state.sql = 'select id, name, value from polaris_demo order by id limit 10'
  state.msg = q.ok ? '查询 ' + q.rowCount + ' 行 ' + q.ms + 'ms' : '查询失败：' + q.error
  aiterm.ui.openPanel('db.main')
  return state
}

async function cmdConnect(aiterm, args) {
  var f = {}
  try { f = JSON.parse(args && args[0] ? args[0] : '{}') } catch (e) { /* plain */ }
  var r = await aiterm.db.connect({
    driver: f['db-driver'] === 'mysql' ? 'mysql' : 'pg',
    host: f['db-host'] || '127.0.0.1',
    port: parseInt(f['db-port'] || '5432', 10),
    user: f['db-user'] || '',
    password: f['db-pass'] || '',
    database: f['db-name'] || ''
  })
  if (!r.ok) {
    state.msg = '连接失败：' + r.error
    state.connected = false
    aiterm.ui.toast('数据库：连接失败')
    return state
  }
  state.connected = true
  state.connId = r.connId
  state.info = r.info
  state.msg = ''
  var s = await aiterm.db.schema(r.connId)
  state.tables = s.ok ? s.tables : []
  if (!s.ok) state.msg = '结构读取失败：' + s.error
  aiterm.ui.toast('数据库：已连接 ' + state.info)
  return state
}

async function cmdTable(aiterm, args) {
  if (!state.connected) return state
  var t = String(args && args[0] || '')
  state.sql = 'select * from ' + t.replace(/[^A-Za-z0-9_.]/g, '') + ' limit 100'
  state.result = await aiterm.db.query(state.connId, state.sql)
  return state
}

async function cmdRun(aiterm, args) {
  if (!state.connected) { state.msg = '未连接'; return state }
  state.sql = String(args && args[0] || '')
  if (!state.sql.trim()) { state.msg = 'SQL 为空'; return state }
  state.result = await aiterm.db.query(state.connId, state.sql)
  state.msg = state.result.ok
    ? '返回 ' + state.result.rowCount + ' 行 · ' + state.result.ms + 'ms'
    : '错误：' + state.result.error
  return state
}

async function cmdDisconnect(aiterm) {
  if (state.connected) aiterm.db.close(state.connId)
  state.connected = false
  state.connId = 0
  state.tables = []
  state.result = null
  state.msg = '已断开'
  return state
}

function field(id, label, value, ph, type) {
  return '<label style="display:flex;align-items:center;gap:6px;margin:3px 0">' +
    '<span style="width:52px;color:var(--ui-muted);font-size:12px">' + esc(label) + '</span>' +
    '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value) + '" placeholder="' + esc(ph) + '" ' +
    'style="flex:1;min-width:0;background:var(--ui-bg);color:var(--ui-fg);border:1px solid var(--ui-border);padding:4px 6px;font-size:12px"></label>'
}

function renderPanel(aiterm, st) {
  /* empty state (panel refresh without payload) must NOT clobber the live
     module state — the demo/one-off commands keep results here */
  if (st && typeof st === 'object' && Object.keys(st).length) state = st
  var h = ''
  if (!state.connected) {
    h += '<div style="font-weight:600;margin-bottom:6px">连接数据库</div>'
    h += '<label style="display:flex;align-items:center;gap:6px;margin:3px 0">' +
      '<span style="width:52px;color:var(--ui-muted);font-size:12px">类型</span>' +
      '<select id="db-driver" style="flex:1;background:var(--ui-bg);color:var(--ui-fg);border:1px solid var(--ui-border);padding:4px 6px;font-size:12px">' +
      '<option value="pg">PostgreSQL</option><option value="mysql">MySQL</option></select></label>'
    h += field('db-host', '主机', '127.0.0.1', '主机名 / IP')
    h += field('db-port', '端口', '5432', '5432')
    h += field('db-user', '用户', 'polaris', '用户名')
    h += field('db-pass', '口令', '', '密码', 'password')
    h += field('db-name', '数据库', 'polaris', 'database')
    h += '<button data-plugincmd="db:connect" data-args-allinputs="1" class="ssh-btn ssh-primary" style="margin-top:6px">连接</button>'
  } else {
    h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">' +
      '<span style="font-weight:600">' + esc(state.info) + '</span>' +
      '<span style="color:var(--ui-muted);font-size:12px">' + (state.tables.length + ' 张表') + '</span>' +
      '<button data-plugincmd="db:disconnect" class="ssh-btn" style="margin-left:auto">断开</button></div>'
    if (state.tables.length) {
      h += '<div style="max-height:26vh;overflow-y:auto;border:1px solid var(--ui-border);margin-bottom:8px">'
      state.tables.forEach(function (t) {
        h += '<div style="padding:4px 8px;border-bottom:1px solid var(--ui-border);cursor:pointer" data-plugincmd="db:table" data-args="' + esc(t.name) + '">' +
          '<b style="font-size:12px">' + esc(t.name) + '</b>' +
          '<span style="color:var(--ui-muted);font-size:11px;margin-left:8px">' +
          esc(t.columns.map(function (c) { return c.name + ' ' + c.type }).join(', ').slice(0, 90)) + '</span></div>'
      })
      h += '</div>'
    }
    h += '<textarea id="db-sql" placeholder="SQL…" style="width:100%;min-height:64px;background:var(--ui-bg);color:var(--ui-fg);border:1px solid var(--ui-border);font-family:var(--font-mono);font-size:12px;padding:6px">' + esc(state.sql) + '</textarea>'
    h += '<button data-plugincmd="db:run" data-args-from="db-sql" class="ssh-btn ssh-primary" style="margin:6px 0">执行 (Ctrl+Enter)</button>'
    if (state.result) {
      var r = state.result
      if (r.ok && r.columns && r.columns.length) {
        h += '<div style="max-height:30vh;overflow:auto;border:1px solid var(--ui-border)"><table style="border-collapse:collapse;font-size:12px;width:100%">' +
          '<tr>' + r.columns.map(function (c) {
            return '<th style="border:1px solid var(--ui-border);padding:3px 8px;text-align:left;background:var(--ui-hover)">' + esc(c) + '</th>'
          }).join('') + '</tr>'
        r.rows.forEach(function (row) {
          h += '<tr>' + row.map(function (v) {
            return '<td style="border:1px solid var(--ui-border);padding:3px 8px">' + esc(v === null ? 'NULL' : v) + '</td>'
          }).join('') + '</tr>'
        })
        h += '</table></div>'
      } else if (r.ok) {
        h += '<pre style="font-size:12px">' + esc(String(r.columns) + ' = ' + (r.rows && r.rows[0])) + '</pre>'
      }
      if (!r.ok) h += '<pre style="color:#e55;font-size:12px;white-space:pre-wrap">' + esc(r.error) + '</pre>'
    }
  }
  if (state.msg) h += '<div style="color:var(--ui-muted);font-size:12px;margin-top:6px">' + esc(state.msg) + '</div>'
  return h
}

module.exports = {
  openPanel: openPanel,
  cmdDemo: cmdDemo,
  cmdConnect: cmdConnect,
  cmdTable: cmdTable,
  cmdRun: cmdRun,
  cmdDisconnect: cmdDisconnect,
  renderPanel: renderPanel
}
