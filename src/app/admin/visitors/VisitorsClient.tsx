'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { formatKstDate } from '@/lib/admin/formatKst'
import { STORE_NOT_READY } from '../adminErrorMessages'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import ThisDeviceCount from './ThisDeviceCount'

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
  /** null = 출처만 읽지 못했다(나머지 숫자는 맞다). */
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
  const [days, setDays] = useState<number | 'all'>(30)
  const { data, stale, loading, error, reload } = useAdminLoad<VisitorsData>(
    `/api/admin/visitors?days=${days}`,
    (d) => !!d.summary && Array.isArray(d.daily)
  )

  const nobodyCame = !!data && data.summary.visits === 0 && data.daily.every((d) => d.visits === 0)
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
          <p className="mt-1 text-base leading-relaxed text-stone-500">
            {days === 'all' ? '전체 기간' : `최근 ${days}일`} · 로그인하지 않은 사람까지, 한 사람을
            하루에 한 번만 세요.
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
            onClick={reload}
            disabled={loading}
            className="whitespace-nowrap rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            {loading ? '새로고침 중…' : '새로고침'}
          </button>
        </div>
      </div>

      <ThisDeviceCount />

      {error && (
        <FailedBox
          what="방문 기록을"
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
      ) : data.notReady ? (
        <FailedBox
          what="방문 기록을"
          reason={STORE_NOT_READY}
          onRetry={reload}
          retrying={loading}
        />
      ) : nobodyCame ? (
        <EmptyBox>
          <p className="font-semibold text-stone-800">이 기간에는 아직 방문 기록이 없어요.</p>
          <p className="mt-2">누가 사이트에 들어오면 여기에 보여요.</p>
        </EmptyBox>
      ) : (
        <div className="space-y-6">
          {/* 오늘 방문자 (KST 기준) */}
          {data.today && (
            <div className="rounded-2xl border border-stone-900 bg-stone-900 p-5 text-white shadow-sm">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div>
                  <div className="text-base font-medium text-stone-300">
                    오늘 방문자 (한국 시간)
                  </div>
                  <div className="mt-1 font-mono text-4xl font-bold tabular-nums">
                    {num(data.today.visits)}
                  </div>
                </div>
                <div className="text-base text-stone-300 sm:text-right">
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
                          <div className="mt-0.5 text-stone-400">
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
                <div className="flex items-center gap-1.5 text-base font-medium text-emerald-800">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  실시간 활성 (최근 30분)
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-900">
                  {num(data.realtime.active)}
                  <span className="ml-1 text-base font-normal text-emerald-700">명</span>
                </div>
                <div className="text-base text-emerald-700">
                  페이지뷰 {num(data.realtime.pageviews)}
                </div>
              </div>
            )}
            {data.conversion && (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 shadow-sm">
                <div className="text-base font-medium text-indigo-700">방문 → 가입 전환</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-indigo-900">
                  {data.conversion.rate}%
                </div>
                <div className="text-base text-indigo-600">
                  가입 {num(data.conversion.signups)} / 방문 {num(data.conversion.visits)} (기간 내)
                </div>
                {data.conversion.signupsSince && (
                  <div className="text-base text-indigo-600">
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
          {data.bySource !== undefined && (
            <SourceBreakdown
              bySource={data.bySource}
              notReady={!!data.bySourceNotReady}
              onRetry={reload}
              retrying={loading}
            />
          )}

          {/* 일별 추이 */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-base font-semibold text-stone-700">
              일별 순방문 (비로그인/로그인) · 한국시간 기준
            </h2>
            {data.daily.length === 0 ? (
              <p className="py-6 text-center text-base text-stone-600">
                이 기간에는 날짜별 방문 기록이 없어요.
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
                        title={`${d.day} · 순방문 ${d.visits} (비로그인 ${d.anonymousVisits} / 로그인 ${d.loggedInVisits}) · 페이지뷰 ${d.pageviews}`}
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
            <div className="mt-3 flex gap-4 text-base text-stone-600">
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
              <h2 className="mb-4 text-base font-semibold text-stone-700">
                시간대별 방문 (한국 시간)
              </h2>
              {(() => {
                const maxHour = Math.max(1, ...data.hourly.map((x) => x.visits))
                return (
                  <div className="flex items-end gap-0.5">
                    {data.hourly.map((x) => (
                      <div key={x.hour} className="flex flex-1 flex-col items-center gap-1">
                        <div
                          className="w-full rounded-t bg-sky-400"
                          style={{ height: `${Math.max((x.visits / maxHour) * 90, 1)}px` }}
                          title={`${x.hour}시 · 순방문 ${x.visits} · 페이지뷰 ${x.pageviews}`}
                        />
                        {x.hour % 3 === 0 && (
                          <span className="text-[9px] text-stone-400">{x.hour}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )
              })()}
              <p className="mt-2 text-base text-stone-600">
                막대 하나가 한 시간이에요. 높을수록 많이 왔어요.
              </p>
            </section>
          )}

          {/* 국가/지역별 */}
          {data.countries && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-stone-700">국가/지역별</h2>
              {data.countries.length === 0 ? (
                <p className="py-4 text-center text-base text-stone-600">
                  이 기간에는 나라 기록이 없어요.
                </p>
              ) : (
                <ul className="space-y-2">
                  {data.countries.map((c) => {
                    const max = Math.max(1, ...data.countries!.map((x) => x.visits))
                    return (
                      <li key={c.country} className="text-base">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-stone-700">
                            {countryFlag(c.country)} {c.country === '??' ? '미상' : c.country}
                          </span>
                          <span className="font-mono tabular-nums text-stone-500">
                            {num(c.visits)}
                            <span className="ml-1 text-stone-500">
                              · 페이지뷰 {num(c.pageviews)}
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
            <ListCard
              title="인기 경로"
              rows={data.topPaths}
              keyField="path"
              empty="이 기간에는 본 페이지 기록이 없어요."
            />
            <ListCard
              title="어느 사이트에서 왔는지"
              rows={data.topReferrers}
              keyField="host"
              empty="다른 사이트에서 넘어온 기록이 없어요. 주소로 바로 왔거나 어디서 왔는지 알 수 없는 방문뿐이에요."
            />
          </div>

          {/* 기기 */}
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 text-base font-semibold text-stone-700">기기</h2>
            <div className="flex flex-wrap gap-3">
              {data.devices.length === 0 ? (
                <span className="text-base text-stone-600">이 기간에는 기기 기록이 없어요.</span>
              ) : (
                data.devices.map((d) => (
                  <span
                    key={d.device}
                    className="rounded-full bg-stone-100 px-3 py-1 text-base text-stone-700"
                  >
                    {DEVICE_LABEL[d.device] ?? '모름'} ·{' '}
                    <span className="font-mono">{num(d.visits)}</span>
                  </span>
                ))
              )}
            </div>
          </section>

          <p className="text-base leading-relaxed text-stone-600">
            세지 않는 방문: 로봇, 관리자 화면, 로그인한 관리자, 방문 수에서 뺀 기기.
          </p>
          <p className="text-base leading-relaxed text-stone-600">
            ※ 방문자는 쿠키 없이, 날마다 바뀌는 이름 없는 번호로 세요. 인터넷 주소와 브라우저 정보는
            저장하지 않아요. 로그인한 회원이 본 페이지에는 회원 번호도 같이 적혀요. 같은 사람도
            날짜가 다르면 다른 방문으로 세요. 날짜와 시간은 한국 시간이에요. 번호는 한국 시간 오전
            9시에 바뀌어서, 그때 보고 있던 사람은 하루에 두 번 셀 수 있어요.
          </p>
        </div>
      )}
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
      <div className="text-base font-medium text-stone-600">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-stone-900">
        {value}
      </div>
      {sub && <div className="mt-0.5 text-base text-stone-500">{sub}</div>}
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
      <h2 className="mb-3 text-base font-semibold text-stone-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-base text-stone-600">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r[keyField]} className="text-base">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="min-w-0 break-all font-mono text-stone-700">
                  {r[keyField]}
                  {r.hosts &&
                    r.hosts.length > 0 &&
                    !(r.hosts.length === 1 && r.hosts[0] === r[keyField]) && (
                      <span className="ml-1 text-stone-500">{r.hosts.join(', ')}</span>
                    )}
                </span>
                <span className="ml-auto shrink-0 font-mono tabular-nums text-stone-600">
                  {num(r.visits)}
                  <span className="ml-1 text-stone-500">· 페이지뷰 {num(r.pageviews)}</span>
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

const DEVICE_LABEL: Record<string, string> = {
  mobile: '휴대폰',
  tablet: '태블릿',
  desktop: '컴퓨터',
}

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

function SourceBreakdown({
  bySource,
  notReady,
  onRetry,
  retrying,
}: {
  bySource: BySource | null
  notReady: boolean
  onRetry: () => void
  retrying: boolean
}) {
  return (
    <section
      data-testid="source-breakdown"
      className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
    >
      <h2 className="mb-1 text-base font-semibold text-stone-700">출처별 방문 · 미국 동부 기준</h2>
      <p className="mb-4 text-base text-stone-600">
        한 사람을 하루에 한 번 세요 · 날짜는 미국 동부 기준
        {bySource?.fromDay ? ` · ${bySource.fromDay} ~ ${bySource.today}` : ''}
      </p>
      {!bySource ? (
        <FailedBox
          what="출처별 방문을"
          reason={
            notReady
              ? '출처를 적는 자리가 아직 준비되지 않았어요. 잠시 뒤 다시 불러와 주세요.'
              : '다른 숫자는 그대로 봐도 돼요.'
          }
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-base sm:min-w-[420px]">
              <thead>
                <tr className="text-left text-stone-500">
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
              <div className="mb-1.5 text-base font-medium text-stone-600">
                앱 안에서 바로 연 방문
              </div>
              <div className="flex flex-wrap gap-2">
                {bySource.inApp.map((r) => (
                  <span
                    key={r.app}
                    className="rounded-full bg-stone-100 px-3 py-1 text-base text-stone-700"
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
              <div className="mb-1.5 text-base font-medium text-stone-600">링크에 붙인 꼬리표</div>
              <ul className="space-y-1 text-base">
                {bySource.topUtm.map((u) => (
                  <li
                    key={`${u.source}|${u.medium ?? ''}|${u.campaign ?? ''}`}
                    className="flex justify-between gap-2"
                  >
                    <span className="min-w-0 break-all font-mono text-stone-700">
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

          <p className="mt-4 text-base leading-relaxed text-stone-600">
            ※ 어디서 왔는지는 그날 처음으로 출처가 보인 페이지로 정해요. 링크에 붙인 꼬리표, 앱 안
            브라우저, 바로 전에 본 사이트 순서로 봐요. Threads나 Instagram 표시가 있으면 그쪽으로
            세요. TikTok과 YouTube는 프로필 링크나 그 사이트에서 온 방문이에요. 공유 링크와 Facebook
            앱은 ‘기타’예요.
          </p>
        </>
      )}
    </section>
  )
}
