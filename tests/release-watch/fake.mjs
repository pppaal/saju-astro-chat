// A made-up GitHub, a made-up host and a made-up site, as one table of answers. The tests call it directly
// (world.ts), and the whole-run tests load it into the real scripts in place of the network (preload.mjs).
import { readFileSync } from 'node:fs'

const PAGES = JSON.parse(readFileSync(new URL('./fixtures/pages.json', import.meta.url), 'utf8'))
const SHOWN = '1469d0b794353d45f3f3fbfffc043f88fc6f3019'
const HOST = { login: 'vercel[bot]' }
const ROBOT = { login: 'github-actions[bot]' }
/** How long before its end a build is announced. */
const BUILD = 20 * 60_000
/** Stands in every answer that a job must never print. */
export const REASON = 'a reason nobody may print'

/** @param {object} given whatever a test wants to be different from a quiet day */
export const newState = (given = {}) => ({
  now: 0,
  /** Main as a straight line of releases, oldest first: { commit, ready, dead, hidden, pull, files }. */
  line: [],
  live: 0,
  holds: false,
  passes: {},
  promote: [],
  rollback: [],
  works: null,
  read: null,
  marks: {},
  comments: {},
  asked: [],
  dispatched: [],
  /** Requests that go wrong: { at: a pattern for "GET /path", status, times }. */
  faults: [],
  ...given,
})

/** Without the hold every finished version goes live by itself, like today. */
function arrive(state) {
  state.line.forEach((one, n) => {
    if (one.seen || one.ready === null || one.ready > state.now) return
    one.seen = true
    if (!state.holds && n > state.live) state.live = n
  })
}

/** Does this version look dead to somebody who comes this way at this moment? */
const isDead = (one, way, now) => {
  const { dead } = one
  if (!dead) return false
  if (dead.only && dead.only !== way) return false
  return !dead.until || now < dead.until
}

function visit(state, n, way, path, headers) {
  const one = state.line[n]
  if (!one) return { status: 404, headers: { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }, text: '' }
  if (state.wall && way === 'own' && !headers['x-vercel-protection-bypass']) {
    return { status: 401, text: `<html>${REASON}</html>` }
  }
  if (one.hidden === true || one.hidden === way) {
    return { status: 429, headers: { 'x-vercel-mitigated': 'challenge' }, text: '<html></html>' }
  }
  const dead = isDead(one, way, state.now)
  if (path === '/api/health/engine') {
    return { status: dead && one.dead.engine ? 503 : 200, text: REASON }
  }
  const page = PAGES[path]
  if (!page) return { status: 404, text: '' }
  const html = page.html.replaceAll(SHOWN, one.commit)
  return {
    status: 200,
    headers: page.headers,
    text: dead && !one.dead.engine ? html.replace(/ nonce="[^"]*"/g, '') : html,
  }
}

function github(state, method, path, body) {
  const at = (commit) => state.line.findIndex((one) => one.commit === commit)
  const time = (ms) => new Date(ms).toISOString()
  let found
  if (method === 'GET' && (found = /^\/deployments\?sha=(\w+)/.exec(path))) {
    const entry = { sha: found[1], environment: 'Production' }
    // Newest first. A commit that was built again has two entries, and is in the line twice.
    const builds = state.line.flatMap((one, n) =>
      one.commit === found[1] && (one.ready ?? 0) <= state.now + BUILD ? [n] : []
    )
    return {
      status: 200,
      body: builds.reverse().flatMap((n) => [
        // GitHub's own entry for a protected place of a workflow. It must never count as a release.
        { ...entry, id: 900 + n, creator: ROBOT },
        { ...entry, id: 100 + n, creator: HOST },
      ]),
    }
  }
  if ((found = /^\/deployments\/(\d+)\/statuses/.exec(path))) {
    const n = Number(found[1]) % 100
    const one = state.line[n]
    if (one.ready === null) return { status: 200, body: [{ creator: HOST, state: 'failure' }] }
    if (one.ready > state.now) return { status: 200, body: [{ creator: HOST, state: 'pending' }] }
    return {
      status: 200,
      body: [
        {
          creator: HOST,
          state: 'success',
          environment_url: `https://v${n}.vercel.app`,
          created_at: time(one.ready),
        },
      ],
    }
  }
  if ((found = /^\/commits\/(\w+)\/statuses/.exec(path))) {
    return {
      status: 200,
      body: [
        ...(state.marks[found[1]] ?? []).map((mark) => ({
          context: 'release-watch',
          creator: ROBOT,
          description: mark.word,
          created_at: time(mark.at),
        })),
        // Somebody else may write a line with our name. It counts for nothing.
        { context: 'release-watch', creator: { login: 'somebody' }, description: 'healthy' },
        {
          context: 'Vercel',
          creator: HOST,
          target_url: 'https://vercel.com/team-of-tests/site/abc',
          description: REASON,
        },
      ],
    }
  }
  if (method === 'POST' && (found = /^\/statuses\/(\w+)$/.exec(path))) {
    const before = state.marks[found[1]] ?? []
    state.marks[found[1]] = [{ word: body.description, at: state.now }, ...before]
    return { status: 201, body: {} }
  }
  if ((found = /^\/compare\/(\w+)\.\.\.(\w+)/.exec(path))) {
    const last = state.line.length - 1
    const [a, b] = [found[1], found[2]].map((name) => (name === 'main' ? last : at(name)))
    if (a < 0 || b < 0) return { status: 404, body: {} }
    return { status: 200, body: { status: a === b ? 'identical' : a < b ? 'ahead' : 'behind' } }
  }
  if ((found = /^\/commits\/(\w+)\/pulls/.exec(path))) {
    const n = at(found[1])
    const pull = state.line[n]?.pull
    if (pull === null) return { status: 200, body: [] }
    const facts = { merged_at: 'x', merge_commit_sha: found[1], base: { ref: 'main' } }
    return { status: 200, body: [{ number: 7 + n, ...facts }] }
  }
  if ((found = /^\/pulls\/(\d+)$/.exec(path))) {
    const pull = state.line[Number(found[1]) - 7].pull
    return { status: 200, body: { head: { ref: 'claude/x' }, merged_by: { login: 'x' }, ...pull } }
  }
  if ((found = /^\/(?:issues|commits)\/(\w+)\/comments/.exec(path))) {
    const place = path.split('?')[0]
    const before = state.comments[place] ?? []
    if (method === 'GET') {
      return { status: 200, body: before.map((text) => ({ body: text, user: ROBOT })) }
    }
    state.comments[place] = [...before, body.body]
    return { status: 201, body: {} }
  }
  if (/^\/actions\/workflows\/after-release\.yml\/dispatches$/.test(path)) {
    state.dispatched.push(body.inputs)
    return { status: 204 }
  }
  const facts = (one) => ({
    sha: one.commit,
    commit: { tree: { sha: one.tree ?? `tree-of-${one.commit}` } },
    author: one.robot ? ROBOT : { login: 'x' },
    files: (one.files ?? ['src/a.ts']).map((filename) => ({ filename, patch: REASON })),
  })
  if ((found = /^\/commits\?sha=(\w+)/.exec(path))) {
    return {
      status: 200,
      body: state.line
        .slice(0, at(found[1]) + 1)
        .reverse()
        .map(facts),
    }
  }
  if ((found = /^\/commits\/(\w+)$/.exec(path))) {
    const branch = state.line.find((one) => one.heads?.[found[1]])
    if (branch) {
      return { status: 200, body: facts({ commit: found[1], tree: branch.heads[found[1]] }) }
    }
    const one = found[1] === 'main' ? state.line.at(-1) : state.line[at(found[1])]
    return one ? { status: 200, body: facts(one) } : { status: 404, body: {} }
  }
  return { status: 404, body: {} }
}

