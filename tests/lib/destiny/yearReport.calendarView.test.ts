/**
 * 신년 리포트 v3 화면 모델 — 저장된 엔진 달력(+글) → 화면 모델(buildYearCalendarView), /2027 무료
 * 미리보기(buildYearPreviewView), "지금"(nextUpRows · defaultMonthKey · todayInTz).
 * 고정 엔진 출력(tests/fixtures/yearReport/{A,B,C}.json)과 A 의 손으로 쓴 글(A.writer.en.json)로 본다.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { buildYearCalendar, type YearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView, buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'
import {
  defaultMonthKey,
  nextUpRows,
  todayInTz,
  type YearCalendarView,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import type { YearCalendarText } from '@/lib/destiny/yearReport/reportSchema'

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))
const FX = { A: fx('A.json'), B: fx('B.json'), C: fx('C.json') }
const TEXT_A = fx('A.writer.en.json') as YearCalendarText
const cal = (p: 'A' | 'B' | 'C'): YearCalendar =>
  buildYearCalendar(FX[p].cross, FX[p].facts, FX[p].cross.datesTz, NOW)
const view = (p: 'A' | 'B' | 'C', text: YearCalendarText | null = null, lang: 'en' | 'ko' = 'en') =>
  buildYearCalendarView({ calendar: cal(p), text, lang, uidBase: 'ckrep0001' })

const HANGUL = /[가-힣]/
const HANJA = /[一-鿿]/

/** 본문 글 칸(태그 · 인장 · 한자 줄을 뺀 것)만 모은다. */
function mainStrings(v: YearCalendarView): string[] {
  const out: string[] = [v.yearRangeLabel, ...v.headline.map((h) => h.text), ...v.sentences]
  for (const s of v.stretches) out.push(s.title, s.line, s.do, s.whySaju, s.whySky, s.pill)
  for (const d of Object.values(v.days)) out.push(d.title, d.line, d.whySaju, d.whySky)
  for (const m of v.months) out.push(m.line, m.try)
  out.push(v.carry.line, v.signature.label, v.signature.line, v.signature.why, v.closing)
  return out.filter((x): x is string => typeof x === 'string')
}

describe('buildYearCalendarView (stored v3 report → screen)', () => {
  it('A with the written text: the writer’s titles, the engine’s dates and the three dates to circle', () => {
    const v = view('A', TEXT_A)
    expect(v.year).toBe(2027)
    expect(v.stretches.map((s) => s.title)).toEqual(TEXT_A.stretches.map((s) => s.title))
    expect(v.stretches.map((s) => [s.ref, s.tone, s.from, s.to])).toEqual([
      ['cv1', 'clear', '2027-02-03', '2027-03-04'],
      ['cv2', 'mixed', '2027-04-04', '2027-05-04'],
      ['cv3', 'mixed', '2027-06-14', '2027-07-06'],
      ['cv4', 'clear', '2027-07-09', '2027-08-06'],
      ['cv5', 'clear', '2027-08-07', '2027-09-02'],
    ])
    expect(v.top3.map((t) => v.days[t.ref].date)).toEqual([
      '2027-02-13',
      '2027-07-24',
      '2027-08-19',
    ])
    expect(v.counts).toMatchObject({ stretches: 5, calls: 3, days: 12, top3: 3 })
    expect(v.months).toHaveLength(14)
    expect(v.months[0].key).toBe('2027-01')
    expect(v.months[13].key).toBe('2028-02')
    expect(v.readMinutes).toBeGreaterThanOrEqual(1)
    expect(v.readMinutes).toBeLessThanOrEqual(3)
  })

  it('every marked day in the order is a day the engine marked, in date order', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const v = view(p)
      expect(v.order).toEqual(c.days.map((d) => d.ref))
      const dates = v.order.map((r) => v.days[r].date)
      expect([...dates].sort()).toEqual(dates)
    }
  })

  it('add-to-calendar files: stable UIDs from the report id, the birthday is never in a file', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const v = view(p)
      const birthday = Object.values(v.days).filter((d) => d.kind === 'birthday')
      for (const d of birthday) expect(d.ics).toBeNull()
      expect(v.files.birthdayLeftOut).toBe(birthday.length > 0)
      const uids = v.files.all.map((e) => e.uid)
      expect(new Set(uids).size).toBe(uids.length)
      for (const u of uids) expect(u).toMatch(/^ckrep0001-[a-z0-9]+-2027@destinypal\.com$/)
      expect(v.files.all).toHaveLength(v.counts.daysInFiles + v.counts.stretchesInFiles)
      // 생일(태어난 달·날)은 파일 어디에도 — 날짜로도 — 없다.
      for (const d of birthday) {
        expect(JSON.stringify(v.files)).not.toContain(d.date.replace(/-/g, ''))
        expect(JSON.stringify(v.files)).not.toContain(d.dateShort)
      }
    }
  })

  it('the Korean new year is a timed event (the engine’s UTC instant); stretches are all-day', () => {
    const v = view('A', TEXT_A)
    const ny = v.days.kd01
    expect(ny.kind).toBe('new')
    expect(ny.ics?.allDay).toBe(false)
    expect(ny.ics?.start).toMatch(/^20270204T0\d{5}Z$/)
    const s = v.stretches[0].ics
    expect(s).toMatchObject({ allDay: true, start: '20270203', end: '20270305' })
  })

  it('no text (another language or missing) → every field from the deterministic templates', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const v = view(p, null)
      for (const s of v.stretches) {
        expect(s.title.length).toBeGreaterThan(0)
        expect(s.line.length).toBeGreaterThan(0)
      }
      expect(v.sentences.length).toBeGreaterThan(0)
      expect(v.closing.length).toBeGreaterThan(0)
    }
  })

  it('main text has no Hangul or Hanja in English (they live only in the small tags and the seal)', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const v = view(p, p === 'A' ? TEXT_A : null)
      for (const t of mainStrings(v)) {
        expect(t, t).not.toMatch(HANGUL)
        expect(t, t).not.toMatch(HANJA)
      }
      expect(v.seal.join('')).toMatch(HANJA)
    }
  })

  it('the share card carries no birth data (no birthday, no dates, no times)', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const v = view(p)
      const s = JSON.stringify(v.share)
      for (const d of Object.values(v.days).filter((x) => x.kind === 'birthday')) {
        expect(s).not.toContain(d.date)
        expect(s).not.toContain(d.dateShort)
      }
      expect(s).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}/)
      expect(v.share.footer.toLowerCase()).toContain('destinypal')
    }
  })

  it('ko view keeps ko/en pairs (pill labels in Korean)', () => {
    const v = view('B', null, 'ko')
    expect(v.lang).toBe('ko')
    expect(v.stretches[0].pill).toMatch(HANGUL)
  })
})

