'use client'

// 결제 길목 이벤트(FunnelEvent, 영구 저장) — 미국 동부(ET) 하루 단위 유형별 건수.
// 위: 로그인 안내 → 크레딧 소진 → 무료 1개 남음 안내/클릭 → (모달) 스타터 제안/클릭 →
//     결제창 이동 → 결제 완료 도착.
// 아래: 무료 퍼널 비콘(유료 버튼 클릭·공유 등) — 예전엔 서버 메모리에만 있어 재시작마다 사라졌다.

import { useEffect, useState } from 'react'
import {
  FUNNEL_EVENT_LABEL,
  FUNNEL_EVENT_TYPES,
  type FunnelEventType,
} from '@/lib/metrics/funnelEventTypes'
import { GROWTH_FUNNEL_EVENTS, GROWTH_FUNNEL_STEPS } from '@/lib/metrics/growthFunnelSteps'

interface TypeStats {
  type: string
  total: number
  people: number
  byDay: Record<string, number>
}
interface EventsData {
  timeZone: string
  today: string
  days: string[]
  types: TypeStats[]
  notReady?: boolean
}

const num = (n: number): string => n.toLocaleString('ko-KR')
const shortDay = (d: string): string => d.slice(5).replace('-', '/')

// 무료 퍼널 비콘 이름 → 사람이 읽는 라벨. 모르는 이름은 그대로.
const BEACON_LABEL: Record<string, string> = {
  'integrated_report.counselor_cta': '통합 리포트 → 상담사 버튼',
  'compat_free.counselor_cta': '무료 궁합 → 상담사 버튼',
  'integrated_report.viewed': '통합 리포트 결과 노출',
  'compat_free.report_viewed': '무료 궁합 결과 노출',
  'referral.invite_clicked': '친구 초대 클릭',
  'referral.link_clicked': '초대 링크 클릭(친구)',
  'destiny.counselor_cta': '인생 흐름 → 상담사 버튼',
  'destiny.counselor_question': '인생 흐름 → 추천 질문',
  'calendar.counselor_cta': '캘린더 → 상담사 버튼',
  'calendar.counselor_question': '캘린더 → 추천 질문',
  'calendar.counselor_day': '캘린더 → 그날 상담',
  ...Object.fromEntries(GROWTH_FUNNEL_STEPS.map((s) => [s.event, s.label])),
}

/** a ÷ b 를 % 로(분모 0 이면 '—'). */
const pctOf = (a: number, b: number): string =>
  b > 0 ? `${Math.round((a / b) * 1000) / 10}%` : '—'

const isPaywall = (t: string): t is FunnelEventType =>
  (FUNNEL_EVENT_TYPES as readonly string[]).includes(t)

