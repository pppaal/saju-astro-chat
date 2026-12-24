'use client'

// 최근 에이전트·버튼 동작 20건(AdminAuditLog, targetType social_agent). 에이전트가 시도한 쓰기
// 도구는 실패도 남으므로, 무엇을 하려 했는지 운영자가 한눈에 볼 수 있다.

import { auditActionLabel } from '@/lib/admin/auditActions'
import type { AgentActionView } from '@/lib/social/agent/contract'
import { formatKst } from '../labels'

function shortEmail(email: string): string {
  const at = email.indexOf('@')
  return at > 0 ? email.slice(0, at) : email
}

/** unread — 아직 못 읽었을 때 '없다' 대신 보일 문장(불러오는 중이거나 실패했을 때). */
export default function RecentActions({
  actions,
  unread,
}: {
  actions: AgentActionView[]
  unread?: string | null
}) {
  return (
    <section
      aria-label="최근 동작"
      className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm"
    >
      <p className="mb-2 text-base font-semibold text-stone-600">🧾 최근 동작</p>
      {actions.length === 0 ? (
        <p className="text-base text-stone-500">{unread ?? '아직 기록이 없어요.'}</p>
      ) : (
        <ul className="max-h-80 space-y-1.5 overflow-y-auto">
          {actions.map((a, i) => (
            <li
              key={`${a.at}:${a.action}:${i}`}
              className={`rounded-lg px-2.5 py-1.5 text-base ${a.success ? 'bg-stone-50' : 'bg-rose-50'}`}
            >
              <div className="flex flex-wrap items-center gap-1.5 text-base text-stone-500">
                <span>{formatKst(a.at)}</span>
                <span title={a.adminEmail}>{shortEmail(a.adminEmail)}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-medium ${
                    a.via === 'agent' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {a.via === 'agent' ? 'AI 비서' : '버튼'}
                </span>
                {!a.success ? (
                  <span className="font-bold text-rose-600" aria-label="실패">
                    ✕
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 break-words text-stone-800">
                {a.summaryKo || auditActionLabel(a.action)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
