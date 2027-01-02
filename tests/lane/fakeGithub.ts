// GitHub in a box: it answers the addresses the lane asks, keeps the same rules about merging, and
// writes down every call that changes something.
import { createHash } from 'node:crypto'
import { CLOSED, MAIN, sha } from './repository'
import type { Files } from './repository'

const OWNER = { id: 7, login: 'owner', type: 'User' }
const REPO = { id: 99, owner: OWNER, fork: false }
const CHECKS = ['pr-checks.yml', 'ci.yml', 'e2e-browser.yml', 'security.yml']
const BOT = { login: 'github-actions[bot]', type: 'Bot' }

type Commit = { sha: string; parents: string[]; files: Files; message: string; at: number }
type Pull = Record<string, unknown> & { number: number; head: { sha: string; ref: string } }
type Call = { method: string; path: string; body: Record<string, unknown> | null }

export class FakeGithub {
  now: number
  commits = new Map<string, Commit>()
  main = ''
  pulls = new Map<number, Pull>()
  runs: Record<string, unknown>[] = []
  jobs = new Map<number, Record<string, unknown>[]>()
  statuses = new Map<string, Record<string, unknown>[]>()
  /** Calls that changed something. */
  changes: Call[] = []
  /** Answers put in front of the real ones. */
  before: ((call: Call) => Response | undefined | void)[] = []
  /** Calls that are carried out, but whose answer never arrives. */
  lost: (call: Call) => boolean = () => false
  #count = 0

  constructor(start: string, files: Files = MAIN) {
    this.now = Date.parse(start)
    this.main = this.commit(files, [], 'first', this.now - 90 * 86_400_000)
    this.mark(this.main, 'healthy')
  }

  commit(files: Files, parents: string[], message: string, at = this.now) {
    const id = createHash('sha1').update(`${++this.#count} ${message}`).digest('hex')
    this.commits.set(id, { sha: id, parents, files: { ...files }, message, at })
    return id
  }

  /** Somebody else releases something. */
  push(edit: (files: Files) => void, message = 'feat: something') {
    const files = { ...this.commits.get(this.main)!.files }
    edit(files)
    this.main = this.commit(files, [this.main], message)
    return this.main
  }

  mark(commit: string, word: string, creator: object = BOT) {
    const list = this.statuses.get(commit) ?? []
    list.unshift({
      id: ++this.#count,
      context: 'release-watch',
      description: word,
      creator,
      created_at: new Date(this.now).toISOString(),
    })
    this.statuses.set(commit, list)
  }

  /** A repair branch from the newest main with its pull request and green checks. */
  open(
    edit: (files: Files) => void,
    {
      ref = '',
      checks = 'success',
      ...over
    }: { ref?: string; checks?: string; [name: string]: unknown } = {}
  ) {
    const number = ++this.#count
    const files = { ...this.commits.get(this.main)!.files }
    edit(files)
    const head = this.commit(files, [this.main], 'fix: $(touch /tmp/x) `id` ${{ x }}')
    const pull = {
      number,
      state: 'open',
      draft: false,
      merged: false,
      title: '"; rm -rf / #',
      user: OWNER,
      base: { ref: 'main', repo: REPO },
      head: { sha: head, ref: ref || `claude/repair-20270105-place-${number}`, repo: REPO },
      updated_at: new Date(this.now).toISOString(),
      ...over,
    }
    this.pulls.set(number, pull as unknown as Pull)
    if (checks) this.check(head, checks)
    return { number, sha: head }
  }

  check(head: string, conclusion: string, names = CHECKS) {
    for (const name of names) {
      const id = ++this.#count
      this.runs.push({
        id,
        path: `.github/workflows/${name}`,
        event: 'pull_request',
        head_sha: head,
        status: 'completed',
        conclusion,
        run_attempt: 1,
      })
      this.jobs.set(id, [
        { status: 'completed', conclusion: 'success' },
        { status: 'completed', conclusion },
      ])
    }
  }

  runOf(head: string, name: string) {
    return this.runs.find((run) => run.head_sha === head && String(run.path).endsWith(`/${name}`))!
  }

  fetch = async (url: string | URL | Request, init: RequestInit = {}) => {
    const { pathname, searchParams } = new URL(String(url))
    const call: Call = {
      method: init.method ?? 'GET',
      path: pathname.replace('/repos/owner/site', ''),
      body: init.body ? JSON.parse(String(init.body)) : null,
    }
    for (const first of this.before) {
      const answer = first(call)
      if (answer) return answer
    }
    const answer = call.method === 'GET' ? this.#read(call.path, searchParams) : this.#change(call)
    if (this.lost(call)) throw new TypeError('fetch failed')
    return answer === undefined
      ? new Response('{"message":"Not Found"}', { status: 404 })
      : answer instanceof Response
        ? answer
        : Response.json(answer)
  }

