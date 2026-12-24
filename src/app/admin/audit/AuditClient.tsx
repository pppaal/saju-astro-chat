'use client'

import { useState } from 'react'
import Link from 'next/link'
import { auditActionLabel } from '@/lib/admin/auditActions'
import { formatKstDateTime } from '@/lib/admin/formatKst'
import { EmptyBox, FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { STACK } from '../phoneTable'
import { auditDetails, auditFailure, auditUserId, type AuditLog } from './auditDetails'

interface AuditData {
  rangeDays: number
  totalLogs: number
  actionBreakdown: { action: string; count: number }[]
  recentLogs: AuditLog[]
}

function fmt(n: number): string {
  return n.toLocaleString('ko-KR')
}

/** 이름이 같은 것(목록에 없는 옛 코드는 모두 '기타 작업')은 한 줄로 더한다. */
function countByName(rows: AuditData['actionBreakdown']): [name: string, count: number][] {
  const byName = new Map<string, number>()
  for (const { action, count } of rows) {
    const name = auditActionLabel(action)
    byName.set(name, (byName.get(name) ?? 0) + count)
  }
  return [...byName].sort((a, b) => b[1] - a[1])
}

export default function AuditClient() {
  const [days, setDays] = useState(30)
  const { data, stale, loading, error, reload } = useAdminLoad<AuditData>(
    `/api/admin/audit-log?days=${days}`,
    (d) => Array.isArray(d.recentLogs) && Array.isArray(d.actionBreakdown)
  )

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900">감사로그</h1>
          <p className="mt-1 text-base leading-relaxed text-stone-600">
            관리 화면에서 누른 버튼과 AI가 한 일을 적어 둔 곳이에요. 최근 {days}일
            {data && !stale ? ` · 모두 ${fmt(data.totalLogs)}건` : ''}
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
          what="기록을"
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
      ) : data.recentLogs.length === 0 ? (
        <EmptyBox>
          <p className="font-semibold text-stone-800">최근 {days}일 동안 남은 기록이 없어요.</p>
          <p className="mt-2">
            크레딧을 주거나 글을 승인하는 것처럼 무언가를 바꾸는 버튼을 누르면 여기에 적혀요.
          </p>
        </EmptyBox>
      ) : (
        <>
          {data.actionBreakdown.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
                무엇을 몇 번 했는지
              </h2>
              <div className="flex flex-wrap gap-2">
                {countByName(data.actionBreakdown).map(([name, count]) => (
                  <span
                    key={name}
                    className="rounded-full border border-stone-200 bg-white px-3 py-1 text-base text-stone-600"
                  >
                    {name}{' '}
                    <span className="font-mono tabular-nums text-stone-900">{fmt(count)}</span>
                  </span>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
              최근 기록
              {data.totalLogs > data.recentLogs.length
                ? ` (총 ${fmt(data.totalLogs)}건 중 최근 ${fmt(data.recentLogs.length)}건 표시)`
                : ''}
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <table className={STACK.table}>
                <thead className={STACK.head}>
                  <tr className="border-b border-stone-200 text-left text-stone-500">
                    <th className="px-4 py-2 font-medium">일시</th>
                    <th className="px-4 py-2 font-medium">관리자</th>
                    <th className="px-4 py-2 font-medium">한 일</th>
                    <th className="px-4 py-2 font-medium">상세</th>
                    <th className="px-4 py-2 text-center font-medium">결과</th>
                  </tr>
                </thead>
                <tbody className={STACK.body}>
                  {data.recentLogs.map((l) => (
                    <LogRow key={l.id} log={l} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function LogRow({ log: l }: { log: AuditLog }) {
  const uid = auditUserId(l)
  const paymentId = l.targetType === 'bonus_credit_purchase' ? l.targetId : null
  const failure = auditFailure(l)
  return (
    <tr className={`${STACK.row} sm:align-top`}>
      <td className="order-3 text-stone-500 sm:px-4 sm:py-2">{formatKstDateTime(l.createdAt)}</td>
      <td className="order-4 break-all font-mono text-stone-700 sm:break-normal sm:px-4 sm:py-2">
        {l.adminEmail}
      </td>
      <td
        className="order-1 min-w-0 flex-1 basis-1/2 text-base font-medium text-stone-800 sm:whitespace-nowrap sm:px-4 sm:py-2 sm:font-normal"
        title={l.action}
      >
        {auditActionLabel(l.action)}
      </td>
      <td
        className="order-5 w-full text-base text-stone-600 empty:hidden sm:w-auto sm:min-w-[220px] sm:px-4 sm:py-2 sm:empty:table-cell"
        title={l.targetId ?? undefined}
      >
        {auditDetails(l)}
        {failure && (
          <div className="text-rose-800">
            {failure.text}
            {failure.raw && (
              <details className="text-stone-500">
                <summary className="flex min-h-[44px] cursor-pointer items-center underline underline-offset-2">
                  고칠 때 필요한 원래 글
                </summary>
                <p className="break-all font-mono text-[12px]">{failure.raw}</p>
              </details>
            )}
          </div>
        )}
        {(paymentId || uid) && (
          <span className="flex flex-wrap items-center gap-x-3 text-[12px] text-stone-400">
            {paymentId && <span className="break-all font-mono">{paymentId}</span>}
            {uid && (
              <Link
                href={`/admin/users?q=${encodeURIComponent(uid)}`}
                className="inline-flex min-h-[44px] items-center text-base text-stone-600 underline underline-offset-2 hover:text-stone-900 sm:min-h-0"
              >
                유저 보기
              </Link>
            )}
          </span>
        )}
      </td>
      <td className="order-2 sm:px-4 sm:py-2 sm:text-center">
        <span
          className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-medium ${
            l.success ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
          }`}
        >
          {l.success ? '성공' : '실패'}
        </span>
      </td>
    </tr>
  )
}
