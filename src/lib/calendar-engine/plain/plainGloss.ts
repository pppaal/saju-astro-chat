/**
 * 화면 풀이(gloss) — 엔진 글을 *뜻이 같은* 쉬운 말로 바꿔 그린다(압축 달력, build plan r2 §3.2).
 *
 *  - 그리는 곳에서만 부른다: Today 카드 · 하루 시트/패널 · 근거 카드 · 예시 달(SamplePeek) · 공유 글.
 *    엔진 · .ics · 상담 넘김은 부르지 않는다(상담 LLM 은 엔진 말을 그대로 읽고, .ics 는 바이트가
 *    그대로여야 한다).
 *  - 판단을 바꾸지 않는다 — 이름을 풀어 쓰거나('your Jupiter' → "Jupiter's place in your birth
 *    chart") 크기 말을 동사로('is a big pull' → 'slows the day a lot') 옮길 뿐이다.
 *  - EN 만. KO 는 그대로 돌려준다(glossKo — 테스트가 본다).
 *  - 두 번 불러도 같다(idempotent — 테스트가 본다).
 *
 * 새 엔진 말이 생겨 새 짝(엔진 글 → 보이는 글)이 나오면 테스트(plainGloss.test.ts)가 실패한다 —
 * 사람이 보고 plainGloss.pairs.json 에 넣기 전까지.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { ReasonTag } from './plainTypes'

export const GLOSS_ANIMALS = [
  'Rat',
  'Ox',
  'Tiger',
  'Rabbit',
  'Dragon',
  'Snake',
  'Horse',
  'Goat',
  'Monkey',
  'Rooster',
  'Dog',
  'Pig',
] as const
export const GLOSS_ELEMENTS = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'] as const
export const GLOSS_PLANETS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
  'Chiron',
] as const

const AN = GLOSS_ANIMALS.join('|')
const EL = GLOSS_ELEMENTS.join('|')
const PL = GLOSS_PLANETS.join('|')

/** 'a lot' · 'somewhat' · 'a little' — 엔진의 고정 크기 띠(big · medium · small) 그대로. */
const AMOUNT = { big: 'a lot', medium: 'somewhat', small: 'a little' } as const

/**
 * IANA 존 도시 → 미국 지역 시간 이름. 'Chicago time' 은 그 도시 사람의 시계로 읽혀서(round 1),
 * 미국 6 존만 지역 이름으로. 그 밖(Phoenix · Seoul …)은 엔진의 도시 이름 그대로.
 */
export const US_ZONE_NAMES: Readonly<Record<string, string>> = {
  'New York': 'US Eastern',
  Chicago: 'US Central',
  Denver: 'US Mountain',
  'Los Angeles': 'US Pacific',
  Anchorage: 'Alaska',
  Honolulu: 'Hawaii',
}

/** 화면의 존 이름 — 'Chicago' → 'US Central'(EN 만). */
export function zoneLabel(city: string, L: AppLocale): string {
  return L === 'en' ? (US_ZONE_NAMES[city] ?? city) : city
}

export interface GlossOptions {
  /**
   * 설 기준 띠(EN) — 엔진의 'your birth-year Pig' 가 이 띠와 같을 때만 'your zodiac animal (Pig)'.
   * 다르거나 모르면 'your birth-year animal (Pig)' (사주 해는 입춘에, 띠는 설에 바뀐다).
   */
  lunarYearAnimal?: string
  /** 바꾼 짝마다 — 테스트가 검토된 짝 표와 맞춰 본다. */
  onMatch?: (rule: string, engine: string, shown: string) => void
}

type Replace = string | ((m: RegExpExecArray, opts: GlossOptions) => string)

export interface GlossRule {
  rule: string
  pattern: RegExp
  replace: Replace
}

const cap = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** '$1' · '$2' 를 매치로 채운다(String.replace 와 같은 규칙, 이름 그룹 없음). */
function expand(tpl: string, m: RegExpExecArray): string {
  return tpl.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? '')
}

