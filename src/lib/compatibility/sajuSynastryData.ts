/**
 * 사주 시너스트리(궁합) 공유 데이터 — 합/충/형/해/파, 삼합·방합, 오행 생극,
 * 십성/십신, 천을귀인 등 정통 명리 cross 룰 표와 leaf 헬퍼(공망·12신살·세운·
 * 한글화). 텍스트 포맷(sajuSynastryFormatter)과 구조화 facts(sajuSynastryFacts)가
 * 같은 canon 표를 공유하도록 단일 소스로 둔다.
 */

import { getGongmang as getGongmangByPillar } from '@/lib/saju/pillarLookup'
import { pickTwelveSingle } from '@/lib/saju/shinsal'
import { STEM_KO, BRANCH_KO } from '@/lib/saju/ganjiKo'
import { getSibseong, BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import {
  STEMS,
  STEM_ELEMENT_KO,
  BRANCH_ELEMENT_KO,
  FIVE_ELEMENT_RELATIONS,
  CHEONEUL_GWIIN_MAP,
} from '@/lib/saju/constants'
import type { FiveElement, YinYang } from '@/lib/saju/types'
import type { YongsinResult } from '@/lib/saju/yongsin'
import { RESENTMENT_PAIRS, STEM_CLASH, toBidiRecord } from '@/lib/saju/relationTables'
import { pillarsForLocalDate } from '@/lib/calendar-engine/periodPillars'
import type { CivilDay } from '@/lib/saju/currentUnse'

export const STEM_HAP: Record<string, { other: string; element: string }> = {
  甲: { other: '己', element: '토' },
  己: { other: '甲', element: '토' },
  乙: { other: '庚', element: '금' },
  庚: { other: '乙', element: '금' },
  丙: { other: '辛', element: '수' },
  辛: { other: '丙', element: '수' },
  丁: { other: '壬', element: '목' },
  壬: { other: '丁', element: '목' },
  戊: { other: '癸', element: '화' },
  癸: { other: '戊', element: '화' },
}

// 천간충 — 엔진 공통 모드(relationTables STEM_CLASH, 4쌍)에서 파생. 본명·운·캘린더와 동일.
export const STEM_CHUNG: Record<string, string> = toBidiRecord(STEM_CLASH)

export const BRANCH_HAP: Record<string, { other: string; element: string }> = {
  子: { other: '丑', element: '토' },
  丑: { other: '子', element: '토' },
  寅: { other: '亥', element: '목' },
  亥: { other: '寅', element: '목' },
  卯: { other: '戌', element: '화' },
  戌: { other: '卯', element: '화' },
  辰: { other: '酉', element: '금' },
  酉: { other: '辰', element: '금' },
  巳: { other: '申', element: '수' },
  申: { other: '巳', element: '수' },
  午: { other: '未', element: '토' },
  未: { other: '午', element: '토' },
}

export const BRANCH_CHUNG: Record<string, string> = {
  子: '午',
  午: '子',
  丑: '未',
  未: '丑',
  寅: '申',
  申: '寅',
  卯: '酉',
  酉: '卯',
  辰: '戌',
  戌: '辰',
  巳: '亥',
  亥: '巳',
}

export const BRANCH_HAE: Record<string, string> = {
  子: '未',
  未: '子',
  丑: '午',
  午: '丑',
  寅: '巳',
  巳: '寅',
  卯: '辰',
  辰: '卯',
  申: '亥',
  亥: '申',
  酉: '戌',
  戌: '酉',
}

export const BRANCH_PA: Record<string, string> = {
  子: '酉',
  酉: '子',
  丑: '辰',
  辰: '丑',
  寅: '亥',
  亥: '寅',
  卯: '午',
  午: '卯',
  巳: '申',
  申: '巳',
  戌: '未',
  未: '戌',
}

// 원진(元嗔/怨嗔) — 표준 6쌍(子未·丑午·寅酉·卯申·辰亥·巳戌). SSOT
// relationTables.RESENTMENT_PAIRS 에서 파생한다. 과거 다수 파일이 원진을
// 해(害) 값으로 잘못 채운 이력이 있어(relationTables 주석 참고) 하드코딩 금지.
export const BRANCH_WONJIN: Record<string, string> = Object.fromEntries(
  RESENTMENT_PAIRS.flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ])
)

// 형(刑) 교리는 @/lib/saju/hyeong 단일 소스(상단 import). destiny counselor 와
// 동일 교리를 공유 — 이전엔 여기에 복붙돼 있어 한쪽만 고치면 드리프트했음.

