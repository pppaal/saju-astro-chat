/**
 * The few things the lane asks GitHub. Every answer that is not exactly what was expected throws, and
 * whoever calls treats that as a no. Nothing from an answer is ever printed.
 */
import { asText } from './lines.mjs'
import { DAY, isCommit, markOf, readLaneCommit } from './rules.mjs'

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

export class Unreadable extends Error {}

/**
 * @param {{ repo: string, token: string, fetch?: typeof fetch, wait?: (ms: number) => Promise<void> }} input
 */
export function github({ repo, token, fetch: call = globalThis.fetch, wait = pause }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Unreadable('repository')
  if (!token) throw new Unreadable('token')

  async function ask(method, path, body) {
    const tries = method === 'GET' ? 4 : 1
    for (let at = 1; ; at++) {
      let answer
      try {
        answer = await call(`https://api.github.com/repos/${repo}${path}`, {
          method,
          redirect: 'error',
          signal: AbortSignal.timeout(30_000),
          headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${token}`,
            'x-github-api-version': '2022-11-28',
            'user-agent': 'release-lane',
            ...(body ? { 'content-type': 'application/json' } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        })
        if (answer.ok) return { status: answer.status, body: await bodyOf(answer) }
      } catch {
        answer = undefined
      }
      const worthAgain = !answer || answer.status >= 500 || answer.status === 429
      if (at >= tries || !worthAgain)
        return { status: answer?.status ?? 0, body: null, failed: true }
      await wait(2_000 * at)
    }
  }

  const bodyOf = async (answer) => {
    const text = await answer.text()
    return text ? JSON.parse(text) : null
  }

  async function get(path) {
    const answer = await ask('GET', path)
    if (answer.failed || answer.body === null) throw new Unreadable(`${answer.status}`)
    return answer.body
  }

  /** All entries of a list. More pages than allowed means it cannot be read as a whole. */
  async function all(path, pick = (body) => body, most = 10) {
    const found = []
    for (let page = 1; page <= most; page++) {
      const part = pick(
        await get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`)
      )
      if (!Array.isArray(part)) throw new Unreadable('list')
      found.push(...part)
      if (part.length < 100) return found
    }
    throw new Unreadable('too long')
  }

  const commitArgument = (sha) => {
    if (!isCommit(sha)) throw new Unreadable('commit')
    return sha
  }

  return {
    ask,
    get,
    all,

    async pullOf({ number, sha }) {
      if (number !== undefined) {
        if (!Number.isInteger(number) || number < 1) throw new Unreadable('number')
        return get(`/pulls/${number}`)
      }
      const open = await all('/pulls?state=open&base=main')
      const own = open.filter((one) => one?.head?.sha === commitArgument(sha))
      return own.length === 1 ? own[0] : null
    },

    async mainHead() {
      const { commit } = await get('/branches/main')
      return commitArgument(commit?.sha)
    },

    /** Does the branch hold all of main, and only its own commits on top? */
    async isOnNewest(base, head) {
      const both = await get(
        `/compare/${commitArgument(base)}...${commitArgument(head)}?per_page=1`
      )
      return both.behind_by === 0 && both.status === 'ahead' && both.merge_base_commit?.sha === base
    },

    async treeOf(sha) {
      const commit = await get(`/git/commits/${commitArgument(sha)}`)
      return commitArgument(commit?.tree?.sha)
    },

    /** Every file of a commit as `judgeChange` wants it. */
    async files(sha) {
      const answer = await get(`/git/trees/${commitArgument(sha)}?recursive=1`)
      if (answer.truncated !== false || !Array.isArray(answer.tree)) throw new Unreadable('tree')
      const files = new Map()
      for (const one of answer.tree) {
        if (one.type === 'tree') continue
        if (typeof one.path !== 'string' || !isCommit(one.sha)) throw new Unreadable('tree')
        files.set(one.path, { mode: one.mode, sha: one.sha })
      }
      if (files.size === 0) throw new Unreadable('tree')
      return files
    },

    async read(sha) {
      const blob = await get(`/git/blobs/${commitArgument(sha)}`)
      if (blob.encoding !== 'base64' || typeof blob.content !== 'string')
        throw new Unreadable('file')
      const bytes = Buffer.from(blob.content, 'base64')
      if (bytes.length !== blob.size) throw new Unreadable('file')
      return asText(bytes)
    },

    /** Names of the files between main and the branch, for the counters. */
    async changedFiles(base, head) {
      const [before, after] = [await this.files(base), await this.files(head)]
      return [...new Set([...before.keys(), ...after.keys()])].filter(
        (file) => before.get(file)?.sha !== after.get(file)?.sha
      )
    },

    runs: (sha) =>
      all(`/actions/runs?head_sha=${commitArgument(sha)}`, (body) => body.workflow_runs),

    jobs: (id) => all(`/actions/runs/${Number(id)}/jobs?filter=latest`, (body) => body.jobs),

    async mark(sha) {
      return markOf(await all(`/commits/${commitArgument(sha)}/statuses`))
    },

    /** The newest commit under `sha` that is marked healthy, among the last ten. */
    async lastHealthy(sha) {
      const commits = await get(`/commits?sha=${commitArgument(sha)}&per_page=11`)
      if (!Array.isArray(commits)) throw new Unreadable('history')
      for (const one of commits.slice(1))
        if (markOf(await all(`/commits/${commitArgument(one.sha)}/statuses`)) === 'healthy')
          return one.sha
      return null
    },

    /**
     * What the lane has released, from main's own history: commits with the lane's line, and merged
     * repair branches however they got there.
     */
    async releases({ main, since, now }) {
      const start = Date.parse(since)
      if (Number.isNaN(start)) throw new Unreadable('since')
      const window = new Date(
        Math.min(Math.max(start, now - 365 * DAY), now - 28 * DAY)
      ).toISOString()
      const commits = await all(
        `/commits?sha=${commitArgument(main)}&since=${window}`,
        undefined,
        30
      )
      const merged = new Set()
      for (let page = 1; ; page++) {
        const part = await get(
          `/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${page}`
        )
        if (!Array.isArray(part)) throw new Unreadable('pulls')
        for (const one of part)
          if (one.merged_at && /^claude\/repair-/.test(one.head?.ref ?? ''))
            merged.add(one.merge_commit_sha)
        if (
          part.length < 100 ||
          part.some((one) => Date.parse(one.updated_at) < Date.parse(window))
        )
          break
        if (page === 30) throw new Unreadable('pulls')
      }
      const found = []
      for (const one of commits) {
        const lane = readLaneCommit(one?.commit?.message)
        if (!lane && !merged.has(one.sha)) continue
        const at = Date.parse(one.commit.committer?.date)
        if (Number.isNaN(at)) throw new Unreadable('date')
        const whole = await get(`/commits/${commitArgument(one.sha)}`)
        if (!Array.isArray(whole.files) || whole.files.length >= 300) throw new Unreadable('files')
        found.push({
          sha: one.sha,
          at,
          files: whole.files.flatMap((file) =>
            [file.filename, file.previous_filename].filter(Boolean)
          ),
          pages: lane?.pages ?? [],
          lane: Boolean(lane),
          oldState: lane?.oldState ?? false,
          mark: lane ? await this.mark(one.sha) : null,
        })
      }
      return found
    },
  }
}

/** The door of the site: `open` or `closed`. Anything else is closed. */
export async function doorIsOpen(pages, { fetch: call = globalThis.fetch, wait = pause } = {}) {
  for (const page of pages) {
    let open = false
    for (let at = 1; at <= 3 && !open; at++) {
      try {
        const answer = await call(
          `https://destinypal.com/api/release-door?page=${encodeURIComponent(page)}`,
          {
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
            headers: { accept: 'text/plain' },
          }
        )
        const text = (await answer.text()).trim()
        if (answer.status === 200 && text === 'open') open = true
        else if (answer.status === 200 && text === 'closed') return false
      } catch {
        // Not readable: closed, unless one of the next tries says otherwise.
      }
      if (!open && at < 3) await wait(5_000)
    }
    if (!open) return false
  }
  return pages.length > 0
}
