'use client'

import { useState } from 'react'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import YearReportPanel from './YearReportPanel'
import PaymentsConfigCard from './PaymentsConfigCard'

/**
 * 고객은 달러로만 낸다 — 이 화면도 달러만 보여 준다. 답에는 같은 팩의 원화 가격으로 셈한
 * 값도 오지만 쓰지 않는다.
 */
interface RevenueData {
  rangeDays: number
  revenue: {
    windowUsdCents?: number
    netUsdCents?: number
    refundedUsdCents?: number
    /** 환불액 중 실제 Stripe 금액이 아니라 정가·비율로 추정한 건수. */
    refundedUsdCentsEstimated?: number
    todayUsdCents?: number
    purchaseCount: number
    unmatchedCount?: number
    daily: { date: string; usdCents?: number; count: number }[]
    byPack: { pack: string; credits: number; count: number; usdCents?: number }[]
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
      usdCents?: number
      usdEstimated?: boolean
      listUsdCents?: number
      actual: { originalAmount: number; refundAmount: number; feeWithheld: number } | null
    }[]
  }
}

// 센트 → '$1,188.16'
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
// 파일에 넣는 금액 — 센트가 아니라 달러(9.99).
function dollars(cents: number | undefined): string {
  return typeof cents === 'number' && Number.isFinite(cents) ? (cents / 100).toFixed(2) : ''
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
      className="shrink-0 whitespace-nowrap rounded-full border border-stone-300 bg-white px-3 py-1 text-[12px] font-medium text-stone-600 transition hover:bg-stone-100"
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
      <div className={accent ? 'text-base text-stone-300' : 'text-base text-stone-500'}>
        {label}
      </div>
      {/* 휴대폰(카드 내용폭 ~123px)에서 8자리 금액이 카드 밖으로 넘치지 않게. */}
      <div className="mt-2 break-all font-mono text-lg font-semibold tabular-nums sm:text-2xl">
        {value}
      </div>
      {hint && <div className="mt-1 text-base leading-snug text-stone-500">{hint}</div>}
    </div>
  )
}