export const TRI_HAP = [
  { branches: ['申', '子', '辰'], element: '수' },
  { branches: ['亥', '卯', '未'], element: '목' },
  { branches: ['寅', '午', '戌'], element: '화' },
  { branches: ['巳', '酉', '丑'], element: '금' },
]

export const BANG_HAP = [
  { branches: ['寅', '卯', '辰'], element: '목' },
  { branches: ['巳', '午', '未'], element: '화' },
  { branches: ['申', '酉', '戌'], element: '금' },
  { branches: ['亥', '子', '丑'], element: '수' },
]

/** 홍염살 — 일간별 끌림 자리(지지). 궁합 신살 cross(포매터)와 상담 판정(compatCodeVerdict)이 같이 쓴다. */
export const HONGYEOM_BY_DAY_STEM: Readonly<Record<string, string>> = {
  甲: '午',
  乙: '午',
  丙: '寅',
  丁: '未',
  戊: '辰',
  己: '辰',
  庚: '戌',
  辛: '酉',
  壬: '子',
  癸: '申',
}

// 천간(한자) → 오행 한글 — 정본 파생 표 STEM_ELEMENT_KO(saju/constants) 재노출. 표 중복 금지.
export const STEM_EL: Record<string, string> = STEM_ELEMENT_KO

// 지지 본기 천간 (지지를 천간 시각으로 보는 매핑) — 지지 십성 계산용.
// SSOT(@/lib/saju/core/sibsin.BRANCH_MAIN_QI) 재노출. 표 중복 금지.
export const BRANCH_MAIN_STEM: Record<string, string> = BRANCH_MAIN_QI

// 천간 한자 → {오행, 음양} (SSOT STEMS 에서). getSibseong 입력 빌드용.
const STEM_INFO: Record<string, { element: FiveElement; yin_yang: YinYang }> = Object.fromEntries(
  STEMS.map((s) => [s.name, { element: s.element, yin_yang: s.yin_yang }])
)

/**
 * 일간(dayStem) 기준 대상(targetStem) 의 십성(sibsin) 반환. 정재/편재 → 배우자성
 * (남자 기준 처), 정관/편관 → 배우자성 (여자 기준 부). 궁합 cross 의 핵심 신호.
 * SSOT getSibseong 위임 — 음양·오행 매핑을 STEMS 단일 소스에서 가져온다.
 */
export function sibseongFor(dayStem: string, targetStem: string): string {
  const day = STEM_INFO[dayStem]
  const tgt = STEM_INFO[targetStem]
  if (!day || !tgt) return ''
  return getSibseong(day, tgt)
}

/**
 * 배우자성(配偶星) — 성별에 따라 갈린다. SSOT.
 *
 * 정통 명리: **남자는 재성(財)이 처(妻), 여자는 관성(官)이 부(夫)**. 예전엔
 * 재성·관성 4개를 성별 무관하게 전부 "배우자성"으로 올려, 남자에게 "부성(남편성)"
 * 을, 여자에게 "처성(아내성)"을 팩트로 넘겼다(실측 7건 중 4건 모순). 상담사는 받은
 * 팩트를 그대로 읽으므로 남자에게 "당신의 남편성" 같은 말이 나갔다.
 *
 * 성별 미상('other'·'prefer_not'·미입력)일 때는 판정 근거가 없으므로 양쪽을 모두
 * 올린다 — 사주 계산 자체가 대운 순역에 성별을 쓰므로 실제 경로에선 대개 확정된다.
 */
export type SpouseStarGender = 'male' | 'female' | null | undefined

const SPOUSE_STARS_MALE: ReadonlySet<string> = new Set(['정재', '편재'])
const SPOUSE_STARS_FEMALE: ReadonlySet<string> = new Set(['정관', '편관'])
const SPOUSE_STARS_UNKNOWN: ReadonlySet<string> = new Set(['정재', '편재', '정관', '편관'])

/** 그 사람(일간 주체)의 성별에 맞는 배우자성 십성 집합. */
export function spouseStarsFor(gender: SpouseStarGender): ReadonlySet<string> {
  if (gender === 'male') return SPOUSE_STARS_MALE
  if (gender === 'female') return SPOUSE_STARS_FEMALE
  return SPOUSE_STARS_UNKNOWN
}