/**
 * 차례가 뜻이다 — 위 규칙의 결과를 아래 규칙이 다시 건드리지 않게(예: 띠 이름 → 괄호 묶기).
 * 모든 패턴은 g 플래그.
 */
export const GLOSS_RULES: readonly GlossRule[] = [
  // ── 출생 차트의 행성 뜻 줄 — 'Your Saturn stands for duty' → 'In your birth chart, Saturn stands for duty'
  // (아래 규칙의 "Saturn's place … stands for" 보다 뜻이 바로 읽힌다).
  {
    rule: 'natal planet',
    pattern: new RegExp(`\\bYour (${PL}) stands for\\b`, 'g'),
    replace: (m) =>
      `In your birth chart, ${m[1] === 'Sun' || m[1] === 'Moon' ? 'the ' : ''}${m[1]} stands for`,
  },
  // ── 출생 차트의 행성 — 'your Jupiter' / 'your birth Sun' → "the Sun's place in your birth chart"
  {
    rule: 'natal planet',
    pattern: new RegExp(`\\b(your|Your) (?:birth )?(${PL})\\b(?! sign)`, 'g'),
    replace: (m) => {
      const b = `${m[2] === 'Sun' || m[2] === 'Moon' ? 'the ' : ''}${m[2]}'s place in your birth chart`
      return m[1] === 'Your' ? cap(b) : b
    },
  },
  // ── 출생 기둥의 동물 — 해(年)는 띠, 나머지는 기둥 이름을 붙인다.
  {
    rule: 'birth-year animal',
    pattern: new RegExp(`\\b([Yy])our birth-year (${AN})\\b`, 'g'),
    replace: (m, o) =>
      o.lunarYearAnimal && o.lunarYearAnimal === m[2]
        ? `${m[1]}our zodiac animal (${m[2]})`
        : `${m[1]}our birth-year animal (${m[2]})`,
  },
  {
    rule: 'birth-pillar animal',
    pattern: new RegExp(`\\b([Yy])our birth-(month|day|hour) (${AN})\\b`, 'g'),
    replace: '$1our birth-$2 animal ($3)',
  },
  // ── 그날의 동물 — 'the Ox day's Water' → "the Water in the day's animal (Ox)"(아래 규칙보다 먼저).
  {
    rule: 'day animal',
    pattern: new RegExp(`\\b([Tt])he (${AN}) day's (${EL})\\b`, 'g'),
    replace: "$1he $3 in the day's animal ($2)",
  },
  {
    rule: 'day animal',
    pattern: new RegExp(`\\b([Tt]he )?(${AN}) day\\b(?!'s)`, 'g'),
    replace: (m) => {
      const b = `the day's animal (${m[2]})`
      return m[1] === 'The ' || (!m[1] && m.index === 0) ? cap(b) : b
    },
  },
  {
    rule: 'day animal',
    pattern: new RegExp(`\\bThe (${AN})'s (${EL})\\b`, 'g'),
    replace: "The $2 in the day's animal ($1)",
  },
  {
    rule: 'day animal',
    pattern: new RegExp(`\\bThe (${AN}) gives\\b`, 'g'),
    replace: "The day's animal ($1) gives",
  },
  // ── 사주 오행 — 'element' 를 한 번 붙인다(엔진이 'the day's Fire element' 라고 하듯).
  {
    rule: 'saju element',
    pattern: new RegExp(`\\b([Tt])he day's (${EL})(?: element)?\\b`, 'g'),
    replace: "$1he day's element ($2)",
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\b(${EL}) day\\b`, 'g'),
    replace: '$1-element day',
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\b([Yy])our core (${EL})\\b`, 'g'),
    replace: '$1our core element ($2)',
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\bYour (${EL}) is in its\\b`, 'g'),
    replace: 'Your core element ($1) is in its',
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\byour birth month's (${EL})\\b`, 'g'),
    replace: "your birth month's element ($1)",
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\bthe (${EL}) (built|of your|in your)\\b`, 'g'),
    replace: 'the $1 element $2',
  },
  {
    rule: 'saju element',
    pattern: new RegExp(`\\bbuild (${EL})\\b`, 'g'),
    replace: 'build the $1 element',
  },
  // ── 'your chart' — 어느 차트인지(round 2: 'helps your chart: which chart?').
  { rule: 'chart', pattern: /\byour chart\b/g, replace: 'your birth chart' },
  // ── 엔진의 뜻 줄이 이미 'a clash is one of the strongest pulls in saju' 라고 부르는 말.
  { rule: 'standoff', pattern: /\b([Aa]) standoff with\b/g, replace: '$1 clash with' },
  // ── 기둥 영역 — '(Pig) (home and family)' → '(Pig: home and family)'(같은 말, 괄호 하나).
  {
    rule: 'pillar area',
    pattern: new RegExp(`\\((${AN})\\) \\(([^)]+)\\)`, 'g'),
    replace: '($1: $2)',
  },
  // ── 크기 말 — 'is a big pull' → 'slows the day a lot'(엔진: 내림이 큰 날은 'slower days').
  {
    rule: 'lift / pull size',
    pattern: /\b(is|are|adds|add) a (big|medium|small) (lift|pull)\b/g,
    replace: (m) => {
      const plural = m[1] === 'are' || m[1] === 'add'
      const verb = m[3] === 'lift' ? 'lift' : 'slow'
      return `${plural ? verb : `${verb}s`} the day ${AMOUNT[m[2] as keyof typeof AMOUNT]}`
    },
  },
  {
    rule: 'lift / pull size',
    pattern: /\b(is|are|adds|add) a push and pull\b/g,
    replace: (m) =>
      m[1] === 'are' || m[1] === 'add'
        ? 'both lift and slow the day'
        : 'both lifts and slows the day',
  },
  // ── 판정 · 몫 · 뜻 줄의 'pull' → 'slow'.
  { rule: 'pull -> slow', pattern: /\bpulled it down\b/g, replace: 'slowed it' },
  { rule: 'pull -> slow', pattern: /\bpulled the day down\b/g, replace: 'slowed the day' },
  {
    rule: 'pull -> slow',
    pattern: /\bBig lifts and big pulls\b/g,
    replace: 'Big lifts and big slow-downs',
  },
  { rule: 'pull -> slow', pattern: /\b([Ll])ifts and pulls\b/g, replace: '$1ifts and slow-downs' },
  { rule: 'pull -> slow', pattern: /\b([Tt])he pulls were\b/g, replace: '$1he slow-downs were' },
  { rule: 'pull -> slow', pattern: /\bstrongest pulls\b/g, replace: 'strongest slow-downs' },
  { rule: 'pull -> slow', pattern: /\bastrology's pulls\b/g, replace: "astrology's slow-downs" },
  // ── 'For checking against an almanac' 줄 이름 — 'Saju · big lift' → 'Korean astrology · lifts a lot'
  // (근거 줄 띠 tagGlossEn 과 같은 말). 크기 · 방향 말을 먼저, 체계 이름은 아래에서.
  {
    rule: 'reason tag',
    pattern: /· (big|medium|small) (lift|pull)\b/g,
    replace: (m) =>
      `· ${m[2] === 'lift' ? 'lifts' : 'slows'} ${AMOUNT[m[1] as keyof typeof AMOUNT]}`,
  },
  { rule: 'reason tag', pattern: /· lift and pull\b/g, replace: '· lifts and slows' },
  {
    rule: 'system name',
    pattern: /\b(Saju|Astrology) · /g,
    replace: (m) => `${m[1] === 'Saju' ? 'Korean' : 'Western'} astrology · `,
  },
  { rule: 'system name', pattern: /\bSaju month\b/g, replace: 'Korean-astrology month' },
  // 같은 날 함께 켜진 두 줄 — 'Charm day (saju) and Venus (planets)'.
  {
    rule: 'system name',
    pattern: /\(saju\) and ([^()]+) \(planets\)/g,
    replace: '(Korean astrology) and $1 (Western astrology)',
  },
  // ── 체계 이름 — 사이트의 EN 이름은 'Korean astrology'(saju) · 'Western astrology'.
  { rule: 'system name', pattern: /\bIn saju\b/g, replace: 'In Korean astrology' },
  { rule: 'system name', pattern: /; in astrology, /g, replace: '; in Western astrology, ' },
  { rule: 'system name', pattern: /\bIn astrology, /g, replace: 'In Western astrology, ' },
  {
    rule: 'system name',
    pattern: /\b([Aa]) saju (marker|cycle|combination pattern|sign)\b/g,
    replace: '$1 Korean-astrology $2',
  },
  { rule: 'system name', pattern: /\bparts saju\b/g, replace: 'parts Korean astrology' },
  { rule: 'system name', pattern: /\bfrom saju\b/g, replace: 'from Korean astrology' },
  { rule: 'system name', pattern: /\b[Ss]aju's\b/g, replace: "Korean astrology's" },
  { rule: 'system name', pattern: /\bso astrology's\b/g, replace: "so Western astrology's" },
  {
    rule: 'system name',
    pattern: /\bThe astrology part\b/g,
    replace: 'The Western astrology part',
  },
  { rule: 'system name', pattern: /\b(parts?) astrology\b/g, replace: '$1 Western astrology' },
  {
    rule: 'system name',
    pattern: /\b([Aa]) new saju month\b/g,
    replace: '$1 new Korean-astrology month',
  },
  { rule: 'system name', pattern: /\bin saju\b/g, replace: 'in Korean astrology' },
  { rule: 'system name', pattern: /\bsaju theme\b/g, replace: 'Korean-astrology theme' },
  // ── 존 이름 — 'Chicago time' → 'US Central time'.
  {
    rule: 'time zone',
    pattern: new RegExp(`\\b(${Object.keys(US_ZONE_NAMES).join('|')}) time\\b`, 'g'),
    replace: (m) => `${US_ZONE_NAMES[m[1]]} time`,
  },
]

/** 엔진 글 → 보이는 글(EN). 바꾼 짝마다 onMatch. */
export function glossEn(text: string, opts: GlossOptions = {}): string {
  let out = text
  for (const r of GLOSS_RULES) {
    r.pattern.lastIndex = 0
    if (!r.pattern.test(out)) continue
    r.pattern.lastIndex = 0
    let res = ''
    let last = 0
    let m: RegExpExecArray | null
    while ((m = r.pattern.exec(out)) !== null) {
      const shown = typeof r.replace === 'string' ? expand(r.replace, m) : r.replace(m, opts)
      if (shown !== m[0]) opts.onMatch?.(r.rule, m[0], shown)
      res += out.slice(last, m.index) + shown
      last = m.index + m[0].length
      if (m[0].length === 0) r.pattern.lastIndex++
    }
    out = res + out.slice(last)
  }
  return out
}

/** KO 는 그대로 — 풀이 목록은 EN 만이다. */
export function glossKo(text: string): string {
  return text
}

/** 로케일로 고른다 — 그리는 곳은 이것만 부른다. */
export function gloss(text: string, L: AppLocale, opts?: GlossOptions): string {
  return L === 'en' ? glossEn(text, opts) : glossKo(text)
}

/**
 * 근거 줄 띠 — 'Big lift' 대신 'lifts a lot', 섞인 줄 'lifts and slows'. KO 는 엔진 띠 말
 * (tagWords) 그대로 — 부르는 쪽이 KO 를 넘기지 않는다.
 */
export function tagGlossEn(tag: ReasonTag): string {
  if (tag.dir === 'mix') return 'lifts and slows'
  const verb = tag.dir === 'lift' ? 'lifts' : 'slows'
  return tag.size ? `${verb} ${AMOUNT[tag.size]}` : verb
}
