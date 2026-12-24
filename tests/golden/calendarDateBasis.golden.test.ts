/**
 * Calendar date basis (owner option D) on the real engine (Swiss Ephemeris).
 *
 *  1. Birth-zone goldens: when days are counted where the person was born, the month cells, the
 *     evidence cell, the month tier and the PlainMonth are byte-identical to the branch before the
 *     date basis (tests/golden/calendar-date-basis-golden.json). The server path with the birth
 *     zone as the counting zone gives the same PlainMonth.
 *  2. A Seoul-born viewer in Los Angeles: 'today', the moon phase and season dates, the smoother
 *     hours and the Clock row follow Los Angeles time; the birth chart (pillars, natal sky) stays
 *     Seoul. The .ics notes carry the Los Angeles dates.
 *
 * Synthetic people only: the sample person (1995-02-09 06:40, Seoul) and a made-up Los Angeles
 * birth without a time (1999-08-30).
 *
 * @vitest-environment node
 */
import { createHash } from 'node:crypto'
import { it, expect, vi } from 'vitest'
import type { PlainMonth, PlainReason } from '@/lib/calendar-engine/plain/plainTypes'
import golden from './calendar-date-basis-golden.json'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

// 요청 밖에서 돈다 — 로케일은 en(제품이 EN 전용이기도 하다).
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
// 페이지 로더의 가드(게스트 override 속도 제한)가 요청 헤더를 읽는다 — 빈 요청.
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))

// 메모리 DB — 캐시 읽기 · 쓰기가 실패 없이 돈다(JSON 왕복).
const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }))
vi.mock('@/lib/db/prisma', () => {
  const k = (w: {
    birthKey?: string
    birthKey_monthKey?: { birthKey: string; monthKey: string }
  }) =>
    w.birthKey_monthKey
      ? `cell|${w.birthKey_monthKey.birthKey}|${w.birthKey_monthKey.monthKey}`
      : `natal|${w.birthKey}`
  const model = () => ({
    findUnique: async ({ where }: { where: Parameters<typeof k>[0] }) => {
      const v = store.get(k(where))
      return v ? JSON.parse(v) : null
    },
    upsert: async ({ where, create }: { where: Parameters<typeof k>[0]; create: unknown }) => {
      store.set(k(where), JSON.stringify(create))
      return create
    },
  })
  return { prisma: { natalContextCache: model(), calendarBuildCache: model() }, Prisma: {} }
})

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleMonthTiers } = await import('@/app/calendar/assembleTiers')
const { CALENDAR_ENGINE_VERSION } = await import('@/lib/cache/engineVersions')
const { cellLocationFor } = await import('@/lib/calendar-engine/cellLocation')
const { buildIcs } = await import('@/lib/calendar-engine/plain/ics')
const srv = await import('@/app/calendar/plainMonthServer')
const { parseBirthOverride } = await import('@/app/calendar/loadTierData')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

const NOW = new Date('2026-12-11T03:00:00Z') // Seoul Dec 11 12:00 · Los Angeles Dec 10 19:00
const DEC = {
  start: '2026-12-01T00:00:00.000Z',
  end: '2026-12-31T23:59:59.999Z',
  granularity: 'day' as const,
}
const DAY20 = {
  start: '2026-12-20T00:00:00.000Z',
  end: '2026-12-20T23:59:59.999Z',
  granularity: 'day' as const,
}
// Swiss Ephemeris is native C on the platform libm, so the last bits of a double can differ
// between machines (CI runner vs a dev box). Round every number to 6 decimal places and then
// 9 significant digits before hashing, so the golden checks the engine's output, not float noise.
// The absolute step matters for tiny orbs: a slow transit 0.0001 deg from exact moved in its
// 9th significant digit on the CI runner (Pluto, Uranus and Neptune to Lilith and the Moon).
const stable = (x: unknown): unknown =>
  typeof x === 'number'
    ? Number.isFinite(x)
      ? Number(Number(x.toFixed(6)).toPrecision(9)) || 0
      : x
    : Array.isArray(x)
      ? x.map(stable)
      : x && typeof x === 'object' && !(x instanceof Date)
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, stable(v)]))
        : x
const hash = (x: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(stable(x)))
    .digest('hex')
    .slice(0, 16)

