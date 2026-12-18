// src/lib/social/topicPlan.ts
//
// 주제 표(점성 테마 · 궁합 테마 · 캘린더 각도 · 각도 B 포맷)와 학습이 고른 "다음 주 주제 계획".
//
// 계획(learn.ts 가 주 2회 만든다): 카테고리별 각도 B 포맷 1개, 궁합 테마 ≤ 3, 캘린더 각도 ≤ 2,
// 점성 테마 ≤ 2 — 전부 enum/인덱스뿐(자유 텍스트 없음), 각 선택은 학습 표의 게시물 ≥ 2개 근거.
// social:topicplan (TTL 8일). 계획은 만든 다음 소셜 하루부터, JDN 짝수 날에만 적용(홀수 날은 기본
// 순환 = 50% 탐색). 계획 테마는 계획 날마다 하나씩 한 번만 쓰고, 다 쓰면 기본 JDN 순환.
// 계획이 없거나 SOCIAL_TOPIC_PLAN=off 면 오늘의 결정론 출력과 바이트 단위로 같다.

import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { SOCIAL_CATEGORIES, type SocialCategory, type SocialFormat } from './types'

/* ===================== 주제 표 (generateDrafts 의 소재 순환과 같은 표) ===================== */

// 점성 — 별자리는 12일, 테마는 5일 주기.
export const ASTRO_THEMES: ReadonlyArray<{ ko: string; en: string }> = [
  { ko: '관계 운', en: 'relationships' },
  { ko: '일과 커리어', en: 'work & career' },
  { ko: '돈의 흐름', en: 'money flow' },
  { ko: '컨디션과 회복', en: 'energy & recovery' },
  { ko: '결정의 타이밍', en: 'timing a decision' },
]

// 궁합 — 오행/기질 조합 테마 (24일 순환). 띠궁합은 주제 금지.
export const COMPAT_THEMES: ReadonlyArray<{ ko: string; en: string }> = [
  {
    ko: '불(화)과 물(수)이 만나면 — 정반대 끌림의 정체',
    en: 'Fire meets Water — opposite attraction',
  },
  { ko: '목(木) 기운 커플 — 함께 자라는 관계의 조건', en: 'Two Wood energies — growing together' },
  {
    ko: '말은 잘 통하는데 자꾸 어긋나는 사이의 사주적 이유',
    en: 'Great talk, constant friction — the chart reason',
  },
  { ko: '연애 궁합과 결혼 궁합이 다른 이유', en: 'Dating chemistry vs marriage compatibility' },
  { ko: '싸울 때 스타일로 보는 오행 궁합', en: 'How you fight, by five elements' },
  { ko: '친구로는 최고, 연인으로는 글쎄? — 궁합의 두 얼굴', en: 'Best friends, tricky lovers' },
  {
    ko: '기념일마다 싸우는 커플의 시간 궁합',
    en: 'Why anniversaries spark fights — timing compatibility',
  },
  { ko: '첫인상 끌림은 일지(日支)가 결정한다?', en: 'First-sight chemistry and the day branch' },
  {
    ko: '금(金) 기운 애인의 사랑 표현법 — 무뚝뚝이 아니라 단단함',
    en: 'How Metal partners show love',
  },
  { ko: '토(土) 기운 파트너 — 느린 대신 안 떠나는 사람', en: 'Earth partners: slow but steady' },
  {
    ko: '연상연하 궁합, 나이차보다 중요한 한 가지',
    en: 'Age-gap couples: what matters more than years',
  },
  {
    ko: '권태기가 빨리 오는 조합 vs 오래 가는 조합',
    en: 'Pairings that burn out vs pairings that last',
  },
  { ko: '헤어졌다 다시 만나는 커플의 사주 공통점', en: 'Charts of on-again off-again couples' },
  { ko: '결혼 시기 궁합 — 언제 만났느냐가 반이다', en: 'Marriage timing: when you met matters' },
  { ko: '돈 문제로 싸우는 커플의 오행 조합', en: 'Money fights, by element pairing' },
  { ko: '표현이 서툰 커플을 위한 오행별 사랑의 언어', en: 'Love languages, by five elements' },
  { ko: '장거리 연애를 버티는 사주 조합', en: 'Pairings that survive long distance' },
  {
    ko: '부모님이 반대하는 궁합, 진짜 나쁜 걸까?',
    en: 'When families disapprove — is the match bad?',
  },
  { ko: '친구에서 연인이 되는 조합의 특징', en: 'Friends-to-lovers pairings' },
  { ko: '일 궁합과 연애 궁합은 다르다 — 동업 커플 주의보', en: 'Work chemistry vs love chemistry' },
  { ko: '질투가 많은 조합, 신뢰가 쌓이는 조합', en: 'Jealous pairings vs trusting pairings' },
  { ko: '말다툼 후 화해가 빠른 커플의 비밀', en: 'Couples who make up fast — the chart reason' },
  { ko: '서로의 운을 끌어올리는 상생 커플', en: "Couples who raise each other's luck" },
  // (자리 유지 교체 — 배열 길이 24 를 지켜 다른 날의 순환이 그대로다. 띠궁합은 주제 금지.)
  {
    ko: '서로 다른 리듬의 커플 — 아침형과 저녁형의 오행',
    en: 'Early bird meets night owl — rhythm by element',
  },
]

