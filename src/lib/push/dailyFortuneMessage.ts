/**
 * "매일 아침 오늘의 운세 한 줄" 메시지 생성 — 순수/결정론.
 *
 * cron(/api/cron/daily-fortune)에서 구독자 수만큼 호출되므로 싼 결정론 경로만 쓴다:
 * 본명 일주(日柱) + 오늘 일진(日辰) → 십신(十神) 관계 + 일지 충/합 판정. Swiss
 * Ephemeris·LLM·DB 호출 없음 — 같은 입력이면 항상 같은 한 줄 (단위 테스트로 고정).
 *
 * 본명 일주는 *차트와 같은 함수*(calculateSajuData 의 일주)로 정한다 — 출생시각을 알면
 * 출생 instant·경도·출생 타임존으로, 모르면(또는 시각이 없으면) 생년월일만으로(정오 앵커 =
 * 민용일). 예전엔 생년월일 문자열만 보고 민용일 일주를 따로 셌다 — 일주의 날 경계가 차트와
 * 갈리면(자시·서머타임 출생) 푸시가 차트와 다른 일간으로 십신·충합을 말했다(CRITIQUE H2).
 *
 * 프로필(생년월일)이 없으면 오늘 일진의 오행으로 일반 문구를 만든다.
 */

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { STEM_NAMES, BRANCH_NAMES } from '@/lib/saju/constants'
import { calculateSajuData } from '@/lib/saju/saju'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { SIPSIN_RELATIONS, CHUNG, YUKHAP } from '@/lib/calendar/constants'

export type PushLocale = 'ko' | 'en'

export interface DailyFortuneMessage {
  title: string
  body: string
}

const TITLES: Record<PushLocale, string> = {
  ko: '오늘의 운세',
  en: "Today's Fortune",
}

// 십신 → (분위기, 기본 조언, 이모지 1개). 이모지는 메시지당 1개만 허용.
const SIPSIN_LINES: Record<
  string,
  {
    emoji: string
    ko: { mood: string; advice: string }
    en: { mood: string; advice: string }
  }
> = {
  비견: {
    emoji: '🤝',
    ko: { mood: '내 페이스를 지키기 좋은', advice: '비교 대신 내 속도에 집중해 보세요' },
    en: { mood: 'steady and self-assured', advice: 'keep your own pace instead of comparing' },
  },
  겁재: {
    emoji: '⚖️',
    ko: { mood: '경쟁심이 살아나는', advice: '욕심보다 협력이 더 큰 몫을 가져옵니다' },
    en: { mood: 'charged with rivalry', advice: 'cooperation wins more than competition today' },
  },
  식신: {
    emoji: '🌱',
    ko: { mood: '여유와 창의가 피어나는', advice: '좋아하는 일에 시간을 조금 떼어 두세요' },
    en: { mood: 'easygoing and creative', advice: 'set aside time for what you enjoy' },
  },
  상관: {
    emoji: '💬',
    ko: { mood: '표현욕이 솟는', advice: '말이 앞서기 쉬우니 한 박자 쉬고 전하세요' },
    en: { mood: 'expressive and bold', advice: 'pause a beat before you speak your mind' },
  },
  편재: {
    emoji: '🎲',
    ko: { mood: '기회가 스치는', advice: '작은 시도는 좋지만 큰 지출은 미루세요' },
    en: { mood: 'full of passing chances', advice: 'try small bets, postpone big spending' },
  },
  정재: {
    emoji: '🪙',
    ko: { mood: '꾸준함이 빛나는', advice: '계획한 일을 차근차근 마무리해 보세요' },
    en: { mood: 'steady and rewarding', advice: 'finish what you planned, step by step' },
  },
  편관: {
    emoji: '🛡️',
    ko: { mood: '긴장감이 도는', advice: '무리한 약속은 피하고 체력을 아끼세요' },
    en: { mood: 'tense but bracing', advice: 'avoid overcommitting and save your energy' },
  },
  정관: {
    emoji: '🎯',
    ko: { mood: '신뢰가 쌓이는', advice: '원칙대로 처리하면 평판이 올라갑니다' },
    en: { mood: 'good for earning trust', advice: 'play it by the book and reputation grows' },
  },
  편인: {
    emoji: '🌙',
    ko: { mood: '직감이 예민해지는', advice: '혼자 생각할 조용한 시간을 가져 보세요' },
    en: { mood: 'intuitive and inward', advice: 'give yourself quiet time to think' },
  },
  정인: {
    emoji: '📖',
    ko: { mood: '배움이 잘 붙는', advice: '미뤄둔 공부나 정리를 시작하기 좋습니다' },
    en: { mood: 'ripe for learning', advice: 'a good day to study or organize' },
  },
}

