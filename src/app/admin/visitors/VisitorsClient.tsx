'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatKstDate } from '@/lib/admin/formatKst'

interface DailyRow {
  day: string
  pageviews: number
  visits: number
  loggedInVisits: number
  anonymousVisits: number
}
interface NameRow {
  path?: string
  host?: string
  /** 출처로 묶인 원래 호스트들(유입 출처만). */
  hosts?: string[]
  pageviews: number
  visits: number
}
type SourceKey = 'threads' | 'instagram' | 'tiktok' | 'youtube' | 'other' | 'direct'
type SourceCounts = Record<SourceKey, number>
/** 출처별 방문 — 미국 동부(America/New_York) 하루 기준, 방문자-일 단위. */
interface BySource {
  timeZone: string
  fromDay: string | null
  today: string
  site: SourceCounts
  free: SourceCounts
  todaySite: SourceCounts
  todayFree: SourceCounts
  inApp: { app: string; visits: number }[]
  topUtm: { source: string; medium: string | null; campaign: string | null; visits: number }[]
}
interface VisitorsData {
  rangeDays: number
  notReady?: boolean
  today?: {
    visits: number
    pageviews: number
    loggedInVisits: number
    anonymousVisits: number
    yesterdayVisits: number
    /** 어제 00:00(KST)부터 어제 같은 시각까지. */
    yesterdaySameTimeVisits?: number
  }
  realtime?: { active: number; pageviews: number }
  conversion?: { visits: number; signups: number; rate: number; signupsSince?: string | null }
  hourly?: { hour: number; visits: number; pageviews: number }[]
  countries?: { country: string; visits: number; pageviews: number }[]
  summary: {
    pageviews: number
    visits: number
    loggedInVisits: number
    anonymousVisits: number
    loginShare: number
  }
  daily: DailyRow[]
  topPaths: NameRow[]
  topReferrers: NameRow[]
  devices: { device: string; visits: number }[]
  bySource?: BySource | null
  /** 출처 컬럼이 아직 없어(마이그레이션 직후) 이번 응답엔 출처 집계가 없다. */
  bySourceNotReady?: boolean
}

const RANGES: { label: string; value: number | 'all' }[] = [
  { label: '1일', value: 1 },
  { label: '7일', value: 7 },
  { label: '30일', value: 30 },
  { label: '90일', value: 90 },
  { label: '전체', value: 'all' },
]

function num(n: number): string {
  return n.toLocaleString('ko-KR')
}

// 2글자 국가코드 → 국기 이모지 (지역 표시 문자). 알 수 없으면 🌐.
function countryFlag(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return '🌐'
  return String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 127397 + ch.charCodeAt(0)))
}

