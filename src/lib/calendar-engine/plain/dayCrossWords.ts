/**
 * Day cross v2 문구 — ko/en 쌍(cal3 cross-v2-spec §4). DayCross(구조)를 읽을 때 렌더한다:
 * 단어를 바꿔도 캐시된 셀은 그대로라 엔진 버전을 올리지 않는다.
 *
 * 규칙:
 *  - 시트 한 문장 = 여는 말 + 영역 + 경향. 경향은 'tends to' · 'can' — 약속하지 않는다.
 *    둘이 같은 영역에 닿는 날도 'bring up'(꺼낸다)으로만 — 'agree' · 'confirm' 처럼 두 체계가
 *    서로 확인해 주는 말로 읽히지 않게. 겹침은 열흘에 네 번쯤이라 '왜' 패널이 그 점을 말한다.
 *  - 캡션의 사주 쪽은 동사 문장('today's Ox pulls against your birth-day Goat')으로 — 'clash'
 *    같은 명사 꼬리표는 almanac 접힘 에만.
 *  - 돈·건강·법·안전·여행·'피하라'·'the sky'·'because/why'·'will happen' 같은 말은 쓰지 않는다
 *    (tests/lib/calendar-engine/plain/dayCrossWords.test.ts 가 모든 조합을 검사).
 *  - 캡션과 '왜' 패널은 띠 동물·오행·쉬운 행성 말로. 한자·한국어 용어·기호·하우스 번호는
 *    KO 'almanac' 접힘(details) 에만. EN 접힘('For checking against an almanac')은 쉬운 말로
 *    다시 쓴다(dayEvidence · buildPlainMonth) — 한자 · 로마자 · 점수 없음.
 *  - 모든 시각에는 존을 붙인다(날짜·시각이 출생지 존을 따른다).
 *  - 일 영역은 'work' 로만 — 'Work & money' 의 돈 쪽은 말하지 않는다(제품은 돈 판단을 하지 않는다).
 */
import type { Area } from '@/lib/destiny/yearReport/areas'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { ordinalEn } from '../ordinal'
import type { MajorAspect } from '../exactContacts'
import { ASPECT_SYMBOL, type DayCross, type SajuSide, type SkySide, type Texture } from './dayCross'

export type Locale = 'ko' | 'en'
type Pair = { ko: string; en: string }

export interface RenderedDayCross {
  /** 시트 한 문장. */
  line: string
  /** line 의 영역 · 나머지 글 — 틀이 있는 줄만(조용한 날 줄은 없다). */
  lineParts?: { area: string; rest: string }
  /** 그 아래 작은 출처 표시(쉬운 이름만). quiet 날은 ''. */
  caption: string
  /** '왜 이런 날?' 패널 문장들. */
  why: string[]
  /** almanac 접힘 — 기술 이름(한자·용어·기호·하우스). KO 용; EN 접힘은 쉬운 말 줄을 쓴다. */
  details: string[]
}

export interface RenderContext {
  /** 출생지 존 — 시각 옆 '(Seoul time)'. */
  timeZone: string
  /**
   * 있으면 '왜' 패널 끝에 등급 문장(월 안 상대 등급). share 가 있으면 그 뒤에 그날의 사주 · 점성 몫
   * (PlainEvidence.share.text — 카드와 같은 문자열이라 둘이 어긋날 수 없다).
   */
  grade?: { tone: 'positive' | 'mixed' | 'caution'; month: number; share?: string }
  /**
   * 그날 문장의 사주 사실이 push-pull 묶음(합과 충이 같이)이고 그 합이 리드 부호와 반대 —
   * 경향을 영역의 'mix' 로(cal4 plan §3: 'you may feel pulled two ways').
   */
  leadPushPull?: boolean
  /** 출생시각 미상 — 달 → 본명 태양 · 수성 · 금성 · 화성 접촉은 분 대신 하루의 때로. */
  timeUnknown?: boolean
}

// ── 영역 말 ─────────────────────────────────────────────────────────
/**
 * 영역의 이름 — 그날 문장('brings up …')의 목적어, 근거 카드 괄호 라벨('birth-hour Dragon (…)'),
 * 'Your chart in plain words', 상담 데이터(monthJudgment)가 모두 이 말을 쓴다.
 *
 * making 의 EN 은 'ideas and creative work' 하나. 예전 'ideas and making' 은 동사 뒤에서 'making' 이
 * 동사로 읽혀('Your saju brings up ideas and making that day'), 그날 문장만 'ideas and creative work' 로
 * 바꿨더니(#1736) 같은 날 근거 카드는 'Both land on ideas and making' 이라 한 영역이 두 이름이 됐다.
 * 이제 캘린더 어디서나(근거 카드 dayEvidenceWords 의 AGREE_AREA · ZONE_WORD · STANDS_FOR 포함) 같은 이름.
 * KO '생각과 만들기' 는 그대로.
 */
export const AREA_WORD: Readonly<Record<Area, Pair>> = {
  // 문장 속에 들어가는 명사구 — 'you' 를 그대로 쓰면 'brings up you today' 처럼 읽힌다.
  you: { ko: '나', en: 'your own pace' },
  people: { ko: '사랑과 사람', en: 'love and people' },
  work: { ko: '일', en: 'work' },
  home: { ko: '집과 가족', en: 'home and family' },
  making: { ko: '생각과 만들기', en: 'ideas and creative work' },
}
/** details 의 짧은 라벨(같은 말, 첫 글자만 대문자). */
const AREA_LABEL: Readonly<Record<Area, Pair>> = {
  you: { ko: '나', en: 'You' },
  people: { ko: '사랑과 사람', en: 'Love and people' },
  work: { ko: '일', en: 'Work' },
  home: { ko: '집과 가족', en: 'Home and family' },
  making: { ko: '생각과 만들기', en: 'Ideas and creative work' },
}

