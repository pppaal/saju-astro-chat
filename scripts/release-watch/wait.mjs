// First job after a release: which commit is this run about, and has the host finished building it?
import { github } from './github.mjs'
import { mode, otherDoor } from './decide.mjs'
import { MINUTE, hand, isCommit, start, tell, wait } from './words.mjs'

/** Asks every 15 seconds, for 15 minutes at most. A build that failed is "missing" at once. */
export async function waitForRelease(
  commit,
  { gh, sleep = wait, now = Date.now, every = 15_000, atMost = 15 * MINUTE }
) {
  const end = now() + atMost
  for (;;) {
    const release = await gh.release(commit).catch(() => null)
    if (release?.state === 'ready') return { word: 'arrived', at: release.at }
    if (release?.state === 'failed' || now() >= end) return { word: 'missing', at: null }
    await sleep(every)
  }
}

/** Does this commit hold exactly the files of an earlier one on main? Then it is an old state put back. */
export async function isOldState(commit, { gh }) {
  const line = await gh.read(`/commits?sha=${commit}&per_page=40`)
  const tree = line[0]?.commit?.tree?.sha
  return (
    line[0]?.author?.login === 'github-actions[bot]' &&
    line.slice(1).some((one) => one.commit?.tree?.sha === tree)
  )
}

start(import.meta.url, async () => {
  const gh = github()
  tell(mode(process.env.RELEASE_GUARD), 'mode')
  const asked = process.env.COMMIT?.trim()
  const commit = asked || (await gh.mainHead())
  const place = isCommit(commit) ? await gh.relation('main', commit) : null
  if (place !== 'behind' && place !== 'identical') {
    tell('not-on-main')
    return 1
  }
  hand('commit', commit)

  const old = await isOldState(commit, { gh })
  hand('old', old ? 'yes' : 'no')
  const facts = await gh.commit(commit)
  const pull = await gh.pull(commit)
  if (otherDoor({ pull: pull && (await gh.read(`/pulls/${pull.number}`)), old })) {
    tell('other-door', 'door')
  }
  // The list of files of one commit ends at 300. A longer one counts as "the database changed".
  const files = facts.files ?? []
  const database =
    files.length >= 300 || files.some((file) => /^prisma\//.test(file.filename ?? ''))
  hand('database', database ? 'yes' : 'no')

  const { word, at } = await waitForRelease(commit, { gh })
  hand('at', at ?? '')
  tell(word)
  return 0
})