function vercel(state, method, path, body) {
  const reason = { error: { message: REASON } }
  if (method === 'GET' && state.read !== null) return { status: state.read, body: reason }
  let found
  if ((found = /^\/v13\/deployments\/(.+)$/.exec(path))) {
    const n = found[1] === 'destinypal.com' ? state.live : Number(/^v(\d+)/.exec(found[1])?.[1])
    return {
      status: 200,
      body: {
        id: `dpl_${n}`,
        projectId: 'prj_1',
        readyState: 'READY',
        target: 'production',
        meta: { githubCommitSha: state.line[n].commit },
      },
    }
  }
  if ((found = /^\/v\d+\/projects\/prj_1\/(promote|rollback)\/dpl_(\d+)$/.exec(path))) {
    const status = state[found[1]].shift() ?? 201
    if (state.works ?? (status >= 200 && status < 300)) state.live = Number(found[2])
    return { status, body: reason }
  }
  if (path === '/v9/projects/prj_1') {
    if (method === 'PATCH') state.holds = body.autoAssignCustomDomains === false
    return {
      status: 200,
      body: {
        id: 'prj_1',
        autoAssignCustomDomains: !state.holds,
        protectionBypass: state.passes,
      },
    }
  }
  if (path === '/v1/projects/prj_1/protection-bypass') {
    if (body.generate) {
      state.passes['made-by-the-host'] = { scope: 'automation-bypass', note: body.generate.note }
    }
    if (body.revoke) delete state.passes[body.revoke.secret]
    return { status: 200, body: {} }
  }
  return { status: 404, body: reason }
}

/** One request, one answer. Status 0 = no answer at all. */
export function reply(state, url, { method = 'GET', body, headers = {} } = {}) {
  arrive(state)
  const { host, pathname, search } = new URL(url)
  const sent = body ? JSON.parse(body) : null
  state.asked.push({ method, host, path: pathname, body: sent })
  const fault = state.faults.find(
    (one) => one.times > 0 && new RegExp(one.at).test(`${method} ${pathname}`)
  )
  if (fault) {
    fault.times -= 1
    return { status: fault.status, body: {} }
  }
  if (host === 'api.github.com') {
    return github(state, method, `${pathname}${search}`.replace(/^\/repos\/o\/r/, ''), sent)
  }
  if (host === 'api.vercel.com') return vercel(state, method, pathname, sent)
  if (host === 'destinypal.com') return visit(state, state.live, 'live', pathname, headers)
  const own = /^v(\d+)\.vercel\.app$/.exec(host)
  if (own) return visit(state, Number(own[1]), 'own', pathname, headers)
  throw new Error(`nobody may ask ${host}`)
}

/** A fetch over the table. */
export const fetchOf = (reach) => async (url, init) => {
  const { status, body, text, headers } = reach(url, init)
  if (status === 0) throw new TypeError('fetch failed')
  return new Response(status === 204 ? null : (text ?? JSON.stringify(body)), { status, headers })
}