describe('buildYearPreviewView (/2027 free preview)', () => {
  it('shows the count, the new year in the viewer’s time and only the first stretch', () => {
    const c = cal('A')
    const pv = buildYearPreviewView(c, 'en')
    expect(pv.count).toBe(c.stretches.length)
    expect(pv.newYear).toMatchObject({
      dateLong: 'Wednesday, Feb 3',
      time: '7:46\u00a0PM',
      koreaDate: 'Feb 4',
    })
    expect(pv.first?.ref).toBe('cv1')
    expect(Object.keys(pv.days)).toEqual(pv.first?.peak ? [pv.first.peak.ref] : [])
    expect(pv.counts).toEqual({
      more: c.stretches.length - 1,
      calls: c.calls.length,
      days: c.days.length,
    })
  })

  it('locked months show grey cells only — no tone, no title of a paid stretch', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const pv = buildYearPreviewView(c, 'en')
      const first = c.stretches[0]
      for (const m of pv.locked)
        for (const cell of m.cells) {
          if (!cell.tone) continue
          // 벽의 회색은 잠긴 구간만 — 첫 구간(무료)은 위 카드 · 2월 달력에 있어 벽에선 칠하지 않는다.
          const inFirst = first && cell.date >= first.from && cell.date <= first.to
          expect(inFirst, `${p} ${cell.date}`).toBeFalsy()
          expect(cell.tone, `${p} ${cell.date}`).toBe('lockd')
          expect(cell.ref).toBeNull()
        }
      const s = JSON.stringify(pv)
      const v = buildYearCalendarView({ calendar: c, text: null, lang: 'en', uidBase: 'x' })
      for (const st of v.stretches.slice(1)) expect(s).not.toContain(st.do)
      expect(s).not.toContain('"yourCall"')
    }
  })

  it('the locked wall covers the whole saju year, so every locked stretch shows up as gray weeks', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const pv = buildYearPreviewView(c, 'en')
      expect(pv.locked.length, p).toBeGreaterThanOrEqual(12)
      expect(pv.locked[0].key).toBe(c.clocks.ipchun.date.slice(0, 7))
      const cells = pv.locked.flatMap((m) => m.cells)
      for (const st of c.stretches.slice(1))
        expect(
          cells.some((x) => x.date >= st.from && x.date <= st.to && x.tone === 'lockd'),
          `${p} ${st.ref}`
        ).toBe(true)
    }
    // C 의 마지막 두 구간(10~12월)도 보인다.
    const pc = buildYearPreviewView(cal('C'), 'en')
    expect(pc.locked.map((m) => m.key)).toEqual(
      expect.arrayContaining(['2027-10', '2027-11', '2027-12'])
    )
  })

  it('tells an unknown-birth-time buyer the limits before they pay (and says nothing when nothing is missing)', () => {
    const pb = buildYearPreviewView(cal('B'), 'en')
    expect(pb.unknown?.title).toBe('Without your birth time')
    // 전문 용어 목록이 아니라, 이 사람에게 무엇이 흔들리는지(엔진 데이터에서) 쉬운 말로.
    expect(pb.unknown?.line).toBe(
      '2 of your 3 circled dates are rough and can move a week or more. ' +
        'The Sep–Oct key weeks for home and family hang on your Moon, so they are only a maybe; they can move by weeks or months. ' +
        "Saju can't read your ideas side (it sits in the hour you were born). " +
        'Adding your birth time may change the bars above and “You, in one picture” further down.'
    )
    // 첫 화면 밖으로 옮긴 그림을 '나의 그림'이라고만 부르지 않고, 만난다는 말도 쓰지 않는다.
    expect(pb.unknown?.line).not.toMatch(/your one picture|meet/)
    expect(pb.unknown?.line).not.toMatch(/rising sign|houses|hour column|day column|Moon's exact/)
    // 범위 말은 리포트와 같다(빠른 점 = 한 주 이상, 달 = 몇 주에서 몇 달).
    const b = view('B')
    expect(b.unknown!.items.map((i) => i.text).join(' ')).toMatch(/weeks or months/)
    // 대강인 정점(빠른 점)은 하루가 아니라 그 앞뒤 몇 주에 동그라미 — 미리보기와 리포트의 할 일이 같다.
    const cv1 = b.stretches.find((s) => s.ref === 'cv1')!
    expect(cv1.do).toMatch(/Circle the weeks around Apr 9\.$/)
    expect(b.stretches.find((s) => s.ref === 'cv3')!.do).toMatch(/ Circle Jul \d+\.$/)
    expect(view('B', null, 'ko').stretches.find((s) => s.ref === 'cv1')!.do).toMatch(
      /앞뒤 몇 주에 동그라미/
    )
    const ko = buildYearPreviewView(cal('B'), 'ko').unknown!
    expect(ko.title).toBe('태어난 시각이 없으면')
    expect(ko.line).toMatch(/3개 중 2개는 대강이라 한 주 이상/)
    expect(ko.line).toMatch(/9–10월 집과 가족 구간은 달에 걸려 있어 '아마'/)
    const ca = cal('A')
    expect(buildYearPreviewView(ca, 'en').unknown).toEqual(
      ca.unknown ? expect.objectContaining({ title: ca.unknown.title.en }) : null
    )
  })

  it('the signature name is the engine’s, the same on the preview and the paid report', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const pv = buildYearPreviewView(c, 'en')
      const written = {
        ...buildYearCalendarView({ calendar: c, text: null, lang: 'en', uidBase: 'x' }),
      }
      expect(written.signature.label, p).toBe(pv.signature.label)
      expect(written.share.label, p).toBe(pv.signature.label)
    }
    // 글쓴이가 다른 이름을 써도 화면 · 공유 카드는 엔진 이름.
    const a = cal('A')
    const odd = { ...TEXT_A, signature: { ...TEXT_A.signature, label: 'Iron and tide' } }
    const va = buildYearCalendarView({ calendar: a, text: odd, lang: 'en', uidBase: 'x' })
    expect(va.signature.label).toBe(buildYearPreviewView(a, 'en').signature.label)
    expect(va.share.label).toBe(va.signature.label)
  })
})