  #history(from: string) {
    const list: Commit[] = []
    for (let at: string | undefined = from; at; at = this.commits.get(at)!.parents[0])
      list.push(this.commits.get(at)!)
    return list
  }

  #tree = (commit: Commit) =>
    sha(
      Object.entries(commit.files)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map((one) => one.join('\0'))
        .join('\0')
    )

  #read(path: string, query: URLSearchParams): unknown {
    const at = (pattern: RegExp) => pattern.exec(path)?.[1]
    const page = Number(query.get('page') ?? 1)
    const part = <T>(list: T[]) => list.slice((page - 1) * 100, page * 100)
    const view = (one: Commit) => ({
      sha: one.sha,
      commit: { message: one.message, committer: { date: new Date(one.at).toISOString() } },
    })
    let id: string | undefined
    if (path === '/branches/main') return { commit: { sha: this.main } }
    if (path === '/pulls') {
      const open = query.get('state') === 'open'
      return part(
        [...this.pulls.values()].filter((one) => (one.state === 'open') === open).reverse()
      )
    }
    if ((id = at(/^\/pulls\/(\d+)$/))) return this.pulls.get(Number(id))
    if ((id = at(/^\/compare\/(\w+\.\.\.\w+)$/))) {
      const [base, head] = id.split('...')
      const ahead = this.#history(head).findIndex((one) => one.sha === base)
      const fork = this.#history(base).find((one) => this.#history(head).includes(one))!
      return {
        status: ahead > 0 ? 'ahead' : 'diverged',
        behind_by: this.#history(base).indexOf(fork),
        merge_base_commit: { sha: fork.sha },
      }
    }
    if ((id = at(/^\/git\/commits\/(\w+)$/))) {
      const one = this.commits.get(id)
      return (
        one && { tree: { sha: this.#tree(one) }, parents: one.parents.map((p) => ({ sha: p })) }
      )
    }
    if ((id = at(/^\/git\/trees\/(\w+)$/))) {
      const one = this.commits.get(id)
      return (
        one && {
          truncated: false,
          tree: [
            { type: 'tree', path: 'src', mode: '040000', sha: sha('src') },
            ...Object.entries(one.files).map(([file, text]) => ({
              type: 'blob',
              path: file,
              mode: '100644',
              sha: sha(text),
            })),
          ],
        }
      )
    }
    if ((id = at(/^\/git\/blobs\/(\w+)$/))) {
      for (const one of this.commits.values())
        for (const text of Object.values(one.files))
          if (sha(text) === id)
            return {
              encoding: 'base64',
              size: Buffer.byteLength(text),
              content: Buffer.from(text).toString('base64').replace(/.{60}/g, '$&\n'),
            }
      return undefined
    }
    if (path === '/actions/runs')
      return { workflow_runs: part(this.runs.filter((r) => r.head_sha === query.get('head_sha'))) }
    if ((id = at(/^\/actions\/runs\/(\d+)\/jobs$/))) return { jobs: this.jobs.get(Number(id)) }
    if ((id = at(/^\/actions\/runs\/(\d+)$/))) return this.runs.find((r) => r.id === Number(id))
    if ((id = at(/^\/commits\/(\w+)\/statuses$/))) return part(this.statuses.get(id) ?? [])
    if (path === '/commits')
      return part(
        this.#history(query.get('sha')!)
          .filter((one) => one.at >= Date.parse(query.get('since') ?? '2000-01-01'))
          .map(view)
      )
    if ((id = at(/^\/commits\/(\w+)$/))) {
      const one = this.commits.get(id)!
      const old = this.commits.get(one.parents[0])?.files ?? {}
      return {
        ...view(one),
        files: [...new Set([...Object.keys(old), ...Object.keys(one.files)])]
          .filter((file) => old[file] !== one.files[file])
          .map((filename) => ({ filename })),
      }
    }
    return undefined
  }

  #change(call: Call): unknown {
    this.changes.push(call)
    const number = Number(/^\/pulls\/(\d+)\/merge$/.exec(call.path)?.[1])
    if (call.method === 'PUT' && number) {
      const pull = this.pulls.get(number)
      if (!pull || pull.state !== 'open') return new Response('{}', { status: 405 })
      if (call.body?.sha !== pull.head.sha) return new Response('{}', { status: 409 })
      const old = this.commits.get(this.commits.get(pull.head.sha)!.parents[0])!.files
      const now = this.commits.get(pull.head.sha)!.files
      this.main = this.push((files) => {
        for (const file of new Set([...Object.keys(old), ...Object.keys(now)]))
          if (old[file] !== now[file]) {
            if (now[file] === undefined) delete files[file]
            else files[file] = now[file]
          }
      }, `${call.body.commit_title}\n\n${call.body.commit_message}`)
      Object.assign(pull, {
        state: 'closed',
        merged: true,
        merged_at: new Date(this.now).toISOString(),
        updated_at: new Date(this.now).toISOString(),
        merge_commit_sha: this.main,
      })
      return { merged: true, sha: this.main }
    }
    if (call.method === 'POST' && /\/dispatches$/.test(call.path))
      return new Response(null, { status: 204 })
    if (call.method === 'POST' && /\/rerun-failed-jobs$/.test(call.path))
      return new Response(null, { status: 201 })
    return undefined
  }

  /** What was really released, newest first. */
  get released() {
    return this.changes.filter((call) => call.path.endsWith('/merge'))
  }
}

export const neverAlone = CLOSED
