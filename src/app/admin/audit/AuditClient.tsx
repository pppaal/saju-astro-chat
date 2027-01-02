'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useLatestRequest, isAbortError } from '../useLatestRequest'
import { formatStripeAmount } from '../stripeAmount'
import { ALERT_AUDIT, alertOf } from '@/lib/admin/alertTexts'
import { formatKstDateTime } from '@/lib/admin/formatKst'
import { CARD_NAME } from '@/lib/sales/cards'
import { SALES_AUDIT } from '@/lib/sales/types'

interface AuditLog {
  id: string
  createdAt: string
  adminEmail: string
  action: string
  targetType: string | null
  targetId: string | null
  metadata: unknown
  success: boolean
  errorMessage: string | null
  /** 결제 대상 행(환불·복구)의 유저·팩 — 서버가 결제 id 로 붙인다. */
  target?: { userId: string; userEmail: string | null; packCredits: number } | null
}

interface AuditData {
  rangeDays: number
  totalLogs: number
  actionBreakdown: { action: string; count: number }[]
  recentLogs: AuditLog[]
}

function fmt(n: number): string {
  return n.toLocaleString('ko-KR')
}

// 액션 코드 → 한국어. 모르는 코드는 원문.
const ACTION_LABEL: Record<string, string> = {
  grant_credits: '크레딧 지급',
  refund_credit_pack: '팩 환불',
  reconcile_purchase: '결제 복구',
  [ALERT_AUDIT.action]: '폰 알림',
  [SALES_AUDIT.change]: '매출 AI가 카드 바꿈',
  [SALES_AUDIT.undo]: '매출 AI 카드 되돌림',
  [SALES_AUDIT.stop]: '매출 AI 멈춤',
  [SALES_AUDIT.start]: '매출 AI 다시 켬',
}

const REJECTION_LABEL: Record<string, string> = {
  daily_cap_exceeded: '하루 지급 한도 초과',
}

// metadata 에서 사람이 볼 핵심만 짧게.
// 환불 금액은 Stripe 최소 단위이고 통화가 기록되지 않아(USD 999 = $9.99) 원화로
// 단정하지 않는다 — 예전엔 '환불 940원'으로 보였다.
function summarizeMeta(meta: unknown, target?: AuditLog['target']): string {
  const parts: string[] = []
  const m = meta && typeof meta === 'object' ? (meta as Record<string, unknown>) : {}
  const currency = typeof m.currency === 'string' ? m.currency : undefined
  if (typeof m.pack === 'string') parts.push(`${m.pack} 팩`)
  else if (target?.packCredits) parts.push(`${target.packCredits}크레딧 팩`)
  if (typeof m.credits === 'number') parts.push(`+${m.credits}`)
  if (typeof m.amount === 'number') parts.push(`${m.amount > 0 ? '+' : ''}${m.amount}`)
  if (typeof m.refundAmount === 'number') {
    const paid =
      typeof m.originalAmount === 'number'
        ? ` / 결제 ${formatStripeAmount(m.originalAmount, currency)}`
        : ''
    parts.push(`환불 ${formatStripeAmount(m.refundAmount, currency)}${paid}`)
  }
  if (typeof m.creditsRevoked === 'number') parts.push(`회수 ${m.creditsRevoked}크레딧`)
  if (typeof m.source === 'string') parts.push(String(m.source))
  if (typeof m.targetEmail === 'string') parts.push(String(m.targetEmail))
  else if (target?.userEmail) parts.push(target.userEmail)
  if (typeof m.note === 'string' && m.note) parts.push(`"${m.note}"`)
  const card = (id: unknown) => (CARD_NAME as Record<string, string | undefined>)[String(id)]
  if (card(m.from) && card(m.to)) parts.push(`${card(m.from)} → ${card(m.to)}`)
  if (typeof m.rejectionReason === 'string')
    parts.push(`거부: ${REJECTION_LABEL[m.rejectionReason] ?? m.rejectionReason}`)
  return parts.join(' · ')
}

// 이 행이 가리키는 유저 id (지급: targetId, 복구: metadata.userId, 환불: 결제의 유저).
function targetUserId(l: AuditLog): string | null {
  if (l.targetType === 'user' && l.targetId) return l.targetId
  const m =
    l.metadata && typeof l.metadata === 'object' ? (l.metadata as Record<string, unknown>) : {}
  if (typeof m.userId === 'string' && m.userId) return m.userId
  return l.target?.userId ?? null
}

// 폰 알림 행은 폰에 간 문장 그대로 보여 준다 — 알림을 켠 기기가 없으면 여기가 유일한 자리다.
function alertOfRow(l: AuditLog) {
  if (l.action !== ALERT_AUDIT.action) return null
  const cases = (l.metadata as { cases?: unknown } | null)?.cases
  return alertOf(l.targetId, Array.isArray(cases) ? cases[0] : undefined)
}

