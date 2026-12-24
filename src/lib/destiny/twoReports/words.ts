/** Small word helpers for the tables: pairs of languages, placeholders, particles, dates, names. */
import type { Bi, Span, Why } from './types'
import { dayOf, monthOf, weekdayOf } from './facts/dates'

export const b = (en: string, ko: string): Bi => ({ en, ko })
export const why = (plain: Bi, exact: Bi): Why => ({ plain, exact })

/** Joins sentences with one space, skipping empty ones. */
export const join = (...parts: Array<Bi | null | undefined>): Bi => {
  const use = parts.filter((p): p is Bi => !!p && !!p.en)
  return b(use.map((p) => p.en).join(' '), use.map((p) => p.ko).join(' '))
}

/** "Venus, Mars and the Moon". */
export const listBi = (all: readonly Bi[]): Bi =>
  b(
    all
      .map((x) => x.en)
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1'),
    all.map((x) => x.ko).join(', ')
  )
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const capBi = (x: Bi): Bi => b(cap(x.en), x.ko)

const PARTICLES: Readonly<Record<string, [string, string]>> = {
  이: ['이', '가'],
  은: ['은', '는'],
  을: ['을', '를'],
  과: ['과', '와'],
  이에요: ['이에요', '예요'],
  이었고: ['이었고', '였고'],
  으로: ['으로', '로'],
  인: ['인', '인'],
}

/** Puts the right Korean particle behind a word: josa('소', '은') is '소는'. */
export function josa(word: string, particle: keyof typeof PARTICLES | string): string {
  const pair = PARTICLES[particle]
  if (!pair) return word + particle
  // "축(丑)" is read as "축": what stands in brackets has no sound.
  const read = word.replace(/\([^)]*\)$/, '')
  const code = read.charCodeAt(read.length - 1)
  if (code < 0xac00 || code > 0xd7a3) return word + pair[1]
  const final = (code - 0xac00) % 28
  // After a final ㄹ the direction particle stays short.
  if (particle === '으로' && final === 8) return word + '로'
  return word + (final > 0 ? pair[0] : pair[1])
}

/**
 * Fills {name} in both languages. In Korean {name:은} adds the particle that fits the word.
 * An unknown name is an error: no half-filled sentence may reach a reader.
 */
export function fill(text: Bi, values: Readonly<Record<string, Bi>>): Bi {
  const put = (s: string, lang: 'en' | 'ko') =>
    s.replace(/\{(\w+)(?::([가-힣]+))?\}/g, (_, name: string, particle?: string) => {
      const value = values[name]
      if (!value) throw new Error(`missing word {${name}} in "${s}"`)
      const word = value[lang]
      return particle && lang === 'ko' ? josa(word, particle) : word
    })
  return b(put(text.en, 'en'), put(text.ko, 'ko'))
}

// ── dates ──────────────────────────────────────────────────────────

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
/** AP style: March to July stay as they are. */
const SHORT = [
  'Jan',
  'Feb',
  'March',
  'April',
  'May',
  'June',
  'July',
  'Aug',
  'Sept',
  'Oct',
  'Nov',
  'Dec',
] as const
const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const
const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const

