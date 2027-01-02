// Look B: opens four pages in a real browser, on a phone screen, and presses one harmless button on each:
// the menu button, which every page has. It never signs in, pays, asks or writes: every request that is
// not plain reading is stopped, and so is everything that leaves our own site or counts visitors.
import { CRASHED, commitIn, guarded } from './page.mjs'
import { wait } from './words.mjs'

export const WALK = ['/', '/calendar', '/tarot', '/2027']
const BUTTON = 'header button[aria-haspopup="dialog"]'
const LOADS_WITHIN = 30_000
const REACTS_WITHIN = 15_000

/** Runs in the page before anything else: no consent, and a list of what the page's own rules blocked. */
const BEFORE = `try { localStorage.setItem('destinypal-consent', 'denied') } catch {}
window.__blocked = 0
addEventListener('securitypolicyviolation', (event) => {
  const script = (event.effectiveDirective || '').startsWith('script-src')
  const own = event.blockedURI === 'inline' || event.blockedURI.startsWith(location.origin)
  if (script && own) window.__blocked += 1
})`

/** What the visitor sees now: the button's place, whether React holds it, whether it is open. */
const NOW = `(() => {
  const button = [...document.querySelectorAll('${BUTTON}')].find((one) => one.offsetWidth > 0)
  const box = button?.getBoundingClientRect()
  return {
    commit: document.head?.innerHTML ?? '',
    blocked: window.__blocked ?? 0,
    there: Boolean(button),
    react: Boolean(button && Object.keys(button).some((key) => key.startsWith('__reactProps$'))),
    open: button?.getAttribute('aria-expanded') === 'true',
    x: box ? box.x + box.width / 2 : 0,
    y: box ? box.y + box.height / 2 : 0,
  }
})()`

/**
 * One page: "ok", "broken", "cannot" (guard, network, unknown version) or "other" (another version).
 * `commit` null = do not ask which version it is, for a build on this machine.
 */
export async function walkPage(chrome, { base, path, commit, pass }) {
  const own = new URL(base)
  let answer = null
  let lost = false
  let page = null
  const listener = (method, params) => {
    if (method === 'Fetch.requestPaused') {
      const url = new URL(params.request.url)
      const reads = ['GET', 'HEAD', 'OPTIONS'].includes(params.request.method)
      const allowed = url.host === own.host && reads && !url.pathname.startsWith('/api/track/')
      const go = allowed
        ? page.send('Fetch.continueRequest', {
            requestId: params.requestId,
            ...(pass ? { headers: withPass(params.request.headers, pass) } : {}),
          })
        : page.send('Fetch.failRequest', {
            requestId: params.requestId,
            errorReason: 'BlockedByClient',
          })
      go.catch(() => undefined)
    }
    if (method === 'Network.responseReceived') {
      const { url, status, headers } = params.response
      if (params.type === 'Document') answer = { status, headers: lower(headers) }
      // A guard in front of our scripts is not a fault of the version.
      if (params.type === 'Script' && url.startsWith(own.origin) && guarded(status, lower(headers)))
        lost = true
    }
    if (method === 'Network.loadingFailed' && params.type === 'Script' && !params.blockedReason) {
      if (!params.canceled) lost = true
    }
  }
  const look = async () =>
    (await page.send('Runtime.evaluate', { expression: NOW, returnByValue: true })).result.value
  const until = async (good, ms) => {
    for (const end = Date.now() + ms; ; ) {
      const now = await look().catch(() => null)
      if (now && good(now)) return now
      if (Date.now() > end) return now
      await wait(200)
    }
  }

  try {
    page = await chrome.page(listener)
    await page.send('Page.enable')
    await page.send('Network.enable')
    await page.send('Network.setBypassServiceWorker', { bypass: true })
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: BEFORE })
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
    page.send('Page.navigate', { url: new URL(path, own).href }).catch(() => undefined)

    // The guard may let a browser through after a moment, then the page loads again by itself.
    for (const end = Date.now() + LOADS_WITHIN; Date.now() < end; await wait(200)) {
      if (answer && !guarded(answer.status, answer.headers)) break
    }
    if (!answer || guarded(answer.status, answer.headers)) return 'cannot'
    const crash = answer.headers['x-vercel-error']
    if (crash) return CRASHED.has(crash) ? 'broken' : 'cannot'
    if (answer.status === 504) return 'cannot'
    if (answer.status !== 200) return 'broken'

    const ready = await until((now) => now.react || now.blocked > 0, REACTS_WITHIN)
    if (!ready) return 'cannot'
    if (commit) {
      const shown = commitIn(ready.commit)
      if (!shown) return 'cannot'
      if (shown !== commit) return 'other'
    }
    if (ready.blocked > 0) return 'broken'
    if (!ready.react) return lost ? 'cannot' : 'broken'

    // Twice, because the first press can come while the page is still moving.
    for (let press = 0; press < 2; press += 1) {
      const { x, y, open } = await look()
      if (open) return 'ok'
      const at = { x, y, button: 'left', clickCount: 1 }
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })
      const after = await until((now) => now.open, 4000)
      if (after?.blocked > 0) return 'broken'
      if (after?.open) return 'ok'
    }
    return lost ? 'cannot' : 'broken'
  } catch {
    return 'cannot'
  } finally {
    await page?.close()
  }
}

const lower = (headers) =>
  Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]))

const withPass = (headers, pass) =>
  Object.entries({ ...headers, 'x-vercel-protection-bypass': pass }).map(([name, value]) => ({
    name,
    value: String(value),
  }))

/**
 * All four pages, one after the other. No browser on the machine = four times "cannot". After two pages
 * that could not be seen the others are not tried: a guard that stands there keeps everybody waiting.
 */
export async function walkAll(chrome, { paths = WALK, ...how }) {
  const pages = {}
  for (const path of paths) {
    const unseen = Object.values(pages).filter((word) => word === 'cannot').length
    pages[path] = chrome && unseen < 2 ? await walkPage(chrome, { ...how, path }) : 'cannot'
  }
  return pages
}
