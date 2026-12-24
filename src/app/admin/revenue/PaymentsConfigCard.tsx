'use client'

// 결제 설정 점검(읽기 전용) — 팩별 Stripe Price env·통화·금액이 pricing.ts 와 맞는지,
// Apple Pay / Google Pay 가 Checkout 기본 설정에서 켜져 있는지. Stripe 에 아무것도 쓰지 않는다.
// 페이지를 열 때마다 Stripe 를 7번 부르지 않도록 버튼을 눌렀을 때만 조회한다(서버 1분 캐시).

import { useCallback, useState } from 'react'
import type { PriceIssue } from '@/lib/admin/paymentsConfigCheck'
import { FailedBox, LoadingBox } from '../LoadState'
import { askAdmin, UNREADABLE_ANSWER } from '../adminErrorMessages'
import { STACK } from '../phoneTable'

interface PackRow {
  pack: string
  credits: number
  envVar: string
  envSet: boolean
  priceRef: string | null
  expected: { currency: string; unitAmount: number }
  actual: { currency: string; unitAmount: number | null; active: boolean; type: string } | null
  issues: PriceIssue[]
  ok: boolean
}
interface Report {
  checkedAt: string
  stripeConfigured: boolean
  mode: 'live' | 'test' | 'unknown'
  packs: PackRow[]
  wallets: {
    source: 'api' | 'unknown'
    configName: string | null
    applePay: 'on' | 'off' | 'not_available' | null
    googlePay: 'on' | 'off' | 'not_available' | null
  }
  problems: number
  cached?: boolean
}

const money = (amount: number | null, currency: string): string => {
  if (amount === null) return '—'
  const cur = currency.toUpperCase()
  // 소수 2자리 통화만 /100 — KRW·JPY 같은 0자리 통화는 그대로.
  const zeroDecimal = ['KRW', 'JPY', 'VND', 'CLP', 'ISK', 'TWD'].includes(cur)
  const v = zeroDecimal ? amount : amount / 100
  return `${zeroDecimal ? v.toLocaleString('en-US') : v.toFixed(2)} ${cur}`
}

const WALLET_LABEL: Record<'on' | 'off' | 'not_available', string> = {
  on: '켜짐',
  off: '꺼짐',
  not_available: '지금 계정이나 나라에서는 쓸 수 없어요',
}

const MODE_TEXT: Record<Report['mode'], string> = {
  live: '진짜 결제를 받는 상태예요',
  test: '시험 상태라 진짜 돈은 오가지 않아요',
  unknown: '진짜 결제를 받는 상태인지 알 수 없어요',
}

/** 무엇이 잘못됐는지. 설정 이름은 표 아래에 접어 둔다. */
const ISSUE_TEXT: Record<PriceIssue, string> = {
  missing_env: '설정이 빠져서 이 팩은 살 수 없어요',
  not_found: 'Stripe에 이 가격이 없어요',
  lookup_failed: 'Stripe에서 읽지 못했어요',
  currency_mismatch: '달러 가격이 아니에요',
  amount_mismatch: '우리 가격표와 금액이 달라요',
  inactive: 'Stripe에서 꺼 둔 가격이에요',
  not_one_time: '한 번 내는 가격이 아니라 정기 결제 가격이에요',
  duplicate_price: '다른 팩과 같은 가격을 쓰고 있어요',
}

