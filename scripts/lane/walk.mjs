#!/usr/bin/env node
/**
 * Walks through our pages like a visitor who is not signed in and names what is broken: a button that
 * does not react, text that is cut off or covered, something outside the screen, a broken link of
 * ours, a script error.
 *
 *   node scripts/lane/walk.mjs --live                       the live site
 *   node scripts/lane/walk.mjs http://localhost:3000        a server on this computer
 *     --only=/calendar,/tarot   only these pages      --shots=folder   pictures of every page
 *     --out=file.json           everything it saw     --once           one walk instead of two
 *
 * It only reads: every request that is not plain reading is stopped, so it never signs in, asks or
 * pays, and visitors are not counted. Exit code 0: nothing broken, 1: something is, 2: could not look.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { WAY } from './check.mjs'
import { eyes } from './eyes.mjs'
import { KINDS, PAGES } from './rules.mjs'

export const SCREENS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1366, height: 768 },
]
const LIVE = 'https://destinypal.com'
const MOST_PRESSES = 24
const MOST_LINKS = 400
const TALLEST_PICTURE = 15_000
const ZONE = 'America/New_York'
/** An answer whose text nobody reads never ends. After this time it counts as arrived. */
const UNREAD = 4_000

export class CouldNotLook extends Error {}

let visitors = 0
const nextVisitor = () => `10.1.${(visitors >> 8) & 255}.${visitors++ & 255}`

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

const RELOADED = 'the page was destroyed because of a navigation'
const LOST =
  /context was destroyed|because of a navigation|frame was detached|(page|target) crashed|page stuck/i
/** A file of ours that broke off on its way: the page is not what a visitor gets. */
const BROKE_OFF = /ERR_(CONNECTION|EMPTY_RESPONSE|INCOMPLETE|SOCKET|NETWORK|TIMED_OUT|HTTP2)/

/** Longer than any page needs for everything we do in one tab. */
const LONGEST = 300_000
/** Closes something. A tab whose program is gone may never answer, and nobody waits for it. */
const shut = (one) => Promise.race([one.close().catch(() => undefined), pause(5_000)])

/**
 * Does one piece of work in a new tab. A page that reloads itself under our hands, dies or never comes
 * to an end is tried once more in another tab; if that is no better it could not be looked at, and that
 * is never a yes.
 * @template T
 * @param {() => Promise<any>} newTab
 * @param {(tab: any) => Promise<T>} work
 * @param {string} address
 * @param {number} [longest]   milliseconds for one try
 * @returns {Promise<T>}
 */
export async function steady(newTab, work, address, longest = LONGEST) {
  for (let again = false; ; again = true) {
    const tab = await newTab()
    let clock
    const lost = new Promise((_, fail) => {
      tab.on('crash', () => fail(new Error('page crashed')))
      clock = setTimeout(() => fail(new Error('page stuck')), longest)
    })
    try {
      return await Promise.race([work(tab), lost])
    } catch (error) {
      if (!LOST.test(error.message)) throw error
      if (again) throw new CouldNotLook(address)
    } finally {
      clearTimeout(clock)
      await shut(tab)
    }
  }
}

/** What is still on its way to a tab, and whether one of our own files broke off. */
export function watchTraffic(page, host) {
  const traffic = { coming: new Set(), broke: false }
  const { coming } = traffic
  page.on('request', (one) => coming.add(one))
  page.on('requestfinished', (one) => coming.delete(one))
  page.on('response', (answer) => {
    const one = answer.request()
    const type = one.resourceType()
    // A no has no text that matters, and a line that stays open has no end.
    if (type === 'eventsource' || (/^(fetch|xhr)$/.test(type) && answer.status() >= 400))
      coming.delete(one)
    else if (/^(fetch|xhr)$/.test(type)) setTimeout(() => coming.delete(one), UNREAD).unref()
  })
  page.on('requestfailed', (one) => {
    coming.delete(one)
    if (new URL(one.url()).host === host && BROKE_OFF.test(one.failure()?.errorText ?? ''))
      traffic.broke = true
  })
  return traffic
}

