/**
 * 상담 사실지(sheet)의 낱말표 — 한국어와 영어를 나란히 둔다(따로 두면 갈라진다). 순수: 계산도 시계도 없다.
 *
 * 한 사람 사실지(counselorSheet), 두 사람 사실지, 질문에 따라 덧붙는 표가 모두 이 표만 쓴다. 한자와, 영어 글 안의
 * 한글은 여기서 이미 없다 — 모델이 읽는 글자가 그대로 답에 옮겨지기 때문이다. 표에 없는 말이 오면 SheetWordError 를
 * 던지고, 줄을 만드는 쪽이 그 줄만 빼고 기록한다.
 */
import {
  BRANCH_ELEMENT_KO,
  BRANCH_NAMES,
  ELEMENT_KO_TO_KEY,
  STEM_ELEMENT_KO,
  STEM_NAMES,
} from '@/lib/saju/constants'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { ElementRole } from '@/lib/destiny/periodFacts'

export type SheetLang = 'ko' | 'en'
export type SheetSex = 'female' | 'male' | null
type Pair = Readonly<Record<SheetLang, string>>
const p = (en: string, ko: string): Pair => ({ en, ko })

/** 누구의 사실지인가 — 낱말이 달라지는 세 가지. */
export interface SheetWho {
  /** null = 모름: 성별로 갈리는 말(남편, 아내, 자식)을 쓰지 않는다. */
  sex: SheetSex
  /** 오늘 만 18세 미만 — 짝, 자식, 직장 대신 친구와 학교. */
  young: boolean
  /** 짝으로 읽어도 되는가 — 친구, 가족, 동업이면 false. young 이면 늘 false. */
  love: boolean
}

/** 표에 없는 말 — 그 줄은 싣지 않는다. */
export class SheetWordError extends Error {
  constructor(table: string, key: string) {
    super(`sheet word missing: ${table} ${key}`)
    this.name = 'SheetWordError'
  }
}
export function wordOf<T>(table: Readonly<Record<string, T>>, key: string, name: string): T {
  const hit = Object.hasOwn(table, key) ? table[key] : undefined
  if (hit === undefined) throw new SheetWordError(name, key)
  return hit
}

// ─── 글자 ─────────────────────────────────────────────────────────────────────────────

export const SHEET_ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'] as const
export type SheetElement = (typeof SHEET_ELEMENTS)[number]
const ELEMENT: Readonly<Record<SheetElement, Pair>> = {
  wood: p('wood', '나무'),
  fire: p('fire', '불'),
  earth: p('earth', '흙'),
  metal: p('metal', '쇠'),
  water: p('water', '물'),
}
export const elementWords = (e: SheetElement, lang: SheetLang) => ELEMENT[e][lang]
/** '목' → 'wood'. */
export const elementOfKo = (ko: string): SheetElement => wordOf(ELEMENT_KO_TO_KEY, ko, 'element')

const STEM_KO = [...'갑을병정무기경신임계']
const BRANCH_KO = [...'자축인묘진사오미신유술해']
const ANIMAL: readonly Pair[] = [
  p('Rat', '쥐'),
  p('Ox', '소'),
  p('Tiger', '호랑이'),
  p('Rabbit', '토끼'),
  p('Dragon', '용'),
  p('Snake', '뱀'),
  p('Horse', '말'),
  // '양의 불'의 양과 헷갈리지 않게.
  p('Goat', '양(미)'),
  p('Monkey', '원숭이'),
  p('Rooster', '닭'),
  p('Dog', '개'),
  p('Pig', '돼지'),
]
const at = (names: readonly string[], char: string, table: string) => {
  const i = names.indexOf(char)
  if (i < 0) throw new SheetWordError(table, char)
  return i
}
export const isStem = (char: string) => STEM_NAMES.includes(char)
/** 글자의 오행 — 지지는 본기의 오행. */
export const elementOf = (char: string): SheetElement =>
  elementOfKo(wordOf(isStem(char) ? STEM_ELEMENT_KO : BRANCH_ELEMENT_KO, char, 'letter'))
/** 지지가 이 사람에게 무엇인지는 본기로 본다. */
export const mainStem = (char: string): string =>
  isStem(char) ? char : wordOf(BRANCH_MAIN_QI, char, 'branch')

