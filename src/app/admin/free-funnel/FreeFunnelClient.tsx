'use client'

import { useCallback, useEffect, useState } from 'react'
import FunnelEventsSection from './FunnelEventsSection'

interface FunnelData {
  rangeDays: number
  funnel: {
    hub: number
    tool: number
    counselor: number
    toolRate: number
    counselorRate: number
  }
  paths: { path: string; visitors: number; views: number }[]
  sources: { source: string; visitors: number }[]
  referral?: { signups: number; paid: number; pending: number; paidRate: number }
  shares?: {
    total: number
    byKind: Record<string, number>
    /** false = Redis 미연결/조회 실패 — 숫자를 '0건'으로 보여주면 안 됨. */
    available?: boolean
  }
  unavailable?: boolean
}

// 서버(shareCounts.SHARE_KINDS)와 같은 순서. 모르는 종류가 와도 키 그대로 보여준다.
const SHARE_LABEL: Record<string, string> = {
  report: '통합 리포트',
  compatibility: '궁합',
  tarot: '타로',
  calendar: '운흐름',
  life: '인생 흐름',
  day: '하루 운세',
}
const shareKindsOf = (byKind: Record<string, number>): string[] => [
  ...Object.keys(SHARE_LABEL).filter((k) => k in byKind),
  ...Object.keys(byKind).filter((k) => !(k in SHARE_LABEL)),
]

const num = (n: number): string => n.toLocaleString('ko-KR')

// /free 유입 출처 라벨 — 소셜 버킷 이름(visitSource.hubSourcesSql)을 화면용으로. 그 밖(호스트·
// 'utm:…'·'(직접/북마크)')은 그대로.
const HUB_SOURCE_LABEL: Record<string, string> = {
  threads: 'Threads',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
}

// 경로 → 사람이 읽는 라벨.
const PATH_LABEL: Record<string, string> = {
  '/free': '무료 허브 (/free)',
  '/integrated-report': '통합 리포트',
  '/compatibility/free': '무료 궁합',
  '/tarot/daily': '오늘의 타로',
  '/destiny': '인생 흐름',
  '/calendar': '운흐름 캘린더',
  '/calendar/preview': '운흐름 캘린더 · 예시 달',
  '/calendar/result': '운흐름 캘린더 · 내 결과',
  '/2027': '나의 2027 (무료 미리보기)',
  '/2027/result': '나의 2027 · 미리보기 결과',
  '/fortune': '띠 운세',
  '/compatibility/zodiac': '띠 궁합',
  '/tarot/cards': '타로 카드 사전',
  '/destiny-counselor': '운명 상담사 (유료)',
  '/compatibility/counselor': '궁합 상담사 (유료)',
  '/r': '공유 링크 도착 (/r)',
}

