/**
 * db-bridge — SQL database engine for the db-plugin (pg + mysql2, both pure
 * JS so they bundle into main; network-only, no filesystem surface).
 *
 * Connections live host-side in a registry; the plugin sandbox gets async,
 * result-capped calls only. Row cap 1000, statement timeout 20s.
 */
import { ptyDebugLog } from './pty'

/* drivers deploy as real modules under app/node_modules (the ssh2/node-pty
   pattern): bundling pg/mysql2 with esbuild flattened-init HANGS the OHOS
   port at boot (main dead before any log line), runtime require is clean */
type MysqlMod = typeof import('mysql2/promise')
type PgMod = typeof import('pg')
let _mysql: MysqlMod | null = null
let _pg: PgMod | null = null
function mysqlP(): MysqlMod {
  if (!_mysql) _mysql = require('mysql2/promise') as MysqlMod
  return _mysql
}
function pgP(): PgMod {
  if (!_pg) _pg = require('pg') as PgMod
  return _pg
}

export interface DbConnectOpts {
  driver: 'pg' | 'mysql'
  host: string
  port: number
  user: string
  password: string
  database: string
}

export interface DbQueryResult {
  ok: boolean
  columns?: string[]
  rows?: unknown[][]
  rowCount?: number
  ms?: number
  error?: string
}

export interface DbSchemaResult {
  ok: boolean
  tables?: Array<{ name: string; columns: Array<{ name: string; type: string }> }>
  error?: string
}

interface Conn {
  id: number
  driver: 'pg' | 'mysql'
  mysql?: InstanceType<MysqlMod['Connection']>   /* 两个驱动导出的是类本身，InstanceType 取它的实例类型 */
  pg?: InstanceType<PgMod["Client"]>
  info: string
}

const ROW_CAP = 1000
const STMT_TIMEOUT_MS = 20000
let seq = 500000
const conns = new Map<number, Conn>()

function log(msg: string): void {
  ptyDebugLog('db', msg)
}

function withTimeout<T>(p: Promise<T>, ms: number, onTimeout: () => void): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => {
      setTimeout(() => {
        onTimeout()
        reject(new Error(`statement timeout >${Math.round(ms / 1000)}s`))
      }, ms)
    })
  ])
}

export async function dbConnect(opts: DbConnectOpts): Promise<{ ok: boolean; connId?: number; info?: string; error?: string }> {
  const t0 = Date.now()
  try {
    if (opts.driver === 'mysql') {
      const conn = await mysqlP().createConnection({
        host: opts.host,
        port: opts.port || 3306,
        user: opts.user,
        password: opts.password,
        database: opts.database,
        connectTimeout: 8000
      })
      const id = ++seq
      conns.set(id, { id, driver: 'mysql', mysql: conn, info: `mysql ${opts.user}@${opts.host}:${opts.port || 3306}/${opts.database}` })
      log(`connected ${id} mysql ${opts.host} ${Date.now() - t0}ms`)
      return { ok: true, connId: id, info: `mysql ${opts.host}` }
    }
    const client = new (pgP().Client)({
      host: opts.host,
      port: opts.port || 5432,
      user: opts.user,
      password: opts.password,
      database: opts.database,
      connectionTimeoutMillis: 8000,
      statement_timeout: STMT_TIMEOUT_MS
    })
    await client.connect()
    const id = ++seq
    conns.set(id, { id, driver: 'pg', pg: client, info: `pg ${opts.user}@${opts.host}:${opts.port || 5432}/${opts.database}` })
    log(`connected ${id} pg ${opts.host} ${Date.now() - t0}ms`)
    return { ok: true, connId: id, info: `pg ${opts.host}` }
  } catch (err) {
    const msg = String((err as Error).message || err)
    log(`connect-failed ${opts.driver} ${opts.host}: ${msg}`)
    return { ok: false, error: msg }
  }
}