/** 'yang water' / '양의 물', full 이면 한국어에 글자 이름까지 '양의 물(임)'. */
export function stemWords(stem: string, lang: SheetLang, full = false): string {
  const i = at(STEM_NAMES, stem, 'stem')
  const el = elementWords(elementOf(stem), lang)
  if (lang === 'en') return `${i % 2 ? 'yin' : 'yang'} ${el}`
  return `${i % 2 ? '음' : '양'}의 ${el}${full ? `(${STEM_KO[i]})` : ''}`
}
/** 'Goat' / '양(미)' · with 'element': 'Goat (earth)' / '양(미, 흙)' · 'full': 'Goat (yin earth)' / '양(미, 음의 흙)'. */
export function branchWords(
  branch: string,
  lang: SheetLang,
  withWhat: 'name' | 'element' | 'full' = 'name'
): string {
  const i = at(BRANCH_NAMES, branch, 'branch')
  const name = ANIMAL[i][lang]
  if (withWhat === 'name') return name
  const what =
    withWhat === 'full' ? stemWords(mainStem(branch), lang) : elementWords(elementOf(branch), lang)
  if (lang === 'en') return `${name} (${what})`
  const bare = name.replace('(미)', '')
  return withWhat === 'full' || bare !== name
    ? `${bare}(${BRANCH_KO[i]}, ${what})`
    : `${name}(${what})`
}
export const letterWords = (char: string, lang: SheetLang) =>
  isStem(char) ? stemWords(char, lang) : branchWords(char, lang)

// ─── 이 사람에게 무엇인가 ────────────────────────────────────────────────────────────────

/** 일간의 오행에서 센 다섯 자리: 나와 같음 · 내가 냄 · 내가 다룸 · 나를 다스림 · 나를 도움. */
export type SheetGroup = 0 | 1 | 2 | 3 | 4
export const groupOf = (dayStem: string, char: string): SheetGroup =>
  ((SHEET_ELEMENTS.indexOf(elementOf(char)) - SHEET_ELEMENTS.indexOf(elementOf(dayStem)) + 5) %
    5) as SheetGroup

/** 줄 끝에 오는 생활의 말 — 다섯뿐이다. */
const EVERYDAY: Readonly<Record<SheetGroup, Pair>> = {
  0: p('own people', '내 사람들'),
  1: p('speaking up', '말과 솜씨'),
  2: p('pay', '돈'),
  3: p('duty', '책임'),
  4: p('rest', '쉼'),
}
export const everydayWords = (g: SheetGroup, who: SheetWho, lang: SheetLang) =>
  who.young && g === 2 && lang === 'en' ? 'money' : EVERYDAY[g][lang]

const list = (xs: ReadonlyArray<string | false>) => xs.filter(Boolean).join(', ')
/** 그 오행이 이 사람의 삶에서 무엇인가 — 오행 다섯 줄에 한 번만 적는다. */
export function groupWords(g: SheetGroup, who: SheetWho, lang: SheetLang): string {
  const { young, love } = who
  const [woman, man] = [!young && who.sex === 'female', !young && who.sex === 'male']
  const en = lang === 'en'
  switch (g) {
    case 0:
      return en
        ? `siblings, friends, ${young ? 'classmates' : 'coworkers'}, rivals`
        : `형제, 친구, ${young ? '반 친구' : '동료'}, 경쟁자`
    case 1:
      return list(
        en ? ['skill, talk, ideas', woman && 'children'] : ['솜씨, 말, 아이디어', woman && '자식']
      )
    case 2:
      return list(
        en
          ? [!young && 'money', 'things to manage, father', love && man && 'wife or partner']
          : ['내가 다루는 것, 아버지', love && man && '아내나 배우자']
      )
    case 3:
      return list(
        en
          ? [
              young ? 'rules, school, teachers' : 'rules, employer, boss',
              love && woman && 'husband or partner',
              man && 'children',
            ]
          : [
              young ? '규칙, 학교, 선생님' : '규칙, 직장, 상사',
              love && woman && '남편이나 배우자',
              man && '자식',
            ]
      )
    case 4:
      return en ? 'learning, support, papers, mother' : '배움, 도움, 문서, 어머니'
  }
}