describe('now: nextUpRows · defaultMonthKey · todayInTz', () => {
  const v = view('A', TEXT_A)

  it('before the year: the first stretch (“starts …” + what to do) and the next marked day; the month list opens on this month or the first marked one', () => {
    const rows = nextUpRows(v, '2027-01-20')
    expect(rows.map((r) => r.kind)).toEqual(['span', 'day'])
    const cv1 = v.stretches.find((s) => s.ref === 'cv1')!
    expect(rows[0]).toMatchObject({
      kind: 'span',
      anchor: 'yr-cv1',
      sub: 'Next stretch, starts Feb 3',
      do: cv1.do,
      note: null,
    })
    expect(rows[1]).toMatchObject({ kind: 'day', ref: 'kd01', label: 'Next up' })
    expect(defaultMonthKey(v, '2027-01-20')).toBe('2027-01')
    expect(defaultMonthKey(v, '2026-12-12')).toBe('2027-02')
  })

  it('between stretches: the next stretch with its start date and its one thing to do', () => {
    const rows = nextUpRows(v, '2027-03-20')
    const cv2 = v.stretches.find((s) => s.ref === 'cv2')!
    expect(rows[0]).toMatchObject({
      kind: 'span',
      anchor: 'yr-cv2',
      sub: 'Next stretch, starts Apr 4',
      do: cv2.do,
    })
    expect(rows.filter((r) => r.kind === 'day')).toHaveLength(1)
  })

  it('after the year: nothing left (the card says the year is complete)', () => {
    expect(nextUpRows(v, '2028-03-01')).toEqual([])
  })

  it('inside a stretch: the stretch row (“Now, until …” + the one thing to do) and the next marked day', () => {
    const rows = nextUpRows(v, '2027-07-15')
    const cv4 = v.stretches.find((s) => s.ref === 'cv4')!
    expect(rows[0]).toMatchObject({
      kind: 'span',
      anchor: 'yr-cv4',
      sub: 'Now, until Aug 6',
      do: cv4.do,
    })
    expect(cv4.do).not.toBe('')
    expect(rows[1]).toMatchObject({ kind: 'day', ref: 'kd10' })
    expect(defaultMonthKey(v, '2027-07-15')).toBe('2027-07')
  })

  it('inside a your-call stretch: the row carries the your-call action (never empty)', () => {
    const span = v.spans.find((s) => s.kind === 'call')!
    expect(span).toBeTruthy()
    const rows = nextUpRows(v, span.from)
    expect(rows[0]).toMatchObject({ kind: 'span', anchor: 'yr-yourcall', do: v.yourCall!.do })
    expect(v.yourCall!.do).not.toBe('')
    // 두 당김("사주는 X, 별은 Y")이 첫 화면에 — "어느 쪽"이 무엇인지 보인다.
    const r0 = rows[0] as Extract<(typeof rows)[number], { kind: 'span' }>
    expect(r0.note).toMatch(/^(Saju|Your stars)/)
    expect(v.yourCall!.spans.find((s) => s.ref === span.ref)?.pulls).toBe(r0.note)
  })

  it('B: every your-call span says what the two pulls are, in plain words', () => {
    const b = view('B')
    expect(b.yourCall!.spans.map((s) => s.pulls)).toEqual([
      'Saju points at your work, your stars at home and family.',
      'Saju points at home and family, your stars at your ideas.',
    ])
    for (const s of b.yourCall!.spans) expect(s.pulls).not.toMatch(/split|skyQuiet|sajuCalm/)
  })

  it('a marked day today is labeled Today', () => {
    const rows = nextUpRows(v, '2027-02-13')
    const day = rows.find((r) => r.kind === 'day')
    expect(day).toMatchObject({ ref: 'kd04', label: 'Today', when: null })
  })

  it('a marked day ahead says how far off it is (its own "today/tonight" line is for the day itself); a day past the year carries its year', () => {
    const before = nextUpRows(v, '2027-01-20').find((r) => r.kind === 'day')
    expect(before).toMatchObject({ ref: 'kd01', label: 'Next up', when: 'In 2 weeks' })
    expect(nextUpRows(v, '2027-02-02').find((r) => r.kind === 'day')).toMatchObject({
      ref: 'kd01',
      when: 'Tomorrow',
    })
    expect(nextUpRows(v, '2027-01-28').find((r) => r.kind === 'day')).toMatchObject({
      when: 'In 6 days',
    })
    const late = nextUpRows(v, '2027-10-15').find((r) => r.kind === 'day')
    expect(late).toMatchObject({ ref: 'end', label: 'After that' })
    expect(v.days.end.date.startsWith('2028')).toBe(true)
    expect((late as { when: string }).when).toBe(`In 4 months · ${v.days.end.dateShort}, 2028`)
    const ko = view('A', null, 'ko')
    expect(nextUpRows(ko, '2027-10-15').find((r) => r.kind === 'day')).toMatchObject({
      when: `4달 뒤 · 2028년 ${ko.days.end.dateShort}`,
    })
  })

  it('todayInTz uses the report time zone', () => {
    const late = new Date('2027-02-04T03:30:00Z')
    expect(todayInTz(late, 'America/Los_Angeles')).toBe('2027-02-03')
    expect(todayInTz(late, 'Asia/Seoul')).toBe('2027-02-04')
  })
})
