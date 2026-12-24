'use client'

import { useState } from 'react'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'

interface Step {
  key: string
  label: string
  count: number
  fromPrev: number
  fromStart: number
}
interface FunnelData {
  rangeDays: number
  steps: Step[]
  retention?: { returned: number; rate: number; eligible?: number; pending?: number }
}

function num(n: number): string {
  return n.toLocaleString('ko-KR')
}

export default function FunnelClient() {
  const [days, setDays] = useState(30)
  const { data, stale, loading, error, reload } = useAdminLoad<FunnelData>(
    `/api/admin/funnel?days=${days}`,
    (d) => Array.isArray(d.steps)
  )

  const top = data?.steps[0]?.count || 0

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">전환 퍼널</h1>
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            최근 {days}일 안에 가입한 사람들이 첫 리딩과 첫 결제까지 갔는지, 다시 왔는지 봐요.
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
          what="가입 뒤의 기록을"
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
      ) : top === 0 ? (
        <EmptyBox>
          <p className="font-semibold text-stone-800">이 기간에는 가입한 사람이 없어요.</p>
          <p className="mt-2">누가 가입하면 첫 리딩과 첫 결제까지 얼마나 가는지 여기에 보여요.</p>
        </EmptyBox>
      ) : (
        <div className="space-y-3">
          {data.steps.map((s, i) => {
            const width = top > 0 ? Math.max((s.count / top) * 100, 3) : 3
            return (
              <div
                key={s.key}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-stone-700">
                    {i + 1}. {s.label}
                  </span>
                  <span className="font-mono text-xl font-semibold tabular-nums text-stone-900">
                    {num(s.count)}명
                  </span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-stone-800"
                    style={{ width: `${width}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-[12px] text-stone-400">
                  <span>가입 대비 {s.fromStart}%</span>
                  {i > 0 && <span>직전 단계 대비 {s.fromPrev}%</span>}
                </div>
              </div>
            )
          })}
          {data.retention && (
            <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-base font-medium text-indigo-900">다시 온 사람</span>
                <span className="font-mono text-xl font-semibold tabular-nums text-indigo-900">
                  {num(data.retention.returned)}명
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-500"
                  style={{ width: `${Math.max(data.retention.rate, 3)}%` }}
                />
              </div>
              <p className="mt-2 text-base leading-relaxed text-indigo-900">
                가입하고 하루가 지난 뒤에 다시 와서 타로나 상담을 쓴 사람이에요.{' '}
                {data.retention.eligible === undefined
                  ? `가입한 사람 가운데 ${data.retention.rate}%예요.`
                  : data.retention.eligible === 0
                    ? '가입한 지 하루가 지난 사람이 없어서 아직 비율이 없어요.'
                    : `가입한 지 하루가 지난 ${num(data.retention.eligible)}명 가운데 ${data.retention.rate}%예요.`}
              </p>
              {!!data.retention.pending && (
                <p className="mt-1 text-base leading-relaxed text-indigo-900">
                  가입한 지 하루가 안 된 {num(data.retention.pending)}명은 아직 세지 않았어요.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
