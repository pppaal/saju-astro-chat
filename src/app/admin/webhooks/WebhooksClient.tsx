'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useLatestRequest, isAbortError } from '../useLatestRequest'
import { formatStripeAmount } from '../stripeAmount'

type FailureStatus = 'failed' | 'processing' | 'stuck'

interface WebhookData {
  rangeDays: number
  total: number
  failed: number
  successRate: number
  handledTotal?: number
  handledFailed?: number
  handledSuccessRate?: number
  ignored?: number
  disputes?: number
  retriedOk?: number
  attention?: {
    paidNoCredit: number
    paidNoCreditUnverified?: number
    paidNoCreditResolved?: number
    pendingRevocations: {
      paymentIntentId: string
      refundAmountMinor: number | null
      currency: string | null
      createdAt: string
    }[]
  }
  byType: { type: string; total: number; failed: number; handled?: boolean; dispute?: boolean }[]
  recentFailures: {
    id: string
    eventId: string
    type: string
    processedAt: string
    errorMsg: string | null
    status?: FailureStatus
    reason?: string | null
    needsReconcile?: boolean
    resolved?: boolean
  }[]
}

const FAILURE_STATUS: Record<FailureStatus, { text: string; cls: string }> = {
  failed: { text: '실패', cls: 'bg-rose-100 text-rose-700' },
  processing: { text: '처리 중', cls: 'bg-stone-100 text-stone-600' },
  stuck: { text: '중단됨', cls: 'bg-amber-100 text-amber-800' },
}

// 환불 금액은 Stripe 최소 단위. 통화가 기록돼 있으면 그 통화로, 없으면 단위만 밝힌다.
function minorAmount(amount: number | null, currency: string | null): string {
  return amount === null ? '금액 미기록' : formatStripeAmount(amount, currency ?? undefined)
}

function num(n: number): string {
  return n.toLocaleString('ko-KR')
}

