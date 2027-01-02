// 관리자 폰 알림의 문장과 눌렀을 때 열리는 화면. 폰으로 가는 글자는 이것이 전부다 — 회원 번호·이름·
// 이메일·금액·오류 원문은 없다. 감사로그 화면도 같은 문장을 보여 준다(브라우저에서 읽는 순수 파일).

import { MONEY_KINDS, type MoneyKind } from '@/lib/money/kinds'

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
 * 한 알림의 문장과 화면. 결제 점검·복구 화면은 결제 번호를 받아 칸을 채운다 — 어느 결제인지 따로
 * 찾지 않아도 되게. 모르는 종류(예전 기록)면 null.
 */
export function alertOf(
  kind: string | null,
  firstCase?: unknown
): { body: string; url: string } | null {
  if (!kind || !Object.hasOwn(ADMIN_ALERTS, kind)) return null
  const { body, url } = ADMIN_ALERTS[kind as AdminAlertKind]
  const payment = kind === 'paid_no_credit' && typeof firstCase === 'string' ? firstCase : ''
  return { body, url: payment ? `${url}?q=${encodeURIComponent(payment)}` : url }
}
