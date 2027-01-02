// The few questions this folder asks GitHub, and the three things it writes there: a mark, a comment, a
// start of the same workflow. Plain requests, no packages.
import { wait } from './words.mjs'

/** The mark a release carries: one status with this name and one fixed word, for everybody to read. */
export const MARK = 'release-watch'
export const MARKS = ['healthy', 'held', 'went-back', 'not-checked', 'false-alarm']
const MARK_STATE = {
  healthy: 'success',
  'false-alarm': 'success',
  'not-checked': 'error',
  held: 'failure',
  'went-back': 'failure',
}
const HOST = 'vercel[bot]'
const ROBOT = 'github-actions[bot]'

export function github({
  repo = process.env.GITHUB_REPOSITORY,
  token = process.env.GITHUB_TOKEN,
  fetcher = fetch,
  sleep = wait,
} = {}) {
  /** Status 0 means no answer. A question is asked three times, a change is never repeated. */
  async function call(method, path, body) {
    for (let left = method === 'GET' ? 3 : 1; ; ) {
      left -= 1
      let status = 0
      let json = null
      try {
        const answer = await fetcher(`https://api.github.com/repos/${repo}${path}`, {
          method,
          headers: {
            accept: 'application/vnd.github+json',
            'user-agent': MARK,
            'x-github-api-version': '2022-11-28',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(body ? { 'content-type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(30_000),
        })
        status = answer.status
        json = await answer.json().catch(() => null)
      } catch {
        // no answer
      }
      if (left === 0 || (status > 0 && status < 500)) return { status, json }
      await sleep(5000)
    }
  }
  const read = async (path) => {
    const { status, json } = await call('GET', path)
    if (status !== 200) throw new Error('no answer from GitHub')
    return json
  }

  /**
   * The host's own entry for the live version of this commit. GitHub writes entries of its own for
   * protected places of a workflow, so the writer and the name both count. The newest finished build is
   * the one; `newer` says that the host is building this commit once more.
   */
  async function release(commit) {
    const entries = await read(`/deployments?sha=${commit}&environment=Production&per_page=20`)
    let state = entries.length ? 'building' : 'none'
    let newer = false
    for (const entry of entries) {
      if (entry.creator?.login !== HOST || entry.environment !== 'Production') continue
      if (entry.sha !== commit) continue
      const steps = (await read(`/deployments/${entry.id}/statuses?per_page=30`)).filter(
        (step) => step.creator?.login === HOST
      )
      const good = steps.find((step) => step.state === 'success')
      if (good) {
        const address = /^https:\/\/([a-z0-9-]+\.vercel\.app)\/?$/.exec(good.environment_url ?? '')
        const at = Date.parse(good.created_at)
        return { state: 'ready', address: address?.[1] ?? null, at, newer }
      }
      if (steps.some((step) => step.state === 'failure' || step.state === 'error')) state = 'failed'
      else newer = true
    }
    return { state, address: null, at: null }
  }

  /** The name of the host's team, from its own public status line. */
  async function hostTeam(commit) {
    const lines = await read(`/commits/${commit}/statuses?per_page=100`)
    const line = lines.find((one) => one.creator?.login === HOST && one.context === 'Vercel')
    return /^https:\/\/vercel\.com\/([\w-]+)\//.exec(line?.target_url ?? '')?.[1] ?? null
  }

  /** All marks of a commit, newest first. Only the ones this workflow wrote. */
  async function marks(commit) {
    const lines = await read(`/commits/${commit}/statuses?per_page=100`)
    return lines
      .filter((one) => one.context === MARK && one.creator?.login === ROBOT)
      .filter((one) => MARKS.includes(one.description))
      .map((one) => ({ word: one.description, at: Date.parse(one.created_at) }))
  }
  const mark = async (commit) => (await marks(commit))[0] ?? null
  /** When this version was taken back. Also when it came again later: it still counts for the day. */
  const wentBack = async (commit) =>
    (await marks(commit)).filter((one) => one.word === 'went-back').map((one) => one.at)

  async function setMark(commit, word) {
    if (!MARKS.includes(word)) return false
    const { status } = await call('POST', `/statuses/${commit}`, {
      state: MARK_STATE[word],
      context: MARK,
      description: word,
    })
    return status === 201
  }

  /** Where `head` stands seen from `base`: ahead, behind, identical, diverged, or null. */
  async function relation(base, head) {
    const { status, json } = await call('GET', `/compare/${base}...${head}?per_page=1`)
    return status === 200 ? json.status : null
  }

  /** The pull request this commit came from, or null. */
  async function pull(commit) {
    const pulls = await read(`/commits/${commit}/pulls?per_page=20`)
    return (
      pulls.find(
        (one) => one.merged_at && one.merge_commit_sha === commit && one.base?.ref === 'main'
      ) ?? null
    )
  }

  /** Writes a text below the pull request, or below the commit when there is none. Once per `key`. */
  async function comment(commit, text, key) {
    const from = await pull(commit)
    const place = from ? `/issues/${from.number}/comments` : `/commits/${commit}/comments`
    const sign = `<!-- ${MARK} ${key} ${commit.slice(0, 12)} -->`
    const before = await read(`${place}?per_page=100`)
    if (before.some((one) => one.user?.login === ROBOT && one.body?.includes(sign))) {
      return 'told-before'
    }
    const { status } = await call('POST', place, { body: `${text}\n\n${sign}` })
    return status === 201 ? 'told' : 'not-told'
  }

  return {
    call,
    read,
    release,
    hostTeam,
    mark,
    wentBack,
    setMark,
    relation,
    pull,
    comment,
    commit: (sha) => read(`/commits/${sha}`),
    dispatch: async (commit) =>
      (
        await call('POST', '/actions/workflows/after-release.yml/dispatches', {
          ref: 'main',
          inputs: { commit },
        })
      ).status < 300,
  }
}