const nth = (n: number): string => {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

export const monthWord = (month: number): Bi => b(MONTHS[month - 1], `${month}월`)
export const monthShort = (month: number): Bi => b(SHORT[month - 1], `${month}월`)

export const dateWords = {
  /** August 3 */
  plain: (d: string): Bi =>
    b(`${MONTHS[monthOf(d) - 1]} ${dayOf(d)}`, `${monthOf(d)}월 ${dayOf(d)}일`),
  /** Sept 21 */
  short: (d: string): Bi =>
    b(`${SHORT[monthOf(d) - 1]} ${dayOf(d)}`, `${monthOf(d)}월 ${dayOf(d)}일`),
  /** Tuesday, August 3 */
  full: (d: string): Bi =>
    b(
      `${WEEKDAYS[weekdayOf(d)]}, ${MONTHS[monthOf(d) - 1]} ${dayOf(d)}`,
      `${monthOf(d)}월 ${dayOf(d)}일 ${WEEKDAYS_KO[weekdayOf(d)]}요일`
    ),
  /** Tuesday the 3rd: inside a row that already names the month. */
  inMonth: (d: string): Bi =>
    b(
      `${WEEKDAYS[weekdayOf(d)]} the ${nth(dayOf(d))}`,
      `${dayOf(d)}일 ${WEEKDAYS_KO[weekdayOf(d)]}요일`
    ),
  /** the 15th */
  nth: (d: string): Bi => b(`the ${nth(dayOf(d))}`, `${dayOf(d)}일`),
  weekday: (d: string): Bi => b(WEEKDAYS[weekdayOf(d)], `${WEEKDAYS_KO[weekdayOf(d)]}요일`),
  /** July 7 to August 6, or July 7 to 26 */
  range: (s: Span): Bi => {
    const same = monthOf(s.from) === monthOf(s.to)
    const to = same ? String(dayOf(s.to)) : dateWords.plain(s.to).en
    return b(
      `${dateWords.plain(s.from).en} to ${to}`,
      `${dateWords.plain(s.from).ko}~${same ? `${dayOf(s.to)}일` : dateWords.plain(s.to).ko}`
    )
  },
}

// ── names ──────────────────────────────────────────────────────────

/** The twelve lower letters as animals. */
export const ANIMAL: Readonly<Record<string, Bi>> = {
  子: b('Rat', '쥐'),
  丑: b('Ox', '소'),
  寅: b('Tiger', '호랑이'),
  卯: b('Rabbit', '토끼'),
  辰: b('Dragon', '용'),
  巳: b('Snake', '뱀'),
  午: b('Horse', '말'),
  未: b('Goat', '양'),
  申: b('Monkey', '원숭이'),
  酉: b('Rooster', '닭'),
  戌: b('Dog', '개'),
  亥: b('Pig', '돼지'),
}
/** "an Ox day", "a Goat year". */
export const anAnimal = (branch: string): string =>
  branch === '丑' ? 'an Ox' : `a ${ANIMAL[branch].en}`

export type ElementId = 'wood' | 'fire' | 'earth' | 'metal' | 'water'
export const ELEMENT: Readonly<Record<ElementId, Bi>> = {
  wood: b('wood', '나무'),
  fire: b('fire', '불'),
  earth: b('earth', '흙'),
  metal: b('metal', '쇠'),
  water: b('water', '물'),
}
export const STEM_ELEMENT: Readonly<Record<string, ElementId>> = {
  甲: 'wood',
  乙: 'wood',
  丙: 'fire',
  丁: 'fire',
  戊: 'earth',
  己: 'earth',
  庚: 'metal',
  辛: 'metal',
  壬: 'water',
  癸: 'water',
}
/** Upper letters by their usual names. */
export const STEM: Readonly<Record<string, Bi>> = {
  甲: b('Yang Wood', '갑목'),
  乙: b('Yin Wood', '을목'),
  丙: b('Yang Fire', '병화'),
  丁: b('Yin Fire', '정화'),
  戊: b('Yang Earth', '무토'),
  己: b('Yin Earth', '기토'),
  庚: b('Yang Metal', '경금'),
  辛: b('Yin Metal', '신금'),
  壬: b('Yang Water', '임수'),
  癸: b('Yin Water', '계수'),
}
export const PLANET: Readonly<Record<string, Bi>> = {
  Sun: b('the Sun', '태양'),
  Moon: b('the Moon', '달'),
  Mercury: b('Mercury', '수성'),
  Venus: b('Venus', '금성'),
  Mars: b('Mars', '화성'),
  Jupiter: b('Jupiter', '목성'),
  Saturn: b('Saturn', '토성'),
  Uranus: b('Uranus', '천왕성'),
  Neptune: b('Neptune', '해왕성'),
  Pluto: b('Pluto', '명왕성'),
}
/** The four corners of a chart in everyday words. The technical name stands in TECH_POINT. */
export const POINT: Readonly<Record<string, Bi>> = {
  Ascendant: b('your rising sign', '내 상승 별자리'),
  Descendant: b('your partner point', '짝을 뜻하는 지점'),
  MC: b('your career point', '직업을 뜻하는 지점'),
  IC: b('your home point', '집을 뜻하는 지점'),
}
/** For a reader under 19: no partner anywhere. */
export const POINT_YOUNG: Readonly<Record<string, Bi>> = {
  ...POINT,
  Descendant: b('the point for your closest friends', '가까운 친구를 뜻하는 지점'),
  MC: b('the point for school and plans', '학교와 계획을 뜻하는 지점'),
}
/** For a reader who may have stopped working: no career anywhere. */
export const POINT_LATER: Readonly<Record<string, Bi>> = {
  ...POINT,
  MC: b('the point for your public life', '바깥 활동을 뜻하는 지점'),
}
export const TECH_POINT: Readonly<Record<string, Bi>> = {
  Ascendant: b('the Ascendant', '상승점(ASC)'),
  MC: b('the MC', '중천점(MC)'),
}
/** Said once, the first time a planet is named as a reason. */
export const PLANET_FOR: Readonly<Record<string, Bi>> = {
  Venus: b('Venus, the planet for liking and being liked,', '호감을 뜻하는 금성'),
  Jupiter: b('Jupiter, the planet for good luck,', '행운을 뜻하는 목성'),
  Mars: b('Mars, the planet for taking the first step,', '먼저 움직이는 힘을 뜻하는 화성'),
  Sun: b('the Sun, which shows people who you are,', '나를 드러내 보이는 태양'),
  Mercury: b('Mercury, the planet for talking,', '말을 뜻하는 수성'),
}
export const SIGN: Readonly<Record<string, Bi>> = {
  aries: b('Aries', '양자리'),
  taurus: b('Taurus', '황소자리'),
  gemini: b('Gemini', '쌍둥이자리'),
  cancer: b('Cancer', '게자리'),
  leo: b('Leo', '사자자리'),
  virgo: b('Virgo', '처녀자리'),
  libra: b('Libra', '천칭자리'),
  scorpio: b('Scorpio', '전갈자리'),
  sagittarius: b('Sagittarius', '사수자리'),
  capricorn: b('Capricorn', '염소자리'),
  aquarius: b('Aquarius', '물병자리'),
  pisces: b('Pisces', '물고기자리'),
}
/** The ten roles by their usual technical names. */
export const ROLE_NAME: Readonly<Record<string, Bi>> = {
  비견: b('Friend', '비견'),
  겁재: b('Rob Wealth', '겁재'),
  식신: b('Eating God', '식신'),
  상관: b('Hurting Officer', '상관'),
  편재: b('Indirect Wealth', '편재'),
  정재: b('Direct Wealth', '정재'),
  편관: b('Seven Killings', '편관'),
  정관: b('Direct Officer', '정관'),
  편인: b('Indirect Resource', '편인'),
  정인: b('Direct Resource', '정인'),
}
/** Lower letters by their technical names. */
export const BRANCH: Readonly<Record<string, Bi>> = {
  子: b('Rat', '자(子)'),
  丑: b('Ox', '축(丑)'),
  寅: b('Tiger', '인(寅)'),
  卯: b('Rabbit', '묘(卯)'),
  辰: b('Dragon', '진(辰)'),
  巳: b('Snake', '사(巳)'),
  午: b('Horse', '오(午)'),
  未: b('Goat', '미(未)'),
  申: b('Monkey', '신(申)'),
  酉: b('Rooster', '유(酉)'),
  戌: b('Dog', '술(戌)'),
  亥: b('Pig', '해(亥)'),
}
/** "Yin Fire Ox" / "정축(丁丑)" */
export function pillarName(stem: string, branch: string): Bi {
  const ko = STEM[stem].ko.charAt(0) + BRANCH[branch].ko.charAt(0)
  return b(`${STEM[stem].en} ${ANIMAL[branch].en}`, `${ko}(${stem}${branch})`)
}
export const SAJU_BRANCHES = Object.keys(ANIMAL)
