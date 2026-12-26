/**
 * "What do you need a day for?" (dayPurpose): the rules, on days built by hand.
 *
 * One made-up person: born on a Metal Monkey day in a Dog month of a Horse year, at a Goat hour. The pillars of
 * the days and their ties are the real ones (dayFacts); what the planets do and what a day counted is set by
 * each test. The real engine is in dayPurpose.real.node.test.ts.
 */
import { describe, expect, it } from 'vitest'
import { dayPillarOf, type DayFacts } from '@/lib/calendar-engine/dayFacts'
import { detectLuckRelationsAll } from '@/lib/saju/currentUnse'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { COOPERATIVE_KINDS, FRICTION_KINDS } from '@/lib/destiny/yearReport/areas'
import type { KindSays, MonthActsInput, MonthKinds } from '@/lib/calendar-engine/plain/dayActs'
import { DATES, monthPurposes } from '@/lib/calendar-engine/plain/dayPurpose'
import { LINES, type LineSet } from '@/lib/calendar-engine/plain/dayActLines'
import { ARGUES, SPEAKS_UP } from '@/lib/calendar-engine/plain/dayActWords'
import type {
  DayAct,
  DayActs,
  DayKind,
  DayPurpose,
  KindId,
  PurposeId,
} from '@/lib/calendar-engine/plain/plainTypes'

const YM = '2027-01'
const PILLARS = { year: '庚午', month: '丙戌', day: '庚申', time: '癸未' }
const sb = (p: string) => ({ stem: p[0], branch: p[1] })
type Contact = readonly [body: string, target: string, good: boolean]
interface Set {
  kind?: Record<number, DayKind>
  sky?: Record<number, Contact>
  /** Rows of the evidence: [key, what it counts for (+) or against (-)]. */
  rows?: Record<number, ReadonlyArray<readonly [string, number]>>
  /** What the calendar says about a day: its kind, the reason of it, and the two lines. */
  acts?: Record<
    number,
    Partial<Omit<DayActs, 'do' | 'leave'>> & { do?: Partial<DayAct>; leave?: Partial<DayAct> }
  >
  /** What the table of the thirteen kinds says about a day. */
  table?: Record<number, Partial<Record<KindId, Partial<KindSays>>>>
  noTime?: boolean
  birthDate?: string
  locale?: 'en' | 'ko'
  ym?: string
}

function run(set: Set = {}): Record<string, DayPurpose> {
  const ym = set.ym ?? YM
  const pillars: MonthActsInput['natal']['pillars'] = set.noTime
    ? { year: PILLARS.year, month: PILLARS.month, day: PILLARS.day }
    : PILLARS
  const facts = new Map<string, DayFacts>()
  const days = Array.from({ length: 31 }, (_, i) => {
    const d = i + 1
    const iso = `${ym}-${String(d).padStart(2, '0')}`
    const pillar = dayPillarOf(iso)
    const sky = set.sky?.[d]
    facts.set(iso, {
      pillar,
      relations: detectLuckRelationsAll(
        {
          year: sb(PILLARS.year),
          month: sb(PILLARS.month),
          day: sb(PILLARS.day),
          time: set.noTime ? null : sb(PILLARS.time),
        },
        pillar.stem,
        pillar.branch,
        { includeHour: !set.noTime }
      ).filter((r) => COOPERATIVE_KINDS.has(r.kind) || FRICTION_KINDS.has(r.kind)),
      tenGod: sibsinOf(PILLARS.day[0], pillar.stem),
      tenGodPolarity: 0,
      contacts: sky
        ? ([
            { body: sky[0], target: sky[1], aspect: 'trine', date: iso, polarity: sky[2] ? 1 : -1 },
          ] as unknown as DayFacts['contacts'])
        : [],
    })
    return {
      iso,
      k: set.kind?.[d] ?? 'ordinary',
      score: 60,
      hours: null,
      ev: {
        groups: (set.rows?.[d] ?? []).map(([key, n]) => ({
          key,
          lift: Math.max(0, n),
          pull: Math.max(0, -n),
        })),
      } as unknown as MonthActsInput['days'][number]['ev'],
    }
  })
  const acts = new Map(
    Object.entries(set.acts ?? {}).map(([d, a]) => [
      `${ym}-${d.padStart(2, '0')}`,
      { lead: 'do', mark: '', do: null, leave: null, ...a } as unknown as DayActs,
    ])
  )
  const table: MonthKinds = new Map(
    days.map(({ iso }, i) => [
      iso,
      (kind) => ({
        saju: null,
        sky: 'none',
        sajuWhy: '',
        skyWhy: '',
        ...set.table?.[i + 1]?.[kind],
      }),
    ])
  )
  const out = monthPurposes(
    {
      locale: set.locale ?? 'en',
      ym,
      days,
      factsOf: (iso) => facts.get(iso),
      natal: {
        pillars,
        birthDate: set.birthDate ?? '1990-10-22',
        yongsin: { primary: '수', secondary: '목', avoid: ['토', '금'] },
        pillarAlts: [],
        zodiacAnimal: null,
      },
      balanceStable: true,
    },
    acts,
    table
  )
  return Object.fromEntries(out.map((p) => [p.id, p]))
}
const dates = (p?: DayPurpose) => (p?.days ?? []).map((x) => x.d)
const why = (p: DayPurpose | undefined, d: number) => p?.days.find((x) => x.d === d)?.why

