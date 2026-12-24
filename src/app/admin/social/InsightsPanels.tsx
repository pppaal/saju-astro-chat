'use client'

// 소셜 성과 보강 패널 — 주간 브리핑 카드(이번 주 베스트/아쉬운 글·링크 클릭 추세·광고 후보),
// 최근 7일 게시물 지표 표(도달·저장·프로필 링크 탭·도달 대비 공유/좋아요, 공유율 순),
// Threads 계정 표(팔로워·링크 클릭, 14일). 데이터는 GET /api/admin/social/insights —
// 저장된 지표에서 서버가 계산한 숫자만 보여 준다(차트 라이브러리 없음, 표만).

import { useState } from 'react'
import type { BoostResult } from '@/lib/social/boost'
import type { LearningRow } from '@/lib/social/learn'
import type { ThreadsAccountSnapshot } from '@/lib/social/threadsAccount'
import type { WeeklyBrief } from '@/lib/social/weeklyBrief'
import { STACK } from '../phoneTable'

const PLATFORM_KO: Record<string, string> = { instagram: '인스타', threads: '쓰레드' }
const MEDIA_KO: Record<string, string> = {
  text: '글',
  image: '사진',
  carousel: '여러 장',
  reel: '릴스',
}

const dash = (n: number | null | undefined) =>
  typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('en-US') : '—'

// 표의 칸 — 폰에서는 줄을 위아래로 쌓고(phoneTable), 숫자 앞에 제목을 붙인다.
const ROW = `${STACK.row} !px-0`
const CELL = 'sm:py-1 sm:pr-3'
const NUMBER = `${STACK.label} ${CELL} sm:text-right`

/** 폰에서 먼저 보여 주는 줄 수 — 다 펼쳐 두면 아래에 있는 오늘 글이 너무 멀어진다. */
const PHONE_ROWS = 3
const rowClass = (index: number, open: boolean) =>
  open || index < PHONE_ROWS ? ROW : `${ROW} hidden`

/** 폰에서만 보이는 단추 — 넓은 화면의 표에는 처음부터 모든 줄이 있다. unit 은 줄을 세는 말(개·일). */
function MoreRows({
  total,
  unit,
  open,
  onToggle,
}: {
  total: number
  unit: string
  open: boolean
  onToggle: () => void
}) {
  if (total <= PHONE_ROWS) return null
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="mt-2 w-full rounded-full border border-stone-300 bg-white px-4 py-2.5 text-base font-medium text-stone-700 sm:hidden"
    >
      {open ? '접기' : `${total - PHONE_ROWS}${unit} 더 보기`}
    </button>
  )
}

