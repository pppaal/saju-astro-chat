'use client'

import { useCallback, useEffect, useState } from 'react'
import type { PackRefundActual } from '@/lib/admin/packRefunds'
import { formatStripeAmount } from '../stripeAmount'
import { useLatestRequest, isAbortError } from '../useLatestRequest'
import YearReportPanel from './YearReportPanel'
import PaymentsConfigCard from './PaymentsConfigCard'

interface RevenueData {
  rangeDays: number
  revenue: {
    windowKrw: number
    netKrw: number
    refundedKrw: number
    todayKrw: number
    windowUsdCents?: number
    netUsdCents?: number
    refundedUsdCents?: number
    /** 환불액 중 실제 Stripe 금액이 아니라 정가·비율로 추정한 건수. */
    refundedUsdCentsEstimated?: number
    todayUsdCents?: number
    purchaseCount: number
    unmatchedCount?: number
    daily: { date: string; krw: number; usdCents?: number; count: number }[]
    byPack: { pack: string; credits: number; count: number; krw: number; usdCents?: number }[]
  }
  credits: {
    issuedPaid: number
    issuedFree: number
    consumed: number
    consumedGross?: number
    serviceRefunded?: number
    outstanding: number
    outstandingPaid?: number
    outstandingFree?: number
    expiredLost: number
  }
  refunds: {
    count: number
    krw: number
    usdCents?: number
    usdEstimatedCount?: number
    creditsRefunded: number
    items?: {
      paymentId: string
      reason: string
      reasonLabel: string
      refundedAt: string
      packCredits: number | null
      creditsRevoked: number
      krw: number
      usdCents?: number
      usdEstimated?: boolean
      listUsdCents?: number
      actual: PackRefundActual | null
    }[]
  }
}

function krw(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return `₩${n.toLocaleString('ko-KR')}`
}
// USD 정가(센트) → '$1,188.16'
function usd(cents: number | undefined): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—'
  const dollars = (cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return '$' + dollars
}
function num(n: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return n.toLocaleString('ko-KR')
}

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return
  const headers = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join(
    '\n'
  )
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function CsvButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
    >
      CSV 내보내기
    </button>
  )
}

function Stat({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint?: string
  accent?: boolean
}) {
  return (
    <div
      className={
        accent
          ? 'rounded-2xl border border-stone-900 bg-stone-900 p-5 text-white shadow-sm'
          : 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm'
      }
    >
      <div className={accent ? 'text-[13px] text-stone-300' : 'text-[13px] text-stone-500'}>
        {label}
      </div>
      {/* 휴대폰(카드 내용폭 ~123px)에서 8자리 금액이 카드 밖으로 넘치지 않게. */}
      <div className="mt-2 break-all font-mono text-lg font-semibold tabular-nums sm:text-2xl">
        {value}
      </div>
      {hint && <div className="mt-1 text-[12px] text-stone-400">{hint}</div>}
    </div>
  )
}