// January 2027 of this person: Snake days 2, 14, 26 (a close match for the Monkey) and Rat days 9, 21 (a good
// match for it) · Pig days 8, 20 (awkward) · Goat days 4, 16, 28 and Ox days 10, 22 (helpers).
const EASY: Record<number, DayKind> = { 2: 'easy', 14: 'easy', 26: 'easy', 9: 'easy', 21: 'easy' }
describe('dayPurpose', () => {
  it('has eight things, in one order, with a label, a picture and more words in both languages', () => {
    const en = run()
    expect(Object.values(en).map((p) => [p.id, p.kind])).toEqual([
      ['date', 'date'],
      ['talk', 'talk'],
      ['ask', 'favor'],
      ['interview', 'work'],
      ['family', 'family'],
      ['start', 'project'],
      ['sport', 'sport'],
      ['travel', 'travel'],
    ])
    expect(Object.values(en).map((p) => p.label)).toEqual([
      'A first date',
      'A hard talk with someone close',
      'Asking a friend for a favor',
      'A job interview',
      'Time with family',
      'A new project',
      'Exercise',
      'Travel',
    ])
    // Somebody who looks for golf, or for a day trip, finds the word.
    expect([en.sport.hint, en.travel.hint]).toEqual([
      'golf · gym · hiking',
      'a day trip · a train ride · the beach',
    ])
    expect(Object.values(en).filter((p) => p.hint)).toHaveLength(2)
    const ko = run({ locale: 'ko' })
    expect(Object.values(ko).every((p) => /[가-힣]/.test(p.label))).toBe(true)
    // Asking the boss for a raise is a hard talk as well, and it is not for a single day.
    // This thing is about a quarrel with somebody close ("easy to insist on being right"), so it says so.
    expect(ko.talk.label).toBe('가까운 사람과 어려운 얘기')
    expect([ko.sport.hint, ko.travel.hint]).toEqual([
      '골프 · 헬스 · 등산',
      '당일치기 · 기차 · 바다',
    ])
  })

  it('takes the birth sign that stands for the thing and says why', () => {
    const p = run()
    // A close match comes before a good match (the Rat days).
    expect(dates(p.date)).toEqual([2, 14, 26, 9, 21])
    expect(why(p.date, 14)).toBe(
      'It’s the day of the Snake, a close match for your birth-day Monkey (love).'
    )
    // The page ends this sentence with what is different about the second day (calendarView).
    expect(p.date.days[0].again).toBe('Also a Snake day')
    expect(why(p.ask, 16)).toBe(
      'People are more likely to help: it’s the day of the Goat, one of your two helper animals.'
    )
    expect(why(run({ locale: 'ko' }).date, 14)).toMatch(
      /^이날의 뱀은 .*원숭이\(사랑\).*짝이에요\.$/
    )
  })

  it('never takes a day to take it easy', () => {
    expect(dates(run({ kind: EASY }).date)).toEqual([])
  })

  it('puts the best and the good days first, but only when they have a reason of their own', () => {
    expect(run({ kind: { 26: 'best', 14: 'good', 11: 'good' } }).date.days[0].d).toBe(26)
    expect(dates(run({ kind: { 11: 'best' } }).date)).not.toContain(11)
  })

  it('puts the day the calendar itself names for the thing first', () => {
    const love = {
      kind: 'date',
      side: 'do',
      basis: 'saju',
      do: { kind: 'date', text: 'x' },
    } as const
    // 'Best day for a date' (4: a Goat day, a weaker tie) comes before a better tie and a planet's help.
    const goat = { kind: { 9: 'best', 14: 'good', 26: 'good' } as Record<number, DayKind> }
    const table = { 14: { date: { sky: 'help' } } } as const
    expect(run({ ...goat, kind: { 14: 'good', 26: 'good' }, table }).date.days[0].d).toBe(14)
    // The star comes before a sun with more reasons, and a sun before every day without one.
    expect(run({ ...goat, table }).date.days.map((x) => x.d)).toEqual([9, 14, 26, 21])
    expect(run({ ...goat, table, acts: { 9: love } }).date.days[0].d).toBe(9)
    // 'Good day for a date' comes before a good day for something else.
    expect(run({ ...goat, table, acts: { 26: love } }).date.days[0].d).toBe(26)
    // Its mark has weighed the planet already, and its line to leave was picked beside its line to do.
    const own = { 9: { ...love, leave: { kind: 'date', text: 'x' } as const } }
    expect(
      run({ ...goat, table: { ...table, 9: { date: { sky: 'against' } } }, acts: own }).date.days[0]
        .d
    ).toBe(9)
  })

  it('gives a day the reason of its name when the list has none of its own', () => {
    // The calendar knows more reasons than this list: a named day, the Moon in the house of the thing.
    const named = {
      kind: 'date',
      side: 'do',
      sajuWhy:
        'Korean astrology (saju): it’s a Rooster day. For someone born on a Dragon day, the Rooster stands for charm.',
      skyWhy: 'Western astrology: Venus makes a good angle to your birth Venus (love) at 3:10 pm.',
    } as const
    const p = (basis: DayActs['basis']) =>
      run({ kind: { 11: 'best' }, acts: { 11: { ...named, basis } } }).date
    expect(why(p('saju'), 11)).toBe(
      'It’s a Rooster day. For someone born on a Dragon day, the Rooster stands for charm.'
    )
    expect(why(p('sky'), 11)).toBe(
      'Venus makes a good angle to your birth Venus (love) at 3:10 pm.'
    )
    expect(dates(p('none'))).not.toContain(11)
    // Another kind, or the same one crossed out, is no name for it.
    for (const other of [{ kind: 'talk' }, { side: 'leave' }] as const)
      expect(
        dates(
          run({ kind: { 11: 'best' }, acts: { 11: { ...named, basis: 'saju', ...other } } }).date
        )
      ).not.toContain(11)
  })

  const WORK_HOUSE =
    'Western astrology: the Moon is in your house of work and makes a good angle to Venus in your birth chart (3:10 pm).'
  const RULER =
    'Western astrology: the Moon makes a good angle to your birth Mars (in charge of making things) at 9:05 am.'

  it('asks the houses of work and of making things, not the birth Sun', () => {
    // A Tuesday and a Wednesday without a saju reason for work.
    const table = { 5: { work: { sky: 'help', skyWhy: WORK_HOUSE } } } as const
    const p = run({ table, kind: { 5: 'good', 6: 'good' }, sky: { 6: ['Moon', 'Sun', true] } })
    expect(why(p.interview, 5)).toBe(
      'The Moon is in your house of work and makes a good angle to Venus in your birth chart (3:10 pm).'
    )
    expect(dates(p.interview)).not.toContain(6)
    // Behind a reason from saju it stands second.
    const [first] = dates(run().interview)
    const second = run({ table: { [first]: table[5] } }).interview.days.find((x) => x.d === first)
    expect(second?.more).toBe(`In ${WORK_HOUSE}`)
    const ko = run({
      locale: 'ko',
      table: {
        [first]: { work: { sky: 'help', skyWhy: '서양 점성술: 달이 내 일 칸을 지나요.' } },
      },
    }).interview.days.find((x) => x.d === first)
    expect(ko?.more).toBe('서양 점성술로 보면 달이 내 일 칸을 지나요.')
    // The birth Mars (drive) is asked last, where the house has nothing to say, and only an angle that counts
    // for the table as well: not one at 3 am (13), nor one beside a hard one.
    const counts = { sport: { sky: 'help', skyWhy: 'x' } } as const
    const mars = ['Moon', 'Mars', true] as const
    const drive = {
      table: {
        13: { sport: { sky: 'night', skyWhy: 'x' } },
        18: { project: { sky: 'help', skyWhy: RULER }, ...counts },
        23: counts,
      },
      kind: { 13: 'good', 18: 'good', 23: 'good' },
      sky: { 13: mars, 18: mars, 23: mars },
    } as const
    const { start } = run(drive)
    expect(why(start, 18)).toMatch(
      /^The Moon makes a good angle .* \(in charge of making things\) at 9:05 am\.$/
    )
    expect(why(start, 23)).toBe('The Moon is in a good spot for your birth Mars (drive).')
    expect(dates(start)).not.toContain(13)
    // A day that is about making things has said that Western astrology has nothing for it.
    const own = {
      kind: 'project',
      side: 'do',
      basis: 'saju',
      sajuWhy: 'Korean astrology (saju): x.',
    } as const
    expect(why(run({ ...drive, acts: { 23: own } }).start, 23)).toBe('X.')
  })

  it('takes Western astrology from the table of the kinds, never from the angles of the date', () => {
    // The table has weighed the hour, the hard angles and the missing birth time (day window: the only angle
    // for this was at 2:08 am). A list that counts by itself would say something else.
    const sky = { 11: ['Moon', 'Venus', true], 14: ['Moon', 'Venus', false] } as const
    const p = run({ kind: { 11: 'best' }, sky }).date
    expect(dates(p)).not.toContain(11)
    expect(dates(p)).toContain(14)
    expect(JSON.stringify(run({ sky }))).not.toMatch(/Western|birth Venus/)
  })

  it('has a Western reason for a favor as well', () => {
    const skyWhy =
      'Western astrology: the Moon makes a good angle to your birth Jupiter (help) at 9:05 am.'
    const p = run({ kind: { 13: 'good' }, table: { 13: { favor: { sky: 'help', skyWhy } } } }).ask
    expect(why(p, 13)).toBe('The Moon makes a good angle to your birth Jupiter (help) at 9:05 am.')
  })

  it('has days for exercise from the table alone, and one to stay away from', () => {
    const strong = 'Korean astrology (saju): it’s a Tiger day, one of the two animals for this.'
    const p = run({
      kind: { 12: 'easy' },
      table: {
        3: { sport: { saju: 'do', sajuWhy: strong } },
        12: { sport: { saju: 'do', sajuWhy: strong } },
        18: { sport: { saju: 'leave', sajuWhy: 'Korean astrology (saju): no.' } },
        20: { sport: { sky: 'help', skyWhy: 'Western astrology: Mars does.' } },
        21: { sport: { saju: 'do', sajuWhy: strong, sky: 'against' } },
      },
    }).sport
    expect(p.days).toEqual([
      // January 3 is a Horse day in the calendar.
      {
        d: 3,
        why: 'It’s a Tiger day, one of the two animals for this.',
        again: 'Also a Horse day',
      },
      { d: 20, why: 'Mars does.' },
    ])
    expect(p.not).toEqual([{ d: 18, why: 'No.' }])
  })

  it('has trips, never a day against one, and says what helps when no birth time leaves the list empty', () => {
    const trip = 'Korean astrology (saju): it’s a Tiger day.'
    const table = {
      3: { travel: { saju: 'do', sajuWhy: trip } },
      18: { travel: { sky: 'touch', skyWhy: 'Western astrology: x.' } },
    } as const
    const p = run({ table }).travel
    expect(dates(p)).toEqual([3])
    expect(p.not).toEqual([])
    expect(p.empty).toBeUndefined()
    expect(run({ noTime: true }).travel.empty).toBe('Add your birth time and we can find more.')
    expect(run({ noTime: true, locale: 'ko' }).travel.empty).toBe(
      '태어난 시간을 넣으면 더 찾을 수 있어요.'
    )
    expect(Object.values(run({ noTime: true })).filter((x) => x.empty)).toHaveLength(1)
  })

  it('never says yes on a day the table calls bad for the thing, nor no on a day it calls good', () => {
    expect(dates(run({ table: { 14: { date: { sky: 'against' } } } }).date)).not.toContain(14)
    for (const says of [{ sky: 'help' }, { saju: 'do' }] as const)
      for (const id of ['date', 'interview', 'family', 'start', 'talk'] as const) {
        const { kind, not } = run()[id]
        if (!not[0]) continue
        const again = run({ table: { [not[0].d]: { [kind]: says } } })[id]
        expect(
          again.not.map((x) => x.d),
          id
        ).not.toContain(not[0].d)
      }
    expect(run().date.not.length + run().family.not.length).toBeGreaterThan(1)
  })

  it('drops a day whose own line to leave argues with the thing', () => {
    const leave = (kind: KindId, text = 'x') => ({ leave: { kind, text } })
    expect(dates(run({ acts: { 14: leave('date') } }).date)).not.toContain(14)
    expect(dates(run({ acts: { 14: leave('family') } }).date)).toContain(14)
    const [line] = ARGUES.date!
    expect(dates(run({ acts: { 14: leave('rest', line) } }).date)).not.toContain(14)
  })

  it('knows every single line it looks for', () => {
    const linesOf = (kinds: ReadonlyArray<(typeof LINES)[KindId]>, sets: readonly LineSet[]) =>
      kinds.flatMap((t) =>
        sets.flatMap((set) =>
          Object.values(t[set] ?? {})
            .flat()
            .map((r) => [...r])
        )
      )
    const leave = linesOf(Object.values(LINES), ['leave'])
    const all = new Set(leave.flatMap((r) => [r[0], r[1]]))
    for (const line of Object.values(ARGUES).flat()) expect(all).toContain(line)
    const talk = new Set(linesOf([LINES.talk], ['do', 'good', 'best']).flatMap((r) => [r[0], r[1]]))
    expect(SPEAKS_UP.size).toBeGreaterThan(5)
    for (const line of SPEAKS_UP) expect(talk).toContain(line)
  })

  it('asks for a date only on a day that is about love', () => {
    // 'Invite the one you’ve been wanting to meet' on a day 'to go first' stood over 'A first date: no day left'.
    const romance = /on a date|real date|wanting to meet|you like best|데이트|그 사람을 초대/i
    for (const [kind, sets] of Object.entries(LINES))
      for (const set of ['do', 'good', 'best'] as const)
        for (const [en, ko] of kind === 'date' ? [] : Object.values(sets[set] ?? {}).flat())
          expect(romance.test(`${en} ${ko}`), `${kind}: ${en}`).toBe(false)
  })

  it('drops a day on which the sky or the day itself speaks against the thing', () => {
    expect(dates(run({ table: { 14: { date: { sky: 'against' } } } }).date)).not.toContain(14)
    expect(dates(run({ rows: { 14: [['rel:巳|day|b', -2]] } }).date)).not.toContain(14)
  })

  it('lets western astrology stand behind the saju reason, or carry a day alone', () => {
    const venus = {
      date: {
        sky: 'help',
        skyWhy:
          'Western astrology: the Moon makes a good angle to your birth Venus (love) at 3 pm.',
      },
    } as const
    const p = run({ table: { 14: venus, 19: venus } })
    expect(p.date.days[0]).toMatchObject({
      d: 14,
      more: 'In Western astrology: the Moon makes a good angle to your birth Venus (love) at 3 pm.',
    })
    const alone = run({ kind: EASY, table: { 19: venus } })
    expect(alone.date.days).toEqual([
      { d: 19, why: 'The Moon makes a good angle to your birth Venus (love) at 3 pm.' },
    ])
  })

  it('names a day to stay away from, never a good one and never one whose line to do is the same thing', () => {
    const not = (s?: Set) => run(s).date.not.map((x) => x.d)
    expect(run().date.not[0].why).toMatch(
      /^It’s the day of the \w+, .* your birth-day Monkey \(love\)\.$/
    )
    const first = not()[0]
    expect(not({ kind: { [first]: 'good' } })).not.toContain(first)
    expect(not({ kind: { [first]: 'best' } })).not.toContain(first)
    expect(not({ acts: { [first]: { do: { kind: 'date', text: 'x' } } } })).not.toContain(first)
  })

  it('has interviews and school on weekdays only, and nothing big on Christmas or New Year’s Day', () => {
    const work = run().interview
    for (const x of [...work.days, ...work.not]) {
      expect([0, 6]).not.toContain(
        new Date(`${YM}-${String(x.d).padStart(2, '0')}T12:00Z`).getUTCDay()
      )
      expect([1, 18]).not.toContain(x.d) // New Year's Day, Martin Luther King Jr. Day
    }
    const dec = run({
      ym: '2026-12',
      table: { 25: { date: { sky: 'help' } }, 24: { date: { sky: 'help' } } },
    })
    for (const id of ['date', 'talk', 'ask'])
      for (const d of [24, 25, 31])
        expect([...dates(dec[id]), ...dec[id].not.map((x) => x.d)]).not.toContain(d)
  })

  it('has no big day at school in the week after Christmas, when schools are closed', () => {
    const p = run({ ym: '2027-12', birthDate: '2011-04-02' })
    expect(p.school.days.length).toBeGreaterThan(0)
    for (const x of [...p.school.days, ...p.school.not]) expect(x.d).toBeLessThan(24)
    // A grown-up still goes to work, and to an interview.
    expect(run({ ym: '2027-12' }).interview.days.some((x) => x.d >= 27)).toBe(true)
  })

  it('under 19 has a close friend and school instead of the date and the job, all month long', () => {
    for (const birthDate of ['2010-03-02', '2008-01-20']) {
      const p = run({ birthDate })
      expect(Object.keys(p)).toEqual([
        'friend',
        'talk',
        'ask',
        'school',
        'family',
        'start',
        'sport',
        'travel',
      ])
      // What they read: `kind` is only the name of a picture.
      const text = JSON.stringify(p, (key, value) => (key === 'kind' ? undefined : value))
      expect(text).not.toMatch(/\blove\b|\bdate\b|\bjob\b|\(work\)/)
    }
    expect(Object.keys(run({ birthDate: '2007-12-31' }))).toContain('date')
  })

  it('without a birth time never speaks of the birth hour or the birth Moon', () => {
    const p = run({ noTime: true, sky: { 5: ['Moon', 'Moon', true], 6: ['Moon', 'Mars', true] } })
    const text = JSON.stringify(p)
    expect(text).not.toMatch(/birth-hour|birth Moon/)
    expect(p.start.days.length).toBeGreaterThan(0)
  })

  it('keeps what any day of the month can need: three to come and one to stay away from', () => {
    const p = run()
    for (const x of Object.values(p) as DayPurpose[]) {
      for (const [list, n] of [
        [x.days, DATES],
        [x.not, 1],
      ] as const)
        list.forEach((o, i) =>
          expect(list.slice(0, i).filter((b) => b.d > o.d).length).toBeLessThan(n)
        )
      expect(new Set(x.days.map((o) => o.d)).size).toBe(x.days.length)
      expect(x.days.some((o) => x.not.some((q) => q.d === o.d))).toBe(false)
    }
  })

  it('is the same every time', () => {
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()))
  })

  it('says nothing about a day it has no facts for', () => {
    const ids: PurposeId[] = [
      'date',
      'talk',
      'ask',
      'interview',
      'family',
      'start',
      'sport',
      'travel',
    ]
    const none = monthPurposes(
      {
        locale: 'en',
        ym: YM,
        days: [{ iso: `${YM}-14`, k: 'good', score: 70, ev: null, hours: null }],
        factsOf: () => undefined,
        natal: {
          pillars: PILLARS,
          birthDate: '1990-10-22',
          yongsin: { primary: '수', avoid: [] },
          pillarAlts: [],
          zodiacAnimal: null,
        },
        balanceStable: true,
      },
      new Map()
    )
    expect(none.map((p) => [p.id, p.days, p.not])).toEqual(ids.map((id) => [id, [], []]))
  })
})
