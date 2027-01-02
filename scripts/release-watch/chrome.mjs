// A real browser without a package: starts the Chrome that is already on the machine and speaks to it
// through a pipe. So the job that may see the key installs nothing.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { wait } from './words.mjs'

const PLACES = [
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/opt/google/chrome/chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
]
const ANSWER_WITHIN = 30_000

/** Opens the browser, or gives null when there is none or it does not start. */
export async function openChrome({ file = process.env.RELEASE_WATCH_CHROME } = {}) {
  const program = [file, ...PLACES].find((place) => place && existsSync(place))
  if (!program) return null
  const root = process.getuid?.() === 0
  // The closed box of Chrome does not work for the root user and on some machines. Only our own pages are
  // opened, so the second try goes without it.
  for (const box of root ? [false] : [true, false]) {
    const chrome = await begin(program, box).catch(() => null)
    if (chrome) return chrome
  }
  return null
}

async function begin(program, box) {
  const folder = mkdtempSync(path.join(tmpdir(), 'look-'))
  const proxy = process.env.HTTPS_PROXY
  const child = spawn(
    program,
    [
      '--headless=new',
      '--remote-debugging-pipe',
      `--user-data-dir=${folder}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--disable-extensions',
      '--disable-dev-shm-usage',
      '--mute-audio',
      ...(box ? [] : ['--no-sandbox']),
      ...(proxy ? [`--proxy-server=${proxy}`] : []),
      'about:blank',
    ],
    {
      // Nothing of the job's own environment reaches the browser.
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'en_US.UTF-8' },
      stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
    }
  )
  const waiting = new Map()
  const listeners = new Map()
  let last = 0
  let closed = false
  const end = () => {
    closed = true
    for (const { no } of waiting.values()) no(new Error('browser closed'))
    waiting.clear()
  }
  child.on('error', end)
  child.on('exit', end)
  child.stdio[3].on('error', end)
  child.stdio[4].on('error', end)

  let rest = ''
  child.stdio[4].setEncoding('utf8').on('data', (text) => {
    const lines = (rest + text).split('\0')
    rest = lines.pop()
    for (const line of lines) {
      const note = JSON.parse(line)
      if (note.id) {
        const asked = waiting.get(note.id)
        waiting.delete(note.id)
        if (note.error) asked?.no(new Error('browser refused'))
        else asked?.yes(note.result)
      } else {
        listeners.get(note.sessionId)?.(note.method, note.params)
      }
    }
  })

  const send = (method, params = {}, sessionId) =>
    new Promise((yes, no) => {
      if (closed) return no(new Error('browser closed'))
      last += 1
      const id = last
      const timer = setTimeout(() => {
        waiting.delete(id)
        no(new Error('browser silent'))
      }, ANSWER_WITHIN)
      const settle = (then) => (value) => {
        clearTimeout(timer)
        then(value)
      }
      waiting.set(id, { yes: settle(yes), no: settle(no) })
      child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`)
    })

  const close = async () => {
    await send('Browser.close').catch(() => undefined)
    child.kill('SIGKILL')
    if (child.exitCode === null && child.signalCode === null) {
      await Promise.race([new Promise((done) => child.once('exit', done)), wait(5000)])
    }
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch {
      // A last process still writes there. The machine is thrown away anyway.
    }
  }

  try {
    await send('Browser.getVersion')
  } catch (error) {
    await close()
    throw error
  }

  /** A fresh visitor: no cookies and no memory from the page before. */
  async function page(listener) {
    const { browserContextId } = await send('Target.createBrowserContext')
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    listeners.set(sessionId, listener)
    return {
      send: (method, params) => send(method, params, sessionId),
      close: async () => {
        listeners.delete(sessionId)
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => undefined)
      },
    }
  }

  return { page, close }
}