/** 열 가지 자리(십성) — 본명 글자와 10년, 해의 줄. 전통이 성별로 주는 뜻은 성별을 알 때만. */
const ROLE: Readonly<Record<string, { word: Pair; young?: Pair; woman?: Pair; man?: Pair }>> = {
  비견: {
    word: p('friend, sibling, coworker', '친구, 형제, 동료'),
    young: p('friend, sibling, classmate', '친구, 형제, 반 친구'),
  },
  겁재: { word: p('a rival or friend who takes a share', '내 몫을 나누는 경쟁자나 친구') },
  식신: {
    word: p('making things, skill, ease', '꾸준히 만드는 일, 솜씨, 여유'),
    woman: p('children', '자식'),
  },
  상관: {
    word: p('open talk, showing skill, pushing back', '할 말을 함, 드러나는 솜씨, 규칙에 맞섬'),
    woman: p('children', '자식'),
  },
  편재: {
    word: p('money that comes and goes, deals, father', '들고 나는 돈, 거래, 아버지'),
    young: p('money that comes and goes, father', '들고 나는 돈, 아버지'),
  },
  정재: {
    word: p('steady money, pay, savings', '꾸준한 돈, 월급, 저축'),
    young: p('steady money, savings', '꾸준한 돈, 저축'),
    man: p('wife or partner', '아내나 배우자'),
  },
  편관: {
    word: p('pressure, a hard boss', '압박, 어려운 상사'),
    young: p('pressure, hard tasks', '압박, 힘든 일'),
    woman: p('a partner', '배우자'),
    man: p('children', '자식'),
  },
  정관: {
    word: p('rules, employer, title', '규칙, 직장, 직함'),
    young: p('rules, school', '규칙, 학교'),
    woman: p('husband or partner', '남편이나 배우자'),
    man: p('children', '자식'),
  },
  편인: { word: p('thinking alone, second thoughts', '혼자 하는 생각과 공부, 망설임') },
  정인: { word: p('care, learning, papers, mother', '돌봄, 공부, 문서, 어머니') },
}
/** 짝을 가리키는 자리 — 짝으로 읽는 사이에서만 덧붙인다. */
const PARTNER_ROLE = new Set(['정재|male', '편관|female', '정관|female'])

/** 그 십성이 이 사람에게 무엇인가 — 'pressure, a hard boss, hard tasks, partner'. */
export function roleWords(god: string, who: SheetWho, lang: SheetLang): string {
  const r = wordOf(ROLE, god, 'role')
  if (who.young) return (r.young ?? r.word)[lang]
  const add = who.sex === 'female' ? r.woman : who.sex === 'male' ? r.man : undefined
  const ok = add && (who.love || !PARTNER_ROLE.has(`${god}|${who.sex}`))
  return ok ? `${r.word[lang]}, ${add[lang]}` : r.word[lang]
}

/** 그 오행이 이 사람에게 하는 일 — 엔진의 용신 · 희신 · 기신 · 구신. 어느 쪽도 아니면 ''. */
const MARK: Readonly<Record<ElementRole, Pair>> = {
  balancing: p('helps most', '가장 도움'),
  helper: p('helps', '도움'),
  burdening: p('weighs', '부담'),
  rival: p('weighs', '부담'),
  neither: p('', ''),
}
export const markWords = (role: ElementRole | undefined, lang: SheetLang) =>
  MARK[role ?? 'neither'][lang]

const STRENGTH: Readonly<Record<string, Pair>> = {
  극신강: p('very strong', '아주 강함'),
  신강: p('strong', '강함'),
  중화: p('neither strong nor weak', '강하지도 약하지도 않음'),
  신약: p('weak', '약함'),
  극신약: p('very weak', '아주 약함'),
}
export const strengthWords = (level: string, lang: SheetLang) =>
  wordOf(STRENGTH, level, 'strength')[lang]

// ─── 기둥 ─────────────────────────────────────────────────────────────────────────────

