/** The one line per answer: counts and fixed names, nothing a person wrote or is. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const info = vi.hoisted(() => vi.fn())
vi.mock('@/lib/logger', () => ({
  logger: { info, warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { answerLog, type AnswerParts } from '@/lib/counselor/answerLog'
import { MENU_HEAD } from '@/lib/destiny/mustTell/text'
import { TITLES } from '@/lib/destiny/rawTables/manifest'
import type { AnswerEnd } from '@/lib/llm/claudeSSE'

const END: AnswerEnd = {
  end: 'whole',
  chars: 5120,
  firstMs: 2100,
  calls: 1,
  tokens: { input: 900, output: 2400, cacheRead: 52_000, cacheWrite: 0 },
}
const parts = (over: Partial<AnswerParts> = {}): AnswerParts => ({
  counselor: 'one',
  form: 'long',
  lang: 'en',
  question: 2,
  data: '',
  missing: [],
  memory: 0,
  startedAt: Date.now(),
  ...over,
})
const line = () => info.mock.calls.at(-1)![1]

describe('answerLog', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(['ko', 'en'] as const)(
    '%s: counts the charts and the menu in the text that was sent',
    (lang) => {
      const head = (t: 'natal' | 'chart' | 'ziwei birth', who = '') =>
        `[${who}${TITLES[t][lang]}]\nx`
      const two = ['natal', 'chart', 'ziwei birth'].flatMap((t) =>
        ['Leo: ', 'Mia: '].map((who) => head(t as 'natal', who))
      )
      answerLog(parts({ lang, data: [...two, MENU_HEAD[lang]].join('\n') })).onEnd(END)
      expect(line()).toMatchObject({ charts: { saju: 2, western: 2, ziwei: 2 }, menu: true })
      answerLog(parts({ lang, data: head('natal') })).onEnd(END)
      expect(line()).toMatchObject({ charts: { saju: 1, western: 0, ziwei: 0 }, menu: false })
    }
  )

  it('names what is missing, what the check counted and what it cost', () => {
    const log = answerLog(
      parts({
        unavailable: ['astro'],
        missing: [
          { table: 'days', who: 'A', rows: ['2027-03', '2027-04'], asked: true },
          { table: 'ziwei years' },
        ],
        memory: 2,
      })
    )
    const tally = {
      mode: 'count' as const,
      checked: true,
      found: { weekday: 1 },
      left: 1,
      calls: 0,
      rewritten: 0,
      dropped: 0,
      kept: 0,
    }
    log.onChecked(tally)
    log.onEnd({ ...END, end: 'cut' })
    expect(info).toHaveBeenCalledTimes(1)
    expect(info.mock.calls[0][0]).toBe('[counselor-answer]')
    expect(line()).toEqual({
      counselor: 'one',
      form: 'long',
      lang: 'en',
      question: 2,
      charts: { saju: 0, western: 0, ziwei: 0 },
      unavailable: ['astro'],
      missing: ['days (2 rows) (asked)', 'ziwei years'],
      menu: false,
      memory: 2,
      check: tally,
      ms: expect.any(Number),
      ...END,
      end: 'cut',
    })
  })

  it('an answer that was not checked says so', () => {
    answerLog(parts()).onEnd(END)
    expect(line().check).toBeNull()
  })
})
