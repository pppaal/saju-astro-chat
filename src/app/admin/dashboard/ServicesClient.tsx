'use client'

import { useCallback, useEffect, useState } from 'react'

// 상세지표 — 서비스 3개(사주·궁합·타로) 중심. 서비스별 소비 크레딧·이용 건수·
// 일별/시간대 추이·타로 스프레드 분포를 /api/admin/usage 에서 가져온다.
// 이용 건수(세션·리딩 수)와 소비 크레딧은 다르다: 상담은 대화 1턴마다(creditCosts.ts),
// 타로는 스프레드·후속 질문마다 차감, 데일리·커플 타로는 무료. 그래서 크레딧은
// 원장(소비 − 오류 환급)에서 따로 받는다. 이 화면에 돈(매출)은 없다 — 매출은
// '매출·크레딧'(/admin/revenue) 화면.

interface Usage {
  rangeDays: number
  services: { service: string; count: number }[]
  creditsByService?: Record<
    'saju' | 'compat' | 'tarot' | 'other',
    { consumed: number; refunded: number; net: number }
  >
  daily: { day: string; counselor: number; tarot: number; total: number }[]
  hourly: { hour: number; counselor: number; tarot: number; total: number }[]
  // 타로 질문 원문·상담 주제는 내려오지 않는다(개인 텍스트 / 기록 안 됨).
  tarotSpreads: { spreadId: string; title: string; count: number }[]
}

type ServiceKey = 'saju' | 'compat' | 'tarot'
const SERVICE_LABEL: Record<ServiceKey, string> = { saju: '사주', compat: '궁합', tarot: '타로' }

// usage.services 의 raw 라벨(상담:destiny / 상담:compat / 타로)을 3개 서비스로 묶는다.
function bucketServices(services: Usage['services']): Record<ServiceKey, number> {
  const out: Record<ServiceKey, number> = { saju: 0, compat: 0, tarot: 0 }
  for (const s of services) {
    const name = s.service.toLowerCase()
    if (name.includes('타로') || name.includes('tarot')) out.tarot += s.count
    else if (name.includes('compat') || name.includes('궁합')) out.compat += s.count
    else if (name.includes('destiny') || name.includes('운명') || name.includes('사주'))
      out.saju += s.count
  }
  return out
}

function fmt(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return n.toLocaleString('ko-KR')
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
      {children}
    </h2>
  )
}

