'use client'

// 매출 화면 — 신년 리포트(2027) ET 날짜별 생성 · 완성 · 환불 건수.
// 판매가 닫혀 있고(YEAR_REPORT_2027 꺼짐) 기간 안 건수가 0 이면 패널을 그리지 않는다.
// 판매를 닫은 뒤에도 건수가 있으면 보인다(환불·정리 확인용).

import { useEffect, useState } from 'react'

interface YearReportStats {
  year: number
  priceCredits: number
  timeZone: string
  rangeDays: number
  salesOpen: boolean
  settledStale: number
  totals: { created: number; completed: number; refunded: number }
  daily: { day: string; created: number; completed: number; refunded: number }[]
}

export default function YearReportPanel({ days }: { days: number }) {
  const [stats, setStats] = useState<YearReportStats | null>(null)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    ;(async () => {
      try {
        const res = await fetch(`/api/admin/year-report?days=${days}`, {
          cache: 'no-store',
          signal: ctrl.signal,
        })
        if (res.status === 404) {
          setHidden(true)
          return
        }
        const json = await res.json()
        if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
        setHidden(false)
        setError(null)
        setStats((json?.data || json) as YearReportStats)
      } catch (err) {
        if (ctrl.signal.aborted) return
        setError(err instanceof Error ? err.message : '알 수 없는 오류')
      }
    })()
    return () => ctrl.abort()
  }, [days])

  const t = stats?.totals
  const empty = !!t && t.created + t.completed + t.refunded === 0
  if (hidden || (stats && !stats.salesOpen && empty && stats.settledStale === 0)) return null
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
        신년 리포트 {stats?.year ?? ''} (미국 동부 날짜 · 최근 {days}일)
      </h2>
      {error && <p className="text-sm text-rose-700">{error}</p>}
      {stats && (
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <p className="mb-3 text-[13px] text-stone-600">
            {stats.salesOpen ? '판매 중' : '판매 닫힘(YEAR_REPORT_2027 꺼짐)'} · 합계 — 생성{' '}
            {stats.totals.created} · 완성 {stats.totals.completed} · 환불 {stats.totals.refunded} ·
            가격 {stats.priceCredits}크레딧
            {stats.settledStale > 0 && ` · 이번에 멈춘 시도 ${stats.settledStale}건 정리`}
          </p>
          <table className="w-full text-left text-[13px] text-stone-700">
            <thead className="text-stone-400">
              <tr>
                <th className="py-1 font-medium">날짜 (ET)</th>
                <th className="py-1 text-right font-medium">생성</th>
                <th className="py-1 text-right font-medium">완성</th>
                <th className="py-1 text-right font-medium">환불</th>
              </tr>
            </thead>
            <tbody>
              {stats.daily.map((d) => (
                <tr key={d.day} className="border-t border-stone-100">
                  <td className="py-1">{d.day}</td>
                  <td className="py-1 text-right tabular-nums">{d.created}</td>
                  <td className="py-1 text-right tabular-nums">{d.completed}</td>
                  <td className="py-1 text-right tabular-nums">{d.refunded}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[12px] text-stone-400">
            생성 = 크레딧 차감까지 간(또는 진행 중인) 시도 · 차감 전에 끝난 시도는 지워져 세지 않음
            · 완성 = 본문 저장 · 환불 = 실패로 크레딧을 돌려준 시도
          </p>
        </div>
      )}
    </section>
  )
}