export const SHEET_PILLARS = ['year', 'month', 'day', 'time'] as const
export type SheetPillar = (typeof SHEET_PILLARS)[number]
const PILLAR: Readonly<Record<SheetPillar, Pair>> = {
  year: p('Year', '연'),
  month: p('Month', '월'),
  day: p('Day', '일'),
  time: p('Hour', '시'),
}
const LETTER_PLACE_KO: Readonly<Record<SheetPillar, readonly [string, string]>> = {
  year: ['연간', '연지'],
  month: ['월간', '월지'],
  day: ['일간', '일지'],
  time: ['시간', '시지'],
}
export const pillarWords = (k: SheetPillar, lang: SheetLang) => PILLAR[k][lang]
/** 그 기둥이 삶의 어디인가. */
export function pillarPlace(k: SheetPillar, who: SheetWho, lang: SheetLang): string {
  const { young, love } = who
  const place: Record<SheetPillar, Pair> = {
    year: p('family, childhood, the outside world', '집안, 어린 시절, 바깥세상'),
    month: young
      ? p('parents, school', '부모, 학교')
      : p('parents, work, young years', '부모, 일터, 젊은 시절'),
    day: love
      ? p('the self; the animal is the place of a partner', '본인, 아래 글자는 배우자 자리')
      : p('the self; the animal is the closest person', '본인, 아래 글자는 가장 가까운 사람'),
    time: young
      ? p('own plans, later years', '본인의 계획, 나이 든 뒤')
      : p('children, own plans, later years', '자식, 본인의 계획, 나이 든 뒤'),
  }
  return place[k][lang]
}
const andWords = (xs: readonly string[], lang: SheetLang) =>
  lang === 'ko'
    ? xs.join('·')
    : xs.length > 2
      ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
      : xs.join(' and ')
/** 어느 자리의 어느 글자인가 — 'year and day yin metal' / '연간·일간 음의 쇠'. */
export function placedLetter(
  pillars: readonly SheetPillar[],
  char: string,
  lang: SheetLang
): string {
  const where = SHEET_PILLARS.filter((k) => pillars.includes(k)).map((k) =>
    lang === 'ko' ? LETTER_PLACE_KO[k][isStem(char) ? 0 : 1] : PILLAR[k].en.toLowerCase()
  )
  return `${andWords(where, lang)} ${letterWords(char, lang)}`
}

// ─── 글자끼리 만날 때 ─────────────────────────────────────────────────────────────────────

/** 무거운 것부터. do = 줄에서('clashes with year Rooster'), is = 차트 안에서('… : clash'). */
interface Relation {
  rank: number
  do: string
  is: string
  ko: string
}
const rel = (rank: number, does: string, is: string, ko: string): Relation => ({
  rank,
  do: does,
  is,
  ko,
})
const RELATION: Readonly<Record<string, Relation | null>> = {
  천간합: rel(0, 'joins', 'join', '합'),
  지지육합: rel(1, 'joins', 'join', '합'),
  지지삼합: rel(2, 'makes a full trio with', 'full trio', '삼합'),
  반합: rel(3, 'half-joins', 'half-join', '반합'),
  지지방합: rel(4, 'fills the season with', 'full season', '방합'),
  천간충: rel(5, 'clashes with', 'clash', '충'),
  지지충: rel(6, 'clashes with', 'clash', '충'),
  지지형: rel(7, 'friction with', 'friction', '마찰(형)'),
  원진: rel(8, 'quiet dislike with', 'quiet dislike', '원진'),
  동일지지: rel(9, 'same letter as', 'same letter', '같은 글자'),
  // 싣지 않는 것 — 가장 약한 마찰 둘, 본명 줄에 한 번만 적는 공망, 겹치는 표시.
  지지파: null,
  지지해: null,
  공망: null,
  동일천간: null,
  복음: null,
  반음: null,
}
/** 관계의 말 — 사실지에 싣지 않는 약한 관계면 null. */
export const relationWords = (kind: string) => wordOf(RELATION, kind, 'relation')

/** 이름이 붙은 글자 — 답에 쓸모 있는 여덟. 다른 신살은 싣지 않는다. */
const STAR: Readonly<Record<string, Pair & { grown?: true }>> = {
  도화: { ...p('peach blossom (charm, being noticed)', '도화(눈에 띄고 끌림)'), grown: true },
  역마: p('travel horse (often on the move)', '역마(자주 움직임)'),
  화개: p('canopy (time alone, art, study)', '화개(혼자 있는 시간, 예술, 공부)'),
  천을귀인: p('helper star (people step in to help)', '천을귀인(필요할 때 돕는 사람)'),
  문창: p('study star (writing, learning)', '문창(글과 배움)'),
  양인: p('blade (strong will, all or nothing)', '양인(센 고집, 끝까지 감)'),
  괴강: p(
    "strong-will star (what people mean by a 'strong' chart: hard to bend)",
    "괴강(흔히 '사주가 세다'고 하는 글자: 잘 굽히지 않음)"
  ),
  백호: p(
    "white tiger (what people mean by a 'strong' chart: quick and forceful)",
    "백호(흔히 '사주가 세다'고 하는 글자: 급하고 힘이 셈)"
  ),
}
/** 싣지 않는 신살이면 ''. */
export const starWords = (kind: string, who: SheetWho, lang: SheetLang) => {
  const star = Object.hasOwn(STAR, kind) ? STAR[kind] : null
  return !star || (star.grown && who.young) ? '' : star[lang]
}