// ── 경향(spec §4.3) ─────────────────────────────────────────────────
export const TENDENCY_BY_AREA: Readonly<Record<Area, Readonly<Record<Texture, Pair>>>> = {
  you: {
    '+': {
      en: 'your own plans tend to move more easily.',
      ko: '내 계획이 비교적 수월하게 움직이는 편이에요.',
    },
    '-': { en: 'you may feel more on edge than usual.', ko: '평소보다 예민하게 느껴질 수 있어요.' },
    mix: { en: 'you may feel pulled two ways.', ko: '두 쪽으로 끌리는 느낌일 수 있어요.' },
    '0': { en: 'the focus is on you and your own plans.', ko: '나와 내 계획에 초점이 가요.' },
  },
  people: {
    '+': {
      en: 'time with others tends to feel easy.',
      ko: '사람들과 함께하는 시간이 편하게 느껴지는 편이에요.',
    },
    '-': {
      en: 'feelings with people close to you can rub.',
      ko: '가까운 사람과 감정이 부딪힐 수 있어요.',
    },
    mix: {
      en: 'people can feel warm, then touchy.',
      ko: '사람 사이가 따뜻했다가 예민해질 수 있어요.',
    },
    '0': { en: 'the people around you are in focus.', ko: '주변 사람들에게 초점이 가요.' },
  },
  work: {
    '+': { en: 'tasks tend to move with less push.', ko: '덜 밀어붙여도 일이 움직이는 편이에요.' },
    '-': {
      en: 'work can feel pushier than usual.',
      ko: '일이 평소보다 몰아붙이는 느낌일 수 있어요.',
    },
    mix: { en: 'tasks can start and stall.', ko: '일이 시작됐다 멈췄다 할 수 있어요.' },
    '0': { en: 'work and duties are in focus.', ko: '일과 맡은 일에 초점이 가요.' },
  },
  home: {
    '+': {
      en: 'home and family time tends to feel right.',
      ko: '집과 가족과의 시간이 잘 맞는 편이에요.',
    },
    '-': {
      en: 'home and family can feel touchy.',
      ko: '집과 가족 일이 예민하게 느껴질 수 있어요.',
    },
    mix: {
      en: 'home can feel cozy, then crowded.',
      ko: '집이 아늑했다가 북적이게 느껴질 수 있어요.',
    },
    '0': { en: 'home and family are in focus.', ko: '집과 가족에 초점이 가요.' },
  },
  making: {
    '+': { en: 'ideas and projects tend to flow.', ko: '아이디어와 작업이 잘 풀리는 편이에요.' },
    '-': { en: 'thinking can feel scattered.', ko: '생각이 흩어지기 쉬울 수 있어요.' },
    mix: { en: 'ideas come in bursts.', ko: '아이디어가 몰아서 나올 수 있어요.' },
    '0': { en: 'ideas and projects are in focus.', ko: '생각과 작업에 초점이 가요.' },
  },
}

// ── 십성별 경향(spec §4.4) — 보이는 사주 쪽이 그날 십성일 때 ─────────────────
export const TENDENCY_BY_TEN_GOD: Readonly<Record<string, Readonly<Record<Texture, Pair>>>> = {
  비견: TENDENCY_BY_AREA.you,
  겁재: {
    '+': {
      en: 'drive comes easily, and friendly competition tends to help.',
      ko: '추진력이 잘 붙고, 가벼운 경쟁이 도움이 되는 편이에요.',
    },
    '-': {
      en: 'competition can run hot; pick your battles.',
      ko: '경쟁이 과열되기 쉬워요. 맞설 일은 골라서요.',
    },
    mix: { en: 'drive can run hot, then flat.', ko: '추진력이 뜨거웠다 식었다 할 수 있어요.' },
    '0': { en: 'competition and drive are in focus.', ko: '경쟁과 추진력에 초점이 가요.' },
  },
  식신: {
    '+': { en: 'ideas and projects tend to flow.', ko: '아이디어와 작업이 잘 풀리는 편이에요.' },
    '-': {
      en: 'making things can feel slow to start.',
      ko: '만드는 일이 더디게 시작될 수 있어요.',
    },
    mix: { en: 'ideas come in bursts.', ko: '아이디어가 몰아서 나올 수 있어요.' },
    '0': { en: 'making and creating are in focus.', ko: '만들고 표현하는 일에 초점이 가요.' },
  },
  상관: {
    '+': { en: 'speaking up tends to land well.', ko: '말과 표현이 잘 전달되는 편이에요.' },
    '-': {
      en: 'words can come out sharper than you mean.',
      ko: '말이 의도보다 날카롭게 나갈 수 있어요.',
    },
    mix: {
      en: 'speaking up can land well, or land hard.',
      ko: '말이 잘 먹히거나, 세게 꽂힐 수 있어요.',
    },
    '0': {
      en: 'speaking up and showing your talent are in focus.',
      ko: '말하기와 재능을 보여 주는 일에 초점이 가요.',
    },
  },
  편재: {
    '+': { en: 'side openings tend to show up.', ko: '곁가지 기회가 보이는 편이에요.' },
    '-': {
      en: 'plans can scatter across too many openings.',
      ko: '계획이 여러 갈래로 흩어지기 쉬워요.',
    },
    mix: { en: 'openings can come and go.', ko: '기회가 왔다 갔다 할 수 있어요.' },
    '0': { en: 'chances and side openings are in focus.', ko: '기회와 곁가지 일에 초점이 가요.' },
  },
  정재: {
    '+': { en: 'tasks tend to move with less push.', ko: '덜 밀어붙여도 일이 움직이는 편이에요.' },
    '-': { en: 'steady work can feel like a grind.', ko: '꾸준한 일이 고되게 느껴질 수 있어요.' },
    mix: { en: 'tasks can start and stall.', ko: '일이 시작됐다 멈췄다 할 수 있어요.' },
    '0': { en: 'steady effort is in focus.', ko: '꾸준한 노력에 초점이 가요.' },
  },
  편관: {
    '+': { en: 'challenges tend to feel doable.', ko: '도전이 해볼 만하게 느껴지는 편이에요.' },
    '-': {
      en: 'work can feel pushier than usual.',
      ko: '일이 평소보다 몰아붙이는 느낌일 수 있어요.',
    },
    mix: { en: 'pressure can come and go.', ko: '압박이 왔다 갔다 할 수 있어요.' },
    '0': { en: 'challenges are in focus.', ko: '도전과 압박에 초점이 가요.' },
  },
  정관: {
    '+': {
      en: 'duties and follow-through tend to go smoothly.',
      ko: '맡은 일과 마무리가 매끄러운 편이에요.',
    },
    '-': {
      en: 'duties can feel heavier than usual.',
      ko: '맡은 일이 평소보다 무겁게 느껴질 수 있어요.',
    },
    mix: {
      en: 'duties can feel light, then heavy.',
      ko: '맡은 일이 가벼웠다 무거웠다 할 수 있어요.',
    },
    '0': { en: 'responsibility and reputation are in focus.', ko: '책임과 평판에 초점이 가요.' },
  },
  // 편인의 영역은 집(home) — 경향도 집 안의 조용한 시간으로 말해 'home and family' 와 어긋나지 않게.
  편인: {
    '+': {
      en: 'quiet time at home tends to feel right.',
      ko: '집에서의 조용한 시간이 잘 맞는 편이에요.',
    },
    '-': {
      en: 'you may feel a bit cut off at home.',
      ko: '집에서도 조금 동떨어진 느낌이 들 수 있어요.',
    },
    mix: {
      en: 'time to yourself can feel good, then lonely.',
      ko: '혼자 있는 시간이 좋았다가 외로울 수 있어요.',
    },
    '0': {
      en: 'quiet time and learning at home are in focus.',
      ko: '집에서의 조용한 시간과 배움에 초점이 가요.',
    },
  },
  정인: {
    '+': {
      en: 'support from people close to you tends to come easily.',
      ko: '가까운 사람의 도움이 수월하게 오는 편이에요.',
    },
    '-': {
      en: 'leaning on others can feel complicated.',
      ko: '남에게 기대는 일이 복잡하게 느껴질 수 있어요.',
    },
    mix: {
      en: 'support can feel warm, then crowded.',
      ko: '도움이 따뜻했다가 부담스러울 수 있어요.',
    },
    '0': { en: 'learning and support are in focus.', ko: '배움과 도움에 초점이 가요.' },
  },
}

