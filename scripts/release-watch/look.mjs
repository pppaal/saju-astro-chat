// The look. Look A asks for eight pages like any visitor, look B (walk.mjs) uses four of them in a real
// browser. Every look reads from the page itself which version it saw: another version, or none, never
// counts as healthy or dead.
//
//   node scripts/release-watch/look.mjs live              the live site has COMMIT: healthy, twice?
//   node scripts/release-watch/look.mjs shown             whichever version the live site has: healthy, twice?
//   node scripts/release-watch/look.mjs own               COMMIT at its own address, before visitors get it
//   node scripts/release-watch/look.mjs older             is OLDER healthy at its own address right now?
//   node scripts/release-watch/look.mjs again             COMMIT at its own address, after it was taken back
//   node scripts/release-watch/look.mjs back              the live site has OLDER now: healthy, twice?
//   node scripts/release-watch/look.mjs after             the live site has COMMIT again: one dead look is enough
//   node scripts/release-watch/look.mjs pages <address>   one round on a build of this machine, page by page
import { existsSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { openChrome } from './chrome.mjs'
import { isDead, mode, oneRound } from './decide.mjs'
import { github } from './github.mjs'
import { commitIn, readEngine, readPage, verdict } from './page.mjs'
import { walkAll } from './walk.mjs'
import { MINUTE, isCommit, start, tell, wait } from './words.mjs'

export const SITE = 'https://destinypal.com'
export const PAGES = [
  '/',
  '/calendar',
  '/tarot',
  '/pricing',
  '/2027',
  '/destiny-counselor',
  '/auth/signin',
  '/free',
]
const ENGINE = '/api/health/engine'

/** One plain request. Null when nothing came back in time. Never follows a way to another house. */
async function ask(base, path, { pass, fetcher = fetch }) {
  try {
    const answer = await fetcher(new URL(path, base), {
      headers: {
        accept: path === ENGINE ? 'application/json' : 'text/html',
        'user-agent': 'release-watch/1',
        ...(pass ? { 'x-vercel-protection-bypass': pass } : {}),
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    })
    return {
      status: answer.status,
      headers: Object.fromEntries(answer.headers),
      html: await answer.text(),
    }
  } catch {
    return null
  }
}

/** Look A: the eight pages and the calculation. */
export async function lookPlain(base, { commit, pass, fetcher }) {
  const pages = {}
  const seen = new Set()
  for (const path of PAGES) {
    const answer = await ask(base, path, { pass, fetcher })
    pages[path] = readPage(answer, commit)
    if (pages[path] === 'other') seen.add(commitIn(answer.html))
  }
  const engine = readEngine(await ask(base, ENGINE, { pass, fetcher }))
  // One last look at the version: a newer one may have come while we were reading.
  const after = await ask(base, PAGES[0], { pass, fetcher })
  const last = readPage(after, commit)
  if (last === 'other') {
    pages[PAGES[0]] = last
    seen.add(commitIn(after.html))
  }
  const word = verdict(pages, 3)
  return {
    pages,
    other: [...seen][0] ?? null,
    engine: word === 'other-version' ? 'cannot' : engine,
    word: word === 'healthy' && engine === 'cannot' ? 'could-not-look' : word,
  }
}

/** One round: look A, then look B, then the version again. */
export async function lookOnce(
  base,
  { commit, pass, fetcher, chrome = openChrome, walk = walkAll }
) {
  const plain = await lookPlain(base, { commit, pass, fetcher })
  if (plain.word === 'other-version') return { word: 'other-version', other: plain.other }
  const browser = await chrome()
  const pages = await walk(browser, { base, commit, pass }).finally(() => browser?.close())
  const end = await ask(base, PAGES[0], { pass, fetcher })
  const shown = readPage(end, commit) === 'other' ? commitIn(end.html) : null
  const word = shown ? 'other-version' : oneRound(plain, { word: verdict(pages, 2) })
  return { word, other: shown, pages: { plain: plain.pages, browser: pages, engine: plain.engine } }
}

/**
 * The live site: healthy twice, or dead twice, two minutes apart. Everything else is tried again for half an
 * hour, then the word is "could not look", or "waiting" when an older version was shown to the end. A newer
 * version on the live site ends it at once.
 */
export async function watchLive({
  round,
  isNewer = async () => false,
  sleep = wait,
  now = Date.now,
  between = 2 * MINUTE,
  atMost = 30 * MINUTE,
}) {
  const end = now() + atMost
  let before = null
  for (;;) {
    const { word, other } = await round()
    if (word === 'other-version' && (await isNewer(other))) return 'overtaken'
    const sure = word === 'healthy' || isDead(word)
    if (sure && before === word) return word
    // Dead twice, but once only one of the two witnesses said so: then it is no more than that.
    if (isDead(word) && isDead(before)) return 'dead-one'
    before = sure ? word : null
    if (now() >= end) return word === 'other-version' ? 'waiting' : 'could-not-look'
    await sleep(sure ? between : word === 'other-version' ? MINUTE / 2 : 3 * MINUTE)
  }
}

/**
 * The version's own address, before visitors get it: healthy twice, and it may go live. One dead look is
 * enough to wait ten minutes. Then healthy = false alarm, still dead = it stays away from visitors. Cannot
 * see it for half an hour = it goes live unchecked, like every version did before this existed.
 */
export async function watchOwn({ round, sleep = wait, now = Date.now, atMost = 30 * MINUTE }) {
  let end = now() + atMost
  let healthy = false
  let alarm = false
  for (;;) {
    const { word } = await round()
    if (isDead(word)) {
      if (alarm) return 'dead'
      alarm = true
      healthy = false
      end = Math.max(end, now() + 12 * MINUTE)
      await sleep(10 * MINUTE)
      continue
    }
    if (word === 'healthy') {
      if (alarm) return 'false-alarm'
      if (healthy) return 'healthy'
      healthy = true
    } else {
      healthy = false
    }
    // Seen dead once and never again since: that stays the last thing we know.
    if (now() >= end) return alarm ? 'dead' : 'could-not-look'
    await sleep(word === 'healthy' ? 2 * MINUTE : 3 * MINUTE)
  }
}

/** A version at its own address, a few times in a row. One dead look = dead; all healthy = healthy. */
export async function lookTimes({ round, times, between, sleep = wait }) {
  let word = 'healthy'
  for (let n = 0; n < times; n += 1) {
    if (n > 0) await sleep(between)
    const look = await round()
    if (isDead(look.word)) return 'dead'
    if (look.word !== 'healthy') word = 'could-not-look'
  }
  return word
}

/**
 * Whichever version visitors have. Dead is only "dead-one" here: it is not the new version's fault, and
 * going back would not help.
 */
async function lookAtShown(atMost) {
  const word = await watchLive({ round: () => lookOnce(SITE, { commit: null }), atMost })
  return word === 'dead' ? 'dead-one' : word
}

/** Looks at a version's own address, with the pass an earlier step laid into a file, if there is one. */
async function ownAddress(gh, commit, then) {
  const { address } = await gh.release(commit)
  if (!address) return 'could-not-look'
  const file = path.join(process.env.RUNNER_TEMP, 'way-in')
  const pass = existsSync(file) ? readFileSync(file, 'utf8') : null
  rmSync(file, { force: true })
  return then(() => lookOnce(`https://${address}`, { commit, pass }))
}

start(import.meta.url, async ([which, address]) => {
  if (which === 'pages') {
    // Our own build on this machine: here a person wants to know which page, and nothing secret is seen.
    const { pages } = await lookOnce(address, { commit: null })
    const list = [
      ...Object.entries(pages.plain).map(([path, word]) => ['page', path, word]),
      ...Object.entries(pages.browser).map(([path, word]) => ['button', path, word]),
    ]
    for (const [kind, path, word] of list) process.stdout.write(`${kind} ${path} ${word}\n`)
    return list.every(([, , word]) => word === 'ok') ? 0 : 1
  }

  const gh = github()
  const { COMMIT: commit, OLDER: older } = process.env
  if (!isCommit(commit)) throw new Error('no commit')

  if (which === 'shown') {
    tell(await lookAtShown())
    return 0
  }
  if (which === 'live') {
    const word = await watchLive({
      round: () => lookOnce(SITE, { commit }),
      isNewer: async (other) => (await gh.relation(commit, other)) === 'ahead',
    })
    // The new version waits. Then at least: is the older one well?
    const shown = word === 'waiting' ? await lookAtShown(10 * MINUTE) : null
    tell(isDead(shown) ? shown : word)
    return 0
  }
  if (which === 'back') {
    if (!isCommit(older)) throw new Error('no commit')
    // Nobody could see the older one before the change: then one minute decides, not half an hour.
    const unseen = process.env.OLDER_NOW !== 'healthy'
    const word = await watchLive({
      round: () => lookOnce(SITE, { commit: older }),
      between: unseen ? MINUTE / 2 : 2 * MINUTE,
      atMost: unseen ? MINUTE : 10 * MINUTE,
    })
    tell(word === 'waiting' ? 'could-not-look' : word)
    return 0
  }

  if (which === 'after') {
    const round = () => lookOnce(SITE, { commit })
    tell(await lookTimes({ round, times: 2, between: MINUTE }))
    return 0
  }

  if (which === 'own') {
    // In dry the version is live already, and the look at the live site waits for this one. So be short.
    const atMost = (mode(process.env.RELEASE_GUARD) === 'dry' ? 6 : 30) * MINUTE
    tell(await ownAddress(gh, commit, (round) => watchOwn({ round, atMost })))
  } else if (which === 'older') {
    if (!isCommit(older)) throw new Error('no commit')
    tell(await ownAddress(gh, older, (round) => lookTimes({ round, times: 1, between: 0 })))
  } else if (which === 'again') {
    const times = { times: 2, between: 10 * MINUTE }
    tell(await ownAddress(gh, commit, (round) => lookTimes({ round, ...times })))
  } else {
    throw new Error('which look?')
  }
  return 0
})
