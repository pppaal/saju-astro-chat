// src/lib/social/boost.ts
//
// 부스트(유료 광고) 후보 — 저장된 인스타그램 지표에서 이번 주(최근 7 ET 하루) 도달 대비
// 공유율이 가장 높은 게시물 1개를 골라, 사장님이 Meta 광고 관리자에서 직접 돌릴 작은 테스트
// 안(하루 $5–10 · 3–5일 · 미국 20–34세 점성술/타로 관심사 · /free 링크 · 중단 규칙)을 만든다.
//
// 추천 텍스트만 만든다: 광고 API 호출·결제·크레딧 코드 없음. 광고비는 사장님이 Meta 에서
// 직접 쓰는 돈이고, $200 소셜 Claude 예산과는 따로다. Claude 호출도 없다(결정론).
// 어드민 에이전트의 boost_pick 도구와 주간 브리핑(weeklyBrief.ts)이 같은 함수를 쓴다.

import { recentSocialDayKeys } from './dayKey'
import { getDrafts } from './draftStore'
import { collectLearningRows, compareByRates, LEARN_MIN_REACH, type LearningRow } from './learn'

export const BOOST_WINDOW_DAYS = 7
/** 광고 링크 — utm 꼬리표로 유료 유입을 따로 센다. */
export const BOOST_LINK_PATH = '/free?utm_source=ig_paid&utm_medium=boost'

export interface BoostPost {
  draftId: string
  postId: string
  date: string
  category: string
  mediaKind: string
  hook: string
  hoursLive: number | null
  reach: number
  likes: number
  shares: number
  saves: number | null
  sharesPer1k: number
  likesPer1k: number
}

export interface BoostPlan {
  dailyBudgetUsd: { min: number; max: number }
  days: { min: number; max: number }
  maxTotalUsd: number
  audience: { country: 'US'; ageMin: number; ageMax: number; interests: string[] }
  goal: string
  link: string
  stopRules: string[]
  notes: string[]
}

export type BoostResult =
  | {
      ok: true
      pick: BoostPost
      runnerUp: BoostPost | null
      plan: BoostPlan
      /** 비교한(도달 기준을 넘은) IG 게시물 수 */
      considered: number
      /** 한국어 요약 줄 — 어드민 화면·에이전트 요약용 */
      summaryKo: string[]
    }
  | {
      ok: false
      reason: 'no_instagram_posts' | 'reach_too_low'
      considered: number
      minReach: number
      summaryKo: string[]
    }

function siteBase(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com').replace(/\/$/, '')
}

function toPost(r: LearningRow): BoostPost {
  return {
    draftId: r.draftId,
    postId: r.postId,
    date: r.date,
    category: r.category,
    mediaKind: r.mediaKind,
    hook: r.hook,
    hoursLive: r.hoursLive,
    reach: r.reach ?? 0,
    likes: r.likes,
    shares: r.reposts,
    saves: r.saves,
    sharesPer1k: r.sharesPer1k ?? 0,
    likesPer1k: r.likesPer1k ?? 0,
  }
}

/** 광고 테스트 안 — 숫자는 고정 권장값(사장님 결정용), 링크에 게시물 꼬리표. */
export function buildBoostPlan(pick: BoostPost): BoostPlan {
  const content = pick.draftId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'post'
  return {
    dailyBudgetUsd: { min: 5, max: 10 },
    days: { min: 3, max: 5 },
    maxTotalUsd: 50,
    audience: {
      country: 'US',
      ageMin: 20,
      ageMax: 34,
      interests: ['Astrology', 'Tarot', 'Horoscope'],
    },
    goal: 'Link clicks to the free reading (or profile visits if link clicks are not offered for this post).',
    link: `${siteBase()}${BOOST_LINK_PATH}&utm_campaign=boost-${pick.date}&utm_content=${content}`,
    stopRules: [
      'After 2 days: stop if cost per link click is above $1.00 or link CTR is under 0.8%.',
      'Stop at once if comments turn hostile or report the ad as misleading.',
      'Do not raise the budget above $10/day or extend past 5 days until results are reviewed.',
    ],
    notes: [
      'Boost the post as it is. Do not add claims, testimonials, numbers or a birthday ask to the ad text.',
      'Run it in Meta Ads Manager (Boost or a Traffic campaign); this tool does not create or pay for ads.',
      'Compare cost per sign-up from this link with organic sign-ups before deciding on another round.',
    ],
  }
}

/**
 * 행들(이미 수집된 지표)에서 후보를 고른다 — 순수. IG 만, 도달이 LEARN_MIN_REACH 이상인 것만,
 * 공유율 → 좋아요율 → 도달 순. 텍스트 게시물은 제외(IG 에는 없지만 방어).
 */
export function pickBoostCandidate(rows: LearningRow[]): BoostResult {
  const ig = rows.filter((r) => r.platform === 'instagram' && r.mediaKind !== 'text')
  if (ig.length === 0) {
    return {
      ok: false,
      reason: 'no_instagram_posts',
      considered: 0,
      minReach: LEARN_MIN_REACH,
      summaryKo: ['이번 주 지표가 있는 인스타그램 게시물이 없어 광고 후보를 고르지 않았어요.'],
    }
  }
  const eligible = ig.filter((r) => r.rateBase === 'reach' && r.sharesPer1k !== null)
  if (eligible.length === 0) {
    return {
      ok: false,
      reason: 'reach_too_low',
      considered: 0,
      minReach: LEARN_MIN_REACH,
      summaryKo: [
        `도달 ${LEARN_MIN_REACH} 이상인 인스타그램 게시물이 아직 없어 광고 후보를 고르지 않았어요(표본이 너무 작아요).`,
      ],
    }
  }
  const sorted = [...eligible].sort(compareByRates)
  const pick = toPost(sorted[0])
  const runnerUp = sorted[1] ? toPost(sorted[1]) : null
  const plan = buildBoostPlan(pick)
  return {
    ok: true,
    pick,
    runnerUp,
    plan,
    considered: eligible.length,
    summaryKo: [
      `광고 후보: ${pick.date} "${pick.hook}" — 도달 ${pick.reach}, 공유 ${pick.shares} (도달 1천당 ${pick.sharesPer1k}), 좋아요 1천당 ${pick.likesPer1k}`,
      `제안: 하루 $${plan.dailyBudgetUsd.min}–${plan.dailyBudgetUsd.max} · ${plan.days.min}–${plan.days.max}일 · 미국 ${plan.audience.ageMin}–${plan.audience.ageMax}세 점성술·타로 관심사 · 링크 /free?utm_source=ig_paid`,
      '중단: 2일 뒤 링크 클릭당 $1 초과 또는 클릭률 0.8% 미만이면 끄기 · 댓글이 험해지면 바로 끄기',
    ],
  }
}

/** 최근 7 ET 하루의 저장된 지표로 후보를 고른다(외부 호출 없음). */
export async function findBoostPick(
  now: Date = new Date(),
  days: number = BOOST_WINDOW_DAYS
): Promise<BoostResult> {
  const dates = recentSocialDayKeys(days, now)
  const all = await Promise.all(
    dates.map(async (date) => ({ date, drafts: await getDrafts(date) }))
  )
  return pickBoostCandidate(collectLearningRows(all))
}