// 지지(한자) → 오행 한글 — 정본 파생 표 BRANCH_ELEMENT_KO(saju/constants) 재노출. 표 중복 금지.
export const BRANCH_EL: Record<string, string> = BRANCH_ELEMENT_KO

// 오행 극(克) 방향 — SSOT FIVE_ELEMENT_RELATIONS.극하는관계 재노출. 표 중복 금지.
export const EL_CONTROLS: Record<string, string> = FIVE_ELEMENT_RELATIONS.극하는관계

// 십성 짧은 글로싱 — 관계의 질감을 LLM이 곧장 읽게.
export const SIBSIN_GLOSS: Record<string, string> = {
  비견: '대등·동지',
  겁재: '경쟁·협력',
  식신: '표현·여유',
  상관: '재능·자유분방',
  편재: '활동·욕망',
  정재: '안정·성실',
  편관: '압박·도전',
  정관: '책임·규범',
  편인: '보호·배움',
  정인: '후원·안정',
}

// 천을귀인 — constants.CHEONEUL_GWIIN_MAP(SSOT) 재사용. 로컬 복제 금지(드리프트
// 방지). 소비처는 .includes 로만 보므로 두 지지의 순서는 무관.
export const CHEONULGWIIN: Record<string, string[]> = CHEONEUL_GWIIN_MAP

// 상담사 '오늘'의 세운 간지 — 두 사람 공통 시기축. 날짜 D 는 보는 사람의 현지 민용 날짜,
// timeZone 은 기둥을 재는 출생 tz. 운명상담사·캘린더와 같은 헬퍼(pillarsForLocalDate)라
// 立春이 든 그 현지 날이 새 세운이다(오너 결정 17 '그날부터 새 기운', CONVENTIONS §3).
// 예전엔 요청 순간(now)을 절입 순간과 비교해(getYearPillarForDate), 立春 당일 절입 시각
// 전에는 운명상담사와 다른 해를 말했다.
export function currentSeun(
  day: CivilDay,
  timeZone: string
): { stem: string; branch: string; year: number } {
  const { year } = pillarsForLocalDate(day.year, day.month, day.day, timeZone)
  return { stem: year.stem, branch: year.branch, year: year.sajuYear }
}

// 십성(十星) — 일간(day) 입장에서 상대 천간(other)이 무슨 십성인가.
// SSOT getSibseong 위임. 미지 천간이면 null (기존 계약 유지).
export function sibsinOf(dayStem: string, otherStem: string): string | null {
  const day = STEM_INFO[dayStem]
  const other = STEM_INFO[otherStem]
  if (!day || !other) return null
  return getSibseong(day, other) || null
}

// 공망(空亡) — 일주 기준 비어 있는 2지지. pillarLookup.getGongmang(SSOT) 위임.
export function gongmangOf(stem: string, branch: string): string[] {
  return getGongmangByPillar(`${stem}${branch}`) ?? []
}

// 12신살 — 일지 기준, 상대 지지에 라벨. shinsal.pickTwelveSingle(SSOT) 위임.
export function twelveShinsalLabel(baseBranch: string, targetBranch: string): string | null {
  return pickTwelveSingle(baseBranch, targetBranch)
}

export const PILLAR_LABELS = ['년', '월', '일', '시'] as const

// 한자 천간·지지(+合化)를 한글 발음으로 — 辛→신, 乙庚合化금→을경합화금.
// 출력만 읽기 쉽게 바꾸는 후처리(계산·로직 불변). 일간의 (금)/(목) 오행
// 글로싱은 그대로 남아 앵커 역할.
// 천간·지지 한자→한글 음은 정본(saju/ganjiKo) 재사용. 合/化 는 이 포매터 고유 키라
// spread 후 추가.
const HANJA_KO: Record<string, string> = {
  ...STEM_KO,
  ...BRANCH_KO,
  合: '합',
  化: '화',
}
export const koreanize = (s: string) =>
  s.replace(/[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥合化]/g, (c) => HANJA_KO[c] ?? c)

