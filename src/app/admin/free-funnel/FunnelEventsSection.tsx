'use client'

// 결제 길목 이벤트(FunnelEvent, 영구 저장) — 미국 동부(ET) 하루 단위 유형별 건수.
// 위: 로그인 안내 → 크레딧 소진 → 무료 1개 남음 안내/클릭 → (모달) 스타터 제안/클릭 →
//     결제창 이동 → 결제 완료 도착.
// 아래: 무료 퍼널 비콘(유료 버튼 클릭·공유 등) — 예전엔 서버 메모리에만 있어 재시작마다 사라졌다.

import { STORE_NOT_READY } from '../adminErrorMessages'
import { FailedBox, LoadingBox, useAdminLoad } from '../LoadState'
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
  'integrated_report.viewed': '통합 리포트 결과를 봄',
  'compat_free.report_viewed': '무료 궁합 결과를 봄',
  'tarot.daily.drawn': '오늘의 타로 카드를 봄',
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
  const { data, stale, loading, error, reload } = useAdminLoad<EventsData>(
    `/api/admin/funnel-events?days=${days}`,
    (d) => Array.isArray(d.days) && Array.isArray(d.types)
  )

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
      <h2 className="mb-1 text-base font-semibold uppercase tracking-wide text-stone-500">
        결제 길목 (미국 동부 하루 기준)
      </h2>
      <p className="mb-3 text-base leading-relaxed text-stone-600">
        지우지 않고 따로 적어 두는 기록이에요. 로그인한 사람은 계정으로, 아닌 사람은 그날의
        브라우저로 세요. 2026년 12월부터 있어요.
      </p>

      {error && (
        <FailedBox
          what="결제 길목 기록을"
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
          what="결제 길목 기록을"
          reason={STORE_NOT_READY}
          onRetry={reload}
          retrying={loading}
        />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[960px] text-base">
              <thead>
                <tr className="border-b border-stone-100 text-left text-stone-500">
                  <th className="px-3 py-2 font-medium">날짜</th>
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
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-stone-600">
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
                <tr className="border-t border-stone-200 bg-stone-50">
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
            <table className="w-full min-w-[760px] text-base">
              <thead>
                <tr className="border-b border-stone-100 text-left text-stone-500">
                  <th className="px-3 py-2 font-medium">무료 달력 · 2027 단계</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-medium">합계</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-medium">사람</th>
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
              className="border-t border-stone-100 px-3 py-2 text-base leading-relaxed text-stone-600"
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
              <span className="block text-stone-600">
                한 사람이 같은 탭에서 여러 번 봐도 한 번만 세요. 저장된 생일로 바로 온 사람은 생일
                폼을 거치지 않아서 내 달력에만 세요.
              </span>
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full min-w-[760px] text-base">
              <thead>
                <tr className="border-b border-stone-100 text-left text-stone-500">
                  <th className="px-3 py-2 font-medium">무료 화면에서 한 일</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-medium">합계</th>
                  <th className="whitespace-nowrap px-3 py-2 text-right font-medium">사람</th>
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
                    <td colSpan={3 + recent.length} className="px-3 py-4 text-base text-stone-600">
                      이 기간에는 아직 기록이 없어요.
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
      )}
    </section>
  )
}
