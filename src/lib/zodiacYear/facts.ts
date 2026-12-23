/**
 * The facts of the yearly animal pages, worked out by the engine's own tables. Nobody types a day here, except the two
 * short lists below, and tests/lib/zodiacYear/facts.test.ts checks those against two calendar packages.
 * For the server only: the browser gets the finished facts as data.
 */
import { allPairSlugs, canonicalPairSlug } from '@/lib/compatibility/zodiacCompat'
import {
  computeZodiacDailyForDate,
  relationForDay,
  relationGrade,
  ZODIAC_ANIMALS,
  type DailyRelation,
} from '@/lib/fortune/zodiacDaily'
import { BRANCH_ELEMENT_KEY, STEM_ELEMENT_KEY, getSolarTermKST } from '@/lib/saju/constants'
import { monthPillarOfTerm, yearPillarOfSajuYear } from '@/lib/saju/datePillars'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { CONTROLS, GENERATES } from '@/lib/saju/elementBridge'
import { isHyeong } from '@/lib/saju/hyeong'
import { lunarDateToSolarString } from '@/lib/saju/lunarDate'
import {
  ALL_BRANCHES,
  BREAK_PAIRS,
  HARM_PAIRS,
  SAMJAE_BY_YEAR_BRANCH,
  SIX_HARMONY,
  STEM_CLASH,
  STEM_COMBINE,
  THREE_HARMONY,
  type Pair,
} from '@/lib/saju/relationTables'
import { holidayNameEn, koreanSeollal } from '@/lib/social/holidays'
import { oldSlug } from './animals'
import { checkAnimal } from './checkAnimal'
import { TABLE_PATH } from './paths'
import {
  YEAR_ANIMALS,
  type AnimalMonth,
  type AnimalYearFacts,
  type AnimalYearLinks,
  type BirthDigit,
  type BirthYear,
  type BorderBirthday,
  type Clock,
  type Day,
  type DayRange,
  type Grade,
  type Localized,
  type Moment,
  type MomentEverywhere,
  type MonthKind,
  type PickedDay,
  type Samjae,
  type StemMeeting,
  type YearAnimal,
  type YearBorder,
  type YearFacts,
  type ZodiacYearHubFacts,
} from './types'

/** The oldest birth year on the pages, and the oldest one the birthday check knows. */
const FIRST_BIRTH_YEAR = 1936
const FIRST_BORDER_YEAR = 1920

/**
 * In these years the new moon came late in the evening in Beijing, which was after midnight in Seoul, so the lunar year
 * starts a day later in Korea. In every other year from 1900 to 2050 both start on the same day.
 */
const KOREA_A_DAY_LATER = [1916, 1944, 1954, 1958, 1966, 1988, 1997, 2027, 2028]

/** The new moon that starts the lunar year, to the minute. */
const NEW_MOONS: Record<number, string> = { 2027: '2027-02-06T15:56Z', 2028: '2028-01-26T15:13Z' }

/** One birthday per animal for which saju, China and Korea don't all agree with the plain list of years. */
const BORDER_BIRTHDAYS: Record<YearAnimal, Day> = {
  rat: '1996-02-10',
  ox: '1997-02-07',
  tiger: '1986-02-08',
  rabbit: '1999-02-10',
  dragon: '1988-02-17',
  snake: '1989-02-05',
  horse: '2002-02-08',
  goat: '1991-02-10',
  monkey: '1992-01-20',
  rooster: '1993-01-28',
  dog: '1994-02-06',
  pig: '1995-02-01',
}

const HOLIDAYS_KO: Record<string, string> = {
  "New Year's Day": '새해 첫날',
  "Valentine's Day": '밸런타인데이',
  'Lunar New Year': '음력설',
  'Seollal (Korean Lunar New Year)': '설날',
  'Martin Luther King Jr. Day': '마틴 루서 킹의 날',
  "Presidents' Day": '대통령의 날',
  Easter: '부활절',
  "Mother's Day": '미국 어머니의 날',
  'Memorial Day': '메모리얼 데이',
  "Father's Day": '미국 아버지의 날',
  'Independence Day': '미국 독립기념일',
  'Labor Day': '미국 노동절',
  Halloween: '핼러윈',
  Thanksgiving: '추수감사절',
  'Christmas Eve': '크리스마스이브',
  'Christmas Day': '크리스마스',
  "New Year's Eve": '한 해의 마지막 날',
}