/** Runs before anything of ours: no consent, and the rules of the page that stopped one of our scripts. */
const BEFORE = `try {
  // Every tab is a first visit: nothing of the press before it may stay open.
  if (!sessionStorage.getItem('lane-tab')) localStorage.clear()
  sessionStorage.setItem('lane-tab', '1')
  localStorage.setItem('destinypal-consent', 'denied')
} catch {}
window.__stopped = []
addEventListener('securitypolicyviolation', (event) => {
  const script = (event.effectiveDirective || '').startsWith('script-src')
  if (script && (event.blockedURI === 'inline' || event.blockedURI.startsWith(location.origin)))
    window.__stopped.push('script stopped by the rules of the page')
})
;(${eyes.toString()})()`

/**
 * Chance that is the same in every walk: a pile of cards that is laid a little differently each time
 * could never be compared. The row of numbers starts again with every task of the page, so it does not
 * matter what else asked for chance before.
 */
export const SAME_CHANCE = `(() => {
  let step = 0
  Math.random = () => {
    if (step === 0) setTimeout(() => { step = 0 })
    step += 1
    const wave = Math.sin(step * 12.9898) * 43758.5453
    return wave - Math.floor(wave)
  }
})()`

/** Starts the browser of the repository's own Playwright. LANE_CHROME names another program. */
export async function openBrowser() {
  const { chromium } = await import('@playwright/test')
  return chromium.launch({
    ...(process.env.LANE_CHROME ? { executablePath: process.env.LANE_CHROME } : {}),
    ...(process.env.HTTPS_PROXY && process.env.LANE_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY } }
      : {}),
  })
}