export default function FunnelEventsSection({ days }: { days: number }) {
  const [data, setData] = useState<EventsData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setError(null)
    fetch(`/api/admin/funnel-events?days=${days}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => null)
        if (!res.ok) throw new Error(json?.error?.message || `HTTP ${res.status}`)
        if (!cancelled) setData((json?.data ?? json) as EventsData)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : '알 수 없는 오류')
      })
    return () => {
      cancelled = true
    }
  }, [days])

  const byType = new Map((data?.types ?? []).map((t) => [t.type, t]))
  // 달력 · 2027 단계는 아래 고정 표에서 — 일반 비콘 표엔 나머지만.
  const beacons = (data?.types ?? []).filter(
    (t) => !isPaywall(t.type) && !GROWTH_FUNNEL_EVENTS.has(t.type)
  )
  // 단계 비율은 사람 수(그날 익명 해시 · 로그인 id 의 COUNT DISTINCT)로 — 건수로 나누면 같은 사람이
  // 예시 달을 보고 돌아오거나 새로고침한 만큼 분모 · 분자가 부풀어 전환율이 틀어진다.
  const peopleOf = (e: string) => byType.get(e)?.people ?? 0
  const recent = (data?.days ?? []).slice(0, 7)

  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-stone-500">
        결제 길목 (미국 동부 하루 기준)
      </h2>
      <p className="mb-3 text-xs text-stone-400">
        DB 에 영구 저장되는 이벤트 건수예요. 사람 수는 로그인 사용자 id, 없으면 그날의 익명 해시로
        셉니다. 2026-12 배포 이후 기록부터 있어요.
      </p>

      {error && (
        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}
      {data?.notReady && (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
          이벤트 테이블을 준비 중이에요. 잠시 후 새로고침해 주세요.
        </div>
      )}

      {data ? (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <th className="px-3 py-2 font-medium">날짜 (ET)</th>
                  {FUNNEL_EVENT_TYPES.map((t) => (
                    <th key={t} className="px-3 py-2 text-right font-medium">
                      {FUNNEL_EVENT_LABEL[t]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d} className="border-b border-stone-50 last:border-0">
                    <td className="px-3 py-1.5 font-mono text-xs text-stone-600">
                      {shortDay(d)}
                      {d === data.today ? ' (오늘)' : ''}
                    </td>
                    {FUNNEL_EVENT_TYPES.map((t) => (
                      <td key={t} className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {num(byType.get(t)?.byDay[d] ?? 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-stone-200 bg-stone-50 text-xs">
                  <td className="px-3 py-2 font-medium text-stone-600">합계 · 사람</td>
                  {FUNNEL_EVENT_TYPES.map((t) => (
                    <td key={t} className="px-3 py-2 text-right font-mono tabular-nums">
                      {num(byType.get(t)?.total ?? 0)}
                      <span className="text-stone-400"> · {num(byType.get(t)?.people ?? 0)}</span>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>

          <div
            className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm"
            data-testid="growth-steps"
          >
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <th className="px-3 py-2 font-medium">무료 달력 · 2027 단계</th>
                  <th className="px-3 py-2 text-right font-medium">합계</th>
                  <th className="px-3 py-2 text-right font-medium">사람</th>
                  {recent.map((d) => (
                    <th key={d} className="px-3 py-2 text-right font-medium">
                      {shortDay(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GROWTH_FUNNEL_STEPS.map((s) => {
                  const t = byType.get(s.event)
                  return (
                    <tr key={s.event} className="border-b border-stone-50 last:border-0">
                      <td className="truncate px-3 py-1.5 text-stone-700" title={s.event}>
                        {s.label}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {num(t?.total ?? 0)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-stone-500">
                        {num(t?.people ?? 0)}
                      </td>
                      {recent.map((d) => (
                        <td key={d} className="px-3 py-1.5 text-right font-mono tabular-nums">
                          {num(t?.byDay[d] ?? 0)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p
              className="border-t border-stone-100 px-3 py-2 text-xs text-stone-500"
              data-testid="growth-ratios"
            >
              사람 기준 — 내 달력 ÷ 달력 폼{' '}
              <b className="font-mono">
                {pctOf(peopleOf('calendar.shown'), peopleOf('calendar.form_view'))}
              </b>{' '}
              · 2027 미리보기 ÷ 2027 폼{' '}
              <b className="font-mono">
                {pctOf(peopleOf('year.preview_view'), peopleOf('year.form_view'))}
              </b>{' '}
              · 열기 ÷ 미리보기{' '}
              <b className="font-mono">
                {pctOf(peopleOf('year.unlock_click'), peopleOf('year.preview_view'))}
              </b>
              <span className="block text-stone-400">
                보임 · 폼은 한 탭에 한 번만 셉니다. 저장된 생일로 바로 온 사람은 폼 없이 내 달력에만
                잡혀요.
              </span>
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                  <th className="px-3 py-2 font-medium">무료 퍼널 비콘</th>
                  <th className="px-3 py-2 text-right font-medium">합계</th>
                  <th className="px-3 py-2 text-right font-medium">사람</th>
                  {recent.map((d) => (
                    <th key={d} className="px-3 py-2 text-right font-medium">
                      {shortDay(d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {beacons.length === 0 ? (
                  <tr>
                    <td colSpan={3 + recent.length} className="px-3 py-4 text-stone-500">
                      아직 기록이 없어요.
                    </td>
                  </tr>
                ) : (
                  beacons.map((t) => (
                    <tr key={t.type} className="border-b border-stone-50 last:border-0">
                      <td className="truncate px-3 py-1.5 text-stone-700" title={t.type}>
                        {BEACON_LABEL[t.type] ?? t.type}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {num(t.total)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-stone-500">
                        {num(t.people)}
                      </td>
                      {recent.map((d) => (
                        <td key={d} className="px-3 py-1.5 text-right font-mono tabular-nums">
                          {num(t.byDay[d] ?? 0)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : !error ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
          불러오는 중…
        </div>
      ) : null}
    </section>
  )
}