// ─── 별자리 ───────────────────────────────────────────────────────────────────────────

const SIGN: Readonly<Record<string, string>> = {
  Aries: '양자리',
  Taurus: '황소자리',
  Gemini: '쌍둥이자리',
  Cancer: '게자리',
  Leo: '사자자리',
  Virgo: '처녀자리',
  Libra: '천칭자리',
  Scorpio: '전갈자리',
  Sagittarius: '사수자리',
  Capricorn: '염소자리',
  Aquarius: '물병자리',
  Pisces: '물고기자리',
}
export const SHEET_SIGNS = Object.keys(SIGN)
export const signOfLongitude = (lon: number) =>
  SHEET_SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)]
export const signWords = (sign: string, lang: SheetLang) => {
  const ko = wordOf(SIGN, sign, 'sign')
  return lang === 'ko' ? ko : sign
}
const BODY: Readonly<Record<string, Pair>> = {
  Sun: p('Sun', '태양'),
  Moon: p('Moon', '달'),
  Mercury: p('Mercury', '수성'),
  Venus: p('Venus', '금성'),
  Mars: p('Mars', '화성'),
  Jupiter: p('Jupiter', '목성'),
  Saturn: p('Saturn', '토성'),
  Uranus: p('Uranus', '천왕성'),
  Neptune: p('Neptune', '해왕성'),
  Pluto: p('Pluto', '명왕성'),
  Ascendant: p('rising point', '상승점'),
  MC: p('midheaven', '중천점'),
}
export const isSheetBody = (body: string) => Object.hasOwn(BODY, body)
export const bodyWords = (body: string, lang: SheetLang) => wordOf(BODY, body, 'body')[lang]
const ASPECT: Readonly<Record<string, Pair>> = {
  conjunction: p('conjunct', '겹침'),
  sextile: p('sextile', '60도'),
  square: p('square', '90도'),
  trine: p('trine', '120도'),
  opposition: p('opposite', '180도'),
}
/** 'trine Mars' / '화성 120도'. */
export const aspectWords = (aspect: string, body: string, lang: SheetLang) => {
  const a = wordOf(ASPECT, aspect, 'aspect')[lang]
  const b = bodyWords(body, lang)
  return lang === 'ko' ? `${b} ${a}` : `${a} ${b}`
}
const HOUSE: ReadonlyArray<{ word: Pair; young?: Pair }> = [
  { word: p('self, first impression', '나, 첫인상') },
  { word: p('own money', '내 돈') },
  { word: p('talk, neighbors, messages', '말, 가까운 이웃') },
  { word: p('home', '집') },
  { word: p('fun, dating', '즐거움, 연애'), young: p('fun', '즐거움') },
  { word: p('daily work, habits', '매일의 일, 습관') },
  { word: p('partner, one to one', '짝, 일대일 사이'), young: p('one to one', '일대일 사이') },
  {
    word: p('shared money, closeness', '함께 쓰는 돈, 깊은 사이'),
    young: p('shared money, trust', '함께 쓰는 돈, 믿음'),
  },
  { word: p('study, far away', '공부, 먼 곳') },
  { word: p('career, name', '일, 이름') },
  { word: p('friends, groups', '친구, 모임') },
  { word: p('time alone', '혼자 있는 곳') },
]
export const houseTopic = (house: number, who: SheetWho, lang: SheetLang) => {
  const h = HOUSE[house - 1]
  if (!h) throw new SheetWordError('house', String(house))
  return (who.love ? h.word : (h.young ?? h.word))[lang]
}
/** 별자리의 전통 주인 — 일곱 행성만(점성만 볼 때의 하우스 줄). */
export const SIGN_RULER: Readonly<Record<string, string>> = {
  Aries: 'Mars',
  Taurus: 'Venus',
  Gemini: 'Mercury',
  Cancer: 'Moon',
  Leo: 'Sun',
  Virgo: 'Mercury',
  Libra: 'Venus',
  Scorpio: 'Mars',
  Sagittarius: 'Jupiter',
  Capricorn: 'Saturn',
  Aquarius: 'Saturn',
  Pisces: 'Jupiter',
}
/** 별자리의 성질 넷 — 양자리부터 차례로 되풀이된다. */
export const SIGN_KINDS: readonly Pair[] = [
  p('fire', '불'),
  p('earth', '흙'),
  p('air', '공기'),
  p('water', '물'),
]