/** 그날 사주 주제(quiet 날 · 십성 '왜' 문장). */
export const THEME_BY_TEN_GOD: Readonly<Record<string, Pair>> = {
  비견: { en: 'doing things your own way', ko: '내 방식대로 하기' },
  겁재: { en: 'competition and drive', ko: '경쟁과 추진력' },
  식신: { en: 'making and creating', ko: '만들고 표현하기' },
  상관: { en: 'speaking up and showing your talent', ko: '말하고 재능 보여 주기' },
  편재: { en: 'chances and side openings', ko: '기회와 곁가지 일' },
  정재: { en: 'steady effort and what you build', ko: '꾸준한 노력과 쌓아 가는 것' },
  편관: { en: 'pressure and challenges', ko: '압박과 도전' },
  정관: { en: 'responsibility and reputation', ko: '책임과 평판' },
  편인: { en: 'learning and alone time', ko: '배움과 혼자만의 시간' },
  정인: { en: 'learning and support from others', ko: '배움과 주변의 도움' },
}

// ── 사주 말 ─────────────────────────────────────────────────────────
export const ANIMAL: Readonly<Record<string, Pair>> = {
  子: { ko: '쥐', en: 'Rat' },
  丑: { ko: '소', en: 'Ox' },
  寅: { ko: '호랑이', en: 'Tiger' },
  卯: { ko: '토끼', en: 'Rabbit' },
  辰: { ko: '용', en: 'Dragon' },
  巳: { ko: '뱀', en: 'Snake' },
  午: { ko: '말', en: 'Horse' },
  未: { ko: '양', en: 'Goat' },
  申: { ko: '원숭이', en: 'Monkey' },
  酉: { ko: '닭', en: 'Rooster' },
  戌: { ko: '개', en: 'Dog' },
  亥: { ko: '돼지', en: 'Pig' },
}
export const ELEMENT_WORD: Readonly<Record<FiveElement, Pair>> = {
  목: { ko: '나무', en: 'Wood' },
  화: { ko: '불', en: 'Fire' },
  토: { ko: '흙', en: 'Earth' },
  금: { ko: '쇠', en: 'Metal' },
  수: { ko: '물', en: 'Water' },
}
export const STEM_ELEMENT: Readonly<Record<string, FiveElement>> = {
  甲: '목',
  乙: '목',
  丙: '화',
  丁: '화',
  戊: '토',
  己: '토',
  庚: '금',
  辛: '금',
  壬: '수',
  癸: '수',
}
type RelNoun = 'clash' | 'friction' | 'pairing' | 'team-up' | 'trio'
const REL_NOUN: Partial<Record<LuckRelationKind, RelNoun>> = {
  지지충: 'clash',
  천간충: 'clash',
  지지형: 'friction',
  지지파: 'friction',
  지지해: 'friction',
  원진: 'friction',
  지지육합: 'pairing',
  천간합: 'pairing',
  반합: 'team-up',
  지지삼합: 'trio',
}
const REL_VERB: Readonly<Record<RelNoun, Pair>> = {
  clash: { en: 'pulls against', ko: '부딪혀요' },
  friction: { en: 'rubs against', ko: '어긋나요' },
  pairing: { en: 'pairs with', ko: '짝을 이뤄요' },
  'team-up': { en: 'teams up with', ko: '손을 잡아요' },
  trio: { en: 'completes a trio with', ko: '셋을 이뤄요' },
}
export const REL_HANJA: Partial<Record<LuckRelationKind, string>> = {
  지지충: '沖',
  천간충: '沖',
  지지형: '刑',
  지지파: '破',
  지지해: '害',
  원진: '怨嗔',
  지지육합: '六合',
  천간합: '合',
  반합: '半合',
  지지삼합: '三合',
}
/**
 * 'For checking against an almanac' 접힘의 영어 관계 이름 — 영어 만세력이 쓰는 이름을 쉬운 말로
 * (로마자 · 한자 없이). 한국어 쪽은 원래 이름(지지충 · 沖)을 그대로 쓴다.
 */
