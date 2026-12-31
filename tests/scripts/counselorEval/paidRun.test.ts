// @vitest-environment node
// The paid path from end to end, with the service played: the real routes, the real purse, one fresh process per run.
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { versionEnv, type TurnRecord } from '../../../scripts/counselor-eval/job'

const root = path.resolve(__dirname, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'counselor-eval-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const KEY = 'made-up-key-that-must-stay-out-of-every-file'
const file = (...p: string[]) => path.join(dir, ...p)
const lines = (p: string) =>
  readFileSync(p, 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))

/** Stands in for the service before anything else is loaded: counts the calls and answers each time a little differently. */
const service = `
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
const log = ${JSON.stringify(file('sent.jsonl'))}
globalThis.fetch = async (url, init) => {
  const n = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\\n').length + 1 : 1
  const body = JSON.parse(init.body)
  appendFileSync(log, JSON.stringify({ url, key: new Headers(init.headers).get('x-api-key'), last: JSON.stringify(body.messages) }) + '\\n')
  const events = [
    { type: 'message_start', message: { model: body.model, usage: { input_tokens: 1000 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '답 ' + n + '. 2031년 9월 9일이에요.||FOLLOWUP||["다음?"]' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { input_tokens: 1000, output_tokens: 25000 } },
    { type: 'message_stop' },
  ]
  return new Response(events.map((e) => 'event: ' + e.type + '\\ndata: ' + JSON.stringify(e) + '\\n\\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } })
}`

const person = {
  name: '민서',
  birthDate: '1990-03-04',
  birthTime: '10:20',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  timezone: 'Asia/Seoul',
  userTimezone: 'Asia/Seoul',
}

const run = (maxUsd: number) =>
  spawnSync(
    path.join(root, 'node_modules/.bin/vitest'),
    ['run', '--config', 'scripts/counselor-eval/vitest.config.mts'],
    {
      cwd: root,
      encoding: 'utf8',
      env: {
        ...versionEnv(
          {
            version: 'a',
            scenarios: file('talks'),
            out: file('paid'),
            paid: { maxUsd, book: file('book.jsonl') },
          },
          { ...process.env, ANTHROPIC_API_KEY: KEY }
        ),
        NODE_OPTIONS: `--import ${file('service.mjs')}`,
      } as NodeJS.ProcessEnv,
    }
  )

it('stops before the limit, goes on later, and asks nothing twice', { timeout: 300_000 }, () => {
  writeFileSync(file('service.mjs'), service)
  for (const folder of ['talks', 'paid']) mkdirSync(file(folder))
  writeFileSync(
    file('talks', 'X1.json'),
    JSON.stringify({
      id: 'X1',
      lang: 'ko',
      mode: 'both',
      now: '2027-08-05T03:00:00Z',
      route: 'destiny',
      person: 'p',
      destinyPersons: { p: { body: person } },
      turns: [
        { n: 1, say: '올해 이직해도 될까요?' },
        { n: 2, say: '그럼 언제가 좋을까요?' },
      ],
    })
  )
  const said = (r: ReturnType<typeof run>) => r.stdout + r.stderr

  // Too little for even one call: nothing is sent, and the message names what one call may cost.
  const poor = run(0.5)
  expect(poor.status, said(poor)).not.toBe(0)
  expect(existsSync(file('sent.jsonl'))).toBe(false)
  const worst = Number(said(poor).match(/stopped: .*can cost up to \$([\d.]+)/)?.[1])
  expect(worst).toBeGreaterThan(0.5)

  // Enough for one call. It costs $0.50, so the second one no longer fits.
  const first = run(worst + 0.2)
  expect(first.status, said(first)).not.toBe(0)
  expect(said(first)).toContain('stopped: spent $0.50')
  expect(lines(file('sent.jsonl'))).toHaveLength(1)

  const second = run(20)
  expect(second.status, said(second)).toBe(0)
  const sent = lines(file('sent.jsonl'))
  expect(sent).toHaveLength(2)
  expect(sent[0]).toMatchObject({ url: 'https://api.anthropic.com/v1/messages', key: KEY })
  // The version's own first answer goes along, without the list of next questions.
  expect(sent[1].last).toContain('답 1. 2031년 9월 9일이에요.')
  expect(sent[1].last).not.toContain('FOLLOWUP')

  const record = JSON.parse(readFileSync(file('paid', 'a', 'X1.t2.json'), 'utf8')) as TurnRecord
  expect(record.metrics).toMatchObject({
    variant: 'a',
    outcome: 'answered',
    calls: 1,
    outputTokens: 25000,
  })
  expect(record.datesNotInRequest).toEqual(['2031-09-09'])
  // Two ways of counting the same money: the book of the tool and the site's own line of numbers.
  const usd = record.calls[0].usd!
  expect(usd).toBeCloseTo(record.metrics.usdMicro / 1_000_000, 5)
  expect(lines(file('book.jsonl')).at(-1)).toMatchObject({ usd })

  for (const f of readdirSync(file('paid', 'a')))
    expect(readFileSync(file('paid', 'a', f), 'utf8')).not.toContain(KEY)
  expect(readFileSync(file('book.jsonl'), 'utf8')).not.toContain(KEY)
})