export default function ServicesClient() {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [days, setDays] = useState(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/usage?days=${days}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok)
        throw new Error(json?.error?.message || json?.error || `사용량 HTTP ${res.status}`)
      setUsage((json?.data || json) as Usage)
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const buckets = usage ? bucketServices(usage.services) : null
  const credits = usage?.creditsByService ?? null
  const creditTotal = credits ? credits.saju.net + credits.compat.net + credits.tarot.net : 0
  const maxHour = usage ? Math.max(1, ...usage.hourly.map((h) => h.total)) : 1
  const maxDay = usage ? Math.max(1, ...usage.daily.map((d) => d.total)) : 1

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">상세 지표</h1>
          <p className="mt-1 text-sm text-stone-500">
            서비스 3개(사주·궁합·타로) 중심 · 최근 {days}일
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

      {loading && !usage ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : (
        <>
          {/* 서비스별 소비 크레딧(원장) · 이용 건수(세션·리딩) */}
          {buckets && (
            <section className="mb-8">
              <SectionTitle>서비스별 소비 크레딧 · 이용 건수 (최근 {days}일)</SectionTitle>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(Object.keys(SERVICE_LABEL) as ServiceKey[]).map((k) => {
                  const c = credits?.[k]
                  const net = c?.net ?? null
                  const share = net !== null && creditTotal > 0 ? (net / creditTotal) * 100 : 0
                  return (
                    <div
                      key={k}
                      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                    >
                      <div className="text-[13px] text-stone-500">{SERVICE_LABEL[k]}</div>
                      <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-stone-900">
                        {fmt(net)}
                        <span className="ml-1 text-sm font-normal text-stone-400">크레딧</span>
                      </div>
                      <div className="mt-1 text-[12px] text-stone-400">
                        {k === 'tarot' ? '리딩' : '세션'} {fmt(buckets[k])}건 · 크레딧 점유율{' '}
                        {share.toFixed(0)}%
                        {c && c.refunded > 0 ? ` · 오류 환급 ${fmt(c.refunded)}` : ''}
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-stone-800"
                          style={{ width: `${Math.max(share, 2)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="mt-2 text-[12px] text-stone-400">
                크레딧 = 크레딧 원장의 소비 − 서비스 오류로 돌려준 크레딧(순소비). 사주·궁합 상담은
                대화 1턴마다 차감되므로 세션 수와 크레딧이 다릅니다. 매출(금액)은
                &lsquo;매출·크레딧&rsquo; 화면을 보세요.
                {credits && credits.other.net > 0
                  ? ` 서비스 경로가 기록되지 않은 소비 ${fmt(credits.other.net)}크레딧은 제외.`
                  : ''}
              </p>
            </section>
          )}

          {/* 일별 추이 */}
          {usage && usage.daily.some((d) => d.total > 0) && (
            <section className="mb-8">
              <SectionTitle>일별 추이 (최근 {days}일)</SectionTitle>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex h-32 items-end gap-px">
                  {usage.daily.map((d) => (
                    <div
                      key={d.day}
                      title={`${d.day}: ${d.total}건 (상담 ${d.counselor} / 타로 ${d.tarot})`}
                      className="flex-1 rounded-t bg-stone-800"
                      style={{
                        height: `${Math.max((d.total / maxDay) * 100, d.total > 0 ? 4 : 0)}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-stone-400">
                  <span>{usage.daily[0]?.day.slice(5)}</span>
                  <span>{usage.daily[usage.daily.length - 1]?.day.slice(5)}</span>
                </div>
              </div>
            </section>
          )}

          {/* 시간대별 사용 */}
          {usage && usage.hourly.some((h) => h.total > 0) && (
            <section className="mb-8">
              <SectionTitle>시간대별 사용 (KST 0–23시)</SectionTitle>
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <div className="flex h-32 items-end gap-1">
                  {usage.hourly.map((h) => (
                    <div
                      key={h.hour}
                      title={`${h.hour}시: ${h.total}건 (상담 ${h.counselor} / 타로 ${h.tarot})`}
                      className="flex-1 rounded-t bg-stone-800"
                      style={{ height: `${Math.max((h.total / maxHour) * 100, 2)}%` }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] text-stone-400">
                  <span>0시</span>
                  <span>6시</span>
                  <span>12시</span>
                  <span>18시</span>
                  <span>23시</span>
                </div>
              </div>
            </section>
          )}

          {/* 타로 스프레드별 이용 — 질문 원문은 개인정보라 보여주지 않는다 */}
          {usage && (
            <section className="mb-8">
              <SectionTitle>타로 스프레드별 이용 (최근 {days}일)</SectionTitle>
              <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                {(usage.tarotSpreads ?? []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-400">데이터 없음</p>
                ) : (
                  usage.tarotSpreads.slice(0, 12).map((sp) => (
                    <div
                      key={sp.spreadId}
                      className="flex items-center justify-between gap-3 border-b border-stone-100 px-4 py-2 text-sm last:border-0"
                    >
                      <span className="truncate text-stone-700">{sp.title}</span>
                      <span className="shrink-0 font-mono tabular-nums text-stone-500">
                        {fmt(sp.count)}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <p className="mt-2 text-[12px] text-stone-400">
                고객이 쓴 타로 질문 원문은 개인적인 내용(다른 사람 이름 포함)이라 집계 화면에
                표시하지 않습니다.
              </p>
            </section>
          )}
        </>
      )}
    </div>
  )
}