export const REL_EN: Partial<Record<LuckRelationKind, string>> = {
  지지충: 'a clash',
  천간충: 'a stem clash',
  지지형: 'a penalty pair',
  지지파: 'a break pair',
  지지해: 'a harm pair',
  원진: 'a resentment pair',
  지지육합: 'a six-harmony pair',
  천간합: 'a stem pair',
  반합: 'a half trio',
  지지삼합: 'a three-harmony trio',
}
const YANG_STEM = new Set(['甲', '丙', '戊', '庚', '壬'])
/** 천간 → 'Yin Metal' · '음의 쇠'(만세력 확인용 — 로마자 없이). 모르는 글자면 ''. */
export function stemWords(stem: string, locale: Locale): string {
  const e = STEM_ELEMENT[stem]
  if (!e) return ''
  const yang = YANG_STEM.has(stem)
  return locale === 'ko'
    ? `${yang ? '양' : '음'}의 ${ELEMENT_WORD[e].ko}`
    : `${yang ? 'Yang' : 'Yin'} ${ELEMENT_WORD[e].en}`
}
/** 간지 '乙丑' → 'Yin Wood Ox' · '음의 나무 소'. 모르는 글자면 ''. */
export function pillarWords(ganji: string, locale: Locale): string {
  const s = stemWords(ganji[0] ?? '', locale)
  const a = ANIMAL[ganji[1] ?? '']?.[locale]
  return s && a ? `${s} ${a}` : ''
}
export const REL_ROMAN: Partial<Record<LuckRelationKind, string>> = {
  지지충: 'jiji-chung',
  천간충: 'cheongan-chung',
  지지형: 'jiji-hyeong',
  지지파: 'jiji-pa',
  지지해: 'jiji-hae',
  원진: 'wonjin',
  지지육합: 'jiji-yukhap',
  천간합: 'cheongan-hap',
  반합: 'banhap',
  지지삼합: 'jiji-samhap',
}
export const TEN_GOD_EN: Readonly<Record<string, string>> = {
  비견: 'Companion',
  겁재: 'Rob Wealth',
  식신: 'Eating God',
  상관: 'Hurting Officer',
  편재: 'Indirect Wealth',
  정재: 'Direct Wealth',
  편관: 'Seven Killings',
  정관: 'Direct Officer',
  편인: 'Indirect Resource',
  정인: 'Direct Resource',
}
export const TEN_GOD_ROMAN: Readonly<Record<string, string>> = {
  비견: 'bigyeon',
  겁재: 'geopjae',
  식신: 'siksin',
  상관: 'sanggwan',
  편재: 'pyeonjae',
  정재: 'jeongjae',
  편관: 'pyeongwan',
  정관: 'jeonggwan',
  편인: 'pyeonin',
  정인: 'jeongin',
}
type Group = 'peer' | 'output' | 'wealth' | 'officer' | 'resource'
const TEN_GOD_GROUP: Readonly<Record<string, Group>> = {
  비견: 'peer',
  겁재: 'peer',
  식신: 'output',
  상관: 'output',
  편재: 'wealth',
  정재: 'wealth',
  편관: 'officer',
  정관: 'officer',
  편인: 'resource',
  정인: 'resource',
}
const PALACE_WORD: Readonly<Record<string, Pair>> = {
  year: { en: 'birth-year', ko: '태어난 해의' },
  month: { en: 'birth-month', ko: '태어난 달의' },
  dayBranch: { en: 'birth-day', ko: '태어난 날의' },
  hour: { en: 'birth-hour', ko: '태어난 시의' },
  dayStem: { en: 'core', ko: '중심' },
}
const PALACE_MEANS: Readonly<Record<string, Pair>> = {
  year: {
    en: 'In saju the year pillar stands for family and roots.',
    ko: '사주에서 연주는 집안과 뿌리를 뜻해요.',
  },
  month: {
    en: 'In saju the month pillar stands for work and the world around you.',
    ko: '사주에서 월주는 일과 바깥 세상을 뜻해요.',
  },
  dayBranch: {
    en: 'In saju the day branch stands for the people closest to you.',
    ko: '사주에서 일지는 가장 가까운 사람을 뜻해요.',
  },
  dayStem: { en: 'In saju the day stem is you yourself.', ko: '사주에서 일간은 나 자신이에요.' },
  hour: {
    // 영역 이름과 같은 말(AREA_WORD 머리 주석) — 'plans and what you make' 가 또 다른 이름처럼 읽혔다.
    en: 'In saju the hour pillar stands for ideas and creative work.',
    ko: '사주에서 시주는 계획과 내가 만드는 것을 뜻해요.',
  },
}
const PALACE_TECH: Readonly<Record<string, string>> = {
  year: 'natal year pillar',
  month: 'natal month pillar',
  dayBranch: 'natal day branch',
  dayStem: 'natal day stem',
  hour: 'natal hour pillar',
}

// ── 점성 말 ─────────────────────────────────────────────────────────
const BODY_WORD: Readonly<Record<string, Pair>> = {
  Moon: { ko: '달', en: 'Moon' },
  Sun: { ko: '태양', en: 'Sun' },
  Mercury: { ko: '수성', en: 'Mercury' },
  Venus: { ko: '금성', en: 'Venus' },
  Mars: { ko: '화성', en: 'Mars' },
  Jupiter: { ko: '목성', en: 'Jupiter' },
  Saturn: { ko: '토성', en: 'Saturn' },
  Uranus: { ko: '천왕성', en: 'Uranus' },
  Neptune: { ko: '해왕성', en: 'Neptune' },
  Pluto: { ko: '명왕성', en: 'Pluto' },
}
const ASPECT_WORD: Readonly<Record<MajorAspect, Pair>> = {
  conjunction: { en: 'meeting', ko: '만남' },
  opposition: { en: 'opposite', ko: '맞은편' },
  square: { en: 'at odds with', ko: '어긋남' },
  trine: { en: 'in harmony with', ko: '조화' },
  sextile: { en: 'in step with', ko: '호응' },
}
const ASPECT_VERB_KO: Readonly<Record<MajorAspect, string>> = {
  conjunction: '만나요',
  opposition: '마주 봐요',
  square: '어긋나요',
  trine: '조화를 이뤄요',
  sextile: '호응해요',
}
const POINT_WORD: Readonly<Record<string, Pair>> = {
  Ascendant: { en: 'rising sign', ko: '상승점' },
  MC: { en: 'career point', ko: '커리어 포인트' },
}
const POINT_MEANS: Readonly<Record<string, Pair>> = {
  Sun: { en: 'your Sun stands for you and your energy', ko: '태양은 나와 내 기운을 뜻해요' },
  Mars: { en: 'your Mars stands for drive', ko: '화성은 추진력을 뜻해요' },
  Ascendant: {
    en: 'your rising sign stands for how you come across',
    ko: '상승점은 내가 드러나는 모습을 뜻해요',
  },
  Venus: {
    en: 'your Venus stands for love and the people you like',
    ko: '금성은 사랑과 좋아하는 사람을 뜻해요',
  },
  MC: {
    en: 'your career point stands for work and standing',
    ko: '커리어 포인트는 일과 위치를 뜻해요',
  },
  Saturn: { en: 'your Saturn stands for duty and work', ko: '토성은 책임과 일을 뜻해요' },
  Moon: { en: 'your birth Moon stands for home and feelings', ko: '본명 달은 집과 마음을 뜻해요' },
  Mercury: { en: 'your Mercury stands for thinking and talk', ko: '수성은 생각과 말을 뜻해요' },
  Jupiter: { en: 'your Jupiter stands for growth and ideas', ko: '목성은 성장과 생각을 뜻해요' },
}
const OPPOSITE_ASC_MEANS: Pair = {
  en: 'the point opposite your rising sign stands for partners and the people closest to you',
  ko: '상승점의 맞은편은 짝과 가장 가까운 사람을 뜻해요',
}
const OPPOSITE_MC_MEANS: Pair = {
  en: 'the base of your chart stands for home and roots',
  ko: '차트의 바닥은 집과 뿌리를 뜻해요',
}
const ZONE_WORD: Readonly<Record<Area, Pair>> = {
  you: { en: 'self', ko: '나' },
  people: { en: 'people', ko: '사람' },
  work: { en: 'work', ko: '일' },
  home: { en: 'home', ko: '집' },
  making: { en: 'ideas', ko: '생각' },
}
const CITY_KO: Readonly<Record<string, string>> = {
  'Asia/Seoul': '서울',
  'America/New_York': '뉴욕',
  'America/Chicago': '시카고',
  'America/Denver': '덴버',
  'America/Los_Angeles': '로스앤젤레스',
  'Asia/Tokyo': '도쿄',
  'Europe/London': '런던',
}
const MONTH_EN = [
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
]

