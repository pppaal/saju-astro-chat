// Loaded into the real scripts before they start: no network, no browser, and a clock that jumps. The
// made-up world lives in one file, so that one job finds what the job before it did.
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fetchOf, reply } from './fake.mjs'

const file = process.env.FAKE_WORLD
const load = () => JSON.parse(readFileSync(file, 'utf8'))
const change = (work) => {
  const state = load()
  const result = work(state)
  writeFileSync(file, JSON.stringify(state))
  return result
}

globalThis.fetch = fetchOf((url, init) =>
  change((state) => {
    state.now += 500
    return reply(state, url, init)
  })
)
Date.now = () => load().now
const real = globalThis.setTimeout
globalThis.setTimeout = (work, ms = 0, ...rest) => {
  if (ms >= 1000) change((state) => (state.now += ms))
  return real(work, 0, ...rest)
}

// The browser look sees what the plain look sees: this is a test of the decisions, not of Chrome.
const WALK = `
import { readPage } from ${JSON.stringify(new URL('../../scripts/release-watch/page.mjs', import.meta.url).href)}
export async function walkAll(_chrome, { base, commit, pass }) {
  const pages = {}
  for (const path of ['/', '/calendar', '/tarot', '/2027']) {
    const answer = await fetch(new URL(path, base), { headers: pass ? { 'x-vercel-protection-bypass': pass } : {} })
    pages[path] = readPage({ status: answer.status, headers: Object.fromEntries(answer.headers), html: await answer.text() }, commit)
  }
  return pages
}`
const PUT = {
  './walk.mjs': WALK,
  './chrome.mjs': 'export const openChrome = async () => null',
}
registerHooks({
  resolve: (name, context, next) =>
    PUT[name]
      ? { url: `data:text/javascript,${encodeURIComponent(PUT[name])}`, shortCircuit: true }
      : next(name, context),
})
