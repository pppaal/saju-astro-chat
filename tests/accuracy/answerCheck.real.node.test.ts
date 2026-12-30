/**
 * 답을 맞춰 보는 사실(src/lib/counselor/answerCheck/facts.ts)이 엔진이 낸 것과 같다 — 지어낸 사람들로.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { ONE, TWO } = await import('../lib/counselor/answerCheck/people')
const { checkAnswer, coupleFacts, oneFacts } = await import('@/lib/counselor/answerCheck')
const { loadRawPerson } = await import('@/lib/destiny/rawTables/load')
const { loadCoupleRaw } = await import('@/lib/compatibility/coupleRawTables')
const { coupleAnswerFacts } = await import('@/lib/compatibility/coupleSheetStore')
const { oneAnswerFacts } = await import('@/lib/counselor/answerGate')
const { sheetPersonOf } = await import('@/lib/destiny/sheetContext')
type AnswerFacts = import('@/lib/counselor/answerCheck').AnswerFacts

const seoul = { timeZone: 'Asia/Seoul', birthTimeUnknown: false, birthCityUnknown: false }
const JEONJU = {
  ...seoul,
  birthDate: '1978-10-27',
  birthTime: '04:45',
  sex: 'male' as const,
  latitude: 35.8242,
  longitude: 127.148,
}
const INCHEON = {
  ...seoul,
  birthDate: '1992-06-14',
  birthTime: '08:40',
  sex: 'female' as const,
  latitude: 37.4563,
  longitude: 126.7052,
}
const DAEGU = {
  ...seoul,
  birthDate: '1989-11-03',
  birthTime: '21:15',
  sex: 'male' as const,
  latitude: 35.8714,
  longitude: 128.6014,
}
const both = { saju: true, astro: true }

/** 손본 사본(people.ts)은 작은 별과 먼 해를 뺐다 — 남긴 것이 모두 같은가. */
function sameFacts(real: AnswerFacts, copy: AnswerFacts) {
  expect(real.today).toBe(copy.today)
  expect(real.overlays).toEqual(copy.overlays)
  copy.people.forEach((want, i) => {
    const got = real.people[i]
    const { cycles, sky, ziwei, ...rest } = want
    expect(got).toMatchObject(rest)
    expect(got.cycles.slice(0, cycles.length)).toEqual(cycles)
    expect({ ...got.sky, milestones: null }).toEqual({ ...sky, milestones: null })
    for (const m of sky?.milestones ?? []) expect(got.sky?.milestones).toContainEqual(m)
    expect(got.ziwei?.pairs).toEqual(ziwei?.pairs)
    expect(got.ziwei?.years.slice(0, ziwei?.years.length)).toEqual(ziwei?.years)
    expect(got.ziwei?.decades.slice(0, ziwei?.decades.length)).toEqual(ziwei?.decades)
    for (const [palace, stars] of Object.entries(ziwei?.stars ?? {}))
      expect(got.ziwei?.stars[palace]).toEqual(expect.arrayContaining([...stars]))
  })
}

describeRealEphemeris('facts for the answer check', () => {
  it('one person', async () => {
    const raw = await loadRawPerson(JEONJU, {
      now: new Date('2026-12-30T03:00:00Z'),
      viewerTimeZone: 'Asia/Seoul',
      sources: both,
      ziwei: true,
    })
    sameFacts(oneFacts(raw), ONE)
  })
  it('two people', async () => {
    const raw = await loadCoupleRaw(
      { a: INCHEON, b: DAEGU, relation: 'lover' },
      {
        now: new Date('2026-12-25T10:00:00Z'),
        viewerTimeZone: 'Asia/Seoul',
        sources: both,
        ziwei: true,
      }
    )
    sameFacts(coupleFacts(raw, ['서연', '민재'], 0), TWO)
  })
  it('a turn of either route loads the same facts', async () => {
    const body = { ...JEONJU, timezone: 'Asia/Seoul', gender: 'male' }
    const now = new Date('2026-12-30T03:00:00Z')
    sameFacts(
      await oneAnswerFacts(sheetPersonOf(body), {
        now,
        viewerTimeZone: 'Asia/Seoul',
        sources: both,
        ziwei: true,
      }),
      ONE
    )
    const seed = ({ birthDate, birthTime, sex, ...rest }: typeof INCHEON | typeof DAEGU) => ({
      ...rest,
      date: birthDate,
      time: birthTime,
      timeUnknown: false,
      gender: sex,
    })
    const turn = {
      seeds: [seed(INCHEON), seed(DAEGU)] as [ReturnType<typeof seed>, ReturnType<typeof seed>],
      viewerTz: 'Asia/Seoul',
      now: new Date('2026-12-25T10:00:00Z'),
      lang: 'ko' as const,
      sources: both,
      withAstro: true,
      relation: 'lover',
      texts: [],
      names: ['서연', '민재'],
    }
    sameFacts((await coupleAnswerFacts({ ...turn, asker: '서연' }))!, TWO)
    const seat = async (asker: string | null) =>
      (await coupleAnswerFacts({ ...turn, asker }))?.asker
    expect(await Promise.all(['서연', '민재', '지훈', null].map(seat))).toEqual([0, 1, null, null])
    expect(await coupleAnswerFacts({ ...turn, seeds: [turn.seeds[0], null] })).toBeNull()
  })
  it('a birth without a time has no houses, no palaces and only firm pillars', async () => {
    const raw = await loadRawPerson(
      { ...JEONJU, birthTime: '12:00', birthTimeUnknown: true },
      {
        now: new Date('2026-12-30T03:00:00Z'),
        viewerTimeZone: 'Asia/Seoul',
        sources: both,
        ziwei: true,
      }
    )
    const facts = oneFacts(raw)
    const [p] = facts.people
    expect(p.sky?.houses).toBeNull()
    expect(p.sky?.cusps).toBeNull()
    expect(p.ziwei).toBeNull()
    expect(p.elements).toBeNull()
    expect(p.pillars.time).toBeUndefined()
    expect(checkAnswer('토성은 6하우스에 있고 명궁에는 거문이 있어요.', 'ko', facts)).toEqual([])
  })
})
