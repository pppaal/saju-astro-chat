// @vitest-environment node
//
// What the look reads from a page. The pages are today's real ones, shortened to what the look reads; the
// dead ones are the same pages with the fault of 1 January 2027.
import { describe, expect, it } from 'vitest'
import { oneRound } from '../../scripts/release-watch/decide.mjs'
import {
  lookOnce,
  lookPlain,
  lookTimes,
  watchLive,
  watchOwn,
} from '../../scripts/release-watch/look.mjs'
import { readEngine, readPage, scriptsMayRun, verdict } from '../../scripts/release-watch/page.mjs'
import { PAGES, clock, pageOf, sha, withoutPermission } from './world'

const NOW = sha('a')
const OLD = sha('b')
type Page = { status: number; headers: Record<string, string>; html: string }
const guard: Page = {
  status: 429,
  headers: { 'x-vercel-mitigated': 'challenge' },
  html: '<html></html>',
}

describe('one page', () => {
  it.each(Object.keys(PAGES))(
    'today %s is fine, and broken with the fault of 1 January',
    (path) => {
      expect(readPage(pageOf(path, NOW), NOW)).toBe('ok')
      expect(readPage(withoutPermission(pageOf(path, NOW)), NOW)).toBe('broken')
    }
  )

  const page = pageOf('/', NOW)
  it.each<[string, Page | null, string]>([
    ['no answer', null, 'cannot'],
    ['guard', guard, 'cannot'],
    ['403', { ...page, status: 403 }, 'cannot'],
    ['429', { ...page, status: 429 }, 'cannot'],
    ['sign-in wall', { ...page, status: 401 }, 'cannot'],
    [
      'guard with a good number',
      { ...page, headers: { ...page.headers, 'x-vercel-mitigated': 'challenge' } },
      'cannot',
    ],
    [
      'the host is late',
      { ...page, status: 504, headers: { 'x-vercel-error': 'FUNCTION_INVOCATION_TIMEOUT' } },
      'cannot',
    ],
    [
      'the host does not find the version',
      { ...page, status: 404, headers: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' } },
      'cannot',
    ],
    [
      'our own code crashed',
      { ...page, status: 500, headers: { 'x-vercel-error': 'MIDDLEWARE_INVOCATION_FAILED' } },
      'broken',
    ],
    [
      'sent to another house',
      { status: 307, headers: { location: 'https://vercel.com/sso' }, html: '' },
      'cannot',
    ],
    [
      'sent away on our own site',
      { status: 307, headers: { location: '/en' }, html: '' },
      'broken',
    ],
    ['500', { ...page, status: 500 }, 'broken'],
    ['404', { ...page, status: 404 }, 'broken'],
    ['the old version', pageOf('/', OLD), 'other'],
    ['the old version, dead', withoutPermission(pageOf('/', OLD)), 'other'],
    ['no version at all', { ...page, html: '<html></html>' }, 'cannot'],
    ['cut off in the middle', { ...page, html: page.html.replace('</html>', '') }, 'broken'],
    [
      'one script of many without permission',
      { ...page, html: page.html.replace('</body>', '<script>go()</script></body>') },
      'broken',
    ],
  ])('%s', (_name, answer, word) => {
    expect(readPage(answer, NOW)).toBe(word)
  })

  it('reads the rules of the page, not our wishes', () => {
    expect(scriptsMayRun('<script>a()</script>', null)).toBe(true)
    expect(scriptsMayRun('<script>a()</script>', "default-src 'self'")).toBe(true)
    expect(scriptsMayRun('<script>a()</script>', "script-src 'self'")).toBe(false)
    expect(scriptsMayRun('<script nonce="x">a()</script>', "script-src 'nonce-x'")).toBe(true)
    expect(scriptsMayRun('<script nonce="y">a()</script>', "script-src 'nonce-x'")).toBe(false)
  })
})

describe('the calculation', () => {
  it.each<[Page | null, string]>([
    [{ status: 200, headers: {}, html: '{}' }, 'ok'],
    [{ status: 503, headers: {}, html: '{}' }, 'dead'],
    [{ status: 503, headers: { 'x-vercel-error': 'BODY_NOT_A_STRING' }, html: '' }, 'cannot'],
    [guard, 'cannot'],
    [null, 'cannot'],
  ])('%#', (answer, word) => expect(readEngine(answer)).toBe(word))
})

describe('many pages, one word', () => {
  const of = (broken: number, cannot = 0) =>
    Object.fromEntries(
      Array.from({ length: 8 }, (_, n) => [
        n,
        n < broken ? 'broken' : n < broken + cannot ? 'cannot' : 'ok',
      ])
    )
  it('three of eight are dead, one or two are neither dead nor healthy', () => {
    expect(verdict(of(0), 3)).toBe('healthy')
    expect(verdict(of(1), 3)).toBe('could-not-look')
    expect(verdict(of(2), 3)).toBe('could-not-look')
    expect(verdict(of(3), 3)).toBe('dead')
    expect(verdict(of(3, 5), 3)).toBe('dead')
    expect(verdict(of(0, 1), 3)).toBe('could-not-look')
    expect(verdict({ ...of(3), 9: 'other' }, 3)).toBe('other-version')
  })
  it('both witnesses, or the calculation, are needed for "dead"', () => {
    const plain = (word: string, engine = 'ok') => ({ word, engine })
    expect(oneRound(plain('dead'), { word: 'dead' })).toBe('dead')
    expect(oneRound(plain('dead'), { word: 'healthy' })).toBe('dead-one')
    expect(oneRound(plain('could-not-look'), { word: 'dead' })).toBe('dead-one')
    expect(oneRound(plain('healthy', 'dead'), { word: 'healthy' })).toBe('dead')
    expect(oneRound(plain('healthy'), { word: 'could-not-look' })).toBe('could-not-look')
    expect(oneRound(plain('healthy'), { word: 'healthy' })).toBe('healthy')
  })
})

describe('a whole look', () => {
  const site =
    (send: (path: string, asked: number) => Page | null) =>
    (calls: { url: string; headers: any }[] = []) =>
      (async (url: URL, init: any) => {
        calls.push({ url: url.href, headers: init.headers })
        const page = send(url.pathname, calls.length)
        if (!page) throw new TypeError('fetch failed')
        return new Response(page.html, { status: page.status, headers: page.headers })
      }) as unknown as typeof fetch
  const healthy = (path: string) =>
    path === '/api/health/engine' ? { status: 200, headers: {}, html: '{}' } : pageOf(path, NOW)
  const walk = (word: string) => async () => ({ '/': word, '/calendar': word, '/tarot': word })
  const look = (send: Parameters<typeof site>[0], browser = 'ok') =>
    lookOnce('https://site.test', {
      commit: NOW,
      fetcher: site(send)(),
      chrome: async () => null,
      walk: walk(browser),
    } as any)

  it('today is healthy, 1 January is dead, guard is "could not look"', async () => {
    expect((await look(healthy)).word).toBe('healthy')
    const dead = (path: string) =>
      path.startsWith('/api/') ? healthy(path) : withoutPermission(pageOf(path, NOW))
    expect((await look(dead, 'broken')).word).toBe('dead')
    expect((await look(() => guard, 'cannot')).word).toBe('could-not-look')
    expect((await look(() => null, 'cannot')).word).toBe('could-not-look')
  })

  it('a version that changes while we look never gets a word', async () => {
    // The ninth page request is the last one of look A, and the new version is there by then.
    const changes = (path: string, asked: number) =>
      path.startsWith('/api/') ? healthy(path) : pageOf(path, asked >= 10 ? OLD : NOW)
    const end = await look(changes)
    expect(end).toMatchObject({ word: 'other-version', other: OLD })
  })

  it('the pass for our own address is only a header, and only when there is one', async () => {
    const calls: { url: string; headers: any }[] = []
    await lookPlain('https://v1.vercel.app', {
      commit: NOW,
      pass: 'the-pass',
      fetcher: site(healthy)(calls),
    } as any)
    expect(calls.every((call) => call.headers['x-vercel-protection-bypass'] === 'the-pass')).toBe(
      true
    )
    expect(calls.some((call) => call.url.includes('the-pass'))).toBe(false)
  })
})

describe('how often it looks', () => {
  const run = async (
    watch: (how: any) => Promise<string>,
    words: string[],
    more: Record<string, unknown> = {}
  ) => {
    const time = clock()
    const start = time.now()
    let rounds = 0
    const word = await watch({
      round: async () => {
        const next = words[Math.min(rounds, words.length - 1)]
        rounds += 1
        await time.sleep(20_000)
        return { word: next, other: OLD }
      },
      now: time.now,
      sleep: time.sleep,
      ...more,
    })
    return { word, rounds, minutes: Math.round((time.now() - start) / 60_000) }
  }

  it('live: twice the same, two minutes apart', async () => {
    expect(await run(watchLive, ['healthy'])).toEqual({ word: 'healthy', rounds: 2, minutes: 3 })
    expect(await run(watchLive, ['dead'])).toEqual({ word: 'dead', rounds: 2, minutes: 3 })
    expect((await run(watchLive, ['dead', 'healthy', 'healthy'])).word).toBe('healthy')
    expect((await run(watchLive, ['dead', 'dead-one'])).word).toBe('dead-one')
    expect((await run(watchLive, ['dead-one'])).word).toBe('dead-one')
  })

  it('live: half an hour without a look, then it says so', async () => {
    const end = await run(watchLive, ['could-not-look'])
    expect(end.word).toBe('could-not-look')
    expect(end.minutes).toBeGreaterThanOrEqual(30)
    expect(end.minutes).toBeLessThan(36)
    expect((await run(watchLive, ['dead', 'could-not-look'])).word).toBe('could-not-look')
  })

  it('live: an older version means wait, a newer one means stop', async () => {
    expect((await run(watchLive, ['other-version', 'other-version', 'healthy'])).word).toBe(
      'healthy'
    )
    // An older one to the end: the new version waits, and somebody has to let it go.
    expect((await run(watchLive, ['other-version'])).word).toBe('waiting')
    expect((await run(watchLive, ['could-not-look', 'other-version'])).word).toBe('waiting')
    const newer = await run(watchLive, ['other-version'], { isNewer: async () => true })
    expect(newer).toMatchObject({ word: 'overtaken', rounds: 1 })
  })

  it('own address: one dead look is enough to wait ten minutes and look again', async () => {
    expect((await run(watchOwn, ['healthy'])).word).toBe('healthy')
    const held = await run(watchOwn, ['dead'])
    expect(held).toEqual({ word: 'dead', rounds: 2, minutes: 11 })
    expect((await run(watchOwn, ['dead-one', 'dead'])).word).toBe('dead')
    expect((await run(watchOwn, ['healthy', 'dead', 'dead'])).word).toBe('dead')
    expect((await run(watchOwn, ['dead', 'healthy'])).word).toBe('false-alarm')
  })

  it('own address: cannot see it for half an hour, and it goes on', async () => {
    const blind = await run(watchOwn, ['could-not-look'])
    expect(blind.word).toBe('could-not-look')
    expect(blind.minutes).toBeLessThan(36)
    // Seen dead and never again since: that is the last thing we know.
    expect((await run(watchOwn, ['dead', 'could-not-look'])).word).toBe('dead')
  })

  it('after going back: one dead look is enough', async () => {
    const times = { times: 2, between: 600_000 }
    expect((await run(lookTimes, ['healthy'], times)).word).toBe('healthy')
    expect((await run(lookTimes, ['healthy', 'dead'], times)).word).toBe('dead')
    expect(await run(lookTimes, ['dead'], times)).toMatchObject({ word: 'dead', rounds: 1 })
    expect((await run(lookTimes, ['could-not-look', 'healthy'], times)).word).toBe('could-not-look')
  })
})
