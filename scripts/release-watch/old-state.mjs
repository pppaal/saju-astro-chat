// Puts the files visitors have now back on main, after a version was held or taken back. It is a new commit
// on top: nothing is lost, the held work stays in the history. Then the next release starts clean.
import { execFileSync } from 'node:child_process'
import { mayPutOldStateBack } from './decide.mjs'
import { github } from './github.mjs'
import { hand, isCommit, start, tell } from './words.mjs'

const ROBOT = {
  name: 'github-actions[bot]',
  email: '41898282+github-actions[bot]@users.noreply.github.com',
}
const MESSAGE = `revert: main gets the files back that visitors have now

The last version did not pass the look after the release. Its work stays in the
history and can be released again after a repair.
`

/** Returns the word, and the new commit when there is one. `push` false = only say what it would do. */
export function putOldStateBack({ folder, live, held, push = true }) {
  const git = (...args) =>
    execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: ROBOT.name,
        GIT_AUTHOR_EMAIL: ROBOT.email,
        GIT_COMMITTER_NAME: ROBOT.name,
        GIT_COMMITTER_EMAIL: ROBOT.email,
      },
    }).trim()
  const ok = (...args) => {
    try {
      git(...args)
      return true
    } catch {
      return false
    }
  }
  git('fetch', '--quiet', 'origin', '+refs/heads/main:refs/remotes/origin/main')
  const mainHead = git('rev-parse', 'refs/remotes/origin/main')
  const liveIsOlder = ok('merge-base', '--is-ancestor', live, mainHead)
  const tree = (commit) => git('rev-parse', `${commit}^{tree}`)
  const word = mayPutOldStateBack({
    held,
    mainHead,
    liveIsOlder,
    // Just below the held version lie exactly the files visitors have: the live version itself, or an old
    // state that was put back before.
    onlyThis: liveIsOlder && live !== held && tree(`${held}^`) === tree(live),
    changed: liveIsOlder
      ? git('diff', '--name-only', '--no-renames', '-z', live, mainHead).split('\0').filter(Boolean)
      : [],
  })
  if (word !== 'old-state-back') return { word, commit: null }
  if (!push) return { word: 'would-put-old-state-back', commit: null }
  const commit = git('commit-tree', tree(live), '-p', mainHead, '-m', MESSAGE)
  // Without force: when main moved in this second, GitHub refuses and nothing happened.
  if (!ok('push', '--quiet', 'origin', `${commit}:refs/heads/main`)) {
    return { word: 'push-refused', commit: null }
  }
  return { word, commit }
}

start(import.meta.url, async () => {
  const { LIVE: live, COMMIT: held, RELEASE_GUARD: guard } = process.env
  if (!isCommit(live) || !isCommit(held)) throw new Error('no commit')
  const { word, commit } = putOldStateBack({
    folder: process.cwd(),
    live,
    held,
    push: guard === 'on',
  })
  tell(word)
  if (!commit) return 0
  hand('commit', commit)
  // A push by a job starts no workflow. So the look at this release is started by hand.
  return (await github().dispatch(commit)) ? 0 : 1
})