export default function AuditClient() {
  const [data, setData] = useState<AuditData | null>(null)
  const [days, setDays] = useState(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 기간을 빠르게 바꿀 때 늦게 온 이전 응답이 새 기간 화면을 덮지 않도록.
  const beginRequest = useLatestRequest()
  const load = useCallback(async () => {
    const req = beginRequest()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/audit-log?days=${days}`, {
        cache: 'no-store',
        signal: req.signal,
      })
      const json = await res.json()
      if (!req.isLatest()) return
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as AuditData)
    } catch (err) {
      if (!req.isLatest() || isAbortError(err)) return
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      if (req.isLatest()) setLoading(false)
    }
  }, [days, beginRequest])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">감사로그</h1>
          <p className="mt-1 text-sm text-stone-500">
            어드민 액션과 폰 알림 기록 (크레딧 지급·환불 등) · 최근 {days}일
            {data ? ` · 총 ${fmt(data.totalLogs)}건` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-full border border-stone-200 bg-white p-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                  days === d ? 'bg-stone-900 text-white' : 'text-stone-500 hover:bg-stone-100'
                }`}
              >
                {d}일
              </button>
            ))}
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            {loading ? '새로고침 중…' : '새로고침'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : data ? (
        <>
          {data.actionBreakdown.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
                액션별 건수
              </h2>
              <div className="flex flex-wrap gap-2">
                {data.actionBreakdown.map((a) => (
                  <span
                    key={a.action}
                    className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-600"
                  >
                    {ACTION_LABEL[a.action] ?? a.action}{' '}
                    <span className="font-mono tabular-nums text-stone-900">{fmt(a.count)}</span>
                  </span>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              최근 기록
              {data.totalLogs > data.recentLogs.length
                ? ` (총 ${fmt(data.totalLogs)}건 중 최근 ${fmt(data.recentLogs.length)}건 표시)`
                : ''}
            </h2>
            {data.recentLogs.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-400">
                기록 없음
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                      <th className="px-4 py-2 font-medium">일시</th>
                      <th className="px-4 py-2 font-medium">관리자</th>
                      <th className="px-4 py-2 font-medium">액션</th>
                      <th className="px-4 py-2 font-medium">상세</th>
                      <th className="px-4 py-2 text-center font-medium">결과</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentLogs.map((l) => {
                      const uid = targetUserId(l)
                      const alert = alertOfRow(l)
                      return (
                        <tr
                          key={l.id}
                          className="border-b border-stone-100 last:border-0 align-top"
                        >
                          <td className="px-4 py-2 text-[13px] text-stone-500">
                            {formatKstDateTime(l.createdAt)}
                          </td>
                          <td className="px-4 py-2 font-mono text-[13px] text-stone-700">
                            {l.adminEmail}
                          </td>
                          <td className="px-4 py-2 text-stone-700">
                            <span className="whitespace-nowrap">
                              {ACTION_LABEL[l.action] ?? l.action}
                            </span>
                            {ACTION_LABEL[l.action] && (
                              <span className="block font-mono text-[11px] text-stone-400">
                                {l.action}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-[13px] text-stone-500">
                            {alert ? (
                              <>
                                {alert.body}{' '}
                                <Link
                                  href={alert.url}
                                  className="text-stone-500 underline hover:text-stone-800"
                                >
                                  화면 열기
                                </Link>
                              </>
                            ) : (
                              summarizeMeta(l.metadata, l.target)
                            )}
                            {(l.targetType === 'bonus_credit_purchase' || uid) && (
                              <span className="mt-0.5 block break-all text-[12px] text-stone-400">
                                {l.targetType === 'bonus_credit_purchase' && l.targetId && (
                                  <span className="font-mono">{l.targetId}</span>
                                )}
                                {uid && (
                                  <>
                                    {l.targetType === 'bonus_credit_purchase' && l.targetId
                                      ? ' · '
                                      : ''}
                                    <Link
                                      href={`/admin/users?q=${encodeURIComponent(uid)}`}
                                      className="text-stone-500 underline hover:text-stone-800"
                                    >
                                      유저 보기
                                    </Link>
                                  </>
                                )}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2 text-center">
                            {l.success ? (
                              <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-[12px] font-medium text-emerald-700">
                                성공
                              </span>
                            ) : (
                              <>
                                <span className="whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 text-[12px] font-medium text-rose-700">
                                  실패
                                </span>
                                {l.errorMessage && (
                                  <span className="mt-1 block break-all text-left text-[12px] text-rose-700">
                                    {l.errorMessage}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