export default function VisitorsClient() {
  const [data, setData] = useState<VisitorsData | null>(null)
  const [days, setDays] = useState<number | 'all'>(30)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/visitors?days=${days}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as VisitorsData)
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류')
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const maxDaily = data ? Math.max(1, ...data.daily.map((d) => d.visits)) : 1
  // 날짜 라벨은 대략 8개만(폰에서 13px 칸마다 라벨을 찍으면 '10-10-10-'처럼 겹친다).
  const dailyLabelStep = data ? Math.max(1, Math.ceil(data.daily.length / 8)) : 1

  // 일별 차트는 막대가 많으면 가로 스크롤 — 가장 최근 날이 보이도록 오른쪽 끝에서 시작.
  // layout effect: 그리기 전에 스크롤해 왼쪽 끝이 한 번 보였다가 튀는 일이 없다.
  const dailyScrollRef = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const el = dailyScrollRef.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [data])

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">방문자</h1>
          <p className="mt-1 text-sm text-stone-500">
            {days === 'all' ? '전체 기간' : `최근 ${days}일`} · 비로그인 포함 트래픽 · 일(日) 기준
            순방문
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-full border border-stone-200 bg-white p-1">
            {RANGES.map((r) => (
              <button
                key={r.label}
                onClick={() => setDays(r.value)}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-medium transition sm:px-3 ${
                  days === r.value ? 'bg-stone-900 text-white' : 'text-stone-500 hover:bg-stone-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="whitespace-nowrap rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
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
      ) : data?.notReady ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center text-sm text-amber-800">
          방문자 집계 테이블이 아직 준비 중입니다. 배포(마이그레이션)가 끝나면 자동으로 표시됩니다.
          잠시 후 새로고침해 주세요.
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* 오늘 방문자 (KST 기준) */}
          {data.today && (
            <div className="rounded-2xl border border-stone-900 bg-stone-900 p-5 text-white shadow-sm">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[12px] font-medium text-stone-300">오늘 방문자 (KST)</div>
                  <div className="mt-1 font-mono text-4xl font-bold tabular-nums">
                    {num(data.today.visits)}
                  </div>
                </div>
                <div className="text-right text-[12px] text-stone-300">
                  <div>
                    페이지뷰{' '}
                    <span className="font-mono text-white">{num(data.today.pageviews)}</span>
                  </div>
                  <div className="mt-0.5">
                    비로그인{' '}
                    <span className="font-mono text-amber-300">
                      {num(data.today.anonymousVisits)}
                    </span>{' '}
                    · 로그인{' '}
                    <span className="font-mono text-emerald-300">
                      {num(data.today.loggedInVisits)}
                    </span>
                  </div>
                  {(() => {
                    // 오늘(지금까지)은 어제 같은 시각까지와 비교 — 어제 전체와 비교하면
                    // 아침마다 '급감'으로 보인다. 예전 응답(필드 없음)이면 어제 전체.
                    const base = data.today.yesterdaySameTimeVisits ?? data.today.yesterdayVisits
                    const sameTime = typeof data.today.yesterdaySameTimeVisits === 'number'
                    return (
                      <>
                        <div className="mt-0.5 text-stone-400">
                          {sameTime ? '어제 이 시각까지' : '어제'} {num(base)}
                          {base > 0 && (
                            <span
                              className={
                                data.today.visits >= base ? ' text-emerald-300' : ' text-rose-300'
                              }
                            >
                              {' '}
                              ({data.today.visits >= base ? '▲' : '▼'}
                              {Math.abs(Math.round(((data.today.visits - base) / base) * 100))}
                              %)
                            </span>
                          )}
                        </div>
                        {sameTime && (
                          <div className="mt-0.5 text-stone-500">
                            어제 전체 {num(data.today.yesterdayVisits)}
                          </div>
                        )}
                      </>
                    )
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* 실시간 + 전환 */}
          <div className="grid grid-cols-2 gap-3">
            {data.realtime && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  실시간 활성 (최근 30분)
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-900">
                  {num(data.realtime.active)}
                  <span className="ml-1 text-[12px] font-normal text-emerald-600">명</span>
                </div>
                <div className="text-[11px] text-emerald-600">
                  PV {num(data.realtime.pageviews)}
                </div>
              </div>
            )}
            {data.conversion && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 shadow-sm">
                <div className="text-[12px] font-medium text-indigo-700">방문 → 가입 전환</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-indigo-900">
                  {data.conversion.rate}%
                </div>
                <div className="text-[11px] text-indigo-600">
                  가입 {num(data.conversion.signups)} / 방문 {num(data.conversion.visits)} (기간 내)
                </div>
                {data.conversion.signupsSince && (
                  <div className="text-[11px] text-indigo-500">
                    가입은 방문 기록 시작(
                    {formatKstDate(data.conversion.signupsSince)}) 이후만
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 요약 카드 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card
              label="순방문 (일 기준)"
              value={num(data.summary.visits)}
              sub="페이지뷰 수와 별개"
            />
            <Card label="페이지뷰" value={num(data.summary.pageviews)} sub="총 조회 수" />
            <Card
              label="비로그인 방문"
              value={num(data.summary.anonymousVisits)}
              sub={`전체의 ${100 - data.summary.loginShare}%`}
              accent="amber"
            />
            <Card
              label="로그인 방문"
              value={num(data.summary.loggedInVisits)}
              sub={`로그인 비율 ${data.summary.loginShare}%`}
              accent="emerald"
            />
          </div>

          {/* 출처별 방문 (미국 동부 기준) */}
          {(data.bySource || data.bySourceNotReady) && (
            <SourceBreakdown bySource={data.bySource ?? null} notReady={!!data.bySourceNotReady} />
          )}

          {/* 일별 추이 */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-stone-700">
              일별 순방문 (비로그인/로그인) · 한국시간 기준
            </h2>
            {data.daily.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-400">
                아직 방문 데이터가 없습니다. 배포 후 방문이 쌓이면 표시됩니다.
              </p>
            ) : (
              <div
                ref={dailyScrollRef}
                data-testid="daily-scroller"
                className="flex items-end gap-1 overflow-x-auto"
              >
                {data.daily.map((d, i) => {
                  const h = Math.max((d.visits / maxDaily) * 120, 2)
                  const anonH = d.visits > 0 ? (d.anonymousVisits / d.visits) * h : 0
                  return (
                    <div
                      key={d.day}
                      className="flex min-w-[10px] flex-1 flex-col items-center gap-1"
                    >
                      <div
                        className="flex w-full max-w-[26px] flex-col justify-end overflow-hidden rounded-t"
                        style={{ height: `${h}px` }}
                        title={`${d.day} · 순방문 ${d.visits} (비로그인 ${d.anonymousVisits} / 로그인 ${d.loggedInVisits}) · PV ${d.pageviews}`}
                      >
                        <div
                          className="w-full bg-emerald-400"
                          style={{ height: `${h - anonH}px` }}
                        />
                        <div className="w-full bg-amber-400" style={{ height: `${anonH}px` }} />
                      </div>
                      <span className="h-3 whitespace-nowrap text-[9px] leading-3 text-stone-400">
                        {/* 최근 날부터 거꾸로 일정 간격 — 오늘은 항상 라벨 */}
                        {(data.daily.length - 1 - i) % dailyLabelStep === 0 ? d.day.slice(5) : ''}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="mt-3 flex gap-4 text-[12px] text-stone-500">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-sm bg-amber-400" /> 비로그인
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-sm bg-emerald-400" /> 로그인
              </span>
            </div>
          </section>

          {/* 시간대별 분포 (KST) */}
          {data.hourly && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 text-sm font-semibold text-stone-700">시간대별 방문 (KST)</h2>
              {(() => {
                const maxHour = Math.max(1, ...data.hourly.map((x) => x.visits))
                return (
                  <div className="flex items-end gap-0.5">
                    {data.hourly.map((x) => (
                      <div key={x.hour} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t bg-sky-400"
                          style={{ height: `${Math.max((x.visits / maxHour) * 90, 1)}px` }}
                          title={`${x.hour}시 · 순방문 ${x.visits} · PV ${x.pageviews}`}
                        />
                        {x.hour % 3 === 0 && (
                          <span className="text-[9px] text-stone-400">{x.hour}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )
              })()}
              <p className="mt-2 text-[11px] text-stone-400">막대=시(時), 높이=순방문</p>
            </section>
          )}

          {/* 국가/지역별 */}
          {data.countries && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold text-stone-700">국가/지역별</h2>
              {data.countries.length === 0 ? (
                <p className="py-4 text-center text-sm text-stone-400">데이터 없음</p>
              ) : (
                <ul className="space-y-2">
                  {data.countries.map((c) => {
                    const max = Math.max(1, ...data.countries!.map((x) => x.visits))
                    return (
                      <li key={c.country} className="text-sm">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-stone-700">
                            {countryFlag(c.country)} {c.country === '??' ? '미상' : c.country}
                          </span>
                          <span className="font-mono tabular-nums text-stone-500">
                            {num(c.visits)}
                            <span className="ml-1 text-[11px] text-stone-400">
                              · PV {num(c.pageviews)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-stone-700"
                            style={{ width: `${Math.max((c.visits / max) * 100, 2)}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <ListCard title="인기 경로" rows={data.topPaths} keyField="path" empty="데이터 없음" />
            <ListCard
              title="유입 출처 (외부 referrer · 출처별)"
              rows={data.topReferrers}
              keyField="host"
              empty="외부 유입 기록 없음 (직접 방문/검색 등)"
            />
          </div>

          {/* 디바이스 */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-sm font-semibold text-stone-700">디바이스</h2>
            <div className="flex flex-wrap gap-3">
              {data.devices.length === 0 ? (
                <span className="text-sm text-stone-400">데이터 없음</span>
              ) : (
                data.devices.map((d) => (
                  <span
                    key={d.device}
                    className="rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700"
                  >
                    {d.device} · <span className="font-mono">{num(d.visits)}</span>
                  </span>
                ))
              )}
            </div>
          </section>

          <p className="text-[12px] leading-relaxed text-stone-400">
            ※ 방문자는 쿠키 없이 “일별 회전 익명 해시”로 집계합니다(원본 IP·UA 미저장, 개인 식별
            불가). 같은 사람도 날짜가 다르면 다른 방문으로 세므로 “순방문”은 일(日) 기준입니다.
            날짜·오늘·시간대는 한국시간 기준이며, 해시는 UTC 자정(한국 오전 9시)에 바뀌어 그 시각을
            걸쳐 머문 방문자는 하루에 두 번 셀 수 있습니다. 봇/크롤러와 어드민 경로는 제외됩니다.
          </p>
        </div>
      ) : null}
    </div>
  )
}

function Card({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string
  sub?: string
  accent?: 'amber' | 'emerald'
}) {
  const accentCls =
    accent === 'amber'
      ? 'border-amber-200 bg-amber-50'
      : accent === 'emerald'
        ? 'border-emerald-200 bg-emerald-50'
        : 'border-stone-200 bg-white'
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${accentCls}`}>
      <div className="text-[12px] font-medium text-stone-500">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-900">
        {value}
      </div>
      {sub && <div className="mt-0.5 text-[11px] text-stone-400">{sub}</div>}
    </div>
  )
}

function ListCard({
  title,
  rows,
  keyField,
  empty,
}: {
  title: string
  rows: NameRow[]
  keyField: 'path' | 'host'
  empty: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.visits))
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold text-stone-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-stone-400">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r[keyField]} className="text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-mono text-[13px] text-stone-700">
                  {r[keyField]}
                  {r.hosts &&
                    r.hosts.length > 0 &&
                    !(r.hosts.length === 1 && r.hosts[0] === r[keyField]) && (
                      <span className="ml-1 text-[11px] text-stone-400">{r.hosts.join(', ')}</span>
                    )}
                </span>
                <span className="shrink-0 font-mono tabular-nums text-stone-500">
                  {num(r.visits)}
                  <span className="ml-1 text-[11px] text-stone-400">· PV {num(r.pageviews)}</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-stone-700"
                  style={{ width: `${Math.max((r.visits / max) * 100, 2)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const SOURCE_ROWS: { key: SourceKey; label: string }[] = [
  { key: 'threads', label: 'Threads' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'other', label: '기타 (다른 링크·공유·검색 등)' },
  { key: 'direct', label: '직접 (출처 없음)' },
]

const IN_APP_LABEL: Record<string, string> = {
  threads: 'Threads 앱',
  instagram: 'Instagram 앱',
  facebook: 'Facebook 앱',
  none: '일반 브라우저',
  unknown: '기록 전',
}

function sumCounts(c: SourceCounts): number {
  // 배포 직후 예전 응답(tiktok·youtube 키 없음)이 와도 NaN 이 되지 않게 ?? 0.
  return SOURCE_ROWS.reduce((acc, { key }) => acc + (c[key] ?? 0), 0)
}

function SourceBreakdown({ bySource, notReady }: { bySource: BySource | null; notReady: boolean }) {
  return (
    <section
      data-testid="source-breakdown"
      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
    >
      <h2 className="mb-1 text-sm font-semibold text-stone-700">출처별 방문 · 미국 동부 기준</h2>
      <p className="mb-4 text-[11px] text-stone-400">
        방문자-일 단위 · 날짜는 미국 동부(America/New_York) 기준
        {bySource?.fromDay ? ` · ${bySource.fromDay} ~ ${bySource.today}` : ''}
      </p>
      {!bySource ? (
        <p className="py-4 text-center text-sm text-stone-400">
          {notReady
            ? '출처 기록 컬럼을 준비했습니다. 새 방문부터 쌓이니 잠시 후 새로고침해 주세요.'
            : '출처 집계를 불러오지 못했습니다.'}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-[12px] text-stone-500">
                  <th className="py-1.5 pr-2 font-medium">출처</th>
                  <th className="py-1.5 pr-2 text-right font-medium">사이트 전체</th>
                  <th className="py-1.5 pr-2 text-right font-medium">/free</th>
                  <th className="py-1.5 pr-2 text-right font-medium">오늘 전체</th>
                  <th className="py-1.5 text-right font-medium">오늘 /free</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {SOURCE_ROWS.map(({ key, label }) => (
                  <tr key={key} className="border-t border-stone-100">
                    <td className="py-1.5 pr-2 font-sans text-stone-700">{label}</td>
                    <td className="py-1.5 pr-2 text-right">{num(bySource.site[key] ?? 0)}</td>
                    <td className="py-1.5 pr-2 text-right">{num(bySource.free[key] ?? 0)}</td>
                    <td className="py-1.5 pr-2 text-right">{num(bySource.todaySite[key] ?? 0)}</td>
                    <td className="py-1.5 text-right">{num(bySource.todayFree[key] ?? 0)}</td>
                  </tr>
                ))}
                <tr className="border-t border-stone-200 text-stone-500">
                  <td className="py-1.5 pr-2 font-sans">합계</td>
                  <td className="py-1.5 pr-2 text-right">{num(sumCounts(bySource.site))}</td>
                  <td className="py-1.5 pr-2 text-right">{num(sumCounts(bySource.free))}</td>
                  <td className="py-1.5 pr-2 text-right">{num(sumCounts(bySource.todaySite))}</td>
                  <td className="py-1.5 text-right">{num(sumCounts(bySource.todayFree))}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {bySource.inApp.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 text-[12px] font-medium text-stone-500">
                앱 안 브라우저(인앱)로 연 방문
              </div>
              <div className="flex flex-wrap gap-2">
                {bySource.inApp.map((r) => (
                  <span
                    key={r.app}
                    className="rounded-full bg-stone-100 px-3 py-1 text-[12px] text-stone-700"
                  >
                    {IN_APP_LABEL[r.app] ?? r.app} ·{' '}
                    <span className="font-mono">{num(r.visits)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {bySource.topUtm.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 text-[12px] font-medium text-stone-500">
                링크 꼬리표(UTM) 상위
              </div>
              <ul className="space-y-1 text-[12px]">
                {bySource.topUtm.map((u) => (
                  <li
                    key={`${u.source}|${u.medium ?? ''}|${u.campaign ?? ''}`}
                    className="flex justify-between gap-2"
                  >
                    <span className="min-w-0 truncate font-mono text-stone-700">
                      {u.source}
                      {u.medium ? ` / ${u.medium}` : ''}
                      {u.campaign ? ` / ${u.campaign}` : ''}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-stone-500">
                      {num(u.visits)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 text-[11px] leading-relaxed text-stone-400">
            ※ 출처는 그날 첫 ‘출처 있는’ 페이지뷰로 정합니다: 링크 꼬리표(utm_source) → 앱 안
            브라우저(Threads·Instagram 앱) → 이전 사이트(referrer) 순. Threads·Instagram 신호가
            있으면 그쪽으로 셉니다. TikTok·YouTube 는 바이오 링크 꼬리표(utm_source=tiktok ·
            utm_source=youtube)나 tiktok.com·youtube.com 에서 온 방문입니다. 공유 링크
            (utm_source=share)·Facebook 앱은 ‘기타’입니다.
          </p>
        </>
      )}
    </section>
  )
}