// When a hash differs, say which part differs: one short hash per signal (by id) and per other key,
// so a failure on another machine shows what moved without a debugger.
const parts = (x: unknown, path = ''): Record<string, string> => {
  const out: Record<string, string> = {}
  const walk = (v: unknown, p: string, depth: number) => {
    if (depth >= 3 || v === null || typeof v !== 'object') {
      out[p] = hash(v).slice(0, 8)
      return
    }
    const entries = Array.isArray(v)
      ? v.map((e, i) => [String((e as { id?: unknown })?.id ?? i), e] as const)
      : Object.entries(v)
    for (const [k, e] of entries) walk(e, `${p}.${k}`, depth + 1)
  }
  walk(x, path, 0)
  return out
}
const misses: string[] = []
const check = (got: unknown, want: string, label: string) => {
  const h = hash(got)
  if (h !== want) misses.push(`${label}: ${h} != ${want} ${JSON.stringify(parts(got))}`)
}

type Birth = typeof SAMPLE_BIRTH & { birthTimeUnknown?: boolean }
const PEOPLE: Record<keyof typeof golden.people, Birth> = {
  sample: { ...SAMPLE_BIRTH },
  la1999tu: {
    ...SAMPLE_BIRTH,
    birthDate: '1999-08-30',
    birthTime: '12:00',
    gender: 'female',
    latitude: 34.0522,
    longitude: -118.2437,
    timeZone: 'America/Los_Angeles',
    birthTimeUnknown: true,
  },
}

/**
 * Everything the engine decides about the month and none of our words: the marks, the points, the counts, the
 * best day, the hours, and every reason with its side and size. Its hash comes from the code before the words
 * of p6 changed, so it proves that new words moved no mark. `plain` is the whole month, words included.
 */
const reason = (r: PlainReason) => [r.key, r.tag, r.lift, r.pull]
const marksOf = (pm: PlainMonth): unknown => ({
  ym: pm.ym,
  counts: pm.counts,
  best: pm.best,
  shift: pm.shift?.d ?? null,
  segs: pm.segs.map((s) => [s.from, s.to]),
  events: pm.events.map((e) => [e.d, e.kind]),
  days: pm.days.map((d) => ({
    iso: d.iso,
    k: d.k,
    score: d.score,
    hours: d.hours,
    area: d.lineParts?.area ?? null,
    good: d.good.map((g) => g.g),
    ev: d.ev && {
      verdict: d.ev.verdict,
      balance: d.ev.balance,
      parts: d.ev.share.sajuParts,
      saju: d.ev.saju.map(reason),
      astro: d.ev.astro && reason(d.ev.astro),
      groups: d.ev.groups.map(reason),
    },
    title: d.note.title,
  })),
})

