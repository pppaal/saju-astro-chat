'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { STACK } from '../phoneTable'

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
  empty,
  total,
  threshold,
}: {
  title: string
  rows: Row[]
  valueKey: 'consumed' | 'granted'
  valueLabel: string
  /** 목록이 비었을 때 무엇이 없는지 한 문장. */
  empty: string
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
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-base font-semibold uppercase tracking-wide text-stone-500">{title}</h2>
        {capNote && <span className="text-base text-stone-500">{capNote}</span>}
      </div>
      {rows.length === 0 ? (
        <EmptyBox>{empty}</EmptyBox>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className={STACK.table}>
            <thead className={STACK.head}>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="px-4 py-2 font-medium">#</th>
                <th className="px-4 py-2 font-medium">이메일</th>
                <th className="px-4 py-2 font-medium">이름</th>
                <th className="px-4 py-2 text-right font-medium">{valueLabel}</th>
              </tr>
            </thead>
            <tbody className={STACK.body}>
              {rows.map((r, i) => {
                const over = typeof threshold === 'number' && (r[valueKey] ?? 0) >= threshold
                return (
                  <tr key={r.userId} className={`${STACK.row} ${over ? 'bg-rose-50' : ''}`}>
                    <td className="text-stone-500 sm:px-4 sm:py-2">{i + 1}</td>
                    <td className="min-w-0 flex-1 basis-3/4 font-mono text-stone-700 sm:px-4 sm:py-2">
                      <Link
                        href={`/admin/users?q=${encodeURIComponent(r.userId)}`}
                        className="inline-flex min-h-[44px] items-center break-all underline decoration-stone-300 hover:text-stone-900 sm:min-h-0 sm:break-normal"
                      >
                        {r.email || r.userId}
                      </Link>
                    </td>
                    <td className="min-w-0 flex-1 basis-1/3 text-stone-600 sm:px-4 sm:py-2">
                      {r.name || '—'}
                    </td>
                    <td
                      data-label={valueKey === 'consumed' ? '소비' : '수령'}
                      className={`${STACK.label} max-w-full text-right font-mono font-semibold tabular-nums text-stone-900 before:font-normal sm:whitespace-nowrap sm:px-4 sm:py-2`}
                    >
                      {over && (
                        <span className="mr-1 rounded-full bg-rose-100 px-1.5 py-0.5 font-sans font-medium text-rose-700">
                          기준 초과
                        </span>
                      )}
                      {num(r[valueKey])}
                      {valueKey === 'consumed' && (r.serviceRefunded ?? 0) > 0 && (
                        <span className="block font-sans font-normal text-stone-500">
                          오류 환급 {num(r.serviceRefunded)}
                        </span>
                      )}
                      {valueKey === 'granted' && r.grantBreakdown && (
                        <span className="block font-sans font-normal text-stone-500">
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

export default function AnomaliesClient({ initialDays = 30 }: { initialDays?: number } = {}) {
  const [days, setDays] = useState(initialDays)
  const { data, stale, loading, error, reload } = useAdminLoad<AnomalyData>(
    `/api/admin/anomalies?days=${days}`,
    (d) => Array.isArray(d.topConsumers) && Array.isArray(d.topGranted)
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">이상징후</h1>
          <p className="mt-1 text-sm text-stone-500">
            크레딧 과다 소비·무료 과다 수령 상위 · 최근 {rangeLabel(days)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={reload}
            disabled={loading}
            className="whitespace-nowrap rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            {loading ? '새로고침 중…' : '새로고침'}
          </button>
        </div>
      </div>

      {error && (
        <FailedBox
          what="크레딧 기록을"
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
        <>
          {data.thresholds && (
            <p className="mb-4 rounded-xl border border-stone-200 bg-white px-4 py-3 text-base leading-relaxed text-stone-700">
              자동 경보 기준: {data.thresholds.windowHours}시간 안에 크레딧을{' '}
              <b className="font-mono">{num(data.thresholds.consume)}</b> 이상 쓰거나 무료로{' '}
              <b className="font-mono">{num(data.thresholds.freeGrant)}</b> 이상 받은 사람이 있으면
              알림을 켠 휴대폰으로 알려 드려요. 하루에 한 번 확인하고, 하루 전 일까지 봐요.{' '}
              {data.rangeDays * 24 === data.thresholds.windowHours
                ? '기준을 넘은 줄은 빨갛게 보여요.'
                : `기준을 넘은 줄은 ${rangeLabel(Math.max(1, Math.round(data.thresholds.windowHours / 24)))} 보기에서 빨갛게 보여요.`}{' '}
              <Link href="/admin/push" className="py-2.5 font-medium underline underline-offset-2">
                알림이 켜져 있는지 보기
              </Link>
            </p>
          )}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <RankTable
              title="크레딧 과다 소비 TOP"
              rows={data.topConsumers}
              valueKey="consumed"
              valueLabel="소비"
              empty="이 기간에는 크레딧을 쓴 사람이 없어요."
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
              empty="이 기간에는 가입 보너스 말고 무료 크레딧을 받은 사람이 없어요."
              total={data.topGrantedTotal}
              threshold={
                data.thresholds && data.rangeDays * 24 === data.thresholds.windowHours
                  ? data.thresholds.freeGrant
                  : undefined
              }
            />
          </div>
        </>
      )}
      <p className="mt-6 text-base leading-relaxed text-stone-600">
        이메일을 누르면 그 사람이 한 일과 결제를 볼 수 있어요. 무료 수령에는 가입 보너스와, 환불할
        때 다시 거둔 크레딧을 넣지 않았어요. &lsquo;운영자 지급&rsquo;은 크레딧 지급 화면에서 직접
        준 크레딧이에요. 감사로그에도 남아 있어요.
        {data && (data.signupOnlyCount ?? 0) > 0
          ? ` 가입 보너스만 받은 ${num(data.signupOnlyCount)}명은 이 목록에 없어요.`
          : ''}
      </p>
    </div>
  )
}
