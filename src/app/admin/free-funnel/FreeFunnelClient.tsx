'use client'

import { useState } from 'react'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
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
  /** null = 추천 기록을 읽지 못했다 — 숫자를 '0명'으로 보여주면 안 됨. */
  referral?: { signups: number; paid: number; pending: number; paidRate: number } | null
  shares?: {
    total: number
    byKind: Record<string, number>
    /** false = Redis 미연결/조회 실패 — 숫자를 '0건'으로 보여주면 안 됨. */
    available?: boolean
  }
  /** true = 방문 기록을 읽지 못해 funnel·paths·sources 가 채워지지 않은 0 이다. */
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
  '/free': '무료 페이지 (/free)',
  '/integrated-report': '통합 리포트',
  '/integrated-report/result': '통합 리포트 · 내 결과',
  '/compatibility/free': '무료 궁합',
  '/tarot/daily': '오늘의 타로',
  '/destiny': '인생 흐름',
  '/destiny/result': '인생 흐름 · 내 결과',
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
  const [days, setDays] = useState(30)
  const { data, stale, loading, error, reload } = useAdminLoad<FunnelData>(
    `/api/admin/free-funnel?days=${days}`,
    (d) => !!d.funnel && Array.isArray(d.paths) && Array.isArray(d.sources)
  )

  const f = data?.funnel
  const steps = f
    ? [
        {
          key: 'hub',
          label: '무료 페이지에 온 사람 (/free)',
          count: f.hub,
          rate: null as number | null,
        },
        {
          key: 'tool',
          label: '거기 있는 무료 도구 8개 가운데 하나를 쓴 사람',
          count: f.tool,
          rate: f.toolRate,
        },
        {
          key: 'counselor',
          label: '그다음에 상담사(유료)까지 간 사람',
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
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            최근 {days}일 동안 무료 페이지(/free)로 들어온 사람이 무료 도구와 상담사까지 갔는지
            봐요.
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
          what="무료 페이지 기록을"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}

      {!data || stale ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <div className="space-y-8">
          {/* 서버가 방문 기록을 읽지 못하면 0 을 채워 준다 — 0 명처럼 보이지 않게 숫자 대신 말한다. */}
          {data.unavailable && (
            <FailedBox
              what="방문 기록을"
              reason="아무도 안 왔다는 뜻이 아니에요. 잠시 뒤 다시 불러와 주세요."
              onRetry={reload}
              retrying={loading}
            />
          )}

          {/* 3단계 퍼널 */}
          {!data.unavailable && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                어디까지 갔는지 (사람 수)
              </h2>
              <p className="mb-3 text-base leading-relaxed text-stone-600">
                앞 단계까지 온 사람 중에서 다음으로 간 사람만 세요. 같은 날 안에 간 것만 이어서
                세요.
              </p>
              {top === 0 ? (
                <EmptyBox>이 기간에는 무료 페이지(/free)에 들어온 사람이 없어요.</EmptyBox>
              ) : (
                <div className="space-y-3">
                  {steps.map((s) => (
                    <div
                      key={s.key}
                      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-sm font-medium text-stone-700">{s.label}</span>
                        <span className="font-mono text-2xl font-semibold tabular-nums text-stone-900">
                          {num(s.count)}
                        </span>
                      </div>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                        <div
                          className="h-full rounded-full bg-stone-900"
                          style={{ width: `${Math.max((s.count / top) * 100, 3)}%` }}
                        />
                      </div>
                      {s.rate != null && (
                        <p className="mt-2 text-base text-stone-600">
                          앞 단계의 {s.rate}%가 왔어요
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 결제 길목 + 무료 퍼널 비콘 — FunnelEvent(영구), ET 하루 기준 */}
          <FunnelEventsSection days={days} />

          {/* 공유 링크를 만든 횟수 */}
          {data.shares && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                공유 링크를 만든 횟수
              </h2>
              {data.shares.available === false ? (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-base leading-relaxed text-amber-900"
                >
                  공유 링크 수를 불러오지 못했어요. 0건이라는 뜻이 아니에요. 위의
                  &lsquo;새로고침&rsquo;을 눌러 주세요.
                </div>
              ) : (
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <div className="flex items-baseline justify-between gap-3">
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
              <p className="mt-2 text-base leading-relaxed text-stone-600">
                결과를 공유 링크로 보낸 횟수예요. 하루는 한국 시간 오전 9시에 바뀌어요. 아래 경로별
                방문의 &lsquo;공유 링크 도착 (/r)&rsquo;과 함께 보면 그 링크를 보고 몇 명이 왔는지
                알 수 있어요.
              </p>
            </section>
          )}

          {/* 친구 추천으로 온 사람 */}
          {data.referral === null && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                친구 추천
              </h2>
              <div
                role="status"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-base leading-relaxed text-amber-900"
              >
                친구 추천 기록을 불러오지 못했어요. 0명이라는 뜻이 아니에요. 위의
                &lsquo;새로고침&rsquo;을 눌러 주세요.
              </div>
            </section>
          )}
          {data.referral && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                친구 추천
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-base font-medium text-stone-700">추천으로 가입</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.signups)}
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-stone-600">
                    친구가 보낸 링크로 가입한 사람
                  </p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-base font-medium text-stone-700">첫 결제까지 한 사람</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.paid)}
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-stone-600">
                    {data.referral.signups > 0
                      ? `이 기간 추천 가입자 중 ${data.referral.paidRate}%예요. 결제하면 두 사람 모두 크레딧을 받아요.`
                      : '이 기간에 추천으로 가입한 사람이 없어서 아직 비율이 없어요.'}
                  </p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                  <span className="text-base font-medium text-stone-700">아직 결제 전</span>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-stone-900">
                    {num(data.referral.pending)}
                  </p>
                  <p className="mt-1 text-base leading-relaxed text-stone-600">
                    이 기간 추천 가입자 중 첫 결제를 기다리는 사람
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* /free 유입 출처 */}
          {!data.unavailable && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                무료 페이지에 어디서 왔는지
              </h2>
              <div className="rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
                {data.sources.length === 0 ? (
                  <p className="p-4 text-base text-stone-600">
                    이 기간에는 무료 페이지로 들어온 사람이 없어요.
                  </p>
                ) : (
                  data.sources.map((s) => (
                    <div
                      key={s.source}
                      className="flex items-center justify-between border-b border-stone-100 px-3 py-2 text-sm last:border-0"
                    >
                      <span className="truncate text-stone-700">
                        {HUB_SOURCE_LABEL[s.source] ?? s.source}
                      </span>
                      <span className="font-mono tabular-nums text-stone-900">
                        {num(s.visitors)}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <p className="mt-2 text-base leading-relaxed text-stone-600">
                인스타·틱톡·유튜브가 정말 사람을 보내 주는지 여기서 볼 수 있어요. 틱톡과 유튜브는
                프로필 링크로 들어온 사람을 세요.
              </p>
            </section>
          )}

          {/* 경로별 순방문자 */}
          {!data.unavailable && (
            <section>
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                페이지마다 온 사람 (모든 방문)
              </h2>
              <div className="rounded-2xl border border-stone-200 bg-white p-2 shadow-sm">
                {data.paths.length === 0 ? (
                  <p className="p-4 text-base text-stone-600">
                    이 기간에는 무료 도구와 상담사 화면에 온 사람이 없어요.
                  </p>
                ) : (
                  data.paths.map((p) => (
                    <div
                      key={p.path}
                      className="flex items-center justify-between border-b border-stone-100 px-3 py-2 text-sm last:border-0"
                    >
                      <span className="truncate text-stone-700">
                        {PATH_LABEL[p.path] ?? p.path}
                      </span>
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
          )}
        </div>
      )}
    </div>
  )
}
