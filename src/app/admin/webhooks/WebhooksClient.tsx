'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { STACK } from '../phoneTable'
import { formatStripeAmount } from '../stripeAmount'
import { eventKindName } from './eventKinds'

type FailureStatus = 'failed' | 'processing' | 'stuck'

interface WebhookData {
  rangeDays: number
  total: number
  failed: number
  /** 이 기간에 온 알림이 하나도 없으면 null — 성공률이 아직 없다. */
  successRate: number | null
  handledTotal?: number
  handledFailed?: number
  handledSuccessRate?: number | null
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

/** 왜 안 됐는지 한 문장(서버의 explainWebhookError). 영문 원문은 접힌 칸에 따로 둔다. */
function failureReason(e: WebhookData['recentFailures'][number]): string {
  if (e.reason) return e.reason
  if (e.status === 'processing') return '지금 처리하는 중이에요.'
  if (e.status === 'stuck') return '처리하다가 멈췄어요. 까닭은 남아 있지 않아요.'
  return '까닭을 알아내지 못했어요. 알림 번호를 눌러 Stripe에서 확인해 주세요.'
}

// 환불 금액은 Stripe 최소 단위. 통화가 기록돼 있으면 그 통화로, 없으면 단위만 밝힌다.
function minorAmount(amount: number | null, currency: string | null): string {
  return amount === null ? '금액 미기록' : formatStripeAmount(amount, currency ?? undefined)
}

function num(n: number): string {
  return n.toLocaleString('ko-KR')
}

/**
 * 성공률. 셀 알림이 하나도 없으면 null — "100%"는 다 잘 됐다는 말이라, 아무것도 오지 않은
 * 때에 쓰면 거짓말이 된다. 사이트가 처리하는 종류가 하나도 없을 때도 같다.
 */
function rateOf(data: WebhookData): number | null {
  if (data.total === 0 || data.handledTotal === 0) return null
  return data.handledSuccessRate ?? data.successRate
}

export default function WebhooksClient() {
  const [days, setDays] = useState(7)
  const { data, stale, loading, error, reload } = useAdminLoad<WebhookData>(
    `/api/admin/webhook-events?days=${days}`,
    (d) => typeof d.total === 'number' && Array.isArray(d.byType) && Array.isArray(d.recentFailures)
  )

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
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            Stripe가 보낸 결제 알림을 잘 처리했는지 봐요. 최근 {days}일 ·{' '}
            <a
              href="https://dashboard.stripe.com/webhooks"
              target="_blank"
              rel="noreferrer"
              className="whitespace-nowrap py-2.5 font-medium text-stone-700 underline underline-offset-2 hover:text-stone-900"
            >
              ↗ Stripe에서 보기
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
            onClick={reload}
            disabled={loading}
            className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            {loading ? '새로고침 중…' : '새로고침'}
          </button>
        </div>
      </div>

      {error && (
        <FailedBox
          what="결제 알림을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}

      {data && !stale ? (
        <>
          {hasAttention && (
            <section className="mb-6 space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-base leading-relaxed text-amber-900">
              <h2 className="font-semibold">확인 필요</h2>
              {(attention?.paidNoCredit ?? 0) > 0 && (
                <p>
                  고객이 결제했는데 크레딧이 안 들어갔을 수 있는 알림이{' '}
                  {num(attention!.paidNoCredit)}건 있어요. 1시간이 넘도록 처리하지 못했어요. 아래
                  ‘최근 실패’에서 알림 번호를 누르면 Stripe에서 결제 ID(pi_…)를 볼 수 있어요. 그
                  ID를{' '}
                  <Link href="/admin/reconcile" className="py-2.5 font-medium underline">
                    결제 점검·복구
                  </Link>
                  에 넣어 확인해 주세요.
                  {(attention?.paidNoCreditUnverified ?? 0) > 0 &&
                    ` 이 가운데 ${num(attention!.paidNoCreditUnverified!)}건은 결제 ID가 남아 있지 않아서, 이미 해결됐는지 알 수 없어요.`}
                  {(attention?.paidNoCreditResolved ?? 0) > 0 &&
                    ` 그 뒤에 크레딧이 들어간 ${num(attention!.paidNoCreditResolved!)}건은 세지 않았어요.`}
                </p>
              )}
              {(data.disputes ?? 0) > 0 && (
                <p>
                  고객이 카드사에 돈을 돌려 달라고 한 일(분쟁)의 알림이 {num(data.disputes!)}건
                  있어요. 사이트가 대신 처리하지 않고, 매출 숫자에서도 빼지 않아요.{' '}
                  <a
                    href="https://dashboard.stripe.com/disputes"
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 font-medium underline"
                  >
                    Stripe 분쟁
                  </a>
                  에서 직접 답해 주세요.
                </p>
              )}
              {(attention?.pendingRevocations.length ?? 0) > 0 && (
                <div>
                  <p>
                    산 기록이 없는데 환불부터 온 결제가 {num(attention!.pendingRevocations.length)}
                    건 있어요. 결제 알림을 처리하지 못해서 크레딧이 안 들어간 결제일 수 있어요.
                    환불은 이미 됐어요.
                  </p>
                  <ul className="mt-1">
                    {attention!.pendingRevocations.map((r) => (
                      <li key={r.paymentIntentId} className="flex flex-wrap items-center gap-x-2">
                        <Link
                          href={`/admin/reconcile?q=${encodeURIComponent(r.paymentIntentId)}`}
                          className="inline-flex min-h-[44px] items-center break-all font-mono text-base underline"
                        >
                          {r.paymentIntentId}
                        </Link>
                        <span>
                          환불 {minorAmount(r.refundAmountMinor, r.currency)} ·{' '}
                          {new Date(r.createdAt).toLocaleString('ko-KR', {
                            timeZone: 'Asia/Seoul',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {data.total === 0 ? (
            <EmptyBox>
              <p className="font-semibold text-stone-800">아직 결제 알림이 없어요.</p>
              <p className="mt-2">
                최근 {days}일 동안 Stripe가 보낸 알림이 없어요. 누가 결제하면 여기에 보여요.
              </p>
              <p className="mt-2">
                결제한 사람이 있는데도 비어 있으면{' '}
                <Link href="/admin/reconcile" className="py-2.5 font-medium underline">
                  결제 점검·복구
                </Link>
                에서 확인해 주세요.
              </p>
            </EmptyBox>
          ) : (
            <NoticeNumbers data={data} />
          )}
        </>
      ) : error ? null : (
        <LoadingBox />
      )}
    </div>
  )
}

function NoticeNumbers({ data }: { data: WebhookData }) {
  const rate = rateOf(data)
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="text-base text-stone-500">받은 알림</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">
            {num(data.total)}
          </div>
          {typeof data.ignored === 'number' && data.ignored > 0 && (
            <div className="mt-1 text-base leading-snug text-stone-500">
              쓰지 않는 알림 {num(data.ignored)}건 포함
            </div>
          )}
        </div>
        <div
          className={`rounded-2xl border p-5 shadow-sm ${
            data.failed > 0 ? 'border-rose-200 bg-rose-50' : 'border-stone-200 bg-white'
          }`}
        >
          <div className="text-base text-stone-500">실패</div>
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
            rate === null
              ? 'border-stone-200 bg-white'
              : rate >= 99
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
          }`}
        >
          <div className="text-base text-stone-500">성공률</div>
          {rate === null ? (
            <p className="mt-2 text-base text-stone-600">
              아직 없어요. 결제나 환불 알림이 와야 셀 수 있어요.
            </p>
          ) : (
            <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">{rate}%</div>
          )}
          {rate !== null && typeof data.handledSuccessRate === 'number' && (
            <div className="mt-1 text-base leading-snug text-stone-500">
              처리 대상 {num(data.handledTotal ?? 0)}건 기준
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="text-base text-stone-500">재시도 후 성공</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums">
            {num(data.retriedOk ?? 0)}
          </div>
          <div className="mt-1 text-base leading-snug text-stone-500">한 번 실패했다가 복구됨</div>
        </div>
      </div>

      {data.byType.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
            알림 종류별
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-base">
              <thead>
                <tr className="border-b border-stone-200 text-left text-stone-500">
                  <th className="px-4 py-2 font-medium">종류</th>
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
                    <td className="px-4 py-2 text-base text-stone-700" title={t.type}>
                      <span className="mr-2">{eventKindName(t.type)}</span>{' '}
                      {t.dispute ? (
                        <span className="whitespace-nowrap rounded-full bg-rose-100 px-2 py-0.5 font-sans font-medium text-rose-700">
                          분쟁 · 직접 대응
                        </span>
                      ) : t.handled === false ? (
                        <span className="whitespace-nowrap rounded-full bg-stone-100 px-2 py-0.5 font-sans text-stone-600">
                          쓰지 않는 알림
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
        <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
          최근 실패 ({num(data.failed)}
          {data.failed > data.recentFailures.length
            ? `, 최근 ${num(data.recentFailures.length)}건 표시`
            : ''}
          )
        </h2>
        {data.recentFailures.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center text-base text-emerald-800">
            실패한 결제 알림이 없어요.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className={STACK.table}>
              <thead className={STACK.head}>
                <tr className="border-b border-stone-200 text-left text-stone-500">
                  <th className="px-4 py-2 font-medium">일시</th>
                  <th className="px-4 py-2 font-medium">상태</th>
                  <th className="px-4 py-2 font-medium">종류</th>
                  <th className="px-4 py-2 font-medium">오류</th>
                  <th className="px-4 py-2 font-medium">알림 번호</th>
                </tr>
              </thead>
              <tbody className={STACK.body}>
                {data.recentFailures.map((e) => (
                  <tr key={e.id} className={`${STACK.row} sm:align-top`}>
                    <td className="order-3 w-full text-stone-500 sm:w-auto sm:px-4 sm:py-2">
                      {new Date(e.processedAt).toLocaleString('ko-KR', {
                        timeZone: 'Asia/Seoul',
                      })}
                    </td>
                    <td className="order-2 sm:px-4 sm:py-2">
                      {(() => {
                        const st = FAILURE_STATUS[e.status ?? 'failed']
                        return (
                          <span
                            className={`whitespace-nowrap rounded-full px-2 py-0.5 font-medium ${st.cls}`}
                          >
                            {st.text}
                          </span>
                        )
                      })()}
                    </td>
                    <td
                      className="order-1 min-w-0 flex-1 basis-1/2 text-base font-medium text-stone-700 sm:min-w-[96px] sm:px-4 sm:py-2 sm:font-normal"
                      title={e.type}
                    >
                      {eventKindName(e.type)}
                    </td>
                    <td className="order-4 w-full text-base text-stone-700 sm:w-auto sm:min-w-[240px] sm:px-4 sm:py-2">
                      <p>{failureReason(e)}</p>
                      {e.errorMsg && (
                        <details className="mt-1 text-[13px] text-stone-500">
                          <summary className="flex min-h-[44px] cursor-pointer items-center text-base underline underline-offset-2">
                            고칠 때 필요한 원래 글
                          </summary>
                          <p className="break-all font-mono text-[12px]">{e.errorMsg}</p>
                        </details>
                      )}
                      {e.resolved && (
                        <div className="mt-1 text-emerald-700">
                          그 뒤 크레딧 지급 확인됨 (재시도 또는 결제 복구)
                        </div>
                      )}
                      {e.needsReconcile && (
                        <Link
                          href="/admin/reconcile"
                          className="inline-flex min-h-[44px] items-center text-base font-medium text-amber-800 underline underline-offset-2"
                        >
                          결제 복구에서 점검 →
                        </Link>
                      )}
                    </td>
                    <td className="order-5 break-all font-mono text-[11px] text-stone-400 sm:px-4 sm:py-2">
                      <a
                        href={`https://dashboard.stripe.com/events/${encodeURIComponent(e.eventId)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center underline sm:min-h-0"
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
  )
}
