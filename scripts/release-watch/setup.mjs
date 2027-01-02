// The set-up run, always started by hand. It changes the only two settings of the host this folder ever
// touches, and its reverse sets both back:
//
//   node scripts/release-watch/setup.mjs way-in   one pass, so that a job can look at our own addresses
//   node scripts/release-watch/setup.mjs on       the pass, and new versions wait for the look
//   node scripts/release-watch/setup.mjs off      new versions go live by themselves again, the pass is gone
//
// And the practice, which changes no setting:
//
//   node scripts/release-watch/setup.mjs practice   one version back and forward again, both of them healthy
import { healthyBefore } from './closed.mjs'
import { mode } from './decide.mjs'
import { github } from './github.mjs'
import { NOTE, hostFromEnv, versionOf } from './vercel.mjs'
import { isCommit, start, tell } from './words.mjs'

/** One word. It reads first and asks only for what is missing, so running it twice changes nothing. */
export async function setUp({ host, task, guard }) {
  // With the hold on and nobody there who lets versions go, every new version would wait for ever.
  if (task === 'on' && guard !== 'on') return 'would-set-up'
  const live = await host.live()
  if (live.word !== 'accepted') return live.word
  const before = await host.project(live.project)
  if (before.word !== 'accepted') return before.word
  const at = encodeURIComponent(live.project)
  const hold = (on) =>
    host.call('PATCH', `/v9/projects/${at}`, { autoAssignCustomDomains: !on }).then((a) => a.word)
  const pass = (body) =>
    host.call('PATCH', `/v1/projects/${at}/protection-bypass`, body).then((a) => a.word)

  if (task === 'off') {
    // First the way for new versions, then the pass: whatever fails, nothing stays waiting.
    const word = before.holds ? await hold(false) : 'accepted'
    if (word !== 'accepted') return word
    if (before.pass) {
      const gone = await pass({ revoke: { secret: before.pass, regenerate: false } })
      if (gone !== 'accepted') return gone
    }
    const after = await host.project(live.project)
    return after.word === 'accepted' && !after.holds && !after.pass ? 'hold-off' : 'unclear'
  }

  if (!before.pass) {
    const word = await pass({ generate: { note: NOTE } })
    if (word !== 'accepted') return word
  }
  if (task === 'on' && !before.holds) {
    const word = await hold(true)
    if (word !== 'accepted') return word
  }
  const after = await host.project(live.project)
  if (after.word !== 'accepted' || !after.pass) return 'unclear'
  if (task === 'on') return after.holds ? 'hold-on' : 'unclear'
  return after.holds ? 'hold-on' : 'hold-off'
}

/**
 * Going back and forward with two healthy versions, so that the first time is not on the day it is needed.
 * One word for each step, and "done" only when the newer version is live at the end.
 */
export async function practise({ host, gh, commit, older, guard }) {
  if (guard === 'look') return ['would-set-up']
  if (!older) return ['closed-place']
  const [newer, before, live] = [
    await versionOf(host, gh, commit),
    await versionOf(host, gh, older),
    await host.live(),
  ]
  const wrong = [newer, before, live].find((one) => one.word !== 'accepted')
  if (wrong) return [wrong.word]
  const words = []
  if (live.id === newer.id) {
    const word = await host.makeLive(before, { second: true })
    words.push(word === 'promoted' ? 'went-back' : word)
    if ((await host.live()).id === newer.id) return words
  } else if (live.id !== before.id) return ['overtaken']
  words.push(await host.makeLive(newer, { second: true }))
  return words.at(-1) === 'promoted' ? [...words, 'done'] : words
}

start(import.meta.url, async ([task]) => {
  if (!['way-in', 'on', 'off', 'practice'].includes(task)) throw new Error('which task?')
  const gh = github()
  const host = await hostFromEnv(gh, 'main')
  if (!host) {
    tell('no-key')
    return 1
  }
  const guard = mode(process.env.RELEASE_GUARD)
  if (task === 'practice') {
    const { COMMIT: commit } = process.env
    if (!isCommit(commit)) throw new Error('no commit')
    const older = await healthyBefore(gh, commit)
    const words = await practise({ host, gh, commit, older, guard })
    for (const word of words) tell(word)
    return words.at(-1) === 'done' ? 0 : 1
  }
  const word = await setUp({ host, task, guard })
  tell(word)
  return word === 'hold-on' || word === 'hold-off' ? 0 : 1
})