/** One page on one screen: what is broken, which ways lead on from it, and a picture. */
async function look({ browser, base, page: address, screen, patience, picture, live }) {
  const own = new URL(base)
  const context = await browser.newContext({
    viewport: screen,
    isMobile: screen.width < 800,
    hasTouch: screen.width < 800,
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: ZONE,
    serviceWorkers: 'block',
  })
  const errors = new Set()
  const asked = []
  let listening = true
  let elsewhere = null
  try {
    await context.addInitScript(BEFORE)
    if (!live) await context.addInitScript(SAME_CHANCE)
    await context.route('**/*', (route) => {
      const request = route.request()
      const to = new URL(request.url())
      if (to.pathname.startsWith('/api/track/')) return route.abort()
      const reads = ['GET', 'HEAD', 'OPTIONS'].includes(request.method())
      if (!reads && to.host === own.host) asked.push(`${request.method()} ${to.pathname}`)
      if (to.host !== own.host) {
        if (request.isNavigationRequest()) elsewhere = to.host
        return route.abort()
      }
      return reads ? route.continue() : route.abort()
    })
    const traffic = new WeakMap()
    const newTab = async () => {
      const page = await context.newPage()
      traffic.set(page, watchTraffic(page, own.host))
      // On our own test server every tab is another visitor, or the limits per visitor would answer. The
      // host says where a visitor is; without it a page is first built for another place and then changes.
      if (!live)
        await page.setExtraHTTPHeaders({
          'x-forwarded-for': nextVisitor(),
          'x-vercel-ip-timezone': ZONE,
        })
      page.on('pageerror', (error) => {
        // Our own stop of a request is not a fault of the page.
        if (listening && !/failed to fetch|load failed|networkerror|aborted/i.test(error.message))
          errors.add(`error: ${error.message.split('\n')[0].slice(0, 80)}`)
      })
      page.on('response', (answer) => {
        const to = new URL(answer.url())
        if (
          listening &&
          to.host === own.host &&
          answer.request().resourceType() === 'script' &&
          answer.status() >= 400 &&
          answer.status() !== 403 &&
          answer.status() !== 429
        )
          errors.add('script missing')
      })
      page.on('dialog', (dialog) => {
        asked.push('dialog')
        dialog.dismiss().catch(() => undefined)
      })
      page.on('download', (file) => {
        asked.push('download')
        file.cancel().catch(() => undefined)
      })
      page.on('popup', (other) => {
        asked.push('new window')
        other.close().catch(() => undefined)
      })
      return page
    }

    /** Waits until nothing is on its way any more and nothing on the page changes. */
    const quiet = async (page, longest) => {
      let before = ''
      let since = Date.now()
      for (const end = Date.now() + longest; Date.now() < end; await pause(100)) {
        const shape = await page.evaluate('window.__eyes.shape()')
        if (shape !== before || traffic.get(page).coming.size > 0) {
          before = shape
          since = Date.now()
        } else if (Date.now() - since >= 500) return
      }
    }

    const start = new URL(address, own).href
    const open = async (page) => {
      const go = () => page.goto(start, { waitUntil: 'domcontentloaded', timeout: 90_000 })
      // A connection that breaks is tried once more; an answer is an answer.
      const answer = await go().catch(() => pause(10_000).then(go))
      const headers = answer?.headers() ?? {}
      if (
        !answer ||
        [401, 403, 429, 504].includes(answer.status()) ||
        headers['x-vercel-mitigated'] ||
        headers['cf-mitigated']
      )
        throw new CouldNotLook(address)
      const end = Date.now() + 15_000
      while (!(await page.evaluate('window.__eyes.alive()')) && Date.now() < end) await pause(200)
      await quiet(page, 8_000)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      return answer.status()
    }
    const say = (faults, kind, where) =>
      faults.push({ page: address, width: screen.width, kind, where: where.slice(0, 120) })

    const read = async (page) => {
      const faults = []
      const status = await open(page)
      await page.evaluate('window.__sameLoad = true')
      if (status >= 400) say(faults, 'link', `answers ${status}`)

      // Everything that loads only when it comes into view.
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
          window.scrollTo({ top: y, behavior: 'instant' })
          await new Promise((done) => setTimeout(done, 40))
        }
        window.scrollTo({ top: 0, behavior: 'instant' })
      })
      await quiet(page, 8_000)
      let shot = null
      if (picture) {
        await page.addStyleTag({
          content:
            '*,*::before,*::after{caret-color:transparent!important} nextjs-portal{display:none}',
        })
        const tall = await page.evaluate(() => document.documentElement.scrollHeight)
        shot = await page.screenshot({
          animations: 'disabled',
          fullPage: true,
          clip: { x: 0, y: 0, width: screen.width, height: Math.min(tall, TALLEST_PICTURE) },
        })
      }
      for (const { kind, where } of await page.evaluate(
        (w) => window.__eyes.faults(w),
        screen.width
      ))
        say(faults, kind, where)
      for (const text of await page.evaluate('window.__stopped')) errors.add(text)
      const links = await page.evaluate('window.__eyes.links()')
      const texts = await page.evaluate('window.__eyes.texts()')
      const ways = (await page.evaluate((way) => window.__eyes.wayLinks(way), WAY.source)).map(
        (one) => ({ ...one, page: address, screen: screen.width })
      )
      for (const text of errors) say(faults, 'script', text)
      const buttons = await page.evaluate('window.__eyes.buttons()')
      // All of it must come from one and the same load of the page.
      if (traffic.get(page).broke || !(await page.evaluate('window.__sameLoad === true')))
        throw new Error(RELOADED)
      return { faults, links, texts, ways, buttons, shot }
    }
    const { faults, links, texts, ways, buttons, shot } = await steady(newTab, read, address)
    listening = false

    // Presses one button after the other, each in a tab of its own: a page may remember what was open.
    const press = (name) => steady(newTab, (tab) => pressIn(tab, name), address)
    const pressIn = async (tab, name) => {
      await open(tab)
      const at = await tab.evaluate((one) => window.__eyes.aim(one), name)
      if (!at) return null
      const measured = await tab.evaluate((one) => window.__eyes.wayButton(one), name)
      await tab.evaluate((one) => window.__eyes.aim(one), name)
      asked.length = 0
      elsewhere = null
      const before = tab.url()
      // First over it, so that what only follows the mouse is not taken for an answer.
      await tab.mouse.move(at.x, at.y)
      await tab.evaluate((one) => window.__eyes.listen(one), name)
      await pause(300)
      await tab.mouse.down()
      await tab.mouse.up()
      const moved = () => tab.url() !== before || asked.length > 0 || elsewhere !== null
      let answered = false
      for (const end = Date.now() + patience; !answered && Date.now() < end; ) {
        // While the page changes to another one it cannot be asked: that is an answer too.
        answered =
          moved() || (await tab.evaluate('window.__eyes.answered()').catch(() => true)) === true
        if (!answered) await pause(50)
      }
      for (const end = Date.now() + patience; answered && !moved() && Date.now() < end; )
        await pause(50)
      const to = new URL(tab.url())
      const gone = tab.url() === before ? '' : to.pathname + to.search + to.hash
      const target = asked.find((one) => / \//.test(one)) ?? (elsewhere ? 'another site' : gone)
      const opens = await tab
        .evaluate(() => {
          const window = [...document.querySelectorAll('[role="dialog"], dialog[open]')].find(
            (one) => one.checkVisibility()
          )
          return window ? window.innerText.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
        })
        .catch(() => '')
      return { answered, target, opens, measured }
    }
    for (const name of buttons.slice(0, MOST_PRESSES)) {
      let result = await press(name)
      // Once more in a new tab, before it is called dead.
      if (result && !result.answered) result = await press(name)
      if (!result) continue
      if (!result.answered) say(faults, 'button', name)
      const way = result.target.replace(/^[A-Z]+ /, '')
      if (WAY.test(way) || LEADS_ON.test(`${name} ${result.opens}`))
        ways.push({
          ...(result.measured ?? { name, seen: false }),
          page: address,
          screen: screen.width,
          target: result.target,
          opens: result.opens,
        })
    }
    return { faults, links, texts, ways, buttons, shot }
  } finally {
    await shut(context)
  }
}