// 일지 충(冲) — 기본 조언 대신 주의 조언으로 교체.
const CLASH_ADVICE: Record<PushLocale, string> = {
  ko: '부딪힘이 생기기 쉬운 날이니 중요한 결정은 서두르지 마세요',
  en: 'friction comes easily, so give big decisions an extra beat',
}

// 일지 육합(六合) — 관계운 보너스 조언으로 교체.
const HARMONY_ADVICE: Record<PushLocale, string> = {
  ko: '인연이 부드럽게 이어지니 먼저 연락해 보세요',
  en: 'connections flow smoothly, so reach out first',
}

// 어제 충 경고를 받았던 사람에게 붙는 회고 한 줄 — 적중 경험 각인 루프.
const RECALL_LINE: Record<PushLocale, string> = {
  ko: '어제 조심하라던 변수, 잘 지나갔나요?',
  en: "Did yesterday's tricky spots pass okay?",
}

// 프로필 없음 — 오늘 일진의 오행(천간 인덱스 >> 1)별 일반 문구.
const GENERIC_LINES: Array<{ emoji: string; ko: string; en: string }> = [
  {
    emoji: '🌿',
    ko: '오늘은 새 기운이 움트는 날 — 작게라도 시작해 보세요',
    en: 'Fresh energy is sprouting today — start something, even small',
  },
  {
    emoji: '🔥',
    ko: '오늘은 활기가 도는 날 — 미뤄둔 일을 움직여 보세요',
    en: 'Momentum is on your side today — move that task you postponed',
  },
  {
    emoji: '⛰️',
    ko: '오늘은 중심을 잡기 좋은 날 — 기본부터 차분히 다지세요',
    en: 'A grounding day — settle the basics calmly',
  },
  {
    emoji: '🔔',
    ko: '오늘은 정리가 잘 되는 날 — 불필요한 것을 덜어내 보세요',
    en: 'A day for clarity — cut away what you no longer need',
  },
  {
    emoji: '🌊',
    ko: '오늘은 흐름에 맡기기 좋은 날 — 유연하게 움직여 보세요',
    en: 'Go with the flow today — stay flexible',
  },
]

