'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useLatestRequest, isAbortError } from '../useLatestRequest'

interface Row {
  userId: string
  email: string | null
  name: string | null
  consumed?: number
  granted?: number
  /** 서비스 오류로 돌려준 크레딧(소비 옆 참고). */
  serviceRefunded?: number
  /** 무료 수령 출처별(회수분 제외) — admin = 운영자 지급(gift·promotion). */
  grantBreakdown?: {
    admin: number
    referral: number
    signup: number
    other: number
    revoked: number
  }
}
interface AnomalyData {
  rangeDays: number
  topConsumers: Row[]
  topGranted: Row[]
  topConsumersTotal?: number
  topGrantedTotal?: number
  signupOnlyCount?: number
  cap?: number
  /** 자동 경보 크론과 같은 임계값. */
  thresholds?: { windowHours: number; consume: number; freeGrant: number }
}

const RANGES = [1, 7, 30, 90]
function rangeLabel(d: number): string {
  return d === 1 ? '24시간' : `${d}일`
}

function num(n: number | undefined): string {
  return typeof n === 'number' ? n.toLocaleString('ko-KR') : '—'
}

function RankTable({
  title,
  rows,
  valueKey,
  valueLabel,
  total,
  threshold,
}: {
  title: string
  rows: Row[]
  valueKey: 'consumed' | 'granted'
  valueLabel: string
  total?: number
  /** 보기 기간이 경보 창과 같을 때만 — 이 값 이상인 행을 강조. */
  threshold?: number
}) {
  // 전체 모수가 표시 행수보다 많으면 "TOP N / 전체 M" 으로 잘림을 명시
  // (audit·webhooks 의 cap 표기와 통일).
  const capNote =
    typeof total === 'number' && total > rows.length
      ? `상위 ${rows.length}명 표시 · 전체 ${total.toLocaleString('ko-KR')}명`
      : null
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>
        {capNote && <span className="text-[12px] text-stone-400">{capNote}</span>}
      </div>
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-400">
          해당 데이터 없음
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-[12px] uppercase text-stone-400">
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-4 py-2 font-medium">이메일</th>
                <th className="px-4 py-2 font-medium">이름</th>
                <th className="px-4 py-2 text-right font-medium">{valueLabel}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const over = typeof threshold === 'number' && (r[valueKey] ?? 0) >= threshold
                return (
                  <tr
                    key={r.userId}
                    className={`border-b border-stone-100 last:border-0 ${over ? 'bg-rose-50' : ''}`}
                  >
                    <td className="px-4 py-2 text-[13px] text-stone-400">{i + 1}</td>
                    <td className="px-4 py-2 font-mono text-[13px] text-stone-700">
                      <Link
                        href={`/admin/users?q=${encodeURIComponent(r.userId)}`}
                        className="underline decoration-stone-300 hover:text-stone-900"
                      >
                        {r.email || r.userId}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-stone-600">{r.name || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right font-mono font-semibold tabular-nums text-stone-900">
                      {over && (
                        <span className="mr-1 rounded-full bg-rose-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-rose-700">
                          기준 초과
                        </span>
                      )}
                      {num(r[valueKey])}
                      {valueKey === 'consumed' && (r.serviceRefunded ?? 0) > 0 && (
                        <span className="block font-sans text-[11px] font-normal text-stone-400">
                          오류 환급 {num(r.serviceRefunded)}
                        </span>
                      )}
                      {valueKey === 'granted' && r.grantBreakdown && (
                        <span className="block font-sans text-[11px] font-normal text-stone-500">
                          {[
                            r.grantBreakdown.admin > 0
                              ? `운영자 지급 ${num(r.grantBreakdown.admin)}`
                              : '',
                            r.grantBreakdown.referral > 0
                              ? `추천 ${num(r.grantBreakdown.referral)}`
                              : '',
                            r.grantBreakdown.other > 0 ? `기타 ${num(r.grantBreakdown.other)}` : '',
                            r.grantBreakdown.revoked > 0
                              ? `회수 ${num(r.grantBreakdown.revoked)} 제외`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function AnomaliesClient() {
  const [data, setData] = useState<AnomalyData | null>(null)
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
      const res = await fetch(`/api/admin/anomalies?days=${days}`, {
        cache: 'no-store',
        signal: req.signal,
      })
      const json = await res.json()
      if (!req.isLatest()) return
      if (!res.ok) throw new Error(json?.error?.message || json?.error || `HTTP ${res.status}`)
      setData((json?.data || json) as AnomalyData)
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

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">이상징후</h1>
          <p className="mt-1 text-sm text-stone-500">
            크레딧 과다 소비·무료 과다 수령 상위 · 최근 {rangeLabel(days)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 rounded-full border border-stone-200 bg-white p-1">
            {RANGES.map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium transition ${
                  days === d ? 'bg-stone-900 text-white' : 'text-stone-500 hover:bg-stone-100'
                }`}
              >
                {rangeLabel(d)}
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
          {data.thresholds && (
            <p className="mb-4 rounded-xl border border-stone-200 bg-white px-4 py-3 text-[13px] text-stone-600">
              자동 경보 기준: 아무 {data.thresholds.windowHours}시간 안에 소비{' '}
              <b className="font-mono">{num(data.thresholds.consume)}</b> 이상 또는 무료 수령{' '}
              <b className="font-mono">{num(data.thresholds.freeGrant)}</b> 이상 (크론이 하루 한 번
              점검, 지난 점검 이후 끝나는 창까지 보므로 24시간 보기보다 최대 하루 더 거슬러 봄).{' '}
              {data.rangeDays * 24 === data.thresholds.windowHours
                ? '기준 이상인 행은 빨갛게 표시합니다.'
                : `${rangeLabel(Math.max(1, Math.round(data.thresholds.windowHours / 24)))} 보기에서 기준 초과 행이 표시됩니다.`}
            </p>
          )}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <RankTable
              title="크레딧 과다 소비 TOP"
              rows={data.topConsumers}
              valueKey="consumed"
              valueLabel="소비"
              total={data.topConsumersTotal}
              threshold={
                data.thresholds && data.rangeDays * 24 === data.thresholds.windowHours
                  ? data.thresholds.consume
                  : undefined
              }
            />
            <RankTable
              title="무료 크레딧 과다 수령 TOP"
              rows={data.topGranted}
              valueKey="granted"
              valueLabel="수령 (가입 보너스 제외)"
              total={data.topGrantedTotal}
              threshold={
                data.thresholds && data.rangeDays * 24 === data.thresholds.windowHours
                  ? data.thresholds.freeGrant
                  : undefined
              }
            />
          </div>
        </>
      ) : null}
      <p className="mt-6 text-[12px] text-stone-400">
        이메일을 누르면 유저 상세(활동·결제 타임라인)가 열립니다. 무료 수령은 가입 보너스를 빼고,
        환불로 회수된 크레딧도 뺀 값입니다. &lsquo;운영자 지급&rsquo;은 관리자가 크레딧 지급
        화면에서 준 크레딧(감사로그에 기록)입니다.
        {data && (data.signupOnlyCount ?? 0) > 0
          ? ` 가입 보너스만 받은 ${num(data.signupOnlyCount)}명은 목록에서 뺐습니다.`
          : ''}
      </p>
    </div>
  )
}