const KIND_OF_GRADE: Record<Grade, MonthKind> = {
  5: 'with-you',
  4: 'feeds-you',
  3: 'steady',
  2: 'slower',
  1: 'go-easy',
}

// ── Days and clocks ──

const ZONES = {
  newYork: 'America/New_York',
  losAngeles: 'America/Los_Angeles',
  seoul: 'Asia/Seoul',
  chicago: 'America/Chicago',
  denver: 'America/Denver',
  honolulu: 'Pacific/Honolulu',
  beijing: 'Asia/Shanghai',
} as const
type City = keyof typeof ZONES

const formatters = Object.fromEntries(
  Object.entries(ZONES).map(([city, timeZone]) => [
    city,
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }),
  ])
) as Record<City, Intl.DateTimeFormat>

function clock(at: Date, city: City): Clock {
  const parts: Record<string, string> = {}
  for (const { type, value } of formatters[city].formatToParts(at)) parts[type] = value
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  }
}

function moment(at: Date): Moment {
  return {
    utc: `${at.toISOString().slice(0, 16)}Z`,
    newYork: clock(at, 'newYork'),
    losAngeles: clock(at, 'losAngeles'),
    seoul: clock(at, 'seoul'),
  }
}

function everywhere(at: Date): MomentEverywhere {
  return {
    ...moment(at),
    chicago: clock(at, 'chicago'),
    denver: clock(at, 'denver'),
    honolulu: clock(at, 'honolulu'),
    beijing: clock(at, 'beijing'),
  }
}

