// Git 面板的分支列表：当前的分支与全部分支名。仓库建在数据目录下的 repos 里，提交都经由面板自己用的函数
import fs from 'node:fs'
import path from 'node:path'
import git from 'isomorphic-git'

export async function check({ 'git-bridge': gitb }, args) {
  const repo = 'branches'
  const dir = path.join(args[0], 'repos', repo)
  const commit = async (file, content) => {
    await gitb.gitWriteFile(repo, file, content)
    await gitb.gitAdd(repo, file)
    await gitb.gitCommit(repo, 'add ' + file)
  }

  await gitb.gitInit(repo)
  await commit('a.txt', 'one')
  const onDefault = await gitb.gitBranches(repo)

  /* 再建一个分支并在它上面提交：当前的分支随之变化 */
  await git.branch({ fs, dir, ref: 'feature' })
  await gitb.gitCheckout(repo, 'feature')
  await commit('b.txt', 'two')
  const onFeature = await gitb.gitBranches(repo)

  await gitb.gitCheckout(repo, onDefault.current)
  const backOnDefault = await gitb.gitBranches(repo)
  return { onDefault, onFeature, backOnDefault }
}
