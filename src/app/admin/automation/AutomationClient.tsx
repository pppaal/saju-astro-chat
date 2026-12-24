'use client'

// 자동화 상태 표 — 사이트가 스스로 하는 일마다 켜짐/부분/꺼짐과 까닭을 보여 준다.
// 이름·시간·설명은 서버(@/lib/admin/automationJobs, automationRows)가 쓴 말 그대로다.

import Link from 'next/link'
import { FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
import { STACK } from '../phoneTable'

type Health = 'on' | 'partial' | 'off'
interface AutomationStatus {
  id: string
  label: string
  /** cron — 정해진 시간에, webhook — 일이 생길 때 */
  kind: 'cron' | 'webhook'
  schedule: string
  health: Health
  detail: string
}

const HEALTH_STYLE: Record<Health, string> = {
  on: 'bg-emerald-100 text-emerald-800',
  partial: 'bg-amber-100 text-amber-800',
  off: 'bg-stone-200 text-stone-600',
}
const HEALTH_LABEL: Record<Health, string> = { on: '켜짐', partial: '부분', off: '꺼짐' }
const KIND_LABEL: Record<AutomationStatus['kind'], string> = {
  cron: '정해진 시간',
  webhook: '일이 생길 때',
}

export default function AutomationClient() {
  // 자동 작업은 늘 있다 — 빈 목록이 오면 '0·0·0'이 아니라 불러오지 못한 것으로 다룬다.
  const { data, loading, error, reload } = useAdminLoad<{ automations: AutomationStatus[] }>(
    '/api/admin/automation-status',
    (d) => Array.isArray(d.automations) && d.automations.length > 0
  )
  const rows = data?.automations ?? []

  const counts = rows.reduce(
    (a, r) => ({ ...a, [r.health]: (a[r.health] ?? 0) + 1 }),
    {} as Record<Health, number>
  )

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-stone-900">자동화 상태</h1>
        <p className="mt-1 text-base leading-relaxed text-stone-600">
          사이트가 스스로 하는 일과 그 시간이에요.{' '}
          <span className="whitespace-nowrap">&lsquo;켜짐&rsquo;은</span> 할 준비가 다 되어 있다는
          뜻이에요.
        </p>
      </div>

      {error && (
        <FailedBox
          what="자동화 상태를"
          reason={error}
          onRetry={reload}
          retrying={loading}
          hasOlder={!!data}
        />
      )}

      {!data ? (
        error ? null : (
          <LoadingBox />
        )
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-base">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-medium text-emerald-800">
              켜짐 {counts.on ?? 0}
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-800">
              부분 {counts.partial ?? 0}
            </span>
            <span className="rounded-full bg-stone-200 px-2.5 py-1 font-medium text-stone-600">
              꺼짐 {counts.off ?? 0}
            </span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className={STACK.table}>
              <thead
                className={`${STACK.head} border-b border-stone-200 bg-stone-50 text-left text-stone-500`}
              >
                <tr>
                  <th className="px-4 py-3 font-medium">자동화</th>
                  <th className="px-4 py-3 font-medium">유형</th>
                  <th className="px-4 py-3 font-medium">주기</th>
                  <th className="px-4 py-3 font-medium">상태</th>
                  <th className="px-4 py-3 font-medium">설명</th>
                </tr>
              </thead>
              <tbody className={STACK.body}>
                {rows.map((r) => (
                  <tr key={r.id} className={STACK.row}>
                    <td className="order-1 min-w-0 flex-1 text-base font-medium text-stone-800 sm:px-4 sm:py-3 sm:align-top">
                      {r.label}
                    </td>
                    <td className="hidden whitespace-nowrap text-stone-500 sm:table-cell sm:px-4 sm:py-3 sm:align-top">
                      {KIND_LABEL[r.kind]}
                    </td>
                    <td className="order-3 w-full text-stone-500 sm:w-[11rem] sm:px-4 sm:py-3 sm:align-top">
                      {r.schedule}
                    </td>
                    <td className="order-2 sm:px-4 sm:py-3 sm:align-top">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-base font-semibold ${HEALTH_STYLE[r.health]}`}
                      >
                        {HEALTH_LABEL[r.health]}
                      </span>
                    </td>
                    <td className="order-4 w-full text-base leading-relaxed text-stone-700 sm:w-1/2 sm:px-4 sm:py-3 sm:align-top">
                      {r.detail}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-base leading-relaxed text-stone-600">
            &lsquo;부분&rsquo;은 되기는 하지만 빠진 것이 있다는 뜻이에요. 무엇이 빠졌는지는 설명에
            있어요. 휴대폰 알림은{' '}
            <Link href="/admin/push" className="py-2.5 font-medium underline underline-offset-2">
              푸시 진단
            </Link>
            에서 확인해 주세요.
          </p>
        </>
      )}
    </div>
  )
}
