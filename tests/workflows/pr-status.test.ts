// @vitest-environment node
//
// The last job of pr-checks.yml is the one light people look at before a merge. Its script runs
// here with made-up results: it is green only when every check really ended with "success".
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const workflow = readFileSync(path.join(process.cwd(), '.github/workflows/pr-checks.yml'), 'utf8')

/** id of a job → its lines */
const jobs = Object.fromEntries(
  workflow
    .slice(workflow.indexOf('\njobs:\n'))
    .split(/\n(?= {2}[a-z][\w-]*:\n)/)
    .slice(1)
    .map((text) => [text.trim().split(':')[0], text])
)
const { 'pr-status': summary, ...checks } = jobs
const names = Object.keys(checks)

/** A line of the job itself (not of a step). */
const setting = (job: string, key: string) =>
  job.match(new RegExp(`^ {4}${key}: (.+)$`, 'm'))?.[1] ?? ''

const script = summary.slice(summary.indexOf('script: |') + 'script: |'.length)

function runSummary(results: Record<string, string>) {
  const setFailed = vi.fn()
  const log: string[] = []
  const filled = script.replace(/\$\{\{ needs\.([\w-]+)\.result \}\}/g, (_, id) => results[id])
  expect(filled).not.toContain('${{')
  new Function('core', 'console', filled)({ setFailed }, { log: (text: string) => log.push(text) })
  return { setFailed, text: log.join('\n') }
}

const all = (result: string) => Object.fromEntries(names.map((name) => [name, result]))

describe('the summary of the checks of a pull request', () => {
  it('is green when all six checks ended well', () => {
    expect(names).toHaveLength(6)
    const { setFailed, text } = runSummary(all('success'))
    expect(setFailed).not.toHaveBeenCalled()
    expect(text).toContain('All checks passed')
  })

  it.each(['failure', 'cancelled', 'skipped'])(
    'is red when one check ended with "%s", whichever it is, and shows this word',
    (result) => {
      for (const name of names) {
        const { setFailed, text } = runSummary({ ...all('success'), [name]: result })
        expect(setFailed, name).toHaveBeenCalledTimes(1)
        expect(setFailed.mock.calls[0][0], name).toContain(result)
        expect(text, name).not.toContain('All checks passed')
        // Once among the checks to look at, once in the full list.
        expect(text.match(new RegExp(`❌ .+: ${result}$`, 'gm')), name).toHaveLength(2)
        expect(text.match(/✅ .+: success$/gm), name).toHaveLength(5)
      }
    }
  )

  it('is red when everything was cancelled, and when a check gave no answer at all', () => {
    expect(runSummary(all('cancelled')).setFailed).toHaveBeenCalledTimes(1)
    expect(runSummary({ ...all('success'), coverage: '' }).setFailed).toHaveBeenCalledTimes(1)
  })

  it('does not look for one bad word only', () => {
    expect(script).not.toMatch(/===?\s*['"]failure['"]/)
  })

  it('waits for every check of the workflow', () => {
    expect(
      setting(summary, 'needs')
        .replace(/[[\]\s]/g, '')
        .split(',')
        .sort()
    ).toEqual([...names].sort())
    for (const name of names) expect(script).toContain(`needs.${name}.result`)
  })

  // A check with a condition of its own (a path, a label) would end with "skipped" and turn the
  // summary red. Whoever adds one decides here what the summary makes of it.
  it('meets no skipped check in a normal pull request: only a draft leaves them out', () => {
    const notADraft = 'github.event.pull_request.draft == false'
    for (const name of names) expect(setting(checks[name], 'if'), name).toBe(notADraft)
    expect(setting(summary, 'if')).toBe(`always() && ${notADraft}`)
    expect(workflow.slice(0, workflow.indexOf('\njobs:\n'))).not.toMatch(/^\s+paths/m)
  })
})