export default function FreeFunnelClient() {
  const [data, setData] = useState<FunnelData | null>(null)
  const [days, setDays] = useState(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/free-funnel?days=${days}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as FunnelData)
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const f = data?.funnel
  const steps = f
    ? [
        { key: 'hub', label: '무료 허브 도달 (/free)', count: f.hub, rate: null as number | null },
        { key: 'tool', label: '무료 도구 사용 (허브의 8개 도구)', count: f.tool, rate: f.toolRate },
        {
          key: 'counselor',
          label: '상담사(유료) 진입 (도구 사용 후, /free 이후)',
          count: f.counselor,
          rate: f.counselorRate,
        },
      ]
    : []
  const top = f?.hub || 0

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">무료 퍼널</h1>
          <p className="mt-1 text-sm text-stone-500">
            최근 {days}일 · 소셜 랜딩(/free)을 거친 방문자 기준 · 허브 → 무료 도구 → 상담사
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
        <div className="space-y-8">
          {data.unavailable && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
              방문 기록(PageView)을 아직 읽을 수 없어요. 배포 직후거나 트래픽이 없으면 비어 있을 수
              있어요.
            </div>
          )}

          {/* 3단계 퍼널 */}
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              전환 퍼널 (순 방문자)
            </h2>
            <p className="mb-3 text-xs text-stone-400">
              각 단계는 앞 단계 인원 중 다음으로 간 사람만 셉니다. 방문자 식별값은 매일 바뀌어 같은
              날 안의 여정만 이어집니다.
            </p>
            <div className="space-y-3">
              {steps.map((s) => {
                const width = top > 0 ? Math.max((s.count / top) * 100, 3) : 3
                return (
                  <div
                    key={s.key}
                    className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="text-sm font-medium text-stone-700">{s.label}</span>
                      <span className="font-mono text-2xl font-semibold tabular-nums text-stone-900">
                        {num(s.count)}
                      </span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-stone-900"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    {s.rate != null && (
                      <p className="mt-2 text-xs text-stone-500">직전 단계 대비 {s.rate}% 전환</p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {/* 결제 길목 + 무료 퍼널 비콘 — FunnelEvent(영구), ET 하루 기준 */}
          <FunnelEventsSection days={days} />

          {/* 공유 생성수 — 바이럴 씨앗 */}
          {data.shares && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
                공유 생성수 (바이럴 씨앗)
              </h2>
              {data.shares.available === false ? (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800"
                >
                  공유 생성수를 불러오지 못했어요 (Redis 미연결 또는 조회 실패). 0건이라는 뜻이
                  아니에요.
                </div>
              ) : (
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-stone-700">총 공유 링크 생성</span>
                    <span className="font-mono text-2xl font-semibold tabular-nums text-stone-900">
                      {num(data.shares.total)}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {shareKindsOf(data.shares.byKind).map((k) => (
                      <div key={k} className="rounded-xl bg-stone-50 px-3 py-2">
                        <p className="text-xs text-stone-500">{SHARE_LABEL[k] ?? k}</p>
                        <p className="font-mono text-lg font-semibold tabular-nums text-stone-900">
                          {num(data.shares!.byKind[k] ?? 0)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-2 text-xs text-stone-400">
                결과를 공유 링크로 내보낸 횟수(UTC 날짜 기준 일별 합산). 아래 경로별 방문의
                &lsquo;공유 링크 도착 (/r)&rsquo;과 함께 보면 공유→유입 루프가 보여요.
              </p>
            </section>
          )}

          {/* 레퍼럴 전환 */}
          {data.referral && (
            <section>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
                레퍼럴 전환
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-sm font-medium text-stone-700">레퍼럴 가입</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.signups)}
                  </p>
                  <p className="mt-1 text-xs text-stone-400">추천 링크로 가입한 신규</p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-sm font-medium text-stone-700">첫 결제 전환</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.paid)}
                  </p>
                  <p className="mt-1 text-xs text-stone-400">
                    이 기간 추천 가입자 중 {data.referral.paidRate}% · 양쪽 크레딧 지급
                  </p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-sm font-medium text-stone-700">대기 중</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.pending)}
                  </p>
                  <p className="mt-1 text-xs text-stone-400">이 기간 추천 가입자 중 아직 미결제</p>
                </div>
              </div>
            </section>
          )}

          {/* /free 유입 출처 */}
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              /free 유입 출처
            </h2>
            <div className="rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
              {data.sources.length === 0 ? (
                <p className="p-4 text-sm text-stone-500">아직 유입 기록이 없어요.</p>
              ) : (
                data.sources.map((s) => (
                  <div
                    key={s.source}
                    className="flex items-center justify-between border-b border-stone-100 px-3 py-2 text-sm last:border-0"
                  >
                    <span className="truncate text-stone-700">
                      {HUB_SOURCE_LABEL[s.source] ?? s.source}
                    </span>
                    <span className="font-mono tabular-nums text-stone-900">{num(s.visitors)}</span>
                  </div>
                ))
              )}
            </div>
            <p className="mt-2 text-xs text-stone-400">
              인스타·틱톡·유튜브 등 외부 채널이 실제로 사람을 보내는지 확인하는 지표예요.
              틱톡·유튜브는 바이오 링크 꼬리표(utm_source=tiktok · youtube)로 셉니다.
            </p>
          </section>

          {/* 경로별 순방문자 */}
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
              경로별 방문 (전체 도달)
            </h2>
            <div className="rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
              {data.paths.length === 0 ? (
                <p className="p-4 text-sm text-stone-500">아직 방문 기록이 없어요.</p>
              ) : (
                data.paths.map((p) => (
                  <div
                    key={p.path}
                    className="flex items-center justify-between border-b border-stone-100 px-3 py-2 text-sm last:border-0"
                  >
                    <span className="truncate text-stone-700">{PATH_LABEL[p.path] ?? p.path}</span>
                    <span className="flex items-baseline gap-3">
                      <span className="font-mono tabular-nums text-stone-900">
                        {num(p.visitors)}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-stone-400">
                        ({num(p.views)} 조회)
                      </span>
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}
