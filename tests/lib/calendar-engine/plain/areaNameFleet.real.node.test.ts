/**
 * 한 영역 = 한 이름 — EN 캘린더 어디서도 'ideas and making' 이 나오지 않는다(실사이트 후속).
 *
 * #1736 이 그날 문장만 'Your saju brings up ideas and creative work that day: …' 로 바꿔, 같은 날 근거 카드는
 * 'Both land on ideas and making' · 'birth-hour Dragon (ideas and making)' 이라 한 영역이 두 이름이었다.
 * 이제 그날 문장 · 근거 카드(사주 줄 · 점성 줄 · Do they agree?) · 'Your chart in plain words' · Chart details ·
 * .ics 메모가 모두 'ideas and creative work' 하나다.
 *
 * 진짜 경로(buildNatalContext → buildCalendar → assembleMonthTiers → plainMonthFromAssembled)로 합성 출생
 * 6명 × 두 달(2026-12 · 2027-01)의 EN 출력 전부를 본다. 오늘이 아닌 날의 글은 화면이 'today' → 'that day'
 * (undateText)로 바꿔 보이므로 그 글도 본다.
 *
 * 합성 출생만 쓴다(Austin 1992-03-14 08:30 포함).
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleMonthTiers } = await import('@/app/calendar/assembleTiers')
const { plainMonthFromAssembled, plainNatalOf, balanceStableFor } =
  await import('@/app/calendar/plainMonthServer')
const { undateText } = await import('@/lib/calendar-engine/derivers/datedText')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>

const NOW = new Date('2026-12-18T15:00:00Z')

interface Birth {
  birthDate: string
  birthTime: string
  birthTimeUnknown?: boolean
  gender: 'male' | 'female'
  latitude: number
  longitude: number
  timeZone: string
}

const FLEET: Record<string, Birth> = {
  'Austin 1992-03-14 08:30': {
    birthDate: '1992-03-14',
    birthTime: '08:30',
    gender: 'female',
    latitude: 30.26715,
    longitude: -97.74306,
    timeZone: 'America/Chicago',
  },
  sample: { ...SAMPLE_BIRTH },
  'LA 1999 (time unknown)': {
    birthDate: '1999-08-30',
    birthTime: '12:00',
    birthTimeUnknown: true,
    gender: 'male',
    latitude: 34.0522,
    longitude: -118.2437,
    timeZone: 'America/Los_Angeles',
  },
  'Chicago 1994-03-12 (time unknown)': {
    birthDate: '1994-03-12',
    birthTime: '12:00',
    birthTimeUnknown: true,
    gender: 'female',
    latitude: 41.8781,
    longitude: -87.6298,
    timeZone: 'America/Chicago',
  },
  'Miami 2003': {
    birthDate: '2003-04-17',
    birthTime: '08:05',
    gender: 'female',
    latitude: 25.7617,
    longitude: -80.1918,
    timeZone: 'America/New_York',
  },
  'Seattle 1972': {
    birthDate: '1972-11-03',
    birthTime: '23:40',
    gender: 'male',
    latitude: 47.6062,
    longitude: -122.3321,
    timeZone: 'America/Los_Angeles',
  },
}
const MONTHS = ['2026-12', '2027-01']

async function plainMonth(birth: Birth, ym: string): Promise<PlainMonth> {
  const tu = !!birth.birthTimeUnknown
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const natal = await buildNatalContext({ ...birth, now: NOW })
  const cells = await buildCalendar(
    natal,
    { start: `${ym}-01T00:00:00.000Z`, end: `${ym}-${last}T23:59:59.999Z`, granularity: 'day' },
    { includeEvidence: false }
  )
  const a = await assembleMonthTiers({
    natal,
    cells,
    lang: 'en',
    birthYear: Number(birth.birthDate.slice(0, 4)),
    targetYear: y,
    targetMonth: m,
    targetDay: 1,
    targetDayIso: `${ym}-01`,
    sex: birth.gender === 'male' ? '남' : '여',
    birthDisplay: '',
    whoBirthLine: '',
    place: '',
    focusDayCell: null,
    now: NOW,
    scope: 'month',
  })
  return plainMonthFromAssembled({
    locale: 'en',
    month: a.month,
    cells,
    dayMasterStem: a.user.ilgan.hanja,
    timeZone: birth.timeZone,
    timeUnknown: tu,
    balanceStable: balanceStableFor(birth, tu),
    natal: plainNatalOf(natal, birth, tu),
  })
}

/** 출력 안의 모든 글(문자열 잎) — 경로와 함께. */
function strings(
  v: unknown,
  path = '',
  out: Array<[string, string]> = []
): Array<[string, string]> {
  if (typeof v === 'string') out.push([path, v])
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) strings(x, path ? `${path}.${k}` : k, out)
  return out
}