export default function PaymentsConfigCard() {
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (refresh: boolean) => {
    setLoading(true)
    const answer = await askAdmin<Report>(
      `/api/admin/payments-config${refresh ? '?refresh=1' : ''}`,
      { cache: 'no-store' }
    )
    const readable = answer.ok && Array.isArray(answer.data.packs) && !!answer.data.wallets
    if (answer.ok && readable) setData(answer.data)
    setError(answer.ok ? (readable ? null : UNREADABLE_ANSWER) : answer.message)
    setLoading(false)
  }, [])

  const retry = () => void load(data !== null)

  return (
    <section className="mb-8" data-testid="payments-config-card">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
            결제 설정 점검
          </h2>
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            Stripe에 넣은 가격이 우리 가격표와 같은지, Apple Pay와 Google Pay가 켜져 있는지 봐요.
            보기만 하고 아무것도 바꾸지 않아요.
          </p>
        </div>
        <button
          onClick={retry}
          disabled={loading}
          className="min-h-[44px] rounded-full border border-stone-300 bg-white px-5 text-base font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
        >
          {loading ? '확인 중…' : data ? '다시 확인' : '점검하기'}
        </button>
      </div>

      {error && (
        <FailedBox
          what="결제 설정을"
          reason={error}
          onRetry={retry}
          retrying={loading}
          hasOlder={data !== null}
        />
      )}
      {loading && !data && !error && <LoadingBox>Stripe에서 읽는 중이에요…</LoadingBox>}

      {data && (
        <div className="space-y-3">
          <p className="text-base leading-relaxed text-stone-600">
            {data.problems > 0 ? (
              <span className="font-medium text-rose-700">확인 필요 {data.problems}건</span>
            ) : (
              data.stripeConfigured && (
                <span className="font-medium text-emerald-700">문제 없음</span>
              )
            )}
            {(data.problems > 0 || data.stripeConfigured) && ' · '}
            {data.stripeConfigured ? (
              MODE_TEXT[data.mode]
            ) : (
              <span className="text-rose-700">
                Stripe 연결 설정이 빠져 있어서 Stripe 가격은 보지 못했어요
              </span>
            )}{' '}
            ·{' '}
            {new Date(data.checkedAt).toLocaleString('ko-KR', {
              timeZone: 'Asia/Seoul',
              dateStyle: 'short',
              timeStyle: 'short',
            })}{' '}
            기준
          </p>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className={STACK.table}>
              <thead className={STACK.head}>
                <tr className="border-b border-stone-100 text-left text-stone-500">
                  <th className="px-3 py-2 font-medium">팩</th>
                  <th className="px-3 py-2 text-right font-medium">우리 가격표</th>
                  <th className="px-3 py-2 text-right font-medium">Stripe</th>
                  <th className="px-3 py-2 font-medium">상태</th>
                </tr>
              </thead>
              <tbody className={STACK.body}>
                {data.packs.map((p) => {
                  const bad = p.issues.length > 0
                  return (
                    <tr
                      key={p.pack}
                      data-pack={p.pack}
                      data-bad={bad ? '1' : '0'}
                      className={`${STACK.row} ${bad ? 'bg-rose-50' : ''}`}
                    >
                      <td className="order-1 w-full font-medium sm:w-auto sm:px-3 sm:py-2 sm:font-normal">
                        {p.pack}{' '}
                        <span className="whitespace-nowrap text-stone-500">({p.credits})</span>
                      </td>
                      <td
                        data-label="우리 가격표"
                        className={`${STACK.label} order-2 whitespace-nowrap font-mono tabular-nums sm:px-3 sm:py-2 sm:text-right`}
                      >
                        {money(p.expected.unitAmount, p.expected.currency)}
                      </td>
                      <td
                        data-label="Stripe"
                        className={`${STACK.label} order-3 whitespace-nowrap font-mono tabular-nums sm:px-3 sm:py-2 sm:text-right`}
                      >
                        {p.actual ? money(p.actual.unitAmount, p.actual.currency) : '—'}
                      </td>
                      <td className="order-4 w-full text-base leading-snug sm:w-auto sm:min-w-[9rem] sm:px-3 sm:py-2">
                        {bad ? (
                          <span className="text-rose-700">
                            {p.issues.map((i) => ISSUE_TEXT[i] ?? '확인이 필요해요').join(' · ')}
                          </span>
                        ) : p.ok ? (
                          <span className="text-emerald-700">같아요</span>
                        ) : (
                          <span className="text-stone-500">확인하지 못했어요</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <details className="text-stone-600">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-base">
              고칠 때 필요한 설정 이름
            </summary>
            <ul className="space-y-1 pb-2 text-base">
              {data.packs.map((p) => (
                <li key={p.pack} className="break-all">
                  {p.pack}: <span className="font-mono text-sm">{p.envVar}</span>{' '}
                  {p.envSet ? (p.priceRef ?? '') : '(비어 있어요)'}
                </li>
              ))}
            </ul>
          </details>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 text-base leading-relaxed shadow-sm">
            <p className="mb-1 font-medium text-stone-700">Apple Pay / Google Pay</p>
            {data.wallets.source === 'api' ? (
              <ul className="space-y-0.5 text-stone-600">
                <li data-testid="wallet-apple">
                  Apple Pay:{' '}
                  <span
                    className={
                      data.wallets.applePay === 'on' ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {WALLET_LABEL[data.wallets.applePay ?? 'not_available']}
                  </span>
                </li>
                <li data-testid="wallet-google">
                  Google Pay:{' '}
                  <span
                    className={
                      data.wallets.googlePay === 'on' ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {WALLET_LABEL[data.wallets.googlePay ?? 'not_available']}
                  </span>
                </li>
                <li className="text-stone-500">
                  Stripe의 기본 결제 수단 설정
                  {data.wallets.configName ? ` (${data.wallets.configName})` : ''}을 봤어요.
                </li>
              </ul>
            ) : (
              <p className="text-stone-600" data-testid="wallet-unknown">
                여기서는 확인하지 못했어요. Stripe 대시보드의 Settings → Payment methods에서 봐
                주세요.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