export default function RevenueClient() {
  const [data, setData] = useState<RevenueData | null>(null)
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
      const res = await fetch(`/api/admin/revenue?days=${days}`, {
        cache: 'no-store',
        signal: req.signal,
      })
      const json = await res.json()
      if (!req.isLatest()) return
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as RevenueData)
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

  const maxDaily = data ? Math.max(1, ...data.revenue.daily.map((d) => d.usdCents ?? d.krw)) : 1

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">매출 · 크레딧</h1>
          <p className="mt-1 text-sm text-stone-500">
            크레딧팩 매출(추정) · 크레딧 경제 · 최근 {days}일(오늘 포함, 한국시간 기준) ·{' '}
            <a
              href="https://dashboard.stripe.com/balance/overview"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
            >
              ↗ Stripe 실매출
            </a>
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
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              매출 (정가 기준 추정 · USD, 최근 {days}일)
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat
                label={`${days}일 매출`}
                value={usd(data.revenue.windowUsdCents)}
                hint={`원화 정가 ${krw(data.revenue.windowKrw)}`}
                accent
              />
              <Stat
                label="순매출 (환불 차감)"
                value={usd(data.revenue.netUsdCents)}
                hint={
                  data.revenue.refundedKrw > 0
                    ? `환불 −${usd(data.revenue.refundedUsdCents)}${(data.revenue.refundedUsdCentsEstimated ?? 0) > 0 ? ' (추정 포함)' : ''} · 원화 −${krw(data.revenue.refundedKrw)}`
                    : `원화 정가 ${krw(data.revenue.netKrw)}`
                }
              />
              <Stat
                label="오늘 매출"
                value={usd(data.revenue.todayUsdCents)}
                hint={`원화 정가 ${krw(data.revenue.todayKrw)}`}
              />
              <Stat label="구매 건수" value={num(data.revenue.purchaseCount)} />
            </div>
            <p className="mt-2 text-[12px] text-stone-400">
              결제 금액·통화가 저장되지 않아 크레딧팩 정가(pricing.ts)로 환산한 추정치입니다. 주
              숫자는 고객 가격표(영어 전용)의 USD 정가, ₩ 는 같은 팩의 원화 정가입니다. 실제 청구
              통화·금액은 Stripe 가격 설정을 따르므로 Stripe 대시보드와 다를 수 있습니다. 순매출은
              기간 내 크레딧팩 환불(Stripe 대시보드·관리자·고객 셀프 환불, 롤백된 시도 제외)의
              정가를 차감한 값입니다.
              {(data.revenue.unmatchedCount ?? 0) > 0 &&
                ` 현재 팩 크기와 맞지 않는 ${num(data.revenue.unmatchedCount ?? 0)}건은 기본 단가로 추정했습니다.`}
            </p>
          </section>

          {data.revenue.daily.some((d) => d.krw > 0) && (
            <section className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                  일별 매출 (한국시간)
                </h2>
                <CsvButton onClick={() => downloadCsv('revenue-daily.csv', data.revenue.daily)} />
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex h-32 items-end gap-px">
                  {data.revenue.daily.map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: ${usd(d.usdCents)} · ${krw(d.krw)} (${d.count}건)`}
                      className="flex-1 rounded-t bg-stone-800"
                      style={{
                        height: `${Math.max(((d.usdCents ?? d.krw) / maxDaily) * 100, d.count > 0 ? 4 : 0)}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-stone-400">
                  <span>{data.revenue.daily[0]?.date.slice(5)}</span>
                  <span>{data.revenue.daily[data.revenue.daily.length - 1]?.date.slice(5)}</span>
                </div>
              </div>
            </section>
          )}

          {data.revenue.byPack.length > 0 && (
            <section className="mb-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
                  팩별 판매
                </h2>
                <CsvButton
                  onClick={() => downloadCsv('revenue-by-pack.csv', data.revenue.byPack)}
                />
              </div>
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                      <th className="px-4 py-2 font-medium">팩 (크레딧)</th>
                      <th className="px-4 py-2 text-right font-medium">판매 수</th>
                      <th className="px-4 py-2 text-right font-medium">USD 정가</th>
                      <th className="px-4 py-2 text-right font-medium">원화 정가</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.revenue.byPack.map((p) => (
                      <tr key={p.pack} className="border-b border-stone-100 last:border-0">
                        <td className="px-4 py-2 text-stone-700">{p.pack}</td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-600">
                          {num(p.count)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-900">
                          {usd(p.usdCents)}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-stone-500">
                          {krw(p.krw)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="mb-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              크레딧 경제 (전체 누적, 소비는 기간 한정)
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="발행 (유료)" value={num(data.credits.issuedPaid)} hint="구매 크레딧" />
              <Stat label="발행 (무료)" value={num(data.credits.issuedFree)} hint="보너스·기프트" />
              {/* 소비만 윈도값(최근 N일) — 나머지 발행/잔여/만료는 전체 누적이라
                  섹션 제목에 한정 표기 + 라벨에 (기간) 을 붙여 오인 방지. */}
              <Stat
                label="순소비 (기간)"
                value={num(data.credits.consumed)}
                hint={
                  data.credits.consumedGross !== undefined
                    ? `최근 ${days}일 · 소비 ${num(data.credits.consumedGross)} − 오류 환급 ${num(data.credits.serviceRefunded ?? 0)}`
                    : `최근 ${days}일`
                }
              />
              <Stat
                label="유료 미사용 (환불 위험)"
                value={num(data.credits.outstandingPaid ?? data.credits.outstanding)}
                hint="결제 후 미사용 · 만료 전"
              />
              <Stat
                label="무료 미사용"
                value={num(data.credits.outstandingFree ?? 0)}
                hint="보너스·추천·지급 · 부채 아님"
              />
              <Stat label="만료 소멸" value={num(data.credits.expiredLost)} hint="미사용 만료" />
            </div>
            {data.refunds && (data.refunds.count > 0 || data.refunds.creditsRefunded > 0) && (
              <p className="mt-2 text-[12px] text-stone-400">
                최근 {days}일 환불: {num(data.refunds.count)}건 · {usd(data.refunds.usdCents)}
                {(data.refunds.usdEstimatedCount ?? 0) > 0 &&
                  ` (${num(data.refunds.usdEstimatedCount!)}건은 정가 기준 추정)`}{' '}
                (원화 {krw(data.refunds.krw)}) · {num(data.refunds.creditsRefunded)} 크레딧 회수
              </p>
            )}
            {data.refunds?.items && data.refunds.items.length > 0 && (
              <ul className="mt-2 space-y-1 text-[12px] text-stone-500">
                {data.refunds.items.map((r) => (
                  <li key={r.paymentId} className="break-all">
                    {new Date(r.refundedAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}{' '}
                    · {r.reasonLabel} · {r.packCredits ?? '?'}크레딧 팩 · 환불 {usd(r.usdCents)}
                    {r.usdEstimated !== false ? ' (추정)' : ''} / {krw(r.krw)}
                    {r.listUsdCents !== undefined && r.listUsdCents !== r.usdCents
                      ? ` · 정가 ${usd(r.listUsdCents)}`
                      : ''}
                    {r.actual &&
                      ` · 실제 환불 ${formatStripeAmount(r.actual.refundAmount, r.actual.currency)} / 결제 ${formatStripeAmount(r.actual.originalAmount, r.actual.currency)}${r.actual.currency ? '' : ' (통화 미기록)'}`}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <YearReportPanel days={days} />
        </>
      ) : null}

      {/* 결제 설정 점검 — 매출 데이터와 별개로 자체 조회(읽기 전용, 1분 캐시). */}
      <PaymentsConfigCard />
    </div>
  )
}