// ─── 날짜와 시각 ───────────────────────────────────────────────────────────────────────

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
/** 'Apr 3, 2027' / '2027년 4월 3일'. noYear 면 해를 뺀다. */
export function dateWords(ymd: string, lang: SheetLang, noYear = false): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (lang === 'ko') return `${noYear ? '' : `${y}년 `}${m}월 ${d}일`
  return `${MONTHS[m - 1]} ${d}${noYear ? '' : `, ${y}`}`
}
/** 'Mar 5 to Apr 3, 2027' / '2027년 3월 5일~4월 3일' — 같은 해면 해는 한 번. */
export function spanWords(from: string, through: string, lang: SheetLang): string {
  const same = from.slice(0, 4) === through.slice(0, 4)
  return lang === 'ko'
    ? `${dateWords(from, lang)}~${dateWords(through, lang, same)}`
    : `${dateWords(from, lang, same)} to ${dateWords(through, lang)}`
}
/** 여러 날짜 — 잇달아 같은 해면 해는 한 번. */
export const dateList = (days: readonly string[], lang: SheetLang) =>
  days
    .map((d, i) => {
      const next = days[lang === 'ko' ? i - 1 : i + 1]
      return dateWords(d, lang, next?.slice(0, 4) === d.slice(0, 4))
    })
    .join(', ')
/** 여러 기간 — 잇달아 같은 해면 해는 한 번('Feb 9 to Mar 3, Jun 10 to Jul 4, 2027'). */
export const spanList = (spans: ReadonlyArray<readonly [string, string]>, lang: SheetLang) =>
  spans
    .map(([from, through], i) => {
      const next = spans[lang === 'ko' ? i - 1 : i + 1] ?? []
      const same =
        next.length > 0 && [through, ...next].every((d) => d.slice(0, 4) === from.slice(0, 4))
      if (!same) return spanWords(from, through, lang)
      const [a, b] = [dateWords(from, lang, true), dateWords(through, lang, true)]
      return lang === 'ko' ? `${a}~${b}` : `${a} to ${b}`
    })
    .join(', ')
/**
 * 태어난 때의 경계를 사람이 말하듯 — 'before about 11:30 PM' / '오후 11시 30분쯤부터'. 분까지 적으면 답이
 * '밤 11시 29분부터'라고 옮긴다. 자정에서 10분 안의 경계는 시각이 아니라 자정의 말로.
 */
export function bornWords(hm: string, before: boolean, lang: SheetLang): string {
  const [h, m] = hm.split(':').map(Number)
  const min = h * 60 + m
  if (!before && min >= 1430) return lang === 'ko' ? '자정 바로 전에' : 'just before midnight'
  if (before && min <= 10) return lang === 'ko' ? '자정 바로 뒤에' : 'just after midnight'
  const near = Math.min(1430, Math.max(10, Math.round(min / 10) * 10))
  const clock = clockWords(`${Math.floor(near / 60)}:${near % 60}`, lang)
  if (lang === 'ko') return `${clock}쯤${before ? ' 전에' : '부터'}`
  return before ? `before about ${clock}` : `at about ${clock} or later`
}
/** '22:32' → '10:32 PM' / '오후 10시 32분'. */
export function clockWords(hm: string, lang: SheetLang): string {
  const [h, m] = hm.split(':').map(Number)
  const h12 = ((h + 11) % 12) + 1
  if (lang === 'en') return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  return `${h < 12 ? '오전' : '오후'} ${h12}시${m ? ` ${m}분` : ''}`
}
export const upperFirst = (s: string) => (s ? `${s[0].toUpperCase()}${s.slice(1)}` : s)