// 부가설명 제거 — 순수 구조 데이터만 남긴다(출력 후처리; 계산·로직 불변).
// 섹션 헤더([CRITICAL...])는 보존, 본문 라인에서만:
//   - 괄호(...) 전부 (중첩 안전) — 글로싱·뉘앙스 설명
//   - "· 통제 방향 ..." 절, "※..." 주석
//   - "활성/→ 길성 보호" 류 수식
//   - 알려진 서술형 꼬리말(자석 끌림·국 형성 설명 등)
// 사실(카운트·공망 쌍 등)은 괄호에 넣지 말 것 — 여기서 통째로 지워진다(B6: 오행 사람별
// 카운트·공망 쌍이 이렇게 사라졌었다). 사실은 ` · ` 로 잇는다.
const stripParens = (s: string): string => {
  let prev = ''
  while (prev !== s) {
    prev = s
    s = s.replace(/\s*\([^()]*\)/g, '')
  }
  return s
}
export function stripAux(text: string): string {
  return text
    .split('\n')
    .map((ln) => {
      if (/^\[(CRITICAL|IMPORTANT|참고)/.test(ln)) return ln // 섹션 헤더 보존
      let s = ln
      s = s.replace(/\s*※.*$/, '')
      s = s.replace(/\s*·\s*통제 방향.*$/, '')
      s = stripParens(s)
      s = s.replace(/\s*활성(?=\s*→|\s|$)/g, '').replace(/\s*→\s*길성 보호/g, '')
      // 알려진 서술형 꼬리말
      s = s
        .replace(/\s*—\s*자석 끌림·매력 자극.*$/, '')
        .replace(/\s*—\s*두 사람 지지가[^—]*$/, '')
        .replace(/\s*—\s*3지 중 2지[^—]*$/, '')
      s = s.replace(/\s*—\s*$/, '') // 설명 제거 후 남은 꼬리 대시
      s = s.replace(/\s{2,}/g, ' ').replace(/\s+$/, '')
      return s
    })
    .join('\n')
}

export interface SajuPillarInput {
  stem: string
  branch: string
}

export interface SajuSynastryInput {
  /** 연인으로 읽지 않는 두 사람(친구 · 가족 · 동료, 만 18세가 안 된 사람이 있는 두 사람) — 배우자성 · 도화 · 홍염 · 끌림을 싣지 않는다. */
  friends?: boolean
  /** 년/월/일/시 순서 4 pillars — 시각 미상이면 년/월/일 3 pillars(시주 없음)도 받는다. */
  pillarsA: SajuPillarInput[]
  pillarsB: SajuPillarInput[]
  currentDaeunA?: { stem: string; branch: string; age?: number } | null
  currentDaeunB?: { stem: string; branch: string; age?: number } | null
  /**
   * 올해 세운 — 호출부가 상담사 '오늘'로 고른 기둥(currentSeun(D, 출생 tz)). 세운↔두 사람
   * 본명·대운 cross 에 쓴다. 없으면 세운 줄을 생략한다(포매터는 시계를 읽지 않는다).
   */
  seun?: { stem: string; branch: string; year: number } | null
  /** A/B 실명. 있으면 라벨·오행·극 방향을 이름에 고정해 모델이 뒤집지 못하게 한다. */
  nameA?: string | null
  nameB?: string | null
  /**
   * A/B 성별 — **배우자성 판정에 필수**(남=재성이 처, 여=관성이 부). 없으면 재성·
   * 관성을 모두 올려(판정 불가) 남녀 모순 라벨이 섞일 수 있으니 가능한 넘긴다.
   */
  genderA?: SpouseStarGender
  genderB?: SpouseStarGender
  /**
   * 출생 시각 미상 플래그. true 면 그 사람의 시주(時, index 3)는 정오 앵커(午시,
   * birthTimeAnchor SSOT) 가정으로 날조된 값이라 cross(합/충/형/신살/공망)에서
   * 통째로 제외한다. [Meta] 라인이 LLM 에게 "인용 금지"라 말해도, 엔진이 애초에
   * 날조 cross 를 만들지 않는 게 doctrine(엔진이 판단, LLM 은 표현)에 맞다.
   */
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /**
   * A/B 격국용신(주용신·희신·기신). 상대가 내 주용신 오행을 채워주는지 /
   * 기신 오행을 가중하는지 판정하는 순수 오행 궁합 cross 용. 계산은
   * compatSajuFacts.base.yongsin 이 이미 갖고 있어 그대로 전달(없으면 생략).
   */
  yongsinA?: YongsinResult | null
  yongsinB?: YongsinResult | null
  /** 출력 언어. 'en' 이면 한국어 라벨이 영어 응답에 새지 않게 영어로 렌더. 기본 'ko'. */
  lang?: 'ko' | 'en'
}

/**
 * 사주 synastry 라인 list를 한 string으로 반환.
 * pillars 빠지면 빈 string.
 */
