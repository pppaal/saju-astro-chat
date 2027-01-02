// First job after a release: which commit is this run about, and has the host finished building it?
import { github } from './github.mjs'
import { isRepair, mode, otherDoor } from './decide.mjs'
import { MINUTE, hand, isCommit, start, tell, wait } from './words.mjs'

/**
 * Asks every 15 seconds, for 15 minutes at most. A build that failed is "missing" at once. When the host
 * is building the same commit once more, the new build is the one this run is about.
 */
export async function waitForRelease(
  commit,
  { gh, sleep = wait, now = Date.now, every = 15_000, atMost = 15 * MINUTE }
) {
  const end = now() + atMost
  for (;;) {
    const release = await gh.release(commit).catch(() => null)
    const late = now() >= end
    if (release?.state === 'ready' && (!release.newer || late)) {
      return { word: 'arrived', at: release.at }
    }
    if (release?.state === 'failed' || late) return { word: 'missing', at: null }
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

/** Did it come through neither door? Answers that are missing make no alarm. */
async function throughOtherDoor(commit, { gh, old, tree }) {
  const number = (await gh.pull(commit))?.number
  if (!number) return otherDoor({ pull: null, old })
  const pull = await gh.read(`/pulls/${number}`)
  const sameFiles = isRepair(pull) && (await gh.commit(pull.head.sha)).commit.tree.sha === tree
  return otherDoor({ pull, old, sameFiles })
}

start(import.meta.url, async () => {
  const gh = github()
  tell(mode(process.env.RELEASE_GUARD), 'mode')
  const commit = process.env.COMMIT?.trim()
  const place = isCommit(commit) ? await gh.relation('main', commit) : 'nowhere'
  // No answer is no reason to leave a version alone: only main has a live version at the host.
  if (place !== 'behind' && place !== 'identical' && place !== null) {
    tell('not-on-main')
    return 1
  }
  hand('commit', commit)

  // Three side questions. Whatever they say, or when nobody answers, the version is looked at.
  const facts = await gh.commit(commit).catch(() => null)
  // The list of files of one commit ends at 300. A longer one counts as "the database changed", and so
  // does one that nobody could read.
  const files = facts?.files ?? []
  const database =
    !facts || files.length >= 300 || files.some((file) => /^prisma\//.test(file.filename ?? ''))
  hand('database', database ? 'yes' : 'no')
  const old = await isOldState(commit, { gh }).catch(() => null)
  hand('old', old ? 'yes' : 'no')
  const door =
    facts && old !== null
      ? await throughOtherDoor(commit, { gh, old, tree: facts.commit.tree.sha }).catch(() => false)
      : false
  if (door) tell('other-door', 'door')

  const { word, at } = await waitForRelease(commit, { gh })
  hand('at', at ?? '')
  tell(word)
  return 0
})
