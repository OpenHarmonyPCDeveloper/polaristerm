/* ---------------- M7 git bridge ----------------
   isomorphic-git runs HOST-side (bundled by vite into main); plugins reach it
   only through the permission-gated `git.engine` namespace, and every path is
   clamped under userData/repos/** — the sandbox never touches real fs. */
import { app } from 'electron'
import { join, resolve, sep, dirname } from 'node:path'
import * as nodeFs from 'node:fs'
import git from 'isomorphic-git'
import { ptyDebugLog } from './pty'

const fs = nodeFs

function reposRoot(): string {
  return join(app.getPath('userData'), 'repos')
}

function safeRepo(p: string): string {
  const root = resolve(reposRoot())
  const rel = String(p || '.').replace(/^[/\\]+/, '')
  const target = resolve(root, rel)
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error('path out of repos scope: ' + String(p))
  }
  return target
}

function log(m: string): void {
  ptyDebugLog('gitb', m)
}

async function isRepo(dir: string): Promise<boolean> {
  try {
    await git.resolveRef({ fs, dir, ref: 'HEAD' })
    return true
  } catch {
    return nodeFs.existsSync(join(dir, '.git'))
  }
}

export async function gitInit(p: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  await git.init({ fs, dir })
  log('init dir=' + dir)
  return { ok: true, path: p }
}

export async function gitWriteFile(p: string, file: string, content: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  const target = resolve(dir, String(file || '').replace(/^[/\\]+/, ''))
  if (!target.startsWith(resolve(dir) + sep) && target !== resolve(dir)) {
    throw new Error('file out of repo: ' + file)
  }
  nodeFs.mkdirSync(dirname(target), { recursive: true })
  nodeFs.writeFileSync(target, String(content ?? ''), 'utf8')
  log('write ' + file + ' bytes=' + String(content ?? '').length)
  return { ok: true, file }
}

/* statusMatrix row: [filepath, head, workdir, stage]; 0=absent, 1=same as
   HEAD, 2=differs from HEAD (workdir/stage columns both compare to HEAD)
   -> git-style letter: ?? untracked / A staged-new / M modified / D deleted */
export async function gitStatus(p: string): Promise<Array<Record<string, unknown>>> {
  const dir = safeRepo(p)
  if (!(await isRepo(dir))) throw new Error('not a git repo: ' + p)
  const rows = await git.statusMatrix({ fs, dir })
  const out: Array<Record<string, unknown>> = []
  for (const [filepath, head, workdir, stage] of rows as Array<[string, number, number, number]>) {
    let letter = ''
    if (head === 0 && stage === 0 && workdir === 2) letter = '??'
    else if (head === 0 && stage === 2) letter = 'A'
    else if (head === 1 && workdir === 0 && stage === 0) letter = 'D'
    else if (head === 1 && workdir === 2) letter = 'M'
    else if (head === 1 && stage === 2) letter = 'M'
    if (letter !== '') out.push({ file: filepath, s: letter })
  }
  return out
}

export async function gitAdd(p: string, file: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  await git.add({ fs, dir, filepath: file || '.' })
  log('add ' + (file || '.'))
  return { ok: true, file: file || '.' }
}

export async function gitCommit(p: string, message: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  const sha = await git.commit({
    fs, dir,
    message: String(message || 'update'),
    author: { name: 'polaristerm', email: 'terminal@local' }
  })
  log('commit ' + String(sha).slice(0, 7))
  return { ok: true, sha: String(sha).slice(0, 7) }
}

export async function gitLog(p: string, n = 20): Promise<Array<Record<string, unknown>>> {
  const dir = safeRepo(p)
  if (!(await isRepo(dir))) throw new Error('not a git repo: ' + p)
  const out: Array<Record<string, unknown>> = []
  try {
    /* git.log resolves to an ARRAY (awaitable), not a sync generator */
    const commits = await git.log({ fs, dir, depth: n })
    for (const c of commits) {
      out.push({
        sha: String(c.oid).slice(0, 7),
        message: String(c.commit.message).split('\n')[0],
        when: (() => {
          const d = new Date(c.commit.committer.timestamp * 1000)
          const p = (n: number) => String(n).padStart(2, '0')
          return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
        })()
      })
    }
  } catch (err) {
    log('log-failed ' + String((err as Error).message || err))
  }
  return out
}

/* ---------------- C5 Git depth: branches / checkout / diff ---------------- */

export async function gitBranches(p: string): Promise<{ current: string; list: string[] }> {
  const dir = safeRepo(p)
  /* listBranches returns the branch names; the current branch is read separately
     (it is undefined when HEAD is detached) */
  const [list, current] = await Promise.all([git.listBranches({ fs, dir }), git.currentBranch({ fs, dir })])
  return { current: current || '', list }
}

export async function gitCheckout(p: string, branch: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  await git.checkout({ fs, dir, ref: String(branch || 'master') })
  log('checkout ' + branch)
  return { ok: true, branch }
}

/* workdir vs HEAD for one file: read both sides and run a simple LCS line
   diff -> unified-ish output. Files capped at 1MB (this is a panel glance,
   not a merge tool). */
export async function gitDiffFile(p: string, file: string): Promise<Record<string, unknown>> {
  const dir = safeRepo(p)
  const target = resolve(dir, String(file || '').replace(/^[/\\]+/, ''))
  if (!target.startsWith(resolve(dir) + sep)) throw new Error('file out of repo: ' + file)
  const workdir = nodeFs.existsSync(target) ? nodeFs.readFileSync(target, 'utf8') : ''
  let head = ''
  let existsInHead = false
  try {
    const blob = await git.readBlob({ fs, dir, oid: 'HEAD', filepath: String(file) })
    head = Buffer.from(blob.blob).toString('utf8')
    existsInHead = true
  } catch {
    /* new file - HEAD side empty */
  }
  const a = head.split('\n')
  const b = workdir.split('\n')
  /* classic LCS table (capped: huge files degrade to a note) */
  if (a.length * b.length > 4_000_000) {
    return { ok: true, truncated: true, added: null, removed: null, text: '（文件过大，diff 已截断）' }
  }
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const lines: string[] = []
  let i = 0, j = 0, added = 0, removed = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { lines.push('  ' + a[i]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { lines.push('- ' + a[i]); i++; removed++ }
    else { lines.push('+ ' + b[j]); j++; added++ }
  }
  while (i < a.length) { lines.push('- ' + a[i]); i++; removed++ }
  while (j < b.length) { lines.push('+ ' + b[j]); j++; added++ }
  return { ok: true, existsInHead, added, removed, text: lines.slice(0, 400).join('\n') }
}