export function addDays(day: Day, count: number): Day {
  return new Date(Date.parse(`${day}T12:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10)
}

function weekdayOf(day: Day): PickedDay['weekday'] {
  return new Date(`${day}T12:00:00Z`).getUTCDay() as PickedDay['weekday']
}

// ── The borders of a year ──

/** Term 2 is Ipchun, 3 to 12 start the months after it, 1 (in the next January) starts the last month. */
function solarTerm(year: number, term: number): Date {
  const at = getSolarTermKST(year, term)
  if (!at) throw new RangeError(`no solar term ${term} for ${year}`)
  return at
}

const ipchun = (year: number) => solarTerm(year, 2)

function newYearKorea(year: number): Day {
  const day = koreanSeollal(year)
  if (!day) throw new RangeError(`no lunar new year for ${year}`)
  return day
}

/** China's day, which the US follows. */
function newYearChina(year: number): Day {
  const korea = newYearKorea(year)
  return KOREA_A_DAY_LATER.includes(year) ? addDays(korea, -1) : korea
}

const lunarYear = (newYear: (year: number) => Day, year: number): DayRange => ({
  first: newYear(year),
  last: addDays(newYear(year + 1), -1),
})

/** What checkAnimal() needs. Goes to the browser as a prop. */
export function yearBorders(until: number, from = FIRST_BORDER_YEAR): YearBorder[] {
  return Array.from({ length: until - from + 1 }, (_, i) => {
    const year = from + i
    const east = clock(ipchun(year), 'newYork').day.slice(5)
    const west = clock(ipchun(year), 'losAngeles').day.slice(5)
    return {
      year,
      ipchun: east,
      ipchunWest: west === east ? null : west,
      china: newYearChina(year).slice(5),
      korea: newYearKorea(year).slice(5),
    }
  })
}

// ── Animals and elements ──

const animalOfBranch = (branch: string) => YEAR_ANIMALS[ALL_BRANCHES.indexOf(branch)]
const branchOfAnimal = (animal: YearAnimal) => ALL_BRANCHES[YEAR_ANIMALS.indexOf(animal)]
const branchOfDay = (day: Day) => {
  const [y, m, d] = day.split('-').map(Number)
  return ALL_BRANCHES[computeDayPillarIndices(y, m, d).branchIndex]
}
const polarityOf = (year: number) => (year % 2 === 0 ? 'yang' : 'yin')

const isPair = ([a, b]: Pair, x: string, y: string) => (a === x && b === y) || (a === y && b === x)

function stemMeeting(stem: string, yearStem: string): StemMeeting {
  if (STEM_COMBINE.some(({ pair }) => isPair(pair, stem, yearStem))) return 'pairs'
  if (STEM_CLASH.some((pair) => isPair(pair, stem, yearStem))) return 'across'
  if (stem === yearStem) return 'same'
  const own = STEM_ELEMENT_KEY[stem]
  const theirs = STEM_ELEMENT_KEY[yearStem]
  if (own === theirs) return 'same-element'
  if (GENERATES[theirs] === own) return 'fed-by-year'
  if (GENERATES[own] === theirs) return 'feeds-year'
  return CONTROLS[theirs] === own ? 'shaped-by-year' : 'shapes-year'
}

function meets(branch: string, own: string): { relation: DailyRelation; grade: Grade } {
  const relation = relationForDay(branch, own)
  return { relation, grade: relationGrade(relation) }
}

/** The weaker relations the same two also have. */
function alsoMeets(branch: string, own: string, relation: DailyRelation): DailyRelation[] {
  const all: [DailyRelation, boolean][] = [
    ['pa', BREAK_PAIRS.some((pair) => isPair(pair, branch, own))],
    ['hai', HARM_PAIRS.some((pair) => isPair(pair, branch, own))],
    ['xing', isHyeong(branch, own)],
  ]
  return all.filter(([one, on]) => on && one !== relation).map(([one]) => one)
}

const trioOf = (branch: string): readonly string[] =>
  THREE_HARMONY.find(({ members }) => members.includes(branch))?.members ?? []

// ── The year, its months, its days ──

export function yearFacts(year: number): YearFacts {
  const { stem, branch } = yearPillarOfSajuYear(year)
  return {
    year,
    animal: animalOfBranch(branch),
    element: STEM_ELEMENT_KEY[stem],
    polarity: polarityOf(year),
    lastSame: year - 60,
    nextSame: year + 60,
    startsSaju: everywhere(ipchun(year)),
    endsSaju: everywhere(ipchun(year + 1)),
    china: lunarYear(newYearChina, year),
    korea: lunarYear(newYearKorea, year),
  }
}

/** The twelve saju months: each starts at its solar term, the first at Ipchun, the last in the next January. */
function monthsOf(year: number) {
  const terms = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1]
  const starts = [...terms.map((t) => solarTerm(t === 1 ? year + 1 : year, t)), ipchun(year + 1)]
  return terms.map((term, i) => ({
    branch: monthPillarOfTerm(year, term).branch,
    starts: moment(starts[i]),
    through: addDays(clock(starts[i + 1], 'newYork').day, -1),
  }))
}

/** Every full day of a month. The day it starts is left out, because its morning still belongs to the month before. */
function fullDays({ starts, through }: Pick<AnimalMonth, 'starts' | 'through'>): Day[] {
  const days: Day[] = []
  for (let day = addDays(starts.newYork.day, 1); day <= through; day = addDays(day, 1))
    days.push(day)
  return days
}

function holidayOn(day: Day): Localized | null {
  const en = holidayNameEn(day)
  return en ? { en: en.replace("'", '’'), ko: HOLIDAYS_KO[en] ?? en } : null
}

const isSeptember11 = (day: Day) => day.endsWith('-09-11')
const isWeekend = (day: Day) => weekdayOf(day) % 6 === 0

/** Seollal and Chuseok, Korea's two big family feasts. Each is three days: the day before and the day after count too. */
function isKoreanFeast(day: Day): boolean {
  const year = Number(day.slice(0, 4))
  return [newYearKorea(year), lunarDateToSolarString(`${year}-08-15`)].some(
    (feast) => day >= addDays(feast, -1) && day <= addDays(feast, 1)
  )
}

const isHoliday = (day: Day) => holidayNameEn(day) !== null || isKoreanFeast(day)

/** The rule of PickedDay in types.ts. The page prints it too. */
function pickDays(own: string, months: AnimalMonth[]) {
  const dayRelation = (day: Day) => meets(branchOfDay(day), own)
  const picked = (day: Day, month: number): PickedDay => {
    const { relation, grade } = dayRelation(day)
    const [y, m, d] = day.split('-').map(Number)
    const daily = computeZodiacDailyForDate(ZODIAC_ANIMALS[ALL_BRANCHES.indexOf(own)], { y, m, d })
    if (daily.grade !== grade) throw new Error(`/fortune grades ${day} differently`)
    return {
      day,
      weekday: weekdayOf(day),
      dayAnimal: animalOfBranch(branchOfDay(day)),
      relation,
      grade,
      month,
      holiday: holidayOn(day),
    }
  }
  const best = months
    .map(({ grade }, index) => ({ grade, index }))
    .sort((a, b) => b.grade - a.grade || a.index - b.index)
    .slice(0, 3)
    .map(({ index }) => index)
    .sort((a, b) => a - b)
  const daysToUse = best.map((index) => {
    const good = fullDays(months[index]).filter(
      (day) => dayRelation(day).grade === 5 && !isSeptember11(day)
    )
    return picked(good.find(isWeekend) ?? good[0], index)
  })
  const hard = months.findIndex(({ relation }) => relation === 'chung')
  const facing = fullDays(months[hard]).filter(
    (day) => dayRelation(day).relation === 'chung' && !isHoliday(day) && !isSeptember11(day)
  )
  // Not the day before a holiday either. Once in a long while every one of them is.
  const easy = facing.find((day) => !isHoliday(addDays(day, 1))) ?? facing[0]
  if (!easy) throw new Error('no day to go easy')
  return {
    daysToUse: daysToUse as [PickedDay, PickedDay, PickedDay],
    dayToGoEasy: picked(easy, hard),
  }
}

// ── One animal ──

function birthYear(year: number, pageYear: number, own: YearAnimal, before: YearAnimal): BirthYear {
  const { stem } = yearPillarOfSajuYear(year)
  const lunar = lunarYear(newYearChina, year)
  const korea = lunarYear(newYearKorea, year)
  const ipchunDay = clock(ipchun(year), 'newYork').day
  const between =
    addDays(ipchunDay, 1) < lunar.first
      ? {
          days: { first: addDays(ipchunDay, 1), last: addDays(lunar.first, -1) },
          bySaju: own,
          byLunar: before,
        }
      : lunar.first < ipchunDay
        ? {
            days: { first: lunar.first, last: addDays(ipchunDay, -1) },
            bySaju: before,
            byLunar: own,
          }
        : null
  return {
    year,
    element: STEM_ELEMENT_KEY[stem],
    polarity: polarityOf(year),
    turns: pageYear - year,
    stemMeeting: stemMeeting(stem, yearPillarOfSajuYear(pageYear).stem),
    lunar,
    lunarKorea: korea.first === lunar.first && korea.last === lunar.last ? null : korea,
    saju: { from: moment(ipchun(year)), until: moment(ipchun(year + 1)) },
    before,
    between,
  }
}

function samjaeOf(own: string, pageYear: number): Samjae {
  const branches = SAMJAE_BY_YEAR_BRANCH[own]
  const place = branches.indexOf(yearPillarOfSajuYear(pageYear).branch)
  let first = place < 0 ? pageYear + 1 : pageYear - place
  while (yearPillarOfSajuYear(first).branch !== branches[0]) first += 1
  return {
    years: [first, first + 1, first + 2],
    stage: place < 0 ? null : (['enters', 'stays', 'leaves'] as const)[place],
  }
}

function borderBirthday(animal: YearAnimal, borders: YearBorder[]): BorderBirthday {
  const day = BORDER_BIRTHDAYS[animal]
  const check = checkAnimal({ year: Number(day.slice(0, 4)), monthDay: day.slice(5) }, borders)
  if (!check || check.hourDecides) throw new Error(`${day} is no clear border birthday`)
  return { day, china: check.china, korea: check.korea, saju: check.saju }
}

function workOut(animal: YearAnimal, year: number): AnimalYearFacts {
  const own = branchOfAnimal(animal)
  const pillar = yearPillarOfSajuYear(year)
  const { relation, grade } = meets(pillar.branch, own)
  const trio = trioOf(own)
  const third =
    trio.includes(pillar.branch) && pillar.branch !== own
      ? trio.find((branch) => branch !== own && branch !== pillar.branch)
      : undefined
  const plainMonths = monthsOf(year)
  const months: AnimalMonth[] = plainMonths.map(({ branch, starts, through }) => {
    const month = meets(branch, own)
    return {
      monthAnimal: animalOfBranch(branch),
      starts,
      through,
      ...month,
      kind: KIND_OF_GRADE[month.grade],
    }
  })
  const before = YEAR_ANIMALS[(YEAR_ANIMALS.indexOf(animal) + 11) % 12]
  const birthYears: BirthYear[] = []
  for (let born = FIRST_BIRTH_YEAR; born <= year; born++) {
    if (yearPillarOfSajuYear(born).branch === own)
      birthYears.push(birthYear(born, year, animal, before))
  }
  return {
    year: yearFacts(year),
    animal,
    meeting: {
      relation,
      grade,
      also: alsoMeets(pillar.branch, own, relation),
      trio: third
        ? {
            third: animalOfBranch(third),
            month: plainMonths.findIndex(({ branch }) => branch === third),
          }
        : null,
      element: BRANCH_ELEMENT_KEY[own],
      yearElement: BRANCH_ELEMENT_KEY[pillar.branch],
      lastTime: year - 12,
    },
    birthYears,
    months,
    ...pickDays(own, months),
    samjae: samjaeOf(own, year),
    border: borderBirthday(animal, yearBorders(year)),
  }
}

/** The same question always has the same answer, so each page works it out once. */
function remember<T>(work: (key: string) => T): (key: string) => T {
  const known = new Map<string, T>()
  return (key) => {
    const hit = known.get(key)
    if (hit !== undefined) return hit
    const fresh = work(key)
    known.set(key, fresh)
    return fresh
  }
}

const animalFacts = remember((key) => {
  const [animal, year] = key.split(' ')
  return workOut(animal as YearAnimal, Number(year))
})

export function animalYearFacts(animal: YearAnimal, year: number): AnimalYearFacts {
  return animalFacts(`${animal} ${year}`)
}

export function animalYearLinks(animal: YearAnimal): AnimalYearLinks {
  const own = branchOfAnimal(animal)
  const known = new Set(allPairSlugs())
  const to = (other: YearAnimal) => {
    const slug = canonicalPairSlug(
      ZODIAC_ANIMALS[YEAR_ANIMALS.indexOf(animal)],
      ZODIAC_ANIMALS[YEAR_ANIMALS.indexOf(other)]
    )
    if (!known.has(slug)) throw new Error(`no pair page ${slug}`)
    return `/compatibility/zodiac/${slug}`
  }
  const partners = SIX_HARMONY.filter(({ pair }) => pair.includes(own)).map(({ pair }) =>
    animalOfBranch(pair[0] === own ? pair[1] : pair[0])
  )
  const trio = trioOf(own)
    .filter((branch) => branch !== own)
    .map(animalOfBranch)
  const across = YEAR_ANIMALS.filter(
    (other) => relationForDay(branchOfAnimal(other), own) === 'chung'
  )
  const isEasy = (other: YearAnimal) => meets(branchOfAnimal(other), own).grade === 5
  return {
    today: `/fortune/${oldSlug(animal)}`,
    pairs: [
      ...partners.map((other) => ({
        href: to(other),
        animal: other,
        tone: isEasy(other) ? ('partner' as const) : ('stubborn-partner' as const),
      })),
      ...trio.map((other) => ({ href: to(other), animal: other, tone: 'trio' as const })),
      ...across.map((other) => ({ href: to(other), animal: other, tone: 'across' as const })),
    ],
    table: `${TABLE_PATH}/${animal}#me`,
  }
}

// ── The hub ──

function digitsOf(year: number): BirthDigit[] {
  const yearStem = yearPillarOfSajuYear(year).stem
  return Array.from({ length: 10 }, (_, i) => {
    const { stem } = yearPillarOfSajuYear(1980 + i)
    return {
      digit: i as BirthDigit['digit'],
      element: STEM_ELEMENT_KEY[stem],
      polarity: polarityOf(i),
      stemMeeting: stemMeeting(stem, yearStem),
    }
  })
}

const hub = remember((key): ZodiacYearHubFacts => {
  const year = Number(key)
  const newMoon = NEW_MOONS[year]
  if (!newMoon) throw new RangeError(`no new moon written down for ${year}`)
  const splitYears: ZodiacYearHubFacts['splitYears'] = []
  for (let one = FIRST_BIRTH_YEAR; one <= year + 1; one++) {
    const china = newYearChina(one)
    const korea = newYearKorea(one)
    if (china !== korea) splitYears.push({ year: one, china, korea })
  }
  return {
    year: yearFacts(year),
    newMoon: everywhere(new Date(newMoon)),
    animals: YEAR_ANIMALS.map((animal) => {
      const { birthYears, meeting, samjae } = animalYearFacts(animal, year)
      return {
        animal,
        birthYears: birthYears.map((born) => born.year),
        relation: meeting.relation,
        grade: meeting.grade,
        samjae,
      }
    }),
    digits: digitsOf(year),
    splitYears,
    borders: yearBorders(year + 1),
  }
})

export function hubFacts(year: number): ZodiacYearHubFacts {
  return hub(String(year))
}