// ── 도우미 ──────────────────────────────────────────────────────────
/** 받침 유무로 조사 고르기(이/가, 을/를, 와/과, 은/는). */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const ch = word.charCodeAt(word.length - 1)
  if (ch < 0xac00 || ch > 0xd7a3) return `${word}${withoutFinal}`
  return `${word}${(ch - 0xac00) % 28 > 0 ? withFinal : withoutFinal}`
}

export function zoneCity(timeZone: string, locale: Locale): string {
  if (locale === 'ko' && CITY_KO[timeZone]) return CITY_KO[timeZone]
  const last = timeZone.split('/').pop() ?? timeZone
  return last.replace(/_/g, ' ')
}

/** 본명 개인 행성 — 출생시각 미상이면 달이 하루에 ±6.5° 움직여 이 점들과의 정확한 분이 흔들린다. */
export const PERSONAL_POINTS: ReadonlySet<string> = new Set(['Sun', 'Mercury', 'Venus', 'Mars'])

const PART_OF_DAY: ReadonlyArray<[number, Pair]> = [
  [1, { en: 'just after midnight', ko: '자정 직후' }],
  [5, { en: 'overnight', ko: '한밤' }],
  [9, { en: 'early morning', ko: '이른 아침' }],
  [12, { en: 'late morning', ko: '늦은 오전' }],
  [14, { en: 'around midday', ko: '한낮 무렵' }],
  [17, { en: 'afternoon', ko: '오후' }],
  [20, { en: 'evening', ko: '저녁' }],
  [24, { en: 'late evening', ko: '늦은 저녁' }],
]

/** 'HH:MM' → 하루의 때('late morning' · '늦은 오전') — 출생시각 미상인 달 접촉에. */
export function partOfDay(hhmm: string, locale: Locale): string {
  const h = Number(hhmm.slice(0, 2))
  for (const [end, w] of PART_OF_DAY) if (h < end) return w[locale]
  return PART_OF_DAY[PART_OF_DAY.length - 1][1][locale]
}

/** 출생시각 미상이고 달 → 본명 개인 행성이면 분 단위 시각을 쓰지 않는다(cal4 plan §5). */
export function approxContact(
  e: { body: string; target: string },
  timeUnknown: boolean | undefined
): boolean {
  return !!timeUnknown && e.body === 'Moon' && PERSONAL_POINTS.has(e.target)
}