export default function RevenueClient() {
  const [days, setDays] = useState(30)
  const { data, stale, loading, error, reload } = useAdminLoad<RevenueData>(
    `/api/admin/revenue?days=${days}`,
    (d) => Array.isArray(d.revenue?.daily) && Array.isArray(d.revenue?.byPack) && !!d.credits
  )

  const maxDaily = data ? Math.max(1, ...data.revenue.daily.map((d) => d.usdCents ?? 0)) : 1

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">매출 · 크레딧</h1>
          <p className="mt-1 text-base leading-relaxed text-stone-500">
            최근 {days}일(오늘까지, 한국 시간)에 판 크레딧 팩과 크레딧 흐름이에요. 금액은
            추정이에요.{' '}
            <a
              href="https://dashboard.stripe.com/balance/overview"
              target="_blank"
              rel="noreferrer"
              className="py-3 font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
            >
              ↗&nbsp;Stripe에서 진짜 매출 보기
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
          what="매출을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}

      {!data || stale ? (
        error ? null : (
          <div className="mb-8">
            <LoadingBox />
          </div>
        )
      ) : (
        <>
          <section className="mb-8">
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
              매출 (가격표 기준 추정 · 달러, 최근 {days}일)
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={`${days}일 매출`} value={usd(data.revenue.windowUsdCents)} accent />
              <Stat
                label="순매출 (환불 차감)"
                value={usd(data.revenue.netUsdCents)}
                hint={
                  (data.revenue.refundedUsdCents ?? 0) > 0
                    ? `환불 −${usd(data.revenue.refundedUsdCents)}${(data.revenue.refundedUsdCentsEstimated ?? 0) > 0 ? ' (추정 포함)' : ''}`
                    : '환불이 없어요'
                }
              />
              <Stat label="오늘 매출" value={usd(data.revenue.todayUsdCents)} />
              <Stat label="구매 건수" value={num(data.revenue.purchaseCount)} />
            </div>
            <p className="mt-3 text-base leading-relaxed text-stone-600">
              고객이 낸 돈은 저장되지 않아요. 그래서 팔린 팩의 가격표 가격으로 셈한 추정이에요. 진짜
              들어온 돈은 Stripe에서 봐 주세요. 순매출은 같은 기간에 환불한 돈을 뺀 값이에요.
              {(data.revenue.unmatchedCount ?? 0) > 0 &&
                ` 지금 파는 팩과 크기가 다른 ${num(data.revenue.unmatchedCount ?? 0)}건은 기본 단가로 셈했어요.`}
            </p>
          </section>

          {data.revenue.purchaseCount === 0 && (
            <div className="mb-8">
              <EmptyBox>최근 {days}일 동안 매출이 아직 없어요.</EmptyBox>
            </div>
          )}

          {data.revenue.daily.some((d) => d.count > 0) && (
            <section className="mb-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
                  일별 매출 (한국시간)
                </h2>
                <CsvButton
                  onClick={() =>
                    downloadCsv(
                      'revenue-daily.csv',
                      data.revenue.daily.map((d) => ({
                        날짜: d.date,
                        '매출(달러)': dollars(d.usdCents),
                        '구매 건수': d.count,
                      }))
                    )
                  }
                />
              </div>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex h-32 items-end gap-px">
                  {data.revenue.daily.map((d) => (
                    <div
                      key={d.date}
                      title={`${d.date}: ${usd(d.usdCents)} (${d.count}건)`}
                      className="flex-1 rounded-t bg-stone-800"
                      style={{
                        height: `${Math.max(((d.usdCents ?? 0) / maxDaily) * 100, d.count > 0 ? 4 : 0)}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-base text-stone-500">
                  <span>{data.revenue.daily[0]?.date.slice(5)}</span>
                  <span>{data.revenue.daily[data.revenue.daily.length - 1]?.date.slice(5)}</span>
                </div>
              </div>
            </section>
          )}

          {data.revenue.byPack.length > 0 && (
            <section className="mb-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">
                  팩별 판매
                </h2>
                <CsvButton
                  onClick={() =>
                    downloadCsv(
                      'revenue-by-pack.csv',
                      data.revenue.byPack.map((p) => ({
                        팩: p.pack,
                        크레딧: p.credits,
                        '판매 수': p.count,
                        '매출(달러)': dollars(p.usdCents),
                      }))
                    )
                  }
                />
              </div>
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                <table className="w-full text-base">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-stone-500">
                      <th className="px-3 py-2 font-medium sm:px-4">팩 (크레딧)</th>
                      <th className="px-3 py-2 text-right font-medium sm:px-4">판매 수</th>
                      <th className="px-3 py-2 text-right font-medium sm:px-4">매출 (달러)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.revenue.byPack.map((p) => (
                      <tr key={p.pack} className="border-b border-stone-100 last:border-0">
                        <td className="px-3 py-2 text-stone-700 sm:px-4">{p.pack}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-stone-600 sm:px-4">
                          {num(p.count)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-stone-900 sm:px-4">
                          {usd(p.usdCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="mb-8">
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
              크레딧 흐름 (쓴 것만 이 기간, 나머지는 지금까지 모두)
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
                hint="보너스·추천·지급 · 돈을 받고 준 것이 아니에요"
              />
              <Stat label="만료 소멸" value={num(data.credits.expiredLost)} hint="미사용 만료" />
            </div>
            {data.refunds && (data.refunds.count > 0 || data.refunds.creditsRefunded > 0) && (
              <p className="mt-3 text-base leading-relaxed text-stone-600">
                최근 {days}일 환불: {num(data.refunds.count)}건 · {usd(data.refunds.usdCents)}
                {(data.refunds.usdEstimatedCount ?? 0) > 0 &&
                  ` (${num(data.refunds.usdEstimatedCount!)}건은 정가 기준 추정)`}{' '}
                · {num(data.refunds.creditsRefunded)} 크레딧 회수
              </p>
            )}
            {data.refunds?.items && data.refunds.items.length > 0 && (
              <ul className="mt-2 space-y-2 text-base leading-relaxed text-stone-600">
                {data.refunds.items.map((r) => (
                  <li key={r.paymentId}>
                    {new Date(r.refundedAt).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}{' '}
                    · {r.reasonLabel} · {r.packCredits ?? '?'}크레딧 팩 · 환불 {usd(r.usdCents)}
                    {r.usdEstimated !== false ? ' (추정)' : ''}
                    {r.listUsdCents !== undefined && r.listUsdCents !== r.usdCents
                      ? ` · 정가 ${usd(r.listUsdCents)}`
                      : ''}
                    {/* 달러 금액이 확실하면 위 숫자가 곧 Stripe 숫자다. 아닐 때만 남은 숫자를 보인다. */}
                    {r.actual &&
                      r.usdEstimated !== false &&
                      ` · Stripe에 남은 숫자: 결제 ${num(r.actual.originalAmount)}, 환불 ${num(r.actual.refundAmount)} (어느 나라 돈인지는 기록이 없어요)`}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <YearReportPanel days={days} />
        </>
      )}

      {/* 결제 설정 점검 — 매출 데이터와 별개로 자체 조회(읽기 전용, 1분 캐시). */}
      <PaymentsConfigCard />
    </div>
  )
}
