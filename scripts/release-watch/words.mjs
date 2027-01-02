// The log of this repository is public. So every job here says what happened with one of these words and
// nothing else: no address, no page, no reason, no answer of a host.
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const WORDS = new Set([
  // how the job runs
  'look', 'dry', 'on', 'no-key', 'stopped', 'done', 'not-on-main',
  // did the release arrive
  'arrived', 'missing',
  // what a look says
  'healthy', 'dead', 'dead-one', 'could-not-look', 'waiting', 'overtaken', 'false-alarm',
  // what happened to a version
  'promoted', 'already-live', 'held', 'went-back', 'went-back-before', 'not-checked', 'hold-on', 'hold-off',
  // what dry would have done
  'would-promote', 'would-hold', 'would-go-back', 'would-put-old-state-back', 'would-set-up',
  // may it go back
  'may-go-back', 'ring',
  // the old state on main
  'old-state-back', 'main-moved', 'closed-place', 'same-already', 'push-refused',
  // one word for every answer of the host
  'accepted', 'bad-request', 'key-refused', 'plan-refused', 'not-allowed', 'not-found', 'busy', 'gone',
  'not-possible', 'too-many', 'host-down', 'no-answer', 'unclear',
  // telling
  'told', 'told-before', 'not-told', 'nothing-to-tell', 'other-door',
]) // prettier-ignore

/** Prints one fixed word and hands it to the next job. Anything else becomes "stopped". */
export function tell(word, name = 'word') {
  const fixed = WORDS.has(word) ? word : 'stopped'
  process.stdout.write(`release-watch: ${fixed}\n`)
  hand(name, fixed)
  return fixed
}

/** Hands a value to the next job without printing it: a commit, a time. Never a secret. */
export function hand(name, value) {
  if (process.env.GITHUB_OUTPUT && /^[\w.:-]*$/.test(String(value))) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`)
  }
}

/** Runs a job when its file is the one that was started. An error ends in one word, never in its text. */
export function start(moduleUrl, job) {
  if (!process.argv[1] || moduleUrl !== pathToFileURL(process.argv[1]).href) return
  const stop = () => {
    tell('stopped')
    process.exit(1)
  }
  process.on('uncaughtException', stop)
  process.on('unhandledRejection', stop)
  job(process.argv.slice(2)).then((code) => process.exit(code ?? 0), stop)
}

export const wait = (ms) => new Promise((done) => setTimeout(done, ms))
export const MINUTE = 60_000
export const isCommit = (text) => /^[0-9a-f]{40}$/.test(text ?? '')
