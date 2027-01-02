// The set-up run, always started by hand. It changes the only two settings of the host this folder ever
// touches, and its reverse sets both back:
//
//   node scripts/release-watch/setup.mjs way-in   one pass, so that a job can look at our own addresses
//   node scripts/release-watch/setup.mjs on       the pass, and new versions wait for the look
//   node scripts/release-watch/setup.mjs off      new versions go live by themselves again, the pass is gone
import { mode } from './decide.mjs'
import { github } from './github.mjs'
import { NOTE, hostFromEnv } from './vercel.mjs'
import { start, tell } from './words.mjs'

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

start(import.meta.url, async ([task]) => {
  if (!['way-in', 'on', 'off'].includes(task)) throw new Error('which task?')
  const gh = github()
  const host = await hostFromEnv(gh, await gh.mainHead())
  if (!host) {
    tell('no-key')
    return 1
  }
  const word = await setUp({ host, task, guard: mode(process.env.RELEASE_GUARD) })
  tell(word)
  return word === 'hold-on' || word === 'hold-off' ? 0 : 1
})
