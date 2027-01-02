// 관리자 폰 알림의 문장과 눌렀을 때 열리는 화면. 폰으로 가는 글자는 이것이 전부다 — 회원 번호·이름·
// 이메일·금액·오류 원문은 없다. 감사로그 화면도 같은 문장을 보여 준다(브라우저에서 읽는 순수 파일).

import { MONEY_KINDS, isMoneyKind, sentenceOf, type MoneyKind } from '@/lib/money/kinds'

/** 낮에만 울리는 종류. 돈 알림(MoneyKind)은 찾은 즉시 울린다. */
export type DayAlertKind = 'credit_use' | 'free_credits'
export type AdminAlertKind = DayAlertKind | MoneyKind

const DAY_ALERTS: Record<DayAlertKind, { body: string; url: string }> = {
  credit_use: {
    body: '크레딧 사용이 평소보다 많아요. 눌러서 확인해 주세요.',
    url: '/admin/anomalies?days=1',
  },
  free_credits: {
    body: '무료 크레딧을 평소보다 많이 받은 회원이 있어요. 눌러서 확인해 주세요.',
    url: '/admin/anomalies?days=1',
  },
}

export const ADMIN_ALERTS: Record<AdminAlertKind, { body: string; url: string }> = {
  ...DAY_ALERTS,
  ...MONEY_KINDS,
}

export const DAY_ALERT_KINDS = Object.keys(DAY_ALERTS) as DayAlertKind[]

/** 감사로그에 이 알림을 적을 때의 이름. */
export const ALERT_AUDIT = { action: 'admin_alert', targetType: 'phone_alert' } as const

/**
 * 한 알림의 문장과 화면. 돈 알림은 무엇을 찾았는지에 따라 문장과 화면이 조금 다르다(sentenceOf).
 * 모르는 종류(예전 기록)면 null.
 */
export function alertOf(
  kind: string | null,
  cases: readonly string[] = []
): { body: string; url: string } | null {
  if (isMoneyKind(kind)) return sentenceOf(kind, cases)
  return kind && Object.hasOwn(DAY_ALERTS, kind) ? DAY_ALERTS[kind as DayAlertKind] : null
}

/** 감사로그 한 줄에 적힌 일들(결제 번호·날짜·설정 이름). 모양이 다르면 빈 목록. */
export function casesOfNote(metadata: unknown): string[] {
  const cases = (metadata as { cases?: unknown } | null)?.cases
  return Array.isArray(cases) ? cases.filter((one) => typeof one === 'string') : []
}