// 캘린더 — 각도 = 오늘에게 던지는 질문(답은 엔진 타이밍).
//
// 은퇴(retired) — 돈·계약 각도("a day to sign?" k1 · "spend or save today?" k4)는 2026-12 오너 결정으로
// 더 쓰지 않는다(돈·계약 결과처럼 읽힌다). 자리는 지운 게 아니라 그대로 둔다: 각도 id k<i> 는 배열
// 인덱스라 지우면 뒤 각도들의 id 가 한 칸씩 밀려 저장된 주제 계획(social:topicplan 의 인덱스)과 지난 글의
// 학습 표 topic 열(topicIdOf — 소재 이름 끝 문구로 다시 찾는다)이 다른 각도를 가리키게 된다. 그래서:
//   · 문구는 남겨 지난 글이 계속 k1·k4 로 잡힌다(학습 표 그대로) — 새 글에는 나오지 않는다.
//   · 매일 순환은 은퇴하지 않은 각도만 돈다(activeCalendarAngleIndex) — 같은 각도는 10일에 한 번.
//   · 계획은 은퇴 각도를 고를 수 없다: 학습 선택지에서 빠지고(planOptionLines), 학습 출력·저장된 계획에서
//     걸러진다(themeChoices · sanitizeTopicPlan — 배포 전에 저장된 계획의 k1·k4 도).
export const CALENDAR_ANGLES: ReadonlyArray<{ ko: string; en: string; retired?: true }> = [
  { ko: '중요한 결정을 내리기 좋은가', en: 'a day for big decisions?' },
  { ko: '계약·서명 타이밍', en: 'a day to sign?', retired: true },
  { ko: '고백·솔직한 대화 타이밍', en: 'time for the honest talk?' },
  { ko: '쉬어가야 하는 신호', en: 'a day to rest?' },
  { ko: '돈 쓰기 vs 아끼기', en: 'spend or save today?', retired: true },
  { ko: '새 일 시작하기', en: 'start something new?' },
  { ko: '관계 회복의 타이밍', en: 'a day to mend things?' },
  { ko: '이직·면접 같은 승부수', en: 'make the bold career move?' },
  { ko: '건강 리듬 점검', en: 'push or pace yourself?' },
  { ko: '미뤄둔 일 처리하기', en: 'clear the backlog?' },
  { ko: '만남과 약속 잡기', en: 'book the meeting or the date?' },
  { ko: '한 주 계획 세우기', en: 'plan the week ahead?' },
]

/** 새 글에 쓸 수 있는 캘린더 각도인가 (범위 밖·은퇴면 false). */
export function calendarAngleActive(i: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < CALENDAR_ANGLES.length && !CALENDAR_ANGLES[i].retired
}

/** 은퇴하지 않은 캘린더 각도의 인덱스(원래 id 순서) — 매일 순환표. */
export const ACTIVE_CALENDAR_ANGLES: readonly number[] = CALENDAR_ANGLES.map((_, i) => i).filter(
  calendarAngleActive
)

/**
 * 그 날(JDN)의 기본 순환 캘린더 각도 인덱스 — 은퇴하지 않은 각도(10개)만 돈다. 그냥 JDN % 10 이면 천간
 * 주기(10일)와 같아 각도가 늘 같은 일간(오행)에 묶인다(예: "a day to rest?" 는 늘 乙 날). 그래서 10일마다
 * 한 칸씩 민다: (JDN + ⌊JDN/10⌋) % 10 — 각도·일간 짝이 100일에 걸쳐 모두 돌고, 같은 각도는 9~10일에 한
 * 번이라 반복 방지 창(7일) 안에 다시 나오지 않는다.
 */