describeRealEphemeris('calendar date basis on the real engine', () => {
  it('birth-zone outputs stay byte-identical (goldens from before the date basis)', async () => {
    // 버전이 바뀌면 골든도 함께 다시 만든다(파일 _about).
    expect(CALENDAR_ENGINE_VERSION).toBe(golden.engineVersion)
    expect(srv.PLAIN_MONTH_ROW_VERSION).toBe(golden.plainRowVersion)
    for (const [id, birth] of Object.entries(PEOPLE) as [keyof typeof golden.people, Birth][]) {
      const want = golden.people[id]
      const tu = birth.birthTimeUnknown === true
      const natal = await buildNatalContext({ ...birth, now: NOW })
      // 태어난 곳을 하루 존으로 넘겨도 엔진 입력은 없다(출생지 그대로).
      expect(cellLocationFor(birth.timeZone, birth.timeZone)).toBeUndefined()
      const cells = await buildCalendar(natal, DEC, { includeEvidence: false })
      check(cells, want.cells, `${id}.cells`)
      const day = await buildCalendar(natal, DAY20, { includeEvidence: true })
      check(day, want.day20ev, `${id}.day20ev`)
      const a = await assembleMonthTiers({
        natal,
        cells,
        lang: 'en',
        birthYear: Number(birth.birthDate.slice(0, 4)),
        targetYear: 2026,
        targetMonth: 12,
        targetDay: 1,
        targetDayIso: '2026-12-01',
        sex: '남',
        birthDisplay: '',
        whoBirthLine: '',
        place: '',
        focusDayCell: null,
        now: NOW,
        scope: 'month',
      })
      check(a.month, want.month, `${id}.month`)
      const pm = srv.plainMonthFromAssembled({
        locale: 'en',
        month: a.month,
        cells,
        dayMasterStem: a.user.ilgan.hanja,
        timeZone: birth.timeZone,
        timeUnknown: tu,
        balanceStable: srv.balanceStableFor(birth, tu),
        natal: srv.plainNatalOf(natal, birth, tu),
      })
      check(pm, want.plain, `${id}.plain`)
      check(marksOf(pm), want.marks, `${id}.marks`)
      // 서버 길 — 하루 존 = 태어난 곳(또는 그 링크 이름)이면 같은 PlainMonth.
      for (const dayZone of [undefined, birth.timeZone]) {
        const viaServer = await srv.loadPlainMonth({
          birth,
          natal: async () => natal,
          ym: '2026-12',
          locale: 'en',
          timeUnknown: tu,
          now: NOW,
          cacheTag: null,
          dayZone,
        })
        check(viaServer, want.plain, `${id}.server.${dayZone}`)
      }
    }
    expect(misses, misses.join('\n')).toEqual([])
  }, 300_000)

  it('a Seoul-born viewer in Los Angeles gets Los Angeles dates and hours', async () => {
    const birth = PEOPLE.sample
    const natal = await buildNatalContext({ ...birth, now: NOW })
    const load = (dayZone?: string) =>
      srv.loadPlainMonth({
        birth,
        natal: async () => natal,
        ym: '2026-12',
        locale: 'en',
        timeUnknown: false,
        now: NOW,
        cacheTag: null,
        dayZone,
      })
    const [seoul, la] = await Promise.all([load(), load('America/Los_Angeles')])
    const events = (m: typeof seoul) =>
      m.events
        .filter((e) => e.kind !== 'holiday' && e.kind !== 'day')
        .map((e) => [e.d, e.kind, e.text] as const)

    // 달 위상 · 절기 날짜는 그 존의 날짜로(같은 순간, 하루 앞).
    expect(events(seoul)).toEqual([
      [7, 'season', expect.stringContaining('Major Snow')],
      [9, 'new', 'New moon at 9:52 am (Seoul time)'],
      [24, 'full', 'Full moon at 10:28 am (Seoul time)'],
    ])
    expect(events(la)).toEqual([
      [6, 'season', expect.stringContaining('Major Snow')],
      [8, 'new', 'New moon at 4:52 pm (US Pacific time)'],
      [23, 'full', 'Full moon at 5:28 pm (US Pacific time)'],
    ])

    // 수월한 시간은 LA 시계(LA 의 시진 경계).
    expect(seoul.days[2].hours).toBe('7:30 pm – 11:30 pm')
    expect(la.days[2].hours).toBe('7:00 pm – 11:00 pm')

    // Chart details 의 Clock 줄 — 하루는 LA, 출생 차트는 서울.
    const clock = JSON.stringify(la.days[19])
    expect(clock).toContain('Days and hours: Los Angeles time, where you are now.')
    expect(clock).toContain('Your birth chart always uses where you were born.')
    expect(JSON.stringify(seoul.days[19])).toContain(
      'Days and hours: Seoul time, where you were born.'
    )
    // 출생 차트(본명 표)는 같다.
    expect(la.chart).toEqual(seoul.chart)

    // .ics 는 그 화면의 날짜를 종일 일정으로.
    const d8 = la.days[7]
    const ics = buildIcs([{ iso: d8.iso, ...d8.note }], '2026-12-01')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261208')
  }, 300_000)

  it("today is the viewer's date; the birthplace switch brings Seoul back", async () => {
    const override = parseBirthOverride({
      date: SAMPLE_BIRTH.birthDate,
      time: SAMPLE_BIRTH.birthTime,
      gender: SAMPLE_BIRTH.gender,
      lat: String(SAMPLE_BIRTH.latitude),
      lng: String(SAMPLE_BIRTH.longitude),
      tz: SAMPLE_BIRTH.timeZone,
    })
    expect(override).not.toBeNull()
    const here = await srv.loadPlainCalendar(override, NOW, {
      viewer: { cookieZone: 'America/Los_Angeles' },
    })
    if (here.kind !== 'ok') throw new Error(here.kind)
    expect(here.model.todayIso).toBe('2026-12-10')
    expect(here.model.timeZone).toBe('America/Los_Angeles')
    expect(here.model.dayBasis).toMatchObject({ role: 'here', birthCity: 'Seoul', canSwitch: true })

    const born = await srv.loadPlainCalendar(override, NOW, {
      viewer: { cookieZone: 'America/Los_Angeles', basisCookie: 'birth' },
    })
    if (born.kind !== 'ok') throw new Error(born.kind)
    expect(born.model.todayIso).toBe('2026-12-11')
    expect(born.model.timeZone).toBe('Asia/Seoul')
    expect(born.model.dayBasis).toMatchObject({ role: 'born', basis: 'birth', canSwitch: true })
  }, 300_000)
})