const BIRTH_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseBirthDate(birthDate: string | null | undefined): {
  year: number
  month: number
  day: number
} | null {
  if (!birthDate) return null
  const m = BIRTH_DATE_RE.exec(birthDate.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (year < 1850 || year > 2200) return null
  if (month < 1 || month > 12) return null
  if (day < 1 || day > 31) return null
  return { year, month, day }
}

/** 본명 일주에 필요한 프로필 열 — prisma UserProfile select 와 같은 이름. */
export interface DailyFortuneBirth {
  birthDate?: string | null
  birthTime?: string | null
  /** 명시 "시간 모름" 플래그. NULL = 레거시 행('00:00'=미상 휴리스틱, birthTimeAnchor). */
  birthTimeUnknown?: boolean | null
  latitude?: number | null
  longitude?: number | null
  /** 출생 타임존(IANA). 없으면 좌표 → 사주 기준 존(resolveBirthTimezone). */
  tzId?: string | null
}

/**
 * 푸시가 쓰는 본명 일주 — 차트(calculateSajuData)의 일주와 같은 값. 생년월일이 없거나
 * 형식이 틀리면 null.
 *
 * - 시각: resolveBirthTimeAnchor(tri-state) — 캘린더·키데이 푸시(profileToCalendarBirth)와
 *   같은 규칙. 미상이면 정오 앵커로 계산한다(차트의 삼주 규칙 — 민용일 일주).
 * - 경도: 프로필 경도, 없으면 calculateSajuData 가 출생 타임존 기준점을 쓴다.
 * - `now` 는 calculateSajuData 의 대운·나이 기준일 뿐 일주에는 영향이 없다(시계를 읽지 않게
 *   호출부의 날짜를 그대로 넘긴다).
 * 계산이 실패하면(범위 밖 연도 등) 민용일 일주로 떨어진다 — 푸시는 한 줄이라도 보낸다.
 */
export function pushNatalDayPillar(
  birth: DailyFortuneBirth,
  now: Date
): { stem: string; branch: string } | null {
  const parsed = parseBirthDate(birth.birthDate)
  if (!parsed) return null
  const civil = () => {
    const idx = computeDayPillarIndices(parsed.year, parsed.month, parsed.day)
    return { stem: STEM_NAMES[idx.stemIndex], branch: BRANCH_NAMES[idx.branchIndex] }
  }
  const anchor = resolveBirthTimeAnchor(birth.birthTime, birth.birthTimeUnknown)
  const timeZone = resolveBirthTimezone(
    {
      timezone: birth.tzId ?? undefined,
      latitude: typeof birth.latitude === 'number' ? birth.latitude : undefined,
      longitude: typeof birth.longitude === 'number' ? birth.longitude : undefined,
    },
    { context: 'daily-fortune' }
  )
  try {
    const saju = calculateSajuData(
      String(birth.birthDate).trim(),
      anchor.time,
      'male',
      'solar',
      timeZone,
      false,
      typeof birth.longitude === 'number' ? birth.longitude : undefined,
      now,
      { timeUnknown: anchor.timeUnknown }
    )
    const stem = saju.dayPillar?.heavenlyStem?.name
    const branch = saju.dayPillar?.earthlyBranch?.name
    if (stem && branch) return { stem, branch }
  } catch {
    // 아래 민용일 폴백
  }
  return civil()
}

/**
 * 본명(생년월일 · 출생시각 · 경도 · 출생 타임존, 없으면 일반 문구) + 날짜 → ko/en 한 줄 운세.
 * `date` 는 UTC 달력 기준으로 읽는다 (cron 이 KST 아침에 돌 때
 * `new Date()` 의 UTC 날짜가 곧 발송 당일이 되도록 호출부에서 보정).
 */
export function buildDailyFortuneMessage(
  options: DailyFortuneBirth & {
    date: Date
    locale: PushLocale
  }
): DailyFortuneMessage {
  const { date, locale } = options
  const title = TITLES[locale]

  const today = computeDayPillarIndices(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate()
  )
  const todayStem = STEM_NAMES[today.stemIndex]
  const todayBranch = BRANCH_NAMES[today.branchIndex]

  const natal = pushNatalDayPillar(options, date)
  if (!natal) {
    const generic = GENERIC_LINES[today.stemIndex >> 1]
    return { title, body: `${generic[locale]} ${generic.emoji}` }
  }

  const dayMaster = natal.stem
  const natalBranch = natal.branch

  const sipsin = SIPSIN_RELATIONS[dayMaster]?.[todayStem] ?? '비견'
  const line = SIPSIN_LINES[sipsin] ?? SIPSIN_LINES['비견']

  const isClash = CHUNG[natalBranch] === todayBranch
  const isHarmony = YUKHAP[natalBranch] === todayBranch
  const advice = isClash
    ? CLASH_ADVICE[locale]
    : isHarmony
      ? HARMONY_ADVICE[locale]
      : line[locale].advice

  // 경고 적중 리마인드 — *어제* 이 채널이 충(변수 주의)을 경고했던 사람에게만,
  // 오늘 아침 한 줄 앞에 회고를 붙인다. "맞았다"는 기억은 경고에서 나온다
  // (벤치마크: The Pattern 의 주기 종료 알림과 같은 원리). 어제 판정은 같은
  // 결정론 경로(일진 충)를 하루 전 날짜로 다시 돌려 얻는다 — 어제 발송된
  // 문구와 반드시 일치(같은 산식). 오늘도 충이면 오늘 경고가 우선이라 생략.
  const yesterday = new Date(date.getTime() - 86_400_000)
  const yBranch =
    BRANCH_NAMES[
      computeDayPillarIndices(
        yesterday.getUTCFullYear(),
        yesterday.getUTCMonth() + 1,
        yesterday.getUTCDate()
      ).branchIndex
    ]
  const wasClashYesterday = CHUNG[natalBranch] === yBranch
  const recall =
    wasClashYesterday && !isClash
      ? locale === 'ko'
        ? `${RECALL_LINE.ko} `
        : `${RECALL_LINE.en} `
      : ''

  const body =
    locale === 'ko'
      ? `${recall}오늘은 ${line.ko.mood} 날 ${line.emoji} — ${advice}`
      : `${recall}Today feels ${line.en.mood} ${line.emoji} — ${advice}`

  return { title, body }
}
