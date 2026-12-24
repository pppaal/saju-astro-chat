'use client'

// 매출 화면 — 신년 리포트(2027) ET 날짜별 생성 · 완성 · 환불 건수.
// 판매가 닫혀 있고(YEAR_REPORT_2027 꺼짐) 기간 안 건수가 0 이면 패널을 그리지 않는다.
// 판매를 닫은 뒤에도 건수가 있으면 보인다(환불·정리 확인용).

import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'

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
  const { data, stale, last, loading, error, reload } = useAdminLoad<YearReportStats>(
    `/api/admin/year-report?days=${days}`,
    (d) => !!d.totals && Array.isArray(d.daily)
  )
  const stats = stale ? null : data

  const t = stats?.totals
  const empty = !!t && t.created + t.completed + t.refunded === 0
  if (stats && !stats.salesOpen && empty && stats.settledStale === 0) return null
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
        신년 리포트 {last?.year ?? ''} (미국 동부 날짜 · 최근 {days}일)
      </h2>
      {error && (
        <FailedBox
          what="신년 리포트 숫자를"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!stats}
        />
      )}
      {!stats ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <>
          <p className="mb-3 text-base leading-relaxed text-stone-600">
            {stats.salesOpen
              ? `지금 ${stats.priceCredits}크레딧에 팔고 있어요.`
              : '지금은 팔지 않아요.'}
            {!empty &&
              ` 시작 ${stats.totals.created} · 완성 ${stats.totals.completed} · 환불 ${stats.totals.refunded}.`}
            {stats.settledStale > 0 && ` 방금 만들다 멈춘 ${stats.settledStale}건을 정리했어요.`}
          </p>
          {empty ? (
            <EmptyBox>최근 {days}일 동안 만든 신년 리포트가 아직 없어요.</EmptyBox>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white p-4">
              <table className="w-full text-left text-base text-stone-700">
                <thead className="text-stone-500">
                  <tr>
                    <th className="py-1 font-medium">날짜</th>
                    <th className="py-1 text-right font-medium">시작</th>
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
              <p className="mt-3 text-base leading-relaxed text-stone-600">
                시작은 만들기 시작한 리포트예요. 크레딧을 내기 전에 그만둔 것은 세지 않아요. 완성은
                다 만든 리포트, 환불은 만들지 못해서 크레딧을 돌려준 리포트예요.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