export function clock(hhmm: string, locale: Locale): string {
  const h = Number(hhmm.slice(0, 2))
  const m = hhmm.slice(3, 5)
  const h12 = h % 12 || 12
  if (locale === 'ko') return `${h < 12 ? '오전' : '오후'} ${h12}:${m}`
  return `${h12}:${m} ${h < 12 ? 'am' : 'pm'}`
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

function el(e: FiveElement | undefined, locale: Locale): string {
  return e ? ELEMENT_WORD[e][locale] : ''
}

// ── 사주 쪽 문장 ────────────────────────────────────────────────────
function themeMechanism(c: SajuSide, locale: Locale, core: boolean): string {
  const s = el(c.dayElement, locale)
  const m = el(c.dayMasterElement, locale)
  const g = TEN_GOD_GROUP[c.tenGod ?? ''] ?? 'peer'
  if (locale === 'ko') {
    const mine = core ? `내 중심 ${m}` : `내 ${m}`
    const today = `오늘의 ${s}`
    switch (g) {
      case 'resource':
        return `${josa(today, '이', '가')} ${josa(mine, '을', '를')} 북돋아요`
      case 'peer':
        return `${josa(today, '이', '가')} ${josa(mine, '과', '와')} 같은 기운이에요`
      case 'output':
        return `${josa(mine, '이', '가')} ${josa(today, '을', '를')} 북돋아요`
      case 'wealth':
        return `${josa(mine, '이', '가')} ${josa(today, '을', '를')} 다듬어요`
      case 'officer':
        return `${josa(today, '이', '가')} ${josa(mine, '을', '를')} 다잡아요`
    }
  }
  const mine = core ? `your core ${m}` : `your ${m}`
  switch (g) {
    case 'resource':
      return `today's ${s} feeds ${mine}`
    case 'peer':
      return `today's ${s} matches ${mine}`
    case 'output':
      return `${mine} feeds today's ${s}`
    case 'wealth':
      return `${mine} shapes today's ${s}`
    case 'officer':
      return `today's ${s} reins in ${mine}`
  }
}

/** 삼합에서 그날 지지를 뺀 두 지지(띠 동물). */
function trioOthers(c: SajuSide, locale: Locale): string[] {
  const r = c.relation!
  const trio = r.extra?.trio ?? [r.luckChar, r.natalChar]
  return trio.filter((x) => x !== r.luckChar).map((x) => ANIMAL[x]?.[locale] ?? x)
}

/**
 * 캡션의 사주 사실 — 동사 한 문장: "today's Ox pulls against your birth-day Goat" ·
 * "today's Metal pairs with your core Wood" · "today's Pig joins your Rabbit and Goat".
 * 'clash' 같은 명사 꼬리표는 almanac 접힘 에만(review M6 — 미국 독자에게 뜻이 없고 겁을 준다).
 */
function sajuHint(c: SajuSide, locale: Locale): string {
  if (c.kind === 'theme') return themeMechanism(c, locale, false)
  const r = c.relation!
  const p = c.palace ?? 'year'
  const noun = REL_NOUN[r.kind] ?? 'friction'
  if (r.kind === '지지삼합') {
    const luck = ANIMAL[r.luckChar]?.[locale] ?? r.luckChar
    const others = trioOthers(c, locale)
    if (locale === 'ko') {
      return c.trioInChart
        ? `오늘의 ${josa(luck, '이', '가')} 내 원국의 삼합에 합류해요`
        : `오늘의 ${josa(luck, '이', '가')} 내 ${josa(others.join('·'), '과', '와')} 셋을 이뤄요`
    }
    return c.trioInChart
      ? `today's ${luck} joins the trio in your chart`
      : `today's ${luck} joins your ${others.join(' and ')}`
  }
  const stems = r.kind === '천간합' || r.kind === '천간충'
  const luck = stems
    ? el(STEM_ELEMENT[r.luckChar], locale)
    : (ANIMAL[r.luckChar]?.[locale] ?? r.luckChar)
  const natal = stems
    ? el(STEM_ELEMENT[r.natalChar], locale)
    : (ANIMAL[r.natalChar]?.[locale] ?? r.natalChar)
  if (locale === 'ko') {
    const who = p === 'dayStem' ? `내 중심 ${natal}` : `내 ${PALACE_WORD[p].ko} ${natal}`
    return `오늘의 ${josa(luck, '이', '가')} ${josa(who, '과', '와')} ${REL_VERB[noun].ko}`
  }
  const who = p === 'dayStem' ? `your core ${natal}` : `your ${PALACE_WORD[p].en} ${natal}`
  return `today's ${luck} ${REL_VERB[noun].en} ${who}`
}

function sajuPlain(c: SajuSide, locale: Locale): string {
  if (c.kind === 'theme') {
    const st = el(c.dayElement, locale)
    const theme = THEME_BY_TEN_GOD[c.tenGod ?? '']?.[locale] ?? ''
    const sign = Math.sign(c.tenGodPolarity ?? 0)
    if (locale === 'ko') {
      const role =
        sign > 0
          ? ` ${josa(st, '은', '는')} 내 차트에 도움이 되는 기운이에요.`
          : sign < 0
            ? ` ${josa(st, '은', '는')} 내 차트가 다루기 어려워하는 기운이에요.`
            : ''
      return `${themeMechanism(c, locale, true)}. 오늘의 주제: ${theme}.${role}`
    }
    const role =
      sign > 0
        ? ` ${st} is an element that helps your chart.`
        : sign < 0
          ? ` ${st} is an element your chart finds harder to use.`
          : ''
    return `${themeMechanism(c, locale, true)}. Today's theme: ${theme}.${role}`
  }
  const r = c.relation!
  const p = c.palace ?? 'year'
  const noun = REL_NOUN[r.kind] ?? 'friction'
  const means = PALACE_MEANS[p][locale]
  if (r.kind === '천간합' || r.kind === '천간충') {
    const a = el(STEM_ELEMENT[r.luckChar], locale)
    const b = el(STEM_ELEMENT[r.natalChar], locale)
    if (locale === 'ko') {
      const tgt = p === 'dayStem' ? `내 중심 ${b}` : `내 ${PALACE_WORD[p].ko} 기둥의 ${b}`
      return `오늘의 ${josa(a, '이', '가')} ${josa(tgt, '과', '와')} ${REL_VERB[noun].ko}. ${means}`
    }
    const tgt = p === 'dayStem' ? `your core ${b}` : `the ${b} of your ${PALACE_WORD[p].en} pillar`
    return `today's ${a} ${REL_VERB[noun].en} ${tgt}. ${means}`
  }
  const luck = ANIMAL[r.luckChar]?.[locale] ?? r.luckChar
  const natal = ANIMAL[r.natalChar]?.[locale] ?? r.natalChar
  if (r.kind === '지지삼합' && c.trioInChart) {
    // 원국에 이미 세 지지가 다 있으면 그날은 '완성'이 아니라 '합류'(review L7).
    const trio = (r.extra?.trio ?? []).map((x) => ANIMAL[x]?.[locale] ?? x)
    return locale === 'ko'
      ? `오늘의 ${josa(luck, '이', '가')} 내 원국에 이미 있는 ${trio.join('·')} 삼합에 합류해요. ${means}`
      : `today's ${luck} joins the ${trio.join('–')} trio already in your chart. ${means}`
  }
  let built = ''
  if (c.formedElement && (c.elementRole === 'useful' || c.elementRole === 'avoid')) {
    const e = el(c.formedElement, locale)
    if (locale === 'ko') {
      built =
        c.elementRole === 'useful'
          ? ` 둘이 모여 ${josa(e, '을', '를')} 만들어요 — 내 차트에 도움이 되는 기운이에요.`
          : ` 둘이 모여 ${josa(e, '을', '를')} 만들어요 — 내 차트가 다루기 어려워하는 기운이에요.`
    } else {
      built =
        c.elementRole === 'useful'
          ? ` Together they build ${e}, an element that helps your chart.`
          : ` Together they build ${e}, an element your chart finds harder to use.`
    }
  }
  if (locale === 'ko') {
    return `오늘의 ${josa(luck, '이', '가')} 내 ${PALACE_WORD[p].ko} ${josa(natal, '과', '와')} ${REL_VERB[noun].ko}.${built} ${means}`
  }
  return `today's ${luck} ${REL_VERB[noun].en} your ${PALACE_WORD[p].en} ${natal}.${built} ${means}`
}

function sajuDetail(c: SajuSide, locale: Locale): string {
  const area = AREA_LABEL[c.area][locale]
  if (c.kind === 'theme') {
    const tg = c.tenGod ?? ''
    const pol = c.tenGodPolarity ?? 0
    return `${TEN_GOD_EN[tg] ?? tg} · ${TEN_GOD_ROMAN[tg] ?? ''} (${tg}) · day ten god → ${area} · yongsin polarity ${pol > 0 ? '+' : ''}${pol}`
  }
  const r = c.relation!
  const chars =
    r.kind === '지지삼합' ? (r.extra?.trio ?? []).join('') : `${r.luckChar}${r.natalChar}`
  const role = { useful: 'favoured', avoid: 'unfavoured', neutral: 'neutral' }[
    c.elementRole ?? 'neutral'
  ]
  const formed = c.formedElement
    ? ` · forms ${ELEMENT_WORD[c.formedElement].en} (${c.formedElement}, ${role} for this chart)`
    : ''
  return `${chars}${REL_HANJA[r.kind] ?? ''} · ${REL_ROMAN[r.kind] ?? ''} (${r.kind}) · ${PALACE_TECH[c.palace ?? 'year']} → ${area}${formed}`
}

// ── 점성 쪽 문장 ────────────────────────────────────────────────────
function skyHint(c: SkySide, locale: Locale): string {
  const e = c.contact
  const body = BODY_WORD[e.body]?.[locale] ?? e.body
  if (c.kind === 'house') {
    return locale === 'ko'
      ? `${josa(body, '이', '가')} 내 ${ZONE_WORD[c.area].ko} 영역에`
      : `${body} in your ${ZONE_WORD[c.area].en} zone`
  }
  if (e.target === 'Ascendant' && e.aspect === 'opposition') {
    return locale === 'ko'
      ? `${josa(body, '이', '가')} 내 파트너 포인트에`
      : `${body} on your partner point`
  }
  if (e.target === 'MC' && e.aspect === 'opposition') {
    return locale === 'ko'
      ? `${josa(body, '이', '가')} 내 차트의 바닥에`
      : `${body} at the base of your chart`
  }
  if (locale === 'ko') {
    const tgt =
      POINT_WORD[e.target]?.ko ??
      (e.target === 'Moon' ? '본명 달' : (BODY_WORD[e.target]?.ko ?? e.target))
    return `${josa(body, '이', '가')} 내 ${josa(tgt, '과', '와')} ${ASPECT_WORD[e.aspect].ko}`
  }
  const tgt = POINT_WORD[e.target]?.en ?? (e.target === 'Moon' ? 'birth Moon' : e.target)
  return `${body} ${ASPECT_WORD[e.aspect].en} your ${tgt}`
}

function skyPlain(c: SkySide, locale: Locale, timeZone: string, timeUnknown?: boolean): string {
  const e = c.contact
  const city = zoneCity(timeZone, locale)
  const approx = approxContact(e, timeUnknown)
  const at = approx ? partOfDay(e.time, locale) : clock(e.time, locale)
  const opp = e.aspect === 'opposition'
  const means =
    e.target === 'Ascendant' && opp
      ? OPPOSITE_ASC_MEANS
      : e.target === 'MC' && opp
        ? OPPOSITE_MC_MEANS
        : POINT_MEANS[e.target]
  // 앵글의 맞은편에 닿으면 그 맞은편 점을 이름으로 부른다(review M4 — 'opposite your career
  // point' 다음에 '차트의 바닥은…'을 설명하면 다른 점 이야기처럼 읽혔다).
  const oppPoint =
    opp && e.target === 'MC'
      ? { en: 'the base of your chart', ko: '내 차트의 바닥', of: POINT_WORD.MC }
      : opp && e.target === 'Ascendant'
        ? { en: 'your partner point', ko: '내 파트너 포인트', of: POINT_WORD.Ascendant }
        : null
  // 하우스 번호는 쉬운 문장에 쓰지 않는다 — 이 제품의 다섯 영역 표(8하우스 = 집 등)는 점성의
  // 관례와 다르게 보인다. 번호는 almanac 접힘 에만.
  if (locale === 'ko') {
    const body = BODY_WORD[e.body]?.ko ?? e.body
    const tgt = POINT_WORD[e.target]?.ko ?? `본명 ${BODY_WORD[e.target]?.ko ?? e.target}`
    const when = approx ? `${at}(${city} 시간)` : `${at} 무렵(${city} 시간)`
    const base = oppPoint
      ? `${josa(body, '이', '가')} ${when} ${oppPoint.ko}(${oppPoint.of.ko}의 맞은편)에 와요.`
      : `${josa(body, '이', '가')} ${when} 내 ${josa(tgt, '과', '와')} ${ASPECT_VERB_KO[e.aspect]}.`
    if (c.kind === 'house') return `${base} 지금 내 ${ZONE_WORD[c.area].ko} 영역을 지나고 있어요.`
    return means ? `${base} 점성에서 ${means.ko}.` : base
  }
  const body = e.body === 'Sun' || e.body === 'Moon' ? `the ${e.body}` : e.body
  const tgt = POINT_WORD[e.target]?.en ?? `birth ${e.target}`
  const when = approx ? `in the ${at} (${city} time)` : `around ${at} (${city} time)`
  const base = oppPoint
    ? `${body} is on ${oppPoint.en} (opposite your ${oppPoint.of.en}) ${when}.`
    : `${body} is ${ASPECT_WORD[e.aspect].en} your ${tgt} ${when}.`
  if (c.kind === 'house') return `${base} It is passing your ${ZONE_WORD[c.area].en} zone.`
  return means ? `${base} In astrology ${means.en}.` : base
}

function skyDetail(c: SkySide, locale: Locale, timeZone: string): string {
  const e = c.contact
  const city = zoneCity(timeZone, 'en')
  const house = e.house ? `, ${e.body} in house ${e.house} (${ordinalEn(e.house)}, whole sign)` : ''
  const via = c.kind === 'house' ? 'house' : 'point row'
  const pol = e.polarity > 0 ? `+${e.polarity}` : `${e.polarity}`
  return `${e.body} ${ASPECT_SYMBOL[e.aspect]} natal ${e.target}, exact ${e.time} ${city} time${house} · ${via} → ${AREA_LABEL[c.area][locale]} · polarity ${pol}`
}

// ── 시트 한 줄 ──────────────────────────────────────────────────────
function tendency(cross: DayCross, locale: Locale, leadPushPull?: boolean): string {
  const a = cross.area!
  const sj = cross.saju
  if (leadPushPull && sj && sj.area === a) return TENDENCY_BY_AREA[a].mix[locale]
  if (sj && sj.kind === 'theme' && sj.area === a && sj.tenGod && TENDENCY_BY_TEN_GOD[sj.tenGod]) {
    return TENDENCY_BY_TEN_GOD[sj.tenGod][cross.texture][locale]
  }
  return TENDENCY_BY_AREA[a][cross.texture][locale]
}

/**
 * 시트 한 줄 + 그 줄의 영역 · 나머지 글(lineParts). 틀('Your saju brings up X today:')이 있는 줄만
 * parts 가 있다 — 조용한 날 줄은 없다. rest 는 line 의 끝 글 그대로(첫 글자만 대문자).
 */
function sheetLine(
  cross: DayCross,
  locale: Locale,
  leadPushPull?: boolean
): { line: string; parts?: { area: string; rest: string } } {
  if (cross.case === 'quiet' || !cross.area) {
    const theme = THEME_BY_TEN_GOD[cross.theme?.tenGod ?? '']?.[locale] ?? ''
    return {
      line:
        locale === 'ko'
          ? `오늘은 두 차트 모두 조용한 날이에요. 오늘 사주의 주제: ${theme}.`
          : `A quiet day in both charts. Today's saju theme: ${theme}.`,
    }
  }
  const area = AREA_WORD[cross.area][locale]
  const t = tendency(cross, locale, leadPushPull)
  const parts = { area, rest: cap(t) }
  if (locale === 'ko') {
    const tk = cap(t)
    switch (cross.case) {
      case 'both':
        return { line: `오늘은 사주와 점성 모두 ${area} 이야기를 꺼내요. ${tk}`, parts }
      case 'splitSaju':
      case 'sajuOnly':
        return { line: `오늘 사주는 ${area} 이야기를 꺼내요. ${tk}`, parts }
      default:
        return { line: `오늘 점성은 ${area} 이야기를 꺼내요. ${tk}`, parts }
    }
  }
  switch (cross.case) {
    case 'both':
      return { line: `Your saju and astrology both bring up ${area} today: ${t}`, parts }
    case 'splitSaju':
    case 'sajuOnly':
      return { line: `Your saju brings up ${area} today: ${t}`, parts }
    default:
      return { line: `Astrology brings up ${area} today: ${t}`, parts }
  }
}

/** 점성 쪽에 그날 정확한 접촉이 하나도 없을 때(sajuOnly). */
const NO_SKY: Pair = {
  en: 'In astrology: no exact contact with your chart today.',
  ko: '점성에서: 오늘은 내 차트와 정확히 맞닿는 접촉이 없어요.',
}
/** 사주 쪽에 그날 일주의 합 · 충 같은 관계가 없을 때(skyOnly). */
const NO_SAJU_TOUCH: Pair = {
  en: "In your saju: today's pillar does not pair with or pull against your birth chart.",
  ko: '내 사주에서: 오늘 일주는 내 원국과 합도 충도 이루지 않아요.',
}

function gradeLines(grade: NonNullable<RenderContext['grade']>, locale: Locale): string[] {
  const m = grade.month
  if (locale === 'ko') {
    const where =
      grade.tone === 'positive'
        ? `${m}월 중 비교적 좋은 날이에요.`
        : grade.tone === 'caution'
          ? `${m}월 중 비교적 버거운 날이에요.`
          : `${m}월 중 중간쯤인 날이에요.`
    return [`이달 다른 날과 비교한 등급이에요: ${where}`, ...(grade.share ? [grade.share] : [])]
  }
  const month = MONTH_EN[m - 1] ?? ''
  const where =
    grade.tone === 'positive'
      ? `one of your better days in ${month}.`
      : grade.tone === 'caution'
        ? `one of your harder days in ${month}.`
        : `an in-between day for you in ${month}.`
  return [`Graded on a curve: ${where}`, ...(grade.share ? [grade.share] : [])]
}

/** DayCross → 시트 한 줄 · 캡션 · '왜' 패널 · almanac 접힘. */
export function renderDayCross(
  cross: DayCross,
  locale: Locale,
  ctx: RenderContext
): RenderedDayCross {
  const tz = ctx.timeZone
  const { line, parts: lineParts } = sheetLine(cross, locale, ctx.leadPushPull)
  const sajuLabel = locale === 'ko' ? '사주' : 'Saju'
  const skyLabel = locale === 'ko' ? '점성' : 'Astrology'
  const parts: string[] = []
  if (cross.saju) parts.push(`${sajuLabel}: ${sajuHint(cross.saju, locale)}`)
  if (cross.sky) parts.push(`${skyLabel}: ${skyHint(cross.sky, locale)}`)
  const caption = parts.join(' · ')

  const why: string[] = []
  if (cross.saju)
    why.push(
      `${locale === 'ko' ? '내 사주에서: ' : 'In your saju: '}${sajuPlain(cross.saju, locale)}`
    )
  if (cross.sky)
    why.push(
      `${locale === 'ko' ? '점성에서: ' : 'In astrology: '}${skyPlain(cross.sky, locale, tz, ctx.timeUnknown)}`
    )
  if (cross.case === 'both' && cross.area) {
    const a = AREA_WORD[cross.area][locale]
    // 겹침의 기준율(열흘에 네 번쯤)은 시트가 아니라 접힘의 'Where each one lands' 에만(cal4 plan §3).
    why.push(locale === 'ko' ? `둘 다 ${a} 이야기를 꺼내요.` : `Both bring up ${a}.`)
  }
  const o = cross.other
  if (o && cross.case === 'splitSaju' && o.side === 'sky' && o.area === cross.area) {
    // 'both' 에서 내려온 날 — 같은 영역의 접촉이 상위 8 밖이었다.
    why.push(
      locale === 'ko'
        ? `점성 접촉도 같은 쪽에 닿지만, 점수에 들 만큼 크지 않았어요: ${skyPlain(o, locale, tz, ctx.timeUnknown)}`
        : `An astrology contact touches the same area, but it was too small to count: ${skyPlain(o, locale, tz, ctx.timeUnknown)}`
    )
  } else if (o && cross.case === 'splitSaju' && o.side === 'sky') {
    const a = AREA_WORD[o.area][locale]
    why.push(
      locale === 'ko'
        ? `점성은 다른 쪽, ${a} 이야기를 꺼내요: ${skyPlain(o, locale, tz, ctx.timeUnknown)}`
        : `Astrology brings up a different area, ${a}: ${skyPlain(o, locale, tz, ctx.timeUnknown)}`
    )
  }
  if (o && cross.case === 'splitSky' && o.side === 'saju') {
    const a = AREA_WORD[o.area][locale]
    why.push(
      locale === 'ko'
        ? `사주는 다른 쪽, ${a} 이야기를 꺼내요: ${sajuPlain(o, locale)}`
        : `Your saju brings up a different area, ${a}: ${sajuPlain(o, locale)}`
    )
  }
  if (cross.case === 'sajuOnly') why.push(NO_SKY[locale])
  if (cross.case === 'skyOnly') why.push(NO_SAJU_TOUCH[locale])
  if (cross.case === 'quiet' && cross.theme) {
    why.push(
      `${locale === 'ko' ? '내 사주에서: ' : 'In your saju: '}${sajuPlain(cross.theme, locale)}`
    )
  }
  if (ctx.grade) why.push(...gradeLines(ctx.grade, locale))

  const details: string[] = []
  if (cross.saju) details.push(sajuDetail(cross.saju, locale))
  if (cross.sky) details.push(skyDetail(cross.sky, locale, tz))
  return { line, ...(lineParts ? { lineParts } : {}), caption, why, details }
}