export function activeCalendarAngleIndex(jdn: number): number {
  const n = ACTIVE_CALENDAR_ANGLES.length
  const j = Math.floor(jdn)
  const k = j + Math.floor(j / n)
  return ACTIVE_CALENDAR_ANGLES[((k % n) + n) % n]
}

// 각도 B 포맷표 — JDN 홀짝으로 교대(같은 카테고리라도 매일 다른 뼈대).
// (예전 send_to 자리는 for_the_friend — 보내기·태그 요청 없이 "그 친구" 유형만.)
export const ANGLE_B_FORMATS: Record<SocialCategory, readonly [SocialFormat, SocialFormat]> = {
  tarot: ['myth_fact', 'for_the_friend'],
  saju: ['list3', 'save_for_later'],
  astrology: ['for_the_friend', 'this_or_that'],
  compatibility: ['this_or_that', 'question'],
  calendar: ['save_for_later', 'list3'],
  zodiac: ['for_the_friend', 'list3'],
}

/* ===================== 주제 계획 ===================== */

export const TOPIC_PLAN_KEY = 'social:topicplan'
export const TOPIC_PLAN_TTL_SECONDS = 8 * 86400
/** 계획은 만든 날부터 이 일수 안에서만 쓴다 (TTL 과 같다). */
export const TOPIC_PLAN_DAYS = 8

/** 계획이 고를 수 있는 각도 B 포맷 (classic·옛 send_to 제외). */
export const PLAN_FORMATS: readonly SocialFormat[] = [
  'question',
  'for_the_friend',
  'myth_fact',
  'list3',
  'this_or_that',
  'save_for_later',
]

export const PLAN_LIMITS = { compatThemes: 3, calendarAngles: 2, astroThemes: 2 } as const

export interface TopicPlan {
  /** 카테고리 → 각도 B 포맷 */
  formats: Partial<Record<SocialCategory, SocialFormat>>
  /** COMPAT_THEMES 인덱스 (≤ 3) */
  compatThemes: number[]
  /** CALENDAR_ANGLES 인덱스 (≤ 2, 은퇴 각도 없음) */
  calendarAngles: number[]
  /** ASTRO_THEMES 인덱스 (≤ 2) */
  astroThemes: number[]
  /** 이 소셜 하루부터 적용 (YYYY-MM-DD) */
  effectiveFrom: string
  createdAt: string
}

/** SOCIAL_TOPIC_PLAN=off|false|0 ⇒ 계획 무시. 기본 켜짐. */
export function topicPlanEnabled(): boolean {
  const v = (process.env.SOCIAL_TOPIC_PLAN ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

function jdnOfDate(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return computeDayPillarIndices(y, m, d).jdn
}

function dayMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d, 12)
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function indexList(v: unknown, size: number, max: number): number[] {
  if (!Array.isArray(v)) return []
  const out: number[] = []
  for (const x of v) {
    const n = typeof x === 'number' ? x : Number(x)
    if (!Number.isInteger(n) || n < 0 || n >= size || out.includes(n)) continue
    out.push(n)
    if (out.length >= max) break
  }
  return out
}

/** 저장값/학습 출력 → 계획 (모르는 키·범위 밖 값은 버린다). 쓸 것이 하나도 없으면 null. */
export function sanitizeTopicPlan(raw: unknown): TopicPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const formats: Partial<Record<SocialCategory, SocialFormat>> = {}
  const f = r.formats && typeof r.formats === 'object' ? (r.formats as Record<string, unknown>) : {}
  for (const c of SOCIAL_CATEGORIES) {
    const v = f[c]
    if (typeof v === 'string' && (PLAN_FORMATS as readonly string[]).includes(v)) {
      formats[c] = v as SocialFormat
    }
  }
  const plan: TopicPlan = {
    formats,
    compatThemes: indexList(r.compatThemes, COMPAT_THEMES.length, PLAN_LIMITS.compatThemes),
    // 은퇴 각도(k1·k4)는 버린다 — 배포 전에 저장된 계획(최대 8일)이 그 각도를 고르지 않게.
    calendarAngles: indexList(
      Array.isArray(r.calendarAngles)
        ? r.calendarAngles.filter((x) => calendarAngleActive(Number(x)))
        : r.calendarAngles,
      CALENDAR_ANGLES.length,
      PLAN_LIMITS.calendarAngles
    ),
    astroThemes: indexList(r.astroThemes, ASTRO_THEMES.length, PLAN_LIMITS.astroThemes),
    effectiveFrom:
      typeof r.effectiveFrom === 'string' && DATE_RE.test(r.effectiveFrom) ? r.effectiveFrom : '',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  }
  if (!plan.effectiveFrom) return null
  const empty =
    Object.keys(plan.formats).length === 0 &&
    plan.compatThemes.length === 0 &&
    plan.calendarAngles.length === 0 &&
    plan.astroThemes.length === 0
  return empty ? null : plan
}

