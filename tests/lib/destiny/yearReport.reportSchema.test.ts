/**
 * 신년 리포트 — 글쓴이 JSON 판정 · 저장 봉투 · 마크다운 다리.
 *  v3: 엔진 달력 ref 마다의 글(reportSchema v3) — 저장 / 한 번 다시 쓰기 / 마지막엔 템플릿으로 메워 저장.
 *  v2: 예전 저장본({v:2, cross, text})을 계속 읽는다.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildYearCalendar, type YearCalendarFacts } from '@/lib/destiny/yearReport/calendarModel'
import { templateYearCalendarText } from '@/lib/destiny/yearReport/calendarTemplates'
import type { CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import {
  judgeYearReportDraft,
  parseYearReportContent,
  readYearCalendarDraft,
  RETRY_FAILED_FIELDS,
  serializeYearReportContent,
  yearCalendarTextSchema,
  yearReportContentToMarkdown,
  YEAR_CALENDAR_SCHEMA_VERSION,
  type YearCalendarText,
  type YearReportOutput,
  type YearReportOutputContext,
} from '@/lib/destiny/yearReport/reportSchema'

const FIX = join(__dirname, '../../fixtures/yearReport')
const NOW = new Date('2027-01-20T17:00:00Z')
const FX = JSON.parse(readFileSync(join(FIX, 'A.json'), 'utf-8')) as {
  cross: CrossTimeline
  facts: YearCalendarFacts
}
const CAL = buildYearCalendar(FX.cross, FX.facts, FX.cross.datesTz, NOW)
const CTX: YearReportOutputContext = { lang: 'en', cross: FX.cross, calendar: CAL }
const A_WRITER = JSON.parse(
  readFileSync(join(FIX, 'A.writer.en.json'), 'utf-8')
) as YearCalendarText
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const raw = (t: unknown) => JSON.stringify(t)

describe('readYearCalendarDraft', () => {
  it('reads plain, fenced and wrapped JSON; anything else is null', () => {
    expect(readYearCalendarDraft(raw(A_WRITER))?.headline).toBe(A_WRITER.headline)
    expect(readYearCalendarDraft('```json\n' + raw(A_WRITER) + '\n```')?.headline).toBe(
      A_WRITER.headline
    )
    expect(readYearCalendarDraft('Here you go:\n' + raw(A_WRITER) + '\nDone.')?.headline).toBe(
      A_WRITER.headline
    )
    expect(readYearCalendarDraft('# Not JSON')).toBeNull()
    expect(readYearCalendarDraft('{"headline": "cut')).toBeNull()
    expect(readYearCalendarDraft('[1, 2]')).toBeNull()
  })

  it('wrong shapes become empty, never strings indexed as arrays', () => {
    const d = readYearCalendarDraft(
      raw({
        headline: 'x',
        sentences: 'not an array',
        stretches: [1, null, { ref: 'cv1' }],
        months: [],
      })
    )!
    expect(d.sentences).toBeUndefined()
    expect(d.stretches).toEqual([{ ref: 'cv1' }])
    expect(d.months).toBeUndefined()
  })
})

describe('judgeYearReportDraft', () => {
  it('clean draft → stored v3 envelope with the engine calendar and no fallbacks', () => {
    const v = judgeYearReportDraft(raw(A_WRITER), CTX)
    expect(v).toMatchObject({ kind: 'store', format: 'v3', fallbacks: [] })
    if (v.kind !== 'store') return
    expect(v.content.startsWith('{"v":3,')).toBe(true)
    const p = parseYearReportContent(v.content)
    expect(p.kind).toBe('v3')
    if (p.kind !== 'v3') return
    expect(p.schemaVersion).toBe(YEAR_CALENDAR_SCHEMA_VERSION)
    expect(p.calendar).toEqual(CAL)
    expect(p.text.headline).toBe(A_WRITER.headline)
    expect(p.lang).toBe('en')
  })

  it('a few failing fields → stored, those fields from the template', () => {
    const t = clone(A_WRITER)
    t.closing = 'Beware this year.'
    t.stretches[1].line = 'Both point the same way on your people.'
    const v = judgeYearReportDraft(raw(t), CTX)
    expect(v).toMatchObject({ kind: 'store', format: 'v3' })
    if (v.kind !== 'store') return
    expect(v.fallbacks.sort()).toEqual(['closing', 'stretches.cv2.line'])
    expect(v.summary).toMatchObject({ fear: 1, agree: 1, failedFields: 2 })
    const p = parseYearReportContent(v.content)
    if (p.kind === 'v3') expect(p.text.closing).toBe(templateYearCalendarText(CAL, 'en').closing)
  })

  it(`${RETRY_FAILED_FIELDS}+ failing fields → one rewrite (paths and kinds only); the rewrite is always stored`, () => {
    const t = clone(A_WRITER)
    t.closing = 'Beware this year.'
    t.stretches.forEach((s) => (s.line = 'Saturn trines your Ascendant.'))
    const first = judgeYearReportDraft(raw(t), CTX)
    expect(first.kind).toBe('retry')
    if (first.kind !== 'retry') return
    expect(first.instruction).toContain('- stretches.cv1.line: jargon')
    expect(first.instruction).toContain('- closing: fear')
    expect(first.instruction).not.toMatch(/Beware|Saturn/)
    const last = judgeYearReportDraft(raw(t), CTX, { final: true })
    expect(last).toMatchObject({ kind: 'store', format: 'v3' })
    if (last.kind === 'store') expect(last.fallbacks).toHaveLength(6)
  })

  it('a true mention of a nearby day in a line does not send a good first draft back', () => {
    const t = clone(A_WRITER)
    t.days.find((d) => d.ref === 'kd14')!.line =
      'Two days after the eclipse, your tightening stretch peaks. Keep what still fits.'
    expect(judgeYearReportDraft(raw(t), CTX)).toMatchObject({
      kind: 'store',
      format: 'v3',
      fallbacks: [],
    })
  })

  it('one card with another ref’s text counts once: stored with that card from the template', () => {
    const t = clone(A_WRITER)
    const i = t.days.findIndex((d) => d.ref === 'kd04')
    const j = t.days.findIndex((d) => d.ref === 'kd10')
    const [a, b] = [t.days[i], t.days[j]]
    t.days[i] = { ...b, ref: 'kd04' }
    t.days[j] = { ...a, ref: 'kd10' }
    const v = judgeYearReportDraft(raw(t), CTX)
    expect(v).toMatchObject({ kind: 'store', format: 'v3' })
    if (v.kind === 'store') expect(v.fallbacks).toHaveLength(8)
  })

  it('cards that fail as another ref’s text → one rewrite line per card, with the reason', () => {
    const t = clone(A_WRITER)
    const texts = t.days.map(({ ref: _r, ...rest }) => rest)
    t.days = t.days.map((d, i) => ({ ref: d.ref, ...texts[(i - 1 + texts.length) % texts.length] }))
    const v = judgeYearReportDraft(raw(t), CTX)
    expect(v.kind).toBe('retry')
    if (v.kind !== 'retry') return
    expect(v.instruction).toContain(
      '- days.kd02: mismatch — the title names another day (Ipchun, the saju new year); the title and line do not name this day (Lunar New Year) — rewrite this whole card for its own ref'
    )
    expect(v.instruction).not.toContain('days.kd02.title')
    // 글쓴이의 글은 되풀이하지 않는다(엔진 이름만).
    expect(v.instruction).not.toMatch(/Your Korean new year/)
  })

  it('not JSON → rewrite; still not JSON on the rewrite → the whole text from templates', () => {
    const first = judgeYearReportDraft('# A year of steady hands', CTX)
    expect(first).toMatchObject({ kind: 'retry', summary: { not_json: 1 } })
    const last = judgeYearReportDraft('# A year of steady hands', CTX, { final: true })
    expect(last).toMatchObject({ kind: 'store', format: 'template', fallbacks: ['*'] })
    if (last.kind !== 'store') return
    const p = parseYearReportContent(last.content)
    if (p.kind === 'v3') expect(p.text).toEqual(templateYearCalendarText(CAL, 'en'))
  })

  it('a JSON object with no usable model text is judged like not JSON (rewrite first, whole template when final)', () => {
    const notJson = judgeYearReportDraft('# Not JSON', CTX, { final: true })
    if (notJson.kind !== 'store') throw new Error('expected store')
    const empties = {
      empty: '{}',
      wrapped: raw({ report: A_WRITER }),
      error: raw({ error: 'could not write the report' }),
      // 서명 이름은 언제나 엔진 것 — 이름만 쓴 초안에는 남는 글이 없다.
      labelOnly: raw({ signature: { label: A_WRITER.signature.label } }),
    }
    for (const [name, text] of Object.entries(empties)) {
      expect(judgeYearReportDraft(text, CTX).kind, name).toBe('retry')
      const last = judgeYearReportDraft(text, CTX, { final: true })
      expect(last, name).toMatchObject({
        kind: 'store',
        format: 'template',
        fallbacks: ['*'],
        summary: { noModelText: 1 },
      })
      if (last.kind === 'store') expect(last.content, name).toBe(notJson.content)
    }
  })

  it('one usable model field is enough to keep the v3 draft (the rest from templates)', () => {
    const v = judgeYearReportDraft(raw({ closing: A_WRITER.closing }), CTX, { final: true })
    expect(v).toMatchObject({ kind: 'store', format: 'v3' })
    if (v.kind !== 'store') return
    expect(v.fallbacks).not.toContain('closing')
    expect(v.summary.noModelText).toBeUndefined()
    const p = parseYearReportContent(v.content)
    if (p.kind === 'v3') expect(p.text.closing).toBe(A_WRITER.closing)
  })

  it('a main path far over ~400 words → rewrite', () => {
    const t = clone(A_WRITER)
    const words = (n: number) => `Make ${Array.from({ length: n - 1 }, () => 'word').join(' ')}.`
    t.sentences = [words(37), words(37), words(37)]
    t.stretches.forEach((s) => {
      s.line = words(26)
      s.do = words(20)
    })
    t.yourCall!.line = words(56)
    const v = judgeYearReportDraft(raw(t), CTX)
    expect(v).toMatchObject({ kind: 'retry', summary: { mainOver: 1 } })
  })

  it('stored text always satisfies the v3 schema', () => {
    for (const draft of [raw(A_WRITER), '{}', 'nope'])
      for (const final of [false, true]) {
        const v = judgeYearReportDraft(draft, CTX, { final })
        if (v.kind === 'store') {
          const p = parseYearReportContent(v.content)
          expect(p.kind).toBe('v3')
          if (p.kind === 'v3') expect(yearCalendarTextSchema.safeParse(p.text).success).toBe(true)
        }
      }
  })
})

// ── v2 저장본(읽기 전용) ──

const V2_CROSS = {
  version: 1,
  targetYear: 2027,
  seasons: [
    { key: 'threshold', from: '2027-01-01', to: '2027-02-02', meetingIds: [] },
    { key: 'spring', from: '2027-02-03', to: '2027-05-04', meetingIds: ['cv1'] },
    { key: 'summer', from: '2027-05-05', to: '2027-08-06', meetingIds: ['cv2'] },
    { key: 'autumn', from: '2027-08-07', to: '2027-11-06', meetingIds: ['dv1'] },
    { key: 'winter', from: '2027-11-07', to: '2028-02-03', meetingIds: [] },
  ],
  meetings: {
    convergences: [
      { id: 'cv1', season: 'spring', area: 'you', sameTexture: true },
      { id: 'cv2', season: 'summer', area: 'work', sameTexture: false },
    ],
    divergences: [{ id: 'dv1', kind: 'sajuCalm', season: 'autumn', month: 7, rank: 1 }],
  },
  keyDates: [
    '2027-02-03',
    '2027-02-06',
    '2027-02-13',
    '2027-04-26',
    '2027-07-24',
    '2027-08-19',
    '2027-11-11',
    '2028-01-24',
  ].map((date, i) => ({ id: `kd0${i + 1}`, date })),
} as unknown as CrossTimeline

const chapter = (season: string, meetRef: string, meet = `In ${season} two clocks meet.`) => ({
  season,
  title: `The ${season} doorway`,
  saju: `Your saju months in ${season} lean on you.`,
  sky: `The sky in ${season} adds one contact.`,
  meet,
  meetRef,
  try: 'Name one small thing to finish.',
})

function good(): YearReportOutput {
  return {
    title: 'Steady Hands, Open Door',
    oneLine: 'A year where your own pace sets the tone.',
    signature: 'Your chart leans on fire while the sky leans on water.',
    threshold:
      'The saju year turns at Ipchun on Feb 3 at 7:46 PM, when 丁未 begins; Lunar New Year is Feb 6 on most US calendars and Seollal is Feb 7.',
    yearFrame: { saju: 'The year pillar.', sky: 'The profection.', meet: 'Both weigh You.' },
    chapters: [
      chapter('spring', 'cv1', 'Both point the same way on You around Feb 13.'),
      chapter('summer', 'cv2', 'Work & money gets two different pulls around Jul 24.'),
      chapter('autumn', 'dv1'),
      chapter('winter', 'none'),
    ],
    keyDates: ['kd01', 'kd02', 'kd03', 'kd05', 'kd04', 'kd06'].map((ref) => ({
      ref,
      title: 'A date to mark',
      note: 'Why it matters for you.',
    })),
    areas: { you: 'You.', people: 'People.', work: 'Work.', home: 'Home.', making: 'Making.' },
    closing: 'A pattern to reflect on, in your own time.',
    shareLine: 'Two clocks, one sun, and a year that is mine.',
  }
}

describe('stored content and the markdown bridge', () => {
  it('v3 → markdown with engine dates, no refs', () => {
    const content = serializeYearReportContent({
      lang: 'en',
      cross: FX.cross,
      calendar: CAL,
      text: A_WRITER,
      fallbacks: [],
    })
    const md = yearReportContentToMarkdown(content, 'en')
    expect(md.startsWith('# Saju and your stars agree most on *work*.')).toBe(true)
    expect(md).toContain('*Feb 3, 2027 – Feb 3, 2028*')
    expect(md).toContain('### How you come across\n\n*Feb 3 – Mar 4 · clear*')
    expect(md).toContain('- **Feb 13** — How you come across.')
    expect(md).toContain('- **Jan 2028** — ')
    expect(md).not.toMatch(/\bcv\d|\bkd\d|"v":3/)
  })

  it('still reads a stored v2 envelope; v1 markdown stays raw', () => {
    const v2 = JSON.stringify({ v: 2, cross: V2_CROSS, text: good() })
    const p = parseYearReportContent(v2)
    expect(p.kind).toBe('v2')
    if (p.kind === 'v2') expect(p.text.title).toBe('Steady Hands, Open Door')
    const md = yearReportContentToMarkdown(v2, 'en')
    expect(
      md.startsWith('# Steady Hands, Open Door\n\n*A year where your own pace sets the tone.*')
    ).toBe(true)
    expect(md).toContain('## Spring · The spring doorway\n\n*Feb 3 – May 4*')
    expect(md).toContain('- **Love & people** — People.')
    expect(parseYearReportContent('# Your 2027 Fire Goat Year\n\nText.')).toEqual({
      kind: 'raw',
      text: '# Your 2027 Fire Goat Year\n\nText.',
    })
  })

  it('an envelope with a broken text is read as raw, not trusted', () => {
    const bad = JSON.stringify({
      v: 3,
      schemaVersion: YEAR_CALENDAR_SCHEMA_VERSION,
      cross: {},
      calendar: {},
      text: { headline: 'x' },
    })
    expect(parseYearReportContent(bad).kind).toBe('raw')
  })

  it('JSON that did not pass the schema, or was cut off, still reads as paragraphs', () => {
    const loose = yearReportContentToMarkdown(
      JSON.stringify({ title: 'Loose', chapters: [{ season: 'spring', saju: 'Saju words.' }] }),
      'en'
    )
    expect(loose).toBe('Loose\n\nSaju words.')
    const cut = yearReportContentToMarkdown(
      '{"title": "Cut \\"here\\"", "oneLine": "Half a sen',
      'en'
    )
    expect(cut).toBe('Cut "here"')
    expect(yearReportContentToMarkdown('# Markdown\n\nText.', 'en')).toBe('# Markdown\n\nText.')
  })
})
