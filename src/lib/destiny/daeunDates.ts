/**
 * 대운이 바뀌는 날의 표시 — 운명 상담사의 '현재 대운' 줄·평생 지도(lifeMap)·궁합 상담사의 대운 줄이 같은
 * 날짜를 말하게 하는 단일 출처(순수).
 *
 * 지금 어느 대운인지는 정수 나이(daeunAge SSOT, 캘린더 대운 셀과 같은 창)가 정한다. 여기 날짜는 '언제쯤
 * 바뀌나'를 적는 데만 쓴다: 엔진의 첫 대운 정밀 순간(startAtMs — 3일 = 1년 환산을 내림 없이) + 10년 × k.
 */
import { DAEUN_SPAN_YEARS, DAEUN_TROPICAL_YEAR_DAYS } from '@/lib/saju/daeunAge'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { ymdInTz } from '@/lib/destiny/fullDate'

/**
 * 시작 나이 age 인 대운이 정밀하게 열리는 날(출생 tz 민용 날짜). 정밀 순간이 없는 결과(예전 캐시)거나
 * 목록에 없는 나이면 null — 호출자는 정수 나이 날짜를 쓴다.
 */
export function preciseDaeunDate(
  facts: Pick<SajuFacts, '_raw'>,
  age: number | null | undefined,
  birthTimeZone: string
): string | null {
  const raw = facts._raw?.daeWoon
  const startAtMs = raw?.startAtMs
  if (typeof startAtMs !== 'number' || !Number.isFinite(startAtMs)) return null
  if (typeof age !== 'number' || typeof raw?.startAge !== 'number') return null
  const k = (age - raw.startAge) / DAEUN_SPAN_YEARS
  if (!Number.isInteger(k) || k < 0) return null
  return ymdInTz(
    new Date(startAtMs + k * DAEUN_SPAN_YEARS * DAEUN_TROPICAL_YEAR_DAYS * 86_400_000),
    birthTimeZone
  )
}

/**
 * 지금 대운의 시작 — ' from around 2023-09-13'. 정수 나이로는 이미 바뀌었는데 정밀 순간이 아직이면
 * 정수 나이 날짜를 두고 정밀 날짜를 덧붙인다(판정과 어긋나지 않게).
 */
export function currentDaeunFrom(
  windowStart: string,
  exact: string | null,
  today: string,
  locale: 'ko' | 'en'
): string {
  const ko = locale === 'ko'
  if (exact && exact <= today) return ko ? ` ${exact}쯤부터` : ` from around ${exact}`
  const from = ko ? ` ${windowStart}부터` : ` from ${windowStart}`
  if (!exact) return from
  return ko
    ? `${from} (정밀 전환은 ${exact}쯤 — 그때까지 앞 대운 기운이 남음)`
    : `${from} (exact turn around ${exact}; the previous cycle lingers until then)`
}