/** 계획이 그 소셜 하루에 적용되는가 — effectiveFrom ≤ date < effectiveFrom + 8일, JDN 짝수. */
export function planAppliesOn(plan: TopicPlan | null | undefined, date: string): boolean {
  if (!plan || !plan.effectiveFrom || !DATE_RE.test(date)) return false
  const age = Math.round((dayMs(date) - dayMs(plan.effectiveFrom)) / 86_400_000)
  if (age < 0 || age >= TOPIC_PLAN_DAYS) return false
  return jdnOfDate(date) % 2 === 0
}

/**
 * 계획 날짜 순번 — effectiveFrom 부터 date 전까지의 적용일 수 (date 가 적용일이 아니면 null).
 * 테마는 계획 날마다 하나씩(list[순번]), 다 쓰면 null(기본 순환).
 */
export function planPick(
  plan: TopicPlan | null | undefined,
  list: readonly number[],
  date: string
): number | null {
  if (!plan || !planAppliesOn(plan, date) || list.length === 0) return null
  let k = 0
  for (let ms = dayMs(plan.effectiveFrom); ms < dayMs(date); ms += 86_400_000) {
    const d = new Date(ms).toISOString().slice(0, 10)
    if (planAppliesOn(plan, d)) k += 1
  }
  return k < list.length ? list[k] : null
}

/** 계획의 각도 B 포맷 (적용일이 아니거나 없으면 null). */
export function planFormat(
  plan: TopicPlan | null | undefined,
  category: SocialCategory,
  date: string
): SocialFormat | null {
  if (!plan || !planAppliesOn(plan, date)) return null
  return plan.formats[category] ?? null
}

/**
 * 초안의 주제 id — 학습 표의 topic 열과 계획 근거 검증용. 점성 테마 `a<i>`, 궁합 테마 `c<i>`,
 * 캘린더 각도 `k<i>`. 다른 카테고리·알 수 없으면 null. (소재 이름·디테일 스냅샷으로만 판단.)
 * 은퇴한 캘린더 각도도 그대로 k1·k4 — 지난 글의 학습 행이 바뀌지 않는다.
 */
export function topicIdOf(draft: {
  category?: SocialCategory
  cardName?: string
  subjectDetails?: readonly string[]
}): string | null {
  const name = draft.cardName ?? ''
  if (draft.category === 'compatibility') {
    const i = COMPAT_THEMES.findIndex((t) => t.en === name)
    return i >= 0 ? `c${i}` : null
  }
  if (draft.category === 'calendar') {
    const i = CALENDAR_ANGLES.findIndex((t) => name.endsWith(`: ${t.en}`))
    return i >= 0 ? `k${i}` : null
  }
  if (draft.category === 'astrology') {
    const theme = draft.subjectDetails?.[1]
    const i = ASTRO_THEMES.findIndex((t) => t.en === theme)
    return i >= 0 ? `a${i}` : null
  }
  return null
}

/** 저장된 계획 (끔·없음·읽기 실패 ⇒ null). */
export async function getTopicPlan(): Promise<TopicPlan | null> {
  if (!topicPlanEnabled()) return null
  try {
    return sanitizeTopicPlan(await cacheGet<unknown>(TOPIC_PLAN_KEY))
  } catch {
    return null
  }
}

export async function saveTopicPlan(plan: TopicPlan): Promise<boolean> {
  try {
    return Boolean(await cacheSet(TOPIC_PLAN_KEY, plan, TOPIC_PLAN_TTL_SECONDS))
  } catch {
    return false
  }
}