function BoostPlanDetails({ boost }: { boost: BoostResult }) {
  if (!boost.ok) return null
  const p = boost.plan
  return (
    <details className="mt-2 text-xs text-stone-600">
      <summary className="cursor-pointer py-2.5 text-base font-medium text-stone-700">
        광고 시험 계획 보기 (여기서는 광고를 만들지 않아요. Meta 광고 관리자에서 직접 해 주세요)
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
        {p.stopRulesKo.map((r) => (
          <li key={r}>{r}</li>
        ))}
        {p.notesKo.map((r) => (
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
      <p className="text-base font-semibold text-sky-800">📋 이번 주 브리핑</p>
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
  const [open, setOpen] = useState(false)
  if (rows.length === 0) return null
  return (
    <div className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-base font-semibold text-stone-600">
        📊 글마다 숫자 · 최근 7일 (1천 명이 볼 때 공유가 많은 순)
      </p>
      <div className="overflow-x-auto">
        <table className={`${STACK.table} text-left`} data-testid="post-metrics-table">
          <thead className={`${STACK.head} align-bottom text-stone-500`}>
            <tr>
              <th className={`${CELL} font-medium`}>날짜</th>
              <th className={`${CELL} font-medium`}>올린 곳</th>
              <th className={`${CELL} font-medium`}>글 첫 줄</th>
              <th className={`${CELL} text-right font-medium`}>조회</th>
              <th className={`${CELL} text-right font-medium`}>본 사람</th>
              <th className={`${CELL} text-right font-medium`}>좋아요</th>
              <th className={`${CELL} text-right font-medium`}>공유</th>
              <th className={`${CELL} text-right font-medium`}>저장</th>
              <th className={`${CELL} text-right font-medium`}>링크 누름</th>
              <th className={`${CELL} text-right font-medium`}>1천 명당 공유</th>
              <th className={`${CELL} text-right font-medium`}>1천 명당 좋아요</th>
            </tr>
          </thead>
          <tbody className={`${STACK.body} text-stone-800`}>
            {rows.map((r, i) => (
              <tr key={`${r.platform}:${r.postId}`} className={rowClass(i, open)}>
                <td className={`${CELL} whitespace-nowrap`}>{r.date.slice(5)}</td>
                <td className={`${CELL} whitespace-nowrap`}>
                  {PLATFORM_KO[r.platform] ?? r.platform}
                  {MEDIA_KO[r.mediaKind] ? (
                    <span className="ml-1 text-stone-500">{MEDIA_KO[r.mediaKind]}</span>
                  ) : null}
                </td>
                <td
                  className={`${CELL} order-first w-full sm:max-w-[200px] sm:truncate`}
                  title={r.hook}
                >
                  {r.url ? (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block py-2.5 text-sky-700 underline sm:inline sm:py-0"
                    >
                      {r.hook}
                    </a>
                  ) : (
                    r.hook
                  )}
                </td>
                <td className={NUMBER} data-label="조회">
                  {dash(r.views)}
                </td>
                <td className={NUMBER} data-label="본 사람">
                  {dash(r.reach)}
                </td>
                <td className={NUMBER} data-label="좋아요">
                  {dash(r.likes)}
                </td>
                <td className={NUMBER} data-label="공유">
                  {dash(r.reposts)}
                </td>
                <td className={NUMBER} data-label="저장">
                  {dash(r.saves)}
                </td>
                <td className={NUMBER} data-label="링크 누름">
                  {dash(r.profileLinkTaps)}
                </td>
                <td className={`${NUMBER} font-semibold`} data-label="1천 명당 공유">
                  {dash(r.sharesPer1k)}
                </td>
                <td className={NUMBER} data-label="1천 명당 좋아요">
                  {dash(r.likesPer1k)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <MoreRows total={rows.length} unit="개" open={open} onToggle={() => setOpen(!open)} />
      <p className="mt-1.5 text-base leading-relaxed text-stone-600">
        ‘—’는 아직 모르는 숫자예요. 본 사람이 100명이 안 되거나 예전 방식으로 모은 글이에요. 링크
        누름은 인스타 글을 보고 프로필 링크를 누른 횟수예요. 쓰레드는 본 사람 대신 조회로 셈해요.
      </p>
    </div>
  )
}

export function ThreadsAccountTable({ rows }: { rows: ThreadsAccountSnapshot[] }) {
  const [open, setOpen] = useState(false)
  if (rows.length === 0) return null
  return (
    <div className="mb-6 rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
      <p className="mb-2 text-base font-semibold text-stone-600">
        🧵 쓰레드 계정 · 최근 14일 (하루에 한 번 세요)
      </p>
      <div className="overflow-x-auto">
        <table className={`${STACK.table} text-left`} data-testid="threads-account-table">
          <thead className={`${STACK.head} whitespace-nowrap text-stone-500`}>
            <tr>
              <th className={`${CELL} font-medium`}>날짜</th>
              <th className={`${CELL} text-right font-medium`}>팔로워</th>
              <th className={`${CELL} text-right font-medium`}>하루 동안 링크 누름</th>
              <th className={`${CELL} font-medium`}>많이 눌린 링크</th>
            </tr>
          </thead>
          <tbody className={`${STACK.body} text-stone-800`}>
            {rows.map((s, i) => (
              <tr key={s.date} className={rowClass(i, open)}>
                <td className={`${CELL} whitespace-nowrap`}>{s.date.slice(5)}</td>
                <td className={NUMBER} data-label="팔로워">
                  {dash(s.followers)}
                </td>
                <td className={NUMBER} data-label="링크 누름">
                  {dash(s.clicks)}
                </td>
                <td
                  className={`${CELL} w-full break-all sm:max-w-[420px] sm:truncate`}
                  title={s.clicksByLink[0]?.url ?? ''}
                >
                  {s.clicksByLink[0]
                    ? `${s.clicksByLink[0].url} (${s.clicksByLink[0].clicks})`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <MoreRows total={rows.length} unit="일" open={open} onToggle={() => setOpen(!open)} />
    </div>
  )
}