const OLD_NAME =
  /ideas (and|&) making|ideas-and-making|ideas and what you make|making (that day|today)\b/i
const NEW_NAME = /ideas and creative work/i

const built: Array<{ who: string; ym: string; plain: PlainMonth }> = []

describeRealEphemeris(
  "one name for the 'making' area across the EN calendar (6 synthetic births × 2 months)",
  () => {
    beforeAll(async () => {
      for (const [who, b] of Object.entries(FLEET))
        for (const ym of MONTHS) built.push({ who, ym, plain: await plainMonth(b, ym) })
    }, 300_000)

    it("no EN calendar text says 'ideas and making' (day line, evidence card, chart row, details, .ics note)", () => {
      expect(built).toHaveLength(12)
      const bad: string[] = []
      let texts = 0
      for (const { who, ym, plain } of built) {
        for (const [path, s] of strings(plain)) {
          texts++
          for (const t of [s, undateText(s, false)])
            if (OLD_NAME.test(t)) bad.push(`${who} ${ym} ${path}: ${t.slice(0, 160)}`)
        }
      }
      expect(texts).toBeGreaterThan(5_000)
      expect(bad.slice(0, 10)).toEqual([])
    })

    it("the area still shows up, as 'ideas and creative work', in each place the old name used to be", () => {
      const seen = { line: 0, agree: 0, card: 0, chart: 0 }
      for (const { plain } of built) {
        for (const d of plain.days) {
          if (NEW_NAME.test(d.line ?? '')) seen.line++
          for (const a of d.ev?.agree ?? []) if (NEW_NAME.test(a)) seen.agree++
          for (const [, s] of strings(d.ev?.groups ?? [])) if (NEW_NAME.test(s)) seen.card++
        }
        for (const [, s] of strings(plain.chart ?? {})) if (NEW_NAME.test(s)) seen.chart++
      }
      // 그날 문장 · Do they agree? · 근거 카드 줄 · 'Your chart in plain words' 의 시주 괄호 — 모두 새 이름으로 나온다.
      expect(seen.line, JSON.stringify(seen)).toBeGreaterThan(0)
      expect(seen.agree, JSON.stringify(seen)).toBeGreaterThan(0)
      expect(seen.card, JSON.stringify(seen)).toBeGreaterThan(0)
      expect(seen.chart, JSON.stringify(seen)).toBeGreaterThan(0)
    })

    it("Austin 1992-03-14 08:30: the chart row reads 'birth-hour Dragon (ideas and creative work)'", () => {
      const austin = built.find((b) => b.who.startsWith('Austin') && b.ym === '2026-12')!.plain
      const row = strings(austin.chart ?? {})
        .map(([, s]) => s)
        .find((s) => /birth-hour/.test(s))
      expect(row).toContain('birth-hour Dragon (ideas and creative work)')
    })

    it('sentences that carry the area name still read as whole sentences', () => {
      const bad: string[] = []
      for (const { who, ym, plain } of built) {
        for (const [path, s] of strings(plain)) {
          if (!NEW_NAME.test(s)) continue
          for (const t of [s, undateText(s, false)]) {
            if (
              / {2,}|\(\s*\)|\bundefined\b|\bnull\b|ideas and creative work (work|making)\b|\b(\w+) \2\b/i.test(
                t
              )
            )
              bad.push(`${who} ${ym} ${path}: ${t}`)
          }
        }
      }
      expect(bad.slice(0, 10)).toEqual([])
    })
  }
)
