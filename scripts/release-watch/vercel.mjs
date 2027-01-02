// The only file that speaks to the host with a key. It knows three changes (promote, rollback, and the two
// settings used by setup.mjs) and every answer ends in one fixed word. A change is asked for exactly once;
// when the answer is unclear, the next thing it does is read what is live, never ask again.
//
//   node scripts/release-watch/vercel.mjs way-in    reads the pass for our own addresses into a file
//   node scripts/release-watch/vercel.mjs switch    lets COMMIT go live, unless OWN says it is dead
//   node scripts/release-watch/vercel.mjs back      lets OLDER go live instead of COMMIT
//   node scripts/release-watch/vercel.mjs forward   lets COMMIT go live again after that
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { mode, olderMayCome, switchPlan, whatToLookAt } from './decide.mjs'
import { github } from './github.mjs'
import { MINUTE, hand, isCommit, start, tell, wait } from './words.mjs'

const DOMAIN = 'destinypal.com'
/** The name our own pass carries at the host, so that the way back removes this one and no other. */
export const NOTE = 'release-watch'

const ANSWERS = {
  400: 'bad-request',
  401: 'key-refused',
  402: 'plan-refused',
  403: 'not-allowed',
  404: 'not-found',
  409: 'busy',
  410: 'gone',
  422: 'not-possible',
  429: 'too-many',
}
export function answerWord(status) {
  if (status >= 200 && status < 300) return 'accepted'
  if (ANSWERS[status]) return ANSWERS[status]
  if (status >= 500) return 'host-down'
  return status === 0 ? 'no-answer' : 'bad-request'
}
/** The host said no and nothing happened. Every other failure leaves open whether it did something. */
const CLEAR_NO = new Set([
  'bad-request',
  'plan-refused',
  'not-allowed',
  'not-found',
  'gone',
  'not-possible',
])