export async function dbQuery(connId: number, sql: string): Promise<DbQueryResult> {
  const conn = conns.get(connId)
  if (!conn) return { ok: false, error: 'connection not found (closed?)' }
  const t0 = Date.now()
  const trimmed = String(sql || '').trim()
  if (!trimmed) return { ok: false, error: 'empty statement' }
  try {
    if (conn.driver === 'mysql' && conn.mysql) {
      const kill = (): void => {
        try {
          conn.mysql?.destroy()
        } catch {
          /* already gone */
        }
        conns.delete(connId)
      }
      const [result] = await withTimeout(conn.mysql.query(trimmed), STMT_TIMEOUT_MS, kill)
      const ms = Date.now() - t0
      /* array-protocol rows: SELECT -> RowDataPacket[]; else OkPacket */
      if (Array.isArray(result)) {
        const first = result[0] as Record<string, unknown> | undefined
        const columns = first ? Object.keys(first) : []
        const rows = (result as Record<string, unknown>[])
          .slice(0, ROW_CAP)
          .map((r) => columns.map((c) => r[c]))
        log(`query ${connId} rows=${rows.length}/${result.length} ${ms}ms`)
        return { ok: true, columns, rows, rowCount: result.length, ms }
      }
      const okp = result as { affectedRows?: number }
      log(`query ${connId} affected=${okp.affectedRows || 0} ${ms}ms`)
      return { ok: true, columns: ['affectedRows'], rows: [[okp.affectedRows || 0]], rowCount: 1, ms }
    }
    if (conn.pg) {
      const kill = (): void => {
        try {
          conn.pg?.end()
        } catch {
          /* already gone */
        }
        conns.delete(connId)
      }
      const res = await withTimeout(conn.pg.query(trimmed), STMT_TIMEOUT_MS, kill)
      const ms = Date.now() - t0
      const columns = res.fields.map((f) => f.name)
      const rows = (res.rows as Record<string, unknown>[]).slice(0, ROW_CAP).map((r) => columns.map((c) => r[c]))
      log(`query ${connId} rows=${rows.length}/${res.rowCount || 0} ${ms}ms`)
      return { ok: true, columns, rows, rowCount: res.rowCount || rows.length, ms }
    }
    return { ok: false, error: 'connection in bad state' }
  } catch (err) {
    const msg = String((err as Error).message || err)
    log(`query-failed ${connId} ${Date.now() - t0}ms: ${msg.slice(0, 140)}`)
    return { ok: false, error: msg }
  }
}

export async function dbSchema(connId: number): Promise<DbSchemaResult> {
  const conn = conns.get(connId)
  if (!conn) return { ok: false, error: 'connection not found' }
  const sql =
    conn.driver === 'mysql'
      ? `SELECT TABLE_NAME t, COLUMN_NAME c, DATA_TYPE d FROM information_schema.columns WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`
      : `SELECT table_name t, column_name c, data_type d FROM information_schema.columns WHERE table_schema = current_schema() ORDER BY table_name, ordinal_position`
  const r = await dbQuery(connId, sql)
  if (!r.ok) return { ok: false, error: r.error }
  const tables = new Map<string, Array<{ name: string; type: string }>>()
  for (const row of r.rows || []) {
    const [t, c, d] = row as [string, string, string]
    if (!tables.has(t)) tables.set(t, [])
    tables.get(t)!.push({ name: c, type: d })
  }
  const out = [...tables.entries()].map(([name, columns]) => ({ name, columns }))
  log(`schema ${connId} tables=${out.length}`)
  return { ok: true, tables: out }
}

export function dbClose(connId: number): void {
  const conn = conns.get(connId)
  if (!conn) return
  conns.delete(connId)
  try {
    if (conn.mysql) conn.mysql.end()
    if (conn.pg) conn.pg.end()
  } catch {
    /* already gone */
  }
  log(`closed ${connId}`)
}

export function dbCloseAll(): void {
  for (const id of [...conns.keys()]) dbClose(id)
}