/** Words on a button, or in the window it opens, that mean asking, sign-in or payment. */
const LEADS_ON =
  /\b(ask|sign in|log in|continue with|buy|unlock|credits?|get (my|the|your)|\$\s?\d)/i

/**
 * @param {{ base: string, browser: object, pages?: string[], screens?: object[], live?: boolean,
 *   patience?: number, workers?: number, onPicture?: (page: string, width: number, png: Buffer) => void }} input
 */
export async function walk({
  base,
  browser,
  pages = PAGES.map((page) => page.path),
  screens = SCREENS,
  live = false,
  patience = 1500,
  workers = live ? 1 : 4,
  onPicture,
}) {
  const jobs = pages.flatMap((page) => screens.map((screen) => ({ page, screen })))
  const results = new Array(jobs.length)
  let next = 0
  const work = async () => {
    for (let at = next++; at < jobs.length; at = next++) {
      const job = jobs[at]
      const result = await look({
        ...{ browser, base, ...job, patience, live },
        picture: Boolean(onPicture),
      })
      if (result.shot) onPicture(job.page, job.screen.width, result.shot)
      delete result.shot
      results[at] = result
      if (live) await pause(1500)
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, work))

  const faults = results.flatMap((one) => one.faults)
  const from = new Map()
  for (const [at, one] of results.entries()) {
    const next = one.ways.map((way) => way.target.replace(/#.*$/, '')).filter((to) => to[0] === '/')
    for (const link of [...one.links, ...next]) if (!from.has(link)) from.set(link, jobs[at].page)
  }
  const links = [...from.keys()].sort().slice(0, MOST_LINKS)
  const answers = new Map()
  let place = 0
  const ask = async () => {
    for (let at = place++; at < links.length; at = place++) {
      const answer = await fetch(new URL(links[at], base), {
        redirect: 'manual',
        headers: { accept: 'text/html' },
        signal: AbortSignal.timeout(90_000),
      }).catch(() => null)
      const title = answer?.ok ? /<title[^>]*>([^<]*)/.exec(await answer.text())?.[1] : ''
      answers.set(links[at], { status: answer?.status ?? 0, title: title ?? '' })
      if (live) await pause(300)
    }
  }
  await Promise.all(Array.from({ length: live ? 1 : 4 }, ask))
  for (const [link, { status }] of answers)
    if ([404, 410, 500].includes(status))
      faults.push({ page: from.get(link), width: 0, kind: 'link', where: link })

  const ways = results
    .flatMap((one) => one.ways)
    .map((way) => {
      // The next step: does the address it leads to open, and as what?
      const next = answers.get(way.target.replace(/#.*$/, ''))
      return next ? { ...way, next: `${next.status} ${next.title}` } : way
    })
  const names = (kind) => (one, at) =>
    one[kind].map((name) => ({ page: jobs[at].page, width: jobs[at].screen.width, name }))
  return {
    faults,
    ways,
    buttons: results.flatMap(names('buttons')),
    links: results.flatMap(names('links')),
    texts: results.flatMap(names('texts')),
  }
}

const keyOf = (fault) => JSON.stringify([fault.page, fault.width, fault.kind, fault.where])

/** Faults that were there both times. */
export function seenTwice(first, second) {
  const other = new Set(second.faults.map(keyOf))
  return first.faults.filter((fault) => other.has(keyOf(fault)))
}

/** Most of a repaired page that may look different, and what may on all the others. */
export const MOST_CHANGED = 0.15

/**
 * Two walks of main and two of the repair: is a fault gone, and is nothing else different?
 *
 * @param {{ before: object[], after: object[], shareOf: (page: string, width: number) => number|null,
 *   screens?: object[], pages?: string[] }} input   `shareOf`: how much of that picture changed
 * @returns {{ ok: boolean, reasons: string[], pages: number[], kinds: string[] }}
 */
export function judgeWalks({
  before,
  after,
  shareOf,
  screens = SCREENS,
  pages = PAGES.map((page) => page.path),
}) {
  const [main, again, repair, repairAgain] = [...before, ...after].map(
    (walk) => new Map(walk.faults.map((fault) => [keyOf(fault), fault]))
  )
  const gone = [...main].filter(
    ([key]) => again.has(key) && !repair.has(key) && !repairAgain.has(key)
  )
  const fresh = [...new Map([...repair, ...repairAgain])].filter(
    ([key]) => !main.has(key) && !again.has(key)
  )
  const reasons = []
  const say = ({ page, width }, what) =>
    reasons.push(`${page}${width ? ` at ${width}` : ''}: ${what}`)
  if (gone.length === 0) reasons.push('no fault is gone')
  for (const [, fault] of fresh) say(fault, `new, ${KINDS[fault.kind]}, ${fault.where}`)

  // Whatever was there before must still be there: texts, links, buttons.
  const repairedLinks = new Set(gone.map(([, fault]) => fault.where))
  for (const kind of ['texts', 'links', 'buttons']) {
    const names = [...before, ...after].map(
      (walk) => new Map(walk[kind].map((one) => [JSON.stringify(one), one]))
    )
    for (const [key, one] of names[0])
      if (names[1].has(key) && !(names[2].has(key) && names[3].has(key)))
        if (!(kind === 'links' && repairedLinks.has(one.name))) say(one, `missing, ${one.name}`)
  }

  const repaired = new Set(gone.map(([, fault]) => fault.page))
  for (const page of pages)
    for (const { width } of screens) {
      const share = shareOf(page, width)
      if (typeof share !== 'number' || !(share >= 0))
        say({ page, width }, 'pictures not comparable')
      else if (share > (repaired.has(page) ? MOST_CHANGED : 0))
        say({ page, width }, `looks different, ${(share * 100).toFixed(2)} of 100 points`)
    }
  for (const page of repaired)
    if (PAGES.find((one) => one.path === page)?.onlyLook !== undefined)
      say({ page }, 'this page is only looked at')
  return {
    ok: reasons.length === 0,
    reasons,
    pages: [...repaired]
      .map((page) => PAGES.findIndex((one) => one.path === page))
      .sort((a, b) => a - b),
    kinds: [...new Set(gone.map(([, fault]) => fault.kind))],
  }
}

async function main(list) {
  const option = (name) => list.find((one) => one.startsWith(`--${name}=`))?.slice(name.length + 3)
  const live = list.includes('--live')
  const base = live
    ? LIVE
    : list.find((one) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(one))
  if (!base) throw new Error('address of a server on this computer, or --live')
  const only = option('only')?.split(',')
  const folder = option('shots')
  if (folder) mkdirSync(folder, { recursive: true })
  const browser = await openBrowser()
  try {
    const run = (shots) =>
      walk({
        base,
        browser,
        live,
        pages: only ?? PAGES.map((page) => page.path),
        patience: Number(option('patience') ?? 1500),
        workers: option('workers') ? Number(option('workers')) : undefined,
        onPicture: shots
          ? (page, width, png) =>
              writeFileSync(
                path.join(
                  folder,
                  `${page.replace(/\W+/g, '-').replace(/^-$/, '-home')}-${width}.png`
                ),
                png
              )
          : undefined,
      })
    const first = await run(folder)
    const second = list.includes('--once') ? first : await run(null)
    const faults = seenTwice(first, second)
    if (option('out')) writeFileSync(option('out'), JSON.stringify({ first, second }, null, 1))
    for (const { page, width, kind, where } of faults)
      console.log(`${KINDS[kind]}: ${page}${width ? ` at ${width}` : ''}, ${where}`)
    console.log(faults.length ? `${faults.length} faults seen twice` : 'nothing broken')
    process.exitCode = faults.length ? 1 : 0
  } finally {
    await browser.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main(process.argv.slice(2)).catch((error) => {
    console.log(
      error instanceof CouldNotLook ? 'could not look' : `could not look: ${error.message}`
    )
    process.exitCode = 2
  })