export function vercel({ key, team, fetcher = fetch, sleep = wait }) {
  async function call(method, route, body) {
    // Reading is repeated once, changing never.
    for (let left = method === 'GET' ? 2 : 1; ; ) {
      left -= 1
      let status = 0
      let json = null
      try {
        const url = new URL(route, 'https://api.vercel.com')
        if (team) url.searchParams.set('slug', team)
        const answer = await fetcher(url, {
          method,
          headers: {
            authorization: `Bearer ${key}`,
            ...(body ? { 'content-type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(30_000),
        })
        status = answer.status
        json = await answer.json().catch(() => null)
      } catch {
        // no answer
      }
      const word = answerWord(status)
      const again = word === 'no-answer' || word === 'host-down' || word === 'too-many'
      if (left === 0 || !again) return { word, json }
      await sleep(5000)
    }
  }

  /** One finished version, by its own address or by the address it is live at. */
  async function version(name) {
    const { word, json } = await call('GET', `/v13/deployments/${encodeURIComponent(name)}`)
    if (word !== 'accepted') return { word }
    const found = {
      id: json?.id,
      project: json?.projectId,
      commit: json?.meta?.githubCommitSha,
      ready: json?.readyState === 'READY' && json?.target === 'production',
    }
    return found.id && found.project && isCommit(found.commit)
      ? { word, ...found }
      : { word: 'unclear' }
  }
  const live = () => version(DOMAIN)

  async function project(id) {
    const { word, json } = await call('GET', `/v9/projects/${encodeURIComponent(id)}`)
    if (word !== 'accepted') return { word }
    const passes = Object.entries(json?.protectionBypass ?? {})
    return {
      word,
      id: json.id,
      holds: json.autoAssignCustomDomains === false,
      pass: passes.find(([, about]) => about?.note === NOTE)?.[0] ?? null,
    }
  }

  /** Waits until this version is the live one. Only reads. */
  async function becomesLive(id, atMost) {
    for (let waited = 0; ; waited += 5000) {
      const now = await live()
      if (now.id === id) return true
      if (waited >= atMost) return false
      await sleep(5000)
    }
  }

  const change = (kind, { project: at, id }) =>
    call(
      'POST',
      `/${kind === 'promote' ? 'v10' : 'v1'}/projects/${encodeURIComponent(at)}/${kind}/${encodeURIComponent(id)}`
    )

  /**
   * Makes one version live: one request, and only after a clear no one request of the second kind.
   * `taken` is called as soon as the host accepted, before anything else can go wrong.
   */
  async function makeLive(target, { second = false, taken = async () => undefined } = {}) {
    let { word } = await change('promote', target)
    if (second && CLEAR_NO.has(word)) word = (await change('rollback', target)).word
    if (CLEAR_NO.has(word) || word === 'key-refused') return word
    if (word === 'accepted') await taken()
    if (await becomesLive(target.id, word === 'accepted' ? 3 * MINUTE : MINUTE)) {
      if (word !== 'accepted') await taken()
      return 'promoted'
    }
    return word === 'accepted' ? 'unclear' : word
  }

  return { call, version, live, project, makeLive }
}

/** The version of this commit at the host: the answer's word, and the version when all of it fits. */
export async function versionOf(host, gh, commit) {
  const { address } = await gh.release(commit)
  if (!address) return { word: 'not-found' }
  const found = await host.version(address)
  if (found.word !== 'accepted') return found
  if (found.commit !== commit) return { word: 'unclear' }
  return found.ready ? found : { word: 'not-possible' }
}

/**
 * The switch. First it reads what is live, so a run that was killed in the middle finds its own work done.
 * `again` = after going back and a healthy second look: then the mark "went back" is no obstacle.
 */
export async function switchTo({ host, gh, commit, own, dry = false, again = false }) {
  const target = await versionOf(host, gh, commit)
  if (target.word !== 'accepted') return { word: target.word }
  const live = await host.live()
  if (live.word !== 'accepted') return { word: live.word }
  if (live.project !== target.project) return { word: 'unclear' }
  if (live.id === target.id) {
    if (!dry) return { word: 'already-live' }
    return { word: own === 'dead' ? 'would-hold' : 'would-promote' }
  }
  const place = await gh.relation(live.commit, commit)
  if (!place) return { word: 'unclear' }
  const mark = again ? null : (await gh.mark(commit))?.word
  const plan = switchPlan({ own, mark, place })
  if (dry) {
    // Without the hold a new version is live by itself. Held back in dry means: nobody lets it go.
    if ((await host.project(target.project)).holds) return { word: 'hold-on' }
    return {
      word: { promote: 'would-promote', held: 'would-hold' }[plan] ?? plan,
      live: live.commit,
    }
  }
  if (plan !== 'promote') return { word: plan, live: live.commit }
  return { word: await host.makeLive(target), live: live.commit }
}

/**
 * Going back. What is live must be the dead version; if it is the older one already, an earlier run did it.
 * The mark is written here, right after the host accepted, so that no later failure can hide it.
 */
export async function goBack({ host, gh, commit, older, dry = false }) {
  const target = await versionOf(host, gh, older)
  if (target.word !== 'accepted') return target.word
  const live = await host.live()
  if (live.word !== 'accepted') return live.word
  if (live.project !== target.project) return 'unclear'
  const taken = () => gh.setMark(commit, 'went-back')
  if (live.id === target.id) {
    if (!dry) await taken()
    return dry ? 'would-go-back' : 'went-back'
  }
  if (live.commit !== commit) return 'overtaken'
  if (dry) return 'would-go-back'
  const word = await host.makeLive(target, { second: true, taken })
  return word === 'promoted' ? 'went-back' : word
}

/** The host client for this job, or null when the place with the key is empty. */
export async function hostFromEnv(gh, commit) {
  const key = process.env.VERCEL_ROLLBACK_KEY
  return key ? vercel({ key, team: await gh.hostTeam(commit) }) : null
}

/** Words after which the job is red: the host was asked and did not do it, or we do not know. */
const GOOD = new Set([
  'accepted', 'promoted', 'already-live', 'held', 'overtaken', 'went-back', 'went-back-before',
  'would-promote', 'would-hold', 'would-go-back',
]) // prettier-ignore

start(import.meta.url, async ([task]) => {
  const guard = mode(process.env.RELEASE_GUARD)
  if (guard === 'look') {
    tell('look')
    return 0
  }
  const dry = guard === 'dry'
  const gh = github()
  const { COMMIT: commit, OLDER: older, OWN: own } = process.env
  if (!isCommit(commit)) throw new Error('no commit')
  const host = await hostFromEnv(gh, commit)
  if (!host) {
    tell('no-key')
    return 0
  }
  let word
  if (task === 'way-in') {
    const live = await host.live()
    const found = live.word === 'accepted' ? await host.project(live.project) : live
    word = found.word
    // No pass yet: the look goes without one. If our own address has a wall, it says "could not look".
    if (found.pass) {
      writeFileSync(path.join(process.env.RUNNER_TEMP, 'way-in'), found.pass, { mode: 0o600 })
    }
  } else if (task === 'switch') {
    const done = await switchTo({ host, gh, commit, own, dry })
    word = done.word
    hand('live', done.live ?? '')
    hand('look', whatToLookAt(word, process.env.DATABASE))
    // Live since now only when this run did it. Else it counts from the day the host finished it.
    if (word === 'promoted') hand('at', Date.now())
  } else if (task === 'back') {
    if (!isCommit(older)) throw new Error('no commit')
    word = olderMayCome(process.env.OLDER_NOW)
      ? await goBack({ host, gh, commit, older, dry })
      : 'ring'
    hand('at', Date.now())
    if (word === 'ring') {
      tell(word)
      return 0
    }
  } else if (task === 'forward') {
    word = (await switchTo({ host, gh, commit, own: 'healthy', dry, again: true })).word
  } else {
    throw new Error('which task?')
  }
  tell(word)
  return GOOD.has(word) ? 0 : 1
})