export default function WebhooksClient() {
  const [data, setData] = useState<WebhookData | null>(null)
  const [days, setDays] = useState(7)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 기간을 빠르게 바꿀 때 늦게 온 이전 응답이 새 기간 화면을 덮지 않도록.
  const beginRequest = useLatestRequest()
  const load = useCallback(async () => {
    const req = beginRequest()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/webhook-events?days=${days}`, {
        cache: 'no-store',
        signal: req.signal,
      })
      const json = await res.json()
      if (!req.isLatest()) return
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as WebhookData)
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

  const rateShown = data ? (data.handledSuccessRate ?? data.successRate) : 100
  const healthy = rateShown >= 99
  const attention = data?.attention
  const hasAttention =
    !!data &&
    ((attention?.paidNoCredit ?? 0) > 0 ||
      (attention?.pendingRevocations.length ?? 0) > 0 ||
      (data.disputes ?? 0) > 0)

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">
            결제 · 웹훅 모니터
          </h1>
          <p className="mt-1 text-sm text-stone-500">
            Stripe 웹훅 처리 결과 · 최근 {days}일 ·{' '}
            <a
              href="https://dashboard.stripe.com/webhooks"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
            >
              ↗ Stripe 웹훅
            </a>{' '}
            ·{' '}
            <a
              href="https://dashboard.stripe.com/disputes"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
            >
              ↗ Stripe 분쟁(손님이 카드사에 취소를 요청한 결제)
            </a>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-full border border-stone-200 bg-white p-1">
            {[1, 7, 30].map((d) => (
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
          {hasAttention && (
            <section className="mb-6 space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <h2 className="font-semibold">확인 필요</h2>
              {(attention?.paidNoCredit ?? 0) > 0 && (
                <p>
                  결제 완료 웹훅 실패 · 확인 필요 후보 {num(attention!.paidNoCredit)}건 — 1시간 넘게
                  실패로 남아 고객이 결제했는데 크레딧이 안 들어갔을 수 있습니다. 아래 목록의
                  &lsquo;Stripe에서 보기&rsquo;로 결제 ID(pi_…)를 확인한 뒤{' '}
                  <Link href="/admin/reconcile" className="font-medium underline">
                    결제 복구
                  </Link>
                  에서 점검하세요.
                  {(attention?.paidNoCreditUnverified ?? 0) > 0 &&
                    ` 이 중 ${num(attention!.paidNoCreditUnverified!)}건은 결제 ID가 기록되기 전의 실패라 이미 복구됐는지 자동으로 확인하지 못합니다(이미 복구된 건이 섞여 있을 수 있음).`}
                  {(attention?.paidNoCreditResolved ?? 0) > 0 &&
                    ` 그 뒤 크레딧이 들어간 ${num(attention!.paidNoCreditResolved!)}건은 뺐습니다.`}
                </p>
              )}
              {(data.disputes ?? 0) > 0 && (
                <p>
                  분쟁(차지백) 이벤트 {num(data.disputes!)}건 — 웹훅 코드는 분쟁을 처리하지 않고
                  매출에서도 빠지지 않습니다.{' '}
                  <a
                    href="https://dashboard.stripe.com/disputes"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline"
                  >
                    Stripe 분쟁
                  </a>
                  에서 직접 대응하세요.
                </p>
              )}
              {(attention?.pendingRevocations.length ?? 0) > 0 && (
                <div>
                  <p>
                    구매 기록 없이 먼저 도착한 환불 {num(attention!.pendingRevocations.length)}건 —
                    결제 웹훅이 실패해 크레딧이 지급되지 않은 결제일 수 있습니다(환불은 이미 됨).
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[12px]">
                    {attention!.pendingRevocations.map((r) => (
                      <li key={r.paymentIntentId} className="break-all">
                        <Link
                          href={`/admin/reconcile?q=${encodeURIComponent(r.paymentIntentId)}`}
                          className="font-mono underline"
                        >
                          {r.paymentIntentId}
                        </Link>{' '}
                        · 환불 {minorAmount(r.refundAmountMinor, r.currency)} ·{' '}
                        {new Date(r.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="text-[13px] text-stone-500">받은 이벤트</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {num(data.total)}
              </div>
              {typeof data.ignored === 'number' && data.ignored > 0 && (
                <div className="mt-1 text-[12px] text-stone-400">
                  처리 안 하는 타입 {num(data.ignored)}건 포함
                </div>
              )}
            </div>
            <div
              className={`rounded-2xl border p-5 shadow-sm ${
                data.failed > 0 ? 'border-rose-200 bg-rose-50' : 'border-stone-200 bg-white'
              }`}
            >
              <div className="text-[13px] text-stone-500">실패</div>
              <div
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  data.failed > 0 ? 'text-rose-700' : ''
                }`}
              >
                {num(data.failed)}
              </div>
            </div>
            <div
              className={`rounded-2xl border p-5 shadow-sm ${
                healthy ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="text-[13px] text-stone-500">성공률</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{rateShown}%</div>
              {typeof data.handledSuccessRate === 'number' && (
                <div className="mt-1 text-[12px] text-stone-400">
                  처리 대상 {num(data.handledTotal ?? 0)}건 기준
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <div className="text-[13px] text-stone-500">재시도 후 성공</div>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {num(data.retriedOk ?? 0)}
              </div>
              <div className="mt-1 text-[12px] text-stone-400">한 번 실패했다가 복구됨</div>
            </div>
          </div>

          {data.byType.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
                이벤트 타입별
              </h2>
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                      <th className="px-4 py-2 font-medium">타입</th>
                      <th className="px-4 py-2 text-right font-medium">처리</th>
                      <th className="px-4 py-2 text-right font-medium">실패</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byType.map((t) => (
                      <tr
                        key={t.type}
                        className={`border-b border-stone-100 last:border-0 ${
                          t.dispute ? 'bg-rose-50' : ''
                        }`}
                      >
                        <td className="px-4 py-2 font-mono text-[13px] text-stone-700">
                          {t.type}
                          {t.dispute ? (
                            <span className="ml-2 whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 font-sans text-[11px] font-medium text-rose-700">
                              분쟁 · 직접 대응
                            </span>
                          ) : t.handled === false ? (
                            <span className="ml-2 whitespace-nowrap rounded-full bg-stone-100 px-2 py-0.5 font-sans text-[11px] text-stone-500">
                              처리 안 함(무시)
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-600">
                          {num(t.total)}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-mono tabular-nums ${
                            t.failed > 0 ? 'font-semibold text-rose-600' : 'text-stone-400'
                          }`}
                        >
                          {num(t.failed)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              최근 실패 ({num(data.failed)}
              {data.failed > data.recentFailures.length
                ? `, 최근 ${num(data.recentFailures.length)}건 표시`
                : ''}
              )
            </h2>
            {data.recentFailures.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center text-sm text-emerald-700">
                실패한 웹훅 이벤트가 없습니다 ✓
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                      <th className="px-4 py-2 font-medium">일시</th>
                      <th className="px-4 py-2 font-medium">상태</th>
                      <th className="px-4 py-2 font-medium">타입</th>
                      <th className="px-4 py-2 font-medium">오류</th>
                      <th className="px-4 py-2 font-medium">이벤트 ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentFailures.map((e) => (
                      <tr key={e.id} className="border-b border-stone-100 align-top last:border-0">
                        <td className="px-4 py-2 text-[13px] text-stone-500">
                          {new Date(e.processedAt).toLocaleString('ko-KR', {
                            timeZone: 'Asia/Seoul',
                          })}
                        </td>
                        <td className="px-4 py-2">
                          {(() => {
                            const st = FAILURE_STATUS[e.status ?? 'failed']
                            return (
                              <span
                                className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}
                              >
                                {st.text}
                              </span>
                            )
                          })()}
                        </td>
                        <td className="px-4 py-2 font-mono text-[13px] text-stone-700">{e.type}</td>
                        <td className="min-w-[200px] break-all px-4 py-2 text-[13px]">
                          {e.reason && <div className="text-stone-700">{e.reason}</div>}
                          <div
                            className={e.reason ? 'text-[11px] text-stone-400' : 'text-rose-600'}
                          >
                            {e.errorMsg ||
                              (e.status === 'stuck'
                                ? '오류 기록 없이 멈춤 — 처리 도중 함수가 종료됐을 수 있음'
                                : e.status === 'processing'
                                  ? '처리 중'
                                  : '—')}
                          </div>
                          {e.resolved && (
                            <div className="mt-1 text-[12px] text-emerald-700">
                              그 뒤 크레딧 지급 확인됨 (재시도 또는 결제 복구)
                            </div>
                          )}
                          {e.needsReconcile && (
                            <Link
                              href="/admin/reconcile"
                              className="mt-1 inline-block text-[12px] font-medium text-amber-800 underline"
                            >
                              결제 복구에서 점검 →
                            </Link>
                          )}
                        </td>
                        <td className="break-all px-4 py-2 font-mono text-[11px] text-stone-400">
                          <a
                            href={`https://dashboard.stripe.com/events/${encodeURIComponent(e.eventId)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="underline"
                            title="Stripe에서 보기 — 결제 ID(pi_…)를 확인할 수 있음"
                          >
                            {e.eventId}
                          </a>
                        </td>
                      </tr>
                    ))}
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
