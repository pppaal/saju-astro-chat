/**
 * 신년 리포트 v2 — 글쓴이 JSON 의 모양 · 결정론 검사 · 저장 봉투 · 화면 다리.
 *
 * 두 시계 한 줄(cross)은 작은 가짜: 봄에 수렴 cv1(sameTexture yes), 여름에 cv2(sameTexture no),
 * 가을에 분기 dv1(사주 잔잔), 주요 날짜 후보 kd01–kd08.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import type { CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import {
  REPORT_LIMITS,
  STOCK_PHRASES,
  judgeYearReportDraft,
  parseYearReportContent,
  parseYearReportOutput,
  serializeYearReportContent,
  summarizeYearReportOutputCheck,
  validateYearReportOutput,
  yearReportContentToMarkdown,
  yearReportOutputRetryInstruction,
  type YearReportOutput,
  type YearReportOutputContext,
} from '@/lib/destiny/yearReport/reportSchema'

const CROSS = {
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

const FACTS = [
  'clocks: Ipchun 2027-02-03 19:46 · Lunar New Year on US calendars 2027-02-06 · Seollal in Korea 2027-02-07',
  '[tr:Saturn|trine|Ascendant] exact 2027-02-13 · [tr:Jupiter|trine|MC] exact 2027-07-24',
  'solar return 2027-03-12 14:17',
].join('\n')

const CTX: YearReportOutputContext = {
  factsText: FACTS,
  lang: 'en',
  yearPillar: '丁未',
  targetYear: 2027,
  cross: CROSS,
  birthDate: '1994-03-12',
}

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

const kinds = (o: YearReportOutput, ctx = CTX) =>
  validateYearReportOutput(o, ctx).problems.map((p) => `${p.kind}:${p.detail}`)

describe('parseYearReportOutput', () => {
  it('reads plain JSON, fenced JSON and JSON with a stray sentence around it', () => {
    const raw = JSON.stringify(good())
    expect(parseYearReportOutput(raw).ok).toBe(true)
    expect(parseYearReportOutput('```json\n' + raw + '\n```').ok).toBe(true)
    expect(parseYearReportOutput('Here is the report:\n' + raw + '\nDone.').ok).toBe(true)
  })

  it('not JSON / wrong shape → a reason and issue paths only (no prose in them)', () => {
    expect(parseYearReportOutput('# A markdown report')).toEqual({
      ok: false,
      reason: 'not_json',
      issues: [],
    })
    expect(parseYearReportOutput('{"title": "x", ').ok).toBe(false)
    const { closing: _closing, ...rest } = good()
    const r = parseYearReportOutput(JSON.stringify({ ...rest, oneLine: 'x'.repeat(400) }))
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.reason).toBe('schema')
      expect(r.issues).toEqual(
        expect.arrayContaining(['oneLine: too_big', 'closing: invalid_type'])
      )
    }
  })

  it('is lenient on counts (the validator decides) and strips unknown keys', () => {
    const o = { ...good(), chapters: good().chapters.slice(0, 3), extra: 'ignored' }
    const r = parseYearReportOutput(JSON.stringify(o))
    expect(r.ok).toBe(true)
    if (r.ok) expect('extra' in r.data).toBe(false)
  })
})

describe('validateYearReportOutput', () => {
  it('a report that follows the timeline passes', () => {
    const c = validateYearReportOutput(good(), CTX)
    expect(c.problems).toEqual([])
    expect(c.ok).toBe(true)
  })

  it('chapters: exactly spring → winter', () => {
    const o = good()
    o.chapters = [o.chapters[1], o.chapters[0], o.chapters[2], o.chapters[3]]
    expect(kinds(o)).toContain('chapters:summer,spring,autumn,winter')
    expect(kinds({ ...good(), chapters: good().chapters.slice(0, 3) })).toContain(
      'chapters:spring,summer,autumn'
    )
  })

  it("meetRef must be one of that season's ids; none is not allowed where a convergence sits", () => {
    const o = good()
    o.chapters[0].meetRef = 'none'
    o.chapters[2].meetRef = '[cv1]'
    expect(kinds(o)).toEqual(
      expect.arrayContaining(['meet_ref:spring:none', 'meet_ref:autumn:cv1'])
    )
    const ok = good()
    ok.chapters[3].meetRef = 'NONE'
    expect(kinds(ok)).toEqual([])
  })

  it('"same direction" only for a convergence whose textures match (a negation is fine)', () => {
    const o = good()
    o.chapters[1].meet = 'Both point the same way on Work & money.'
    expect(kinds(o)).toContain('same_direction:summer')
    o.chapters[1].meet = 'They do not point the same way; it is a tension to work with.'
    expect(kinds(o)).toEqual([])
  })

  it('key dates: candidate ids only, no repeats, 6–9 of them', () => {
    const o = good()
    o.keyDates = [...o.keyDates, { ref: 'kd99', title: 'x', note: 'y' }, { ...o.keyDates[0] }]
    expect(kinds(o)).toEqual(
      expect.arrayContaining(['key_dates:unknown:kd99', 'key_dates:duplicate:kd01'])
    )
    expect(kinds({ ...good(), keyDates: good().keyDates.slice(0, 5) })).toContain(
      'key_dates:count:5'
    )
  })

  it('dates, clocks and characters must come from the facts', () => {
    const o = good()
    o.chapters[0].sky = 'Saturn turns exact on Mar 13 at 9:15 PM, quietly.'
    o.areas.home = 'Your day pillar 丁酉 and 입춘.'
    expect(kinds(o)).toEqual(
      expect.arrayContaining([
        'date:Mar 13',
        'clock:9:15 PM',
        'cjk:丁酉',
        'hangul:hangul in EN text',
      ])
    )
  })

  it('fear and guarantee words, stock sentences and stock or year titles are problems', () => {
    const o = good()
    o.closing = 'This is definitely your year. These are tendencies to reflect on, not certainties.'
    o.chapters[2].title = 'Making and Opportunities'
    o.title = 'Your 2027 Fire Goat Year'
    const k = kinds(o)
    expect(k).toEqual(
      expect.arrayContaining([
        'fear:closing:definitely',
        `stock:${STOCK_PHRASES[2]}`,
        'title:chapters.2.title:stock',
        'title:title:stock',
        'title:title:year-name',
      ])
    )
  })

  it('internal markers in prose are problems; shareLine carries no dates, years or links', () => {
    const o = good()
    o.chapters[0].meet = 'See [cv1] and kd03 for the sameTexture flag.'
    o.shareLine = 'Born 1994, my year opens Feb 3 — https://example.com'
    expect(kinds(o)).toEqual(
      expect.arrayContaining(['marker:chapters.0.meet', 'share_line:date-or-number'])
    )
  })

  it('length, "will", pillar placement and rest-window wording are warnings only', () => {
    const o = good()
    o.oneLine = 'x '.repeat(REPORT_LIMITS.oneLine)
    o.closing = 'You will rest. 丁未 again.'
    o.threshold = 'The year turns at Ipchun.'
    o.chapters[2].try = 'Treat it as a rest window.'
    const c = validateYearReportOutput(o, CTX)
    expect(c.problems).toEqual([])
    expect(c.warnings.map((w) => `${w.kind}:${w.detail}`)).toEqual(
      expect.arrayContaining([
        'field_length:oneLine',
        'will:1',
        'pillar_place:closing',
        'rest_window:autumn',
      ])
    )
  })

  it('log summary is counts only; the retry instruction names what to fix', () => {
    const o = good()
    o.chapters[0].sky = 'Saturn turns exact on Mar 13.'
    o.chapters[0].meetRef = 'none'
    const c = validateYearReportOutput(o, CTX)
    const sum = summarizeYearReportOutputCheck(c)
    expect(sum).toMatchObject({ date: 1, meet_ref: 1 })
    expect(JSON.stringify(sum)).not.toMatch(/Mar|spring/)
    const en = yearReportOutputRetryInstruction(c, 'en', ['oneLine: too_big'])
    expect(en).toContain('dates not in the facts: Mar 13')
    expect(en).toContain('spring:none')
    expect(en).toContain('JSON shape problems: oneLine: too_big')
    expect(en).toMatch(/output only the one JSON object/)
    expect(yearReportOutputRetryInstruction(c, 'ko')).toContain('사실에 없는 날짜: Mar 13')
  })
})

describe('judgeYearReportDraft', () => {
  it('valid JSON that passes → stored as the v2 envelope', () => {
    const v = judgeYearReportDraft(JSON.stringify(good()), CTX)
    expect(v.kind).toBe('store')
    if (v.kind === 'store') {
      expect(v.format).toBe('v2')
      const env = JSON.parse(v.content)
      expect(env).toMatchObject({ v: 2, cross: CROSS, text: { title: 'Steady Hands, Open Door' } })
    }
  })

  it('valid JSON with problems → retry with an instruction', () => {
    const o = good()
    o.chapters[0].meetRef = 'none'
    const v = judgeYearReportDraft(JSON.stringify(o), CTX)
    expect(v.kind).toBe('retry')
    if (v.kind === 'retry') expect(v.summary).toMatchObject({ meet_ref: 1 })
  })

  it('not JSON → safe fallback stores the raw text, unless it has dates outside the facts', () => {
    const raw = '# A year of steady hands\n\nThe saju year turns at Ipchun on Feb 3.'
    const v = judgeYearReportDraft(raw, CTX)
    expect(v).toMatchObject({ kind: 'store', format: 'raw', content: raw })
    if (v.kind === 'store') expect(v.summary).toMatchObject({ raw_not_json: 1 })
    const bad = judgeYearReportDraft('# A year\n\nSomething on Mar 13.', CTX)
    expect(bad.kind).toBe('retry')
    if (bad.kind === 'retry') expect(bad.instruction).toContain('Mar 13')
  })
})

describe('stored content and the markdown bridge', () => {
  it('round-trips the envelope; v1 markdown stays raw', () => {
    const content = serializeYearReportContent(CROSS, good())
    const p = parseYearReportContent(content)
    expect(p.kind).toBe('v2')
    if (p.kind === 'v2') expect(p.text.title).toBe('Steady Hands, Open Door')
    expect(parseYearReportContent('# Your 2027 Fire Goat Year\n\nText.')).toEqual({
      kind: 'raw',
      text: '# Your 2027 Fire Goat Year\n\nText.',
    })
  })

  it('v2 → markdown with engine dates: season ranges and key dates sorted by the engine date', () => {
    const md = yearReportContentToMarkdown(serializeYearReportContent(CROSS, good()), 'en')
    expect(
      md.startsWith('# Steady Hands, Open Door\n\n*A year where your own pace sets the tone.*')
    ).toBe(true)
    expect(md).toContain('## Spring · The spring doorway\n\n*Feb 3 – May 4*')
    expect(md).toContain('## Winter · The winter doorway\n\n*Nov 7 – Feb 3, 2028*')
    expect(md).toContain('**Where they meet.** Both point the same way on You around Feb 13.')
    // kd05(Jul 24) 이 kd04(Apr 26) 앞에 왔어도 화면은 엔진 날짜 순
    const at = (s: string) => md.indexOf(s)
    expect(at('- **Apr 26**')).toBeGreaterThan(0)
    expect(at('- **Apr 26**')).toBeLessThan(at('- **Jul 24**'))
    expect(md).toContain('- **Love & people** — People.')
    expect(md).not.toMatch(/kd0|cv1|"v":2/)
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
