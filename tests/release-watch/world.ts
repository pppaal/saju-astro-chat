// The made-up world of fake.mjs for tests that call the functions themselves, and a clock that jumps.
import { github } from '../../scripts/release-watch/github.mjs'
import { vercel } from '../../scripts/release-watch/vercel.mjs'
import { fetchOf, newState, reply } from './fake.mjs'
import pages from './fixtures/pages.json'

export const sha = (sign: string) => sign.repeat(40)
export const PAGES = pages as Record<string, { headers: Record<string, string>; html: string }>
const SHOWN = '1469d0b794353d45f3f3fbfffc043f88fc6f3019'

/** One of today's real pages, as the version `commit` would send it. */
export const pageOf = (path: string, commit = SHOWN) => ({
  status: 200,
  headers: PAGES[path].headers,
  html: PAGES[path].html.replaceAll(SHOWN, commit),
})
/** The fault of 1 January 2027: the page's rules ask for a permission that no script carries. */
export const withoutPermission = <T extends { html: string }>(page: T) => ({
  ...page,
  html: page.html.replace(/ nonce="[^"]*"/g, ''),
})

export function clock(start = Date.parse('2027-01-01T10:00:00Z')) {
  let time = start
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms
    },
  }
}

export type Release = {
  commit: string
  /** When the host has finished it. null = the build failed. */
  ready: number | null
  /** The host's entry was there before this run began. */
  seen?: boolean
  dead?: { only?: 'own' | 'live'; until?: number; engine?: boolean }
  hidden?: boolean | 'own' | 'live'
  pull?: Record<string, unknown> | null
  files?: string[]
  robot?: boolean
  tree?: string
  /** Files of a branch, by its last commit. */
  heads?: Record<string, string>
  /** The host built the commit before this one again, for example after a changed setting. */
  rebuild?: boolean
}
type State = Omit<ReturnType<typeof newState>, 'marks'> & {
  marks: Record<string, { word: string }[]>
  [name: string]: any
}

const reach = (state: State, now: () => number) =>
  fetchOf((url: string | URL, init: RequestInit) => {
    state.now = now()
    return reply(state, url, init as never)
  }) as unknown as typeof fetch

/** GitHub with this line of releases. */
export function world(line: Release[], { now = () => Date.now() } = {}) {
  const state: State = newState({ line: structuredClone(line) })
  return {
    gh: github({ repo: 'o/r', token: 'token', fetcher: reach(state, now) }),
    asked: state.asked as { method: string; path: string }[],
    comments: state.comments as Record<string, string[]>,
    marks: (commit: string) => (state.marks[commit] ?? []).map((one) => one.word).reverse(),
  }
}

/** The host. Version number n of `commits` lives at vn.vercel.app. */
export function host(
  { commits, ...given }: { commits: string[] } & Record<string, unknown>,
  { sleep = async (_ms: number) => undefined as void } = {}
) {
  const line = commits.map((commit) => ({ commit, ready: 0, seen: true }))
  const state: State = newState({ holds: true, line, ...structuredClone(given) })
  return {
    host: vercel({ key: 'the-key', team: 'team-of-tests', fetcher: reach(state, () => 0), sleep }),
    state,
    asked: state.asked as { method: string; path: string }[],
    changes: () =>
      (state.asked as { method: string; path: string }[])
        .filter((one) => one.method !== 'GET')
        .map((one) => one.path),
  }
}
