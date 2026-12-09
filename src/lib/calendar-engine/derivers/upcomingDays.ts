/**
 * 지난 날짜를 권하지 않게 — 'MM-DD' 날짜 목록에서 기준일(일-of-month, 보통 오늘) 이후만.
 *
 * 월 화면의 "이렇게 해보세요"(do/avoid 한 줄)와 이달 총평이 그 달의 *첫* 조심일·최고일을
 * 그대로 짚어, 9일에 "12/5 무렵엔 큰 결정을 미루세요"처럼 이미 지난 날을 권했다
 * (캘린더 감사 ui-run-05 · ai-text-04). 두 화면이 같은 규칙을 쓰도록 한 곳에 둔다.
 *
 * 순수 함수 — 시계를 읽지 않는다. 기준일은 호출부가 넘긴다(캘린더는 출생 tz 의 오늘).
 */

function dayOf(mmdd: string): number {
  return Number(mmdd.slice(-2))
}

/** 기준일(포함) 이후 첫 날짜 — 없으면 undefined. 입력 순서와 무관하게 가장 이른 날. */
export function firstUpcoming(
  dates: ReadonlyArray<string> | undefined,
  fromDay: number
): string | undefined {
  let best: string | undefined
  for (const d of dates ?? []) {
    const n = dayOf(d)
    if (!Number.isFinite(n) || n < fromDay) continue
    if (best === undefined || n < dayOf(best)) best = d
  }
  return best
}

export interface MonthActionDatesInput {
  bestDay?: string
  goodDays?: ReadonlyArray<string>
  cautionDays?: ReadonlyArray<string>
  avoidDays?: ReadonlyArray<string>
  /** 기준 일-of-month(보통 오늘). 이 날 이후만 권한다. */
  fromDay: number
}

export interface MonthActionDates {
  /** 추진할 날 — 남은 최고일, 없으면 남은 첫 좋은 날. */
  doDate?: string
  /** 최고일 자체가 아직 남아 있으면 그 날(총평의 '가장 좋은 날' 문장용). */
  bestDay?: string
  /** 미룰 날 — 남은 조심·피할 날 중 가장 이른 날. */
  avoidDate?: string
}

export function pickMonthActionDates(i: MonthActionDatesInput): MonthActionDates {
  const bestDay =
    i.bestDay && Number.isFinite(dayOf(i.bestDay)) && dayOf(i.bestDay) >= i.fromDay
      ? i.bestDay
      : undefined
  const doDate = bestDay ?? firstUpcoming(i.goodDays, i.fromDay)
  const avoidDate = firstUpcoming([...(i.cautionDays ?? []), ...(i.avoidDays ?? [])], i.fromDay)
  return { doDate, bestDay, avoidDate }
}
