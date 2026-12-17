// "내 띠 찾기" — 태어난 해(필요하면 월 · 일) → 띠. 클라이언트 번들용 가벼운 순수 모듈.
//
// 사주의 해는 1월 1일이 아니라 입춘(立春, 'start of spring', 2월 3~5일)에 바뀐다 — 사이트의 사주 엔진
// (saju.ts 년주 · datePillars.getSajuYearForDate)과 같은 규칙이다. 그래서 1월 · 2월 초 생일은 앞 해의
// 띠다. 입춘 날짜는 서버가 엔진의 KASI 절기표(getSolarTermKST)에서 뽑아 표로 넘긴다(ipchunTable.ts) —
// 여기서 절기표(수백 KB)를 클라이언트로 끌어오지 않는다.
//
// 띠 순서는 zodiacDaily.ZODIAC_ANIMALS(子→亥)와 같아야 한다 — 테스트가 대조한다.

/** 子(쥐) → 亥(돼지) 순서의 슬러그. */
export const ANIMAL_SLUG_ORDER = [
  'rat',
  'ox',
  'tiger',
  'rabbit',
  'dragon',
  'snake',
  'horse',
  'sheep',
  'monkey',
  'rooster',
  'dog',
  'pig',
] as const

export type AnimalSlug = (typeof ANIMAL_SLUG_ORDER)[number]

/** 사주년 번호 → 띠 슬러그. 60갑자 기준: (year - 4) mod 12 (1984·1996·2008·2020 = 쥐). */
export function animalSlugForSajuYear(sajuYear: number): AnimalSlug {
  return ANIMAL_SLUG_ORDER[(((sajuYear - 4) % 12) + 12) % 12]
}

/** 그해 입춘이 든 날 — 보는 사람의 존 기준 날짜와 한국(KST) 날짜(둘이 다를 수 있다). YYYY-MM-DD. */
export interface IpchunDay {
  local: string
  kst: string
}

export type IpchunTable = Record<number, IpchunDay>

export interface FindAnimalInput {
  year: number
  /** 1~12. 모르면 생략. */
  month?: number | null
  /** 1~31. 모르면 생략. */
  day?: number | null
}

export type FindAnimalResult =
  /** 띠가 하나로 정해졌다. beforeIpchun = 1월 · 2월 초라 앞 해의 띠로 셌다. */
  | { kind: 'animal'; slug: AnimalSlug; sajuYear: number; beforeIpchun: boolean }
  /** 해만 알 때 — 입춘 전(1월 · 2월 초)이면 앞 해의 띠. 월을 고르면 정해진다. */
  | { kind: 'needs-date'; slug: AnimalSlug; prevSlug: AnimalSlug; ipchun: IpchunDay }
  /** 입춘이 든 날에 태어났다 — 태어난 시각 · 곳에 따라 갈린다. */
  | { kind: 'boundary'; slug: AnimalSlug; prevSlug: AnimalSlug; ipchun: IpchunDay }

const pad = (n: number) => String(n).padStart(2, '0')

/** 입춘 표에 없는 해(표 밖) — 엔진 폴백과 같은 근사: 2월 4일. */
function ipchunFor(year: number, table: IpchunTable): IpchunDay {
  const hit = table[year]
  if (hit) return hit
  const approx = `${year}-02-04`
  return { local: approx, kst: approx }
}

/** 태어난 해(+ 월 · 일) → 띠. 순수 함수. */
export function findAnimal(input: FindAnimalInput, table: IpchunTable): FindAnimalResult {
  const { year } = input
  const month = input.month ?? null
  const day = input.day ?? null
  const slug = animalSlugForSajuYear(year)
  const prevSlug = animalSlugForSajuYear(year - 1)
  const ipchun = ipchunFor(year, table)

  // 3월 이후는 언제나 그해 띠, 1월은 언제나 앞 해 띠(입춘은 늘 2월 3~5일).
  if (month !== null && month >= 3) {
    return { kind: 'animal', slug, sajuYear: year, beforeIpchun: false }
  }
  if (month === 1) {
    return { kind: 'animal', slug: prevSlug, sajuYear: year - 1, beforeIpchun: true }
  }
  if (month === 2 && day !== null) {
    const birth = `${year}-${pad(month)}-${pad(day)}`
    const first = ipchun.local < ipchun.kst ? ipchun.local : ipchun.kst
    const last = ipchun.local < ipchun.kst ? ipchun.kst : ipchun.local
    if (birth < first) {
      return { kind: 'animal', slug: prevSlug, sajuYear: year - 1, beforeIpchun: true }
    }
    if (birth > last) {
      return { kind: 'animal', slug, sajuYear: year, beforeIpchun: false }
    }
    return { kind: 'boundary', slug, prevSlug, ipchun }
  }
  return { kind: 'needs-date', slug, prevSlug, ipchun }
}

/** 'YYYY-MM-DD' → 'Feb 4' / '2월 4일'. */
export function monthDayLabel(ymd: string, locale: 'ko' | 'en'): string {
  const [, m, d] = ymd.split('-').map(Number)
  if (locale === 'ko') return `${m}월 ${d}일`
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return `${MONTHS[m - 1]} ${d}`
}

/**
 * 입춘이 든 날 이름표 — 보는 사람 존과 한국 날짜가 같으면 'Feb 4', 다르면 둘을 이은 'Feb 3–4'
 * ('2월 3~4일'). 경계(boundary) 안내에서 고른 날(예: 2월 4일)과 다른 날 하나만 보여 헷갈리지 않게.
 */
export function ipchunSpanLabel(ipchun: IpchunDay, locale: 'ko' | 'en'): string {
  if (ipchun.local === ipchun.kst) return monthDayLabel(ipchun.local, locale)
  const [first, last] =
    ipchun.local < ipchun.kst ? [ipchun.local, ipchun.kst] : [ipchun.kst, ipchun.local]
  const lastDay = Number(last.split('-')[2])
  if (first.slice(0, 7) !== last.slice(0, 7)) {
    return `${monthDayLabel(first, locale)}${locale === 'ko' ? '~' : '–'}${monthDayLabel(last, locale)}`
  }
  return locale === 'ko'
    ? `${monthDayLabel(first, locale).replace(/일$/, '')}~${lastDay}일`
    : `${monthDayLabel(first, locale)}–${lastDay}`
}

/** 영어 관사 — 'a Horse' · 'an Ox'. */
export function articleFor(word: string): 'a' | 'an' {
  return /^[aeiou]/i.test(word) ? 'an' : 'a'
}
