'use client'

// 소셜 성과 보강 패널 — 주간 브리핑 카드(이번 주 베스트/아쉬운 글·링크 클릭 추세·광고 후보),
// 최근 7일 게시물 지표 표(도달·저장·프로필 링크 탭·도달 대비 공유/좋아요, 공유율 순),
// Threads 계정 표(팔로워·링크 클릭, 14일). 데이터는 GET /api/admin/social/insights —
// 저장된 지표에서 서버가 계산한 숫자만 보여 준다(차트 라이브러리 없음, 표만).

import type { BoostResult } from '@/lib/social/boost'
import type { LearningRow } from '@/lib/social/learn'
import type { ThreadsAccountSnapshot } from '@/lib/social/threadsAccount'
import type { WeeklyBrief } from '@/lib/social/weeklyBrief'

const PLATFORM_KO: Record<string, string> = { instagram: '인스타', threads: '쓰레드' }

const dash = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en-US') : '—'

function BoostPlanDetails({ boost }: { boost: BoostResult }) {
  if (!boost.ok) return null
  const p = boost.plan
  return (
    <details className="mt-2 text-xs text-stone-600">
      <summary className="cursor-pointer font-medium text-stone-700">
        광고 테스트 안 보기 (직접 Meta 광고 관리자에서 — 여기서는 광고를 만들지 않아요)
      </summary>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
        <li>
          예산 하루 ${p.dailyBudgetUsd.min}–{p.dailyBudgetUsd.max} · {p.days.min}–{p.days.max}일
          (최대 ${p.maxTotalUsd})
        </li>
        <li>
          대상: 미국 {p.audience.ageMin}–{p.audience.ageMax}세 · 관심사{' '}
          {p.audience.interests.join(', ')}
        </li>
        <li className="break-all">
          링크: <code>{p.link}</code>
        </li>
        {p.stopRules.map((r) => (
          <li key={r}>{r}</li>
        ))}
        {p.notes.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </details>
  )
}

export function WeeklyBriefCard({ brief }: { brief: WeeklyBrief }) {
  return (
    <div
      className="mb-6 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3"
      data-testid="weekly-brief"
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700">
        📋 이번 주 브리핑
      </p>
      <ul className="mt-1.5 space-y-1 text-sm text-stone-800">
        {brief.linesKo.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      <BoostPlanDetails boost={brief.boost} />
    </div>
  )
}

export function PostMetricsTable({ rows }: { rows: LearningRow[] }) {
  if (rows.length === 0) return null
  return (
    <div className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        📊 게시물 지표 — 최근 7일, 도달(쓰레드는 조회) 1천당 공유 순
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs" data-testid="post-metrics-table">
          <thead className="text-stone-500">
            <tr>
              <th className="py-1 pr-2 font-medium">날짜</th>
              <th className="py-1 pr-2 font-medium">플랫폼</th>
              <th className="py-1 pr-2 font-medium">후크</th>
              <th className="py-1 pr-2 text-right font-medium">조회</th>
              <th className="py-1 pr-2 text-right font-medium">도달</th>
              <th className="py-1 pr-2 text-right font-medium">좋아요</th>
              <th className="py-1 pr-2 text-right font-medium">공유</th>
              <th className="py-1 pr-2 text-right font-medium">저장</th>
              <th className="py-1 pr-2 text-right font-medium">링크 탭</th>
              <th className="py-1 pr-2 text-right font-medium">공유/1천</th>
              <th className="py-1 text-right font-medium">좋아요/1천</th>
            </tr>
          </thead>
          <tbody className="text-stone-800">
            {rows.map((r) => (
              <tr key={`${r.platform}:${r.postId}`} className="border-t border-stone-100">
                <td className="py-1 pr-2 whitespace-nowrap">{r.date.slice(5)}</td>
                <td className="py-1 pr-2 whitespace-nowrap">
                  {PLATFORM_KO[r.platform] ?? r.platform}
                  {r.mediaKind !== 'unknown' ? (
                    <span className="ml-1 text-stone-400">{r.mediaKind}</span>
                  ) : null}
                </td>
                <td className="max-w-[240px] truncate py-1 pr-2" title={r.hook}>
                  {r.url ? (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 underline"
                    >
                      {r.hook}
                    </a>
                  ) : (
                    r.hook
                  )}
                </td>
                <td className="py-1 pr-2 text-right">{dash(r.views)}</td>
                <td className="py-1 pr-2 text-right">{dash(r.reach)}</td>
                <td className="py-1 pr-2 text-right">{dash(r.likes)}</td>
                <td className="py-1 pr-2 text-right">{dash(r.reposts)}</td>
                <td className="py-1 pr-2 text-right">{dash(r.saves)}</td>
                <td className="py-1 pr-2 text-right">{dash(r.profileLinkTaps)}</td>
                <td className="py-1 pr-2 text-right font-semibold">{dash(r.sharesPer1k)}</td>
                <td className="py-1 text-right">{dash(r.likesPer1k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[11px] text-stone-400">
        — 는 아직 모르는 값(도달이 100 미만이거나 이전 방식으로 모은 지표). 링크 탭은 인스타 피드
        게시물의 프로필 링크 탭이에요.
      </p>
    </div>
  )
}

export function ThreadsAccountTable({ rows }: { rows: ThreadsAccountSnapshot[] }) {
  if (rows.length === 0) return null
  return (
    <div className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
        🧵 쓰레드 계정 — 팔로워·링크 클릭 (하루 한 번 저장, 최근 14일)
      </p>
      <div className="overflow-x-auto">
        <table
          className="w-full min-w-[480px] text-left text-xs"
          data-testid="threads-account-table"
        >
          <thead className="text-stone-500">
            <tr>
              <th className="py-1 pr-2 font-medium">날짜</th>
              <th className="py-1 pr-2 text-right font-medium">팔로워</th>
              <th className="py-1 pr-2 text-right font-medium">링크 클릭(24시간)</th>
              <th className="py-1 font-medium">많이 눌린 링크</th>
            </tr>
          </thead>
          <tbody className="text-stone-800">
            {rows.map((s) => (
              <tr key={s.date} className="border-t border-stone-100">
                <td className="py-1 pr-2 whitespace-nowrap">{s.date.slice(5)}</td>
                <td className="py-1 pr-2 text-right">{dash(s.followers)}</td>
                <td className="py-1 pr-2 text-right">{dash(s.clicks)}</td>
                <td className="max-w-[320px] truncate py-1" title={s.clicksByLink[0]?.url ?? ''}>
                  {s.clicksByLink[0]
                    ? `${s.clicksByLink[0].url} (${s.clicksByLink[0].clicks})`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
