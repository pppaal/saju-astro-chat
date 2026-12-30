// The instruction of the writer and the test reader: what made the practice comics weak stays repaired.
// Contradictions (a starter that asks for what is worn out), jokes our readers know, a bar that lost the
// best comics.
import { describe, expect, it } from 'vitest'
import { STARTER } from '@/lib/social/toon/starter'
import type { ToonFormat, ToonSeries, ToonStrip } from '@/lib/social/toon/types'
import type { ToonPost } from '@/lib/social/toon/writer'
import { addDays, toonFormatOf } from '@/lib/social/toon/writer/brief'
import {
  TOON_JUDGE_SYSTEM,
  passesBar,
  toonJudgePrompt,
  winnerOf,
} from '@/lib/social/toon/writer/judge'
import type { ToonVerdict } from '@/lib/social/toon/writer/judge'
import {
  SHAPES,
  shownLately,
  startersFor,
  toonSystemPrompt,
  toonUserPrompt,
} from '@/lib/social/toon/writer/prompt'
import { spokenLines } from '@/lib/social/toon/writer/readAloud'
import { OWN_MOMENTS, SHARED_MOMENTS } from '@/lib/social/toon/writer/shelf'
import { parseCandidate } from '@/lib/social/toon/writer/validate'
import { wornIn, wornOut } from '@/lib/social/toon/writer/worn'
import { strip } from './fixtures'

const SERIES: readonly ToonSeries[] = ['tarot', 'animals', 'sky']
const FROM = '2027-01-11'
const days = (n: number): string[] => Array.from({ length: n }, (_, i) => addDays(FROM, i))
const momentOf = (starter: string): string =>
  starter.split(/ Way to turn it| \(An everyday| \(A way/)[0]

const post = (over: Partial<ToonStrip>, n = 0): ToonPost => ({
  script: {
    format: 'strip',
    series: 'sky',
    title: `Number ${n}`,
    hook: `HOOK ${n}`,
    panels: [
      {
        scene: 'close',
        ground: 'red',
        actor: { who: 'max', face: 'calm' },
        lines: [{ who: 'max', text: `Fine ${n}.` }],
      },
    ],
    ...over,
  },
  igCaption: 'A line.\n\nOur line.',
  threadsText: 'a line.',
  tags: [],
  altText: '',
})
const texting = [1, 2, 3].map((n) => post({ hook: `SHE IS TYPING ${n}` }, n))

describe('the instruction never hands our own jokes back', () => {
  it('names no hook and no last line of the first week', () => {
    const all = `${toonSystemPrompt()}\n${TOON_JUDGE_SYSTEM}`.toLowerCase()
    for (const { post: p } of STARTER) {
      const lines = spokenLines(p.script)
      for (const t of [p.script.hook, lines[lines.length - 1] ?? '']) {
        if (t.split(' ').length > 1) expect(all, t).not.toContain(t.toLowerCase())
      }
    }
    expect(all).not.toContain('birhtday')
  })

  it('has no old yoga joke on the shelf, which the same instruction calls worn out', () => {
    const shelf = [...SHARED_MOMENTS, ...SERIES.flatMap((s) => OWN_MOMENTS[s])]
    expect(shelf.filter((m) => /\byoga\b/i.test(m))).toEqual([])
  })

  it('prescribes no last line with the shape', () => {
    expect(new Set(SHAPES).size).toBe(7)
    expect(SHAPES.join(' ')).not.toMatch(/cake|guilty|whole life|in five words/i)
  })
})

describe('the starters', () => {
  const drawn = (s: ToonSeries, n: number): Array<{ d: string; f: ToonFormat }> =>
    days(n)
      .map((d) => ({ d, f: toonFormatOf(d, s) }))
      .filter(({ f }) => f === 'strip' || f === 'spot')

  it('use every own moment before one comes back', () => {
    for (const s of SERIES) {
      const order = drawn(s, 60).flatMap(({ d, f }) =>
        [0, 1].map((call) => momentOf(startersFor(d, s, f, call)[0]))
      )
      const own = order.filter((m) => OWN_MOMENTS[s].includes(m))
      expect(new Set(own.slice(0, 48)).size, s).toBeGreaterThanOrEqual(46)
    }
  })

  it('leave alone what the same instruction calls worn out', () => {
    const worn = wornOut(texting)
    expect(worn).toHaveLength(1)
    for (const s of SERIES) {
      for (const { d, f } of drawn(s, 40)) {
        for (const call of [0, 1, 2]) {
          for (const line of startersFor(d, s, f, call, 0, worn)) {
            expect(wornIn(line, worn), `${d} ${s} ${line}`).toBe(false)
          }
        }
      }
    }
    // and the day still has two different starters a call
    const a = startersFor('2027-01-12', 'sky', 'strip', 0, 0, worn)
    expect(new Set(a.map(momentOf)).size).toBe(2)
  })

  it('stand in the instruction in the same way', () => {
    const ask = toonUserPrompt({
      date: '2027-01-12',
      series: 'sky',
      format: 'strip',
      recent: texting,
      call: 1,
    })
    const block = ask.split('STARTERS')[1].split('\n\n')[0]
    expect(wornIn(block, wornOut(texting))).toBe(false)
    expect(ask).toMatch(/way to turn it is only an idea/i)
  })
})

describe('what was shown lately', () => {
  it('names the title too, and reaches back more than a week of one series', () => {
    const recent = Array.from({ length: 60 }, (_, i) =>
      post({ series: SERIES[i % 3], title: `Title ${i}` }, i)
    )
    const shown = shownLately(recent, 'sky')
    expect(shown.length).toBeGreaterThanOrEqual(24)
    expect(shown[0]).toContain('Title 2')
    expect(
      shown.filter((x) => /Title (?:2|5|8|11|14|17|20|23|26|29|32|35)\b/.test(x))
    ).toHaveLength(12)
    // the neighbours of the last three days, so that no theme comes on two days running
    expect(shown.filter((x) => /Title (?:0|1|3|4|6|7)\b/.test(x))).toHaveLength(6)
  })
})

describe('the test reader', () => {
  const v = (over: Partial<ToonVerdict>): ToonVerdict => ({
    stop: 7,
    funny: 7,
    clear: 8,
    character: 8,
    laugh: 'x',
    wrong: '',
    note: '',
    ...over,
  })

  it('knows what nobody of the cast would do', () => {
    const c = parseCandidate(strip(), 'animals', 'strip', { date: FROM })
    if (!c.ok) throw new Error('fixture')
    const ask = toonJudgePrompt({
      series: 'animals',
      brief: 'x',
      candidates: [c.candidate],
      order: [0],
    })
    expect(ask).toContain('never jokes on purpose')
  })

  it('lets a very funny comic through with a quiet cover, and no other', () => {
    expect(passesBar(v({ stop: 5, funny: 8 }))).toBe(true)
    expect(passesBar(v({ stop: 5, funny: 7 }))).toBe(false)
    expect(passesBar(v({ stop: 4, funny: 9 }))).toBe(false)
    expect(passesBar(v({ stop: 5, funny: 9, wrong: 'cruel' }))).toBe(false)
  })

  it('takes the comic she would send, when it is good enough', () => {
    const verdicts = [v({ stop: 8, funny: 8 }), v({ stop: 6, funny: 8 }), v({ stop: 5, funny: 7 })]
    expect(winnerOf({ verdicts, favorite: 1 })).toBe(1)
    expect(winnerOf({ verdicts, favorite: 2 })).toBe(0)
    expect(winnerOf({ verdicts, favorite: null })).toBe(0)
  })
})
