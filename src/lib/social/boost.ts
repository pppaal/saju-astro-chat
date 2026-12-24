// src/lib/social/boost.ts
//
// 부스트(유료 광고) 후보 — 저장된 인스타그램 지표에서 이번 주(최근 7 ET 하루) 도달 대비
// 공유율이 가장 높은 게시물 1개를 골라, 사장님이 Meta 광고 관리자에서 직접 돌릴 작은 테스트
// 안(하루 $5–10 · 3–5일 · 미국 20–34세 점성술/타로 관심사 · /free 링크 · 중단 규칙)을 만든다.
//
// 광고비가 걸린 추천이라 표본 기준을 학습(LEARN_MIN_REACH 100)보다 높인다: 도달
// BOOST_MIN_REACH(500) 이상 + 공유 BOOST_MIN_SHARES(3) 이상인 게시물만 후보이고, 순위는
// 날것의 공유율이 아니라 공유율의 윌슨 하한(95%)이다 — 공유 1~2회가 "광고할 글"을 정하지 않게.
//
// 추천 텍스트만 만든다: 광고 API 호출·결제·크레딧 코드 없음. 광고비는 사장님이 Meta 에서
// 직접 쓰는 돈이고, $200 소셜 Claude 예산과는 따로다. Claude 호출도 없다(결정론).
// 어드민 에이전트의 boost_pick 도구와 주간 브리핑(weeklyBrief.ts)이 같은 함수를 쓴다.

import { recentSocialDayKeys } from './dayKey'
import { getDrafts } from './draftStore'
import { collectLearningRows, type LearningRow } from './learn'

export const BOOST_WINDOW_DAYS = 7
/** 광고 후보 최소 도달 — 몇백 도달에서 공유 한두 번은 잡음이다. */
export const BOOST_MIN_REACH = 500
/** 광고 후보 최소 공유 수 — 공유 1~2회로 광고비를 정하지 않게. */
export const BOOST_MIN_SHARES = 3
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
  /** 공유율 윌슨 하한(95%) × 1000 — 순위 기준(표본이 작을수록 낮게 잡힌다) */
  sharesPer1kLow: number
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
  /** 어드민 화면용 — 위 두 목록과 같은 순서, 같은 뜻 */
  stopRulesKo: string[]
  notesKo: string[]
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
      reason: 'no_instagram_posts' | 'reach_too_low' | 'too_few_shares'
      considered: number
      minReach: number
      minShares: number
      summaryKo: string[]
    }

function siteBase(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com').replace(/\/$/, '')
}

const WILSON_Z = 1.96

/**
 * 공유율의 윌슨 점수 하한(95%)을 1,000 도달당으로 — 소수 1자리. 같은 공유율이어도 도달이
 * 작으면 더 낮게 나온다(도달 100·공유 1 의 10/1k 보다 도달 5,000·공유 30 의 6/1k 가 위).
 */
export function sharesLowerBoundPer1k(shares: number, reach: number): number {
  if (!Number.isFinite(reach) || reach <= 0 || !Number.isFinite(shares) || shares <= 0) return 0
  const n = reach
  const p = Math.min(1, shares / n)
  const z2 = WILSON_Z * WILSON_Z
  const centre = p + z2 / (2 * n)
  const margin = WILSON_Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))
  const low = Math.max(0, (centre - margin) / (1 + z2 / n))
  return Math.round(low * 10_000) / 10
}

const lowOf = (r: LearningRow) => sharesLowerBoundPer1k(r.reposts, r.reach ?? 0)

/** 윌슨 하한 내림차순 → 좋아요율 → 도달 큰 순. */
function compareForBoost(a: LearningRow, b: LearningRow): number {
  const s = lowOf(b) - lowOf(a)
  if (s !== 0) return s
  const l = (b.likesPer1k ?? -1) - (a.likesPer1k ?? -1)
  if (l !== 0) return l
  return (b.reach ?? 0) - (a.reach ?? 0)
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
    sharesPer1kLow: lowOf(r),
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
    stopRulesKo: [
      '이틀이 지나면 봐 주세요. 링크를 한 번 누르는 데 1달러가 넘게 들거나, 1천 번 보일 때 8번도 안 눌리면 멈춰요.',
      '나쁜 댓글이 몰리거나 광고가 속인다는 신고가 오면 바로 멈춰요.',
      '결과를 보기 전에는 하루 10달러와 5일을 넘기지 않아요.',
    ],
    notesKo: [
      '글은 있는 그대로 광고해요. 자랑, 후기, 숫자, 생일을 묻는 말은 덧붙이지 않아요.',
      '광고는 Meta 광고 관리자에서 직접 켜요. 여기서는 광고를 만들지도, 돈을 내지도 않아요.',
      '또 할지 정하기 전에, 이 링크로 한 사람이 가입하는 데 든 돈을 광고 없이 가입한 사람 수와 견줘 보세요.',
    ],
  }
}

/**
 * 행들(이미 수집된 지표)에서 후보를 고른다 — 순수. IG 만, 도달 BOOST_MIN_REACH 이상 ·
 * 공유 BOOST_MIN_SHARES 이상인 것만, 공유율 윌슨 하한 → 좋아요율 → 도달 순.
 * 텍스트 게시물은 제외(IG 에는 없지만 방어).
 */
export function pickBoostCandidate(rows: LearningRow[]): BoostResult {
  const limits = { minReach: BOOST_MIN_REACH, minShares: BOOST_MIN_SHARES }
  const ig = rows.filter((r) => r.platform === 'instagram' && r.mediaKind !== 'text')
  if (ig.length === 0) {
    return {
      ok: false,
      reason: 'no_instagram_posts',
      considered: 0,
      ...limits,
      summaryKo: ['이번 주 지표가 있는 인스타그램 게시물이 없어 광고 후보를 고르지 않았어요.'],
    }
  }
  const reached = ig.filter(
    (r) => r.rateBase === 'reach' && r.reach !== null && r.reach >= BOOST_MIN_REACH
  )
  if (reached.length === 0) {
    return {
      ok: false,
      reason: 'reach_too_low',
      considered: 0,
      ...limits,
      summaryKo: [
        `도달 ${BOOST_MIN_REACH} 이상인 인스타그램 게시물이 아직 없어 광고 후보를 고르지 않았어요(표본이 너무 작아요).`,
      ],
    }
  }
  const eligible = reached.filter((r) => r.reposts >= BOOST_MIN_SHARES)
  if (eligible.length === 0) {
    return {
      ok: false,
      reason: 'too_few_shares',
      considered: 0,
      ...limits,
      summaryKo: [
        `도달 ${BOOST_MIN_REACH} 이상 글 중 공유가 ${BOOST_MIN_SHARES}회 이상인 글이 없어 광고 후보를 고르지 않았어요(공유 한두 번은 우연일 수 있어요).`,
      ],
    }
  }
  const sorted = [...eligible].sort(compareForBoost)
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
      `광고 후보: ${pick.date} "${pick.hook}" — 도달 ${pick.reach}, 공유 ${pick.shares} (도달 1천당 ${pick.sharesPer1k}, 보수적으로 ${pick.sharesPer1kLow}), 좋아요 1천당 ${pick.likesPer1k}`,
      `기준: 도달 ${BOOST_MIN_REACH} 이상 · 공유 ${BOOST_MIN_SHARES}회 이상인 인스타 글 ${eligible.length}개 중 공유율 하한(표본 보정)이 가장 높은 글`,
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
