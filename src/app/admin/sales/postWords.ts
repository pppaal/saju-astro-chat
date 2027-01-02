// 사람이 어디서 왔나, 글을 몇 명이 봤나. 도달 숫자는 보여 주기만 하고 AI 는 읽지 않는다 (social/reach/types.ts).
//
// 여러 날을 더할 때 못 읽은 날은 0 이 아니라 빠진 날이다. 며칠치인지 같이 쓴다.

import {
  LABELS,
  LINK_LABELS,
  TEXT_LABELS,
  type Count,
  type Label,
  type LabelCounts,
  type LabelDay,
  type LabelStep,
  type PostLabel,
  type ProfileLink,
  type SalesReport,
  type TextLabel,
} from '@/lib/sales/types'
import { LABEL_NAME } from '@/lib/sales/names'
import { recentSocialDayKeys } from '@/lib/social/dayKey'
import type { ReachNetworkDay, ReachView } from '@/lib/social/reach/types'
import { dayKeyText, dayText, plain } from './words'

// ── 어디서 왔나 ───────────────────────────────────────────────────────────────

export const TEXT_NAME: Record<TextLabel, string> = {
  text_year: '2027 짧은 글',
  text_card: '카드 짧은 글',
  text_moon: '달 짧은 글',
}

/** 표의 네 칸. 나머지 두 단계는 누가 있을 때만 이름 아래에 적는다. */
export const WAY_COLUMNS: { step: LabelStep; head: [string, string?] }[] = [
  { step: 'came', head: ['온', '사람'] },
  { step: 'got', head: ['무료', '결과'] },
  { step: 'checkout', head: ['결제', '창'] },
  { step: 'sold', head: ['팔림'] },
]

/** 하나라도 못 읽었으면 못 읽은 것이다. 아직 세기 전인 칸은 빼고 더한다. */
function total(counts: Count[]): Count {
  if (counts.includes('unread')) return 'unread'
  const known = counts.filter((n) => typeof n === 'number')
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) : 'new'
}

export interface WayRow {
  label: Label
  name: string
  /** 그 글을 본 사람 (쓰레드는 본 횟수). 글이 아니거나 모르면 없다. */
  reached?: number
  counts: LabelCounts
  more: string | null
}

/** 누가 왔거나 누가 본 줄만. 아무도 없던 길은 이름만 따로 모은다. */
export function wayRows(
  { labels }: SalesReport,
  reached: ReachView['reached'] = {}
): { rows: WayRow[]; nobody: string[] } {
  const all = LABELS.map((label): WayRow => {
    const counts = labels[label]
    const seen = reached[label as PostLabel]
    const more = [
      typeof counts.pressed === 'number' && counts.pressed > 0
        ? `유료 버튼 ${plain(counts.pressed)}명`
        : null,
      typeof counts.signin === 'number' && counts.signin > 0
        ? `로그인 창 ${plain(counts.signin)}명`
        : null,
    ].filter(Boolean)
    return {
      label,
      name: LABEL_NAME[label],
      ...(seen === undefined ? {} : { reached: seen }),
      counts,
      more: more.length > 0 ? more.join(' · ') : null,
    }
  })
  const empty = (row: WayRow) =>
    !row.reached && Object.values(row.counts).every((count) => count === 0)
  return { rows: all.filter((row) => !empty(row)), nobody: all.filter(empty).map((r) => r.name) }
}

/** 접힌 줄: 우리 글에서 온 사람. */
export function postsHint({ labels }: SalesReport): string {
  const came = total(LINK_LABELS.map((label) => labels[label].came))
  if (came === 'unread') return '못 읽었어요.'
  if (typeof came !== 'number') return '아직 세는 중이에요.'
  return came === 0
    ? '28일 동안 우리 글에서 온 사람이 없어요.'
    : `28일 동안 우리 글에서 ${plain(came)}명이 왔어요.`
}

/** 링크가 없는 짧은 글은 온 사람을 셀 수 없다. 본 횟수만 있다. */
export function textLine(reached: ReachView['reached'] = {}): string | null {
  const seen = TEXT_LABELS.flatMap((label) => {
    const n = reached[label]
    return n === undefined ? [] : [`${TEXT_NAME[label]} ${plain(n)}번`]
  })
  return seen.length > 0 ? `링크가 없는 글은 몇 번 봤는지만 알아요: ${seen.join(', ')}.` : null
}

export function profileText(link: ProfileLink): string {
  switch (link.kind) {
    case 'path':
      return `프로필 링크로 ${plain(link.visits)}명이 왔어요. 가장 많이 간 곳은 ${link.path} 예요 (${plain(link.landed)}명).`
    case 'few':
      return `프로필 링크로 온 사람이 ${plain(link.visits)}명뿐이라 어디로 가는지 아직 몰라요.`
    case 'unread':
      return '프로필 링크가 어디로 가는지 못 읽었어요.'
  }
}

export const WAYS_NOTE = '다른 날에 사거나 사파리로 옮겨서 사면 어느 글 덕분인지 몰라요.'

/** 글을 본 수의 단위와 빈칸. */
export const SEEN_NOTE =
  '글을 본 수: 인스타그램은 사람, 쓰레드는 횟수예요. 빈칸(–)은 우리 글이 아니거나 못 읽은 거예요.'

export const DAYS_SHOWN = 7
/** 날마다 누가 어디서 왔나. 새 날이 먼저, 사람이 있던 마지막 이레만. */
export function dayLines(days: LabelDay[]): { day: string; text: string }[] {
  const lines = days.flatMap(({ day, counts }) => {
    const came = LABELS.flatMap((label) => {
      const n = counts[label]?.came
      return typeof n === 'number' && n > 0 ? [`${LABEL_NAME[label]} ${plain(n)}명`] : []
    })
    return came.length > 0 ? [{ day: dayKeyText(day), text: came.join(', ') }] : []
  })
  return lines.slice(0, DAYS_SHOWN)
}

// ── 글을 본 사람 ──────────────────────────────────────────────────────────────

type Network = 'instagram' | 'threads'
type ReachNumber = keyof ReachNetworkDay
export const NETWORKS: { id: Network; name: string }[] = [
  { id: 'instagram', name: '인스타그램' },
  { id: 'threads', name: '쓰레드' },
]

/** 아는 날만 더한다. 아는 날이 없으면 null. */
function sumOf(
  reach: ReachView,
  network: Network,
  number: ReachNumber,
  days: string[]
): { sum: number; days: number } | null {
  const known = reach.days
    .filter(({ day }) => days.includes(day))
    .map((d) => d[network][number])
    .filter((n) => n !== null)
  return known.length > 0 ? { sum: known.reduce((a, b) => a + b, 0), days: known.length } : null
}

export interface ReachRow {
  name: string
  yesterday: string
  week: string
  /** 7일 동안 프로필을 연 횟수. */
  profile: string
  followers: string
  /** 7일 전과의 차이. */
  change: string | null
  /** 7일 가운데 읽은 날. 모두 읽었으면 없다. */
  onlyDays: number | null
  rule: string
}

const UNKNOWN = '모름'

/** 어제는 미국 날짜로 어제. 오늘은 아직 안 끝나서 넣지 않는다. */
export function reachRows(reach: ReachView, now: string): ReachRow[] {
  const ended = recentSocialDayKeys(15, new Date(now)).slice(1)
  const week = ended.slice(0, 7)
  return NETWORKS.map(({ id, name }) => {
    // 쓰레드는 누가 새 사람인지 알려 주지 않는다. 그래서 본 횟수를 쓴다.
    const what: ReachNumber = id === 'instagram' ? 'strangers' : 'views'
    const unit = id === 'instagram' ? '명' : '번'
    const one = sumOf(reach, id, what, ended.slice(0, 1))
    const seven = sumOf(reach, id, what, week)
    const opened = sumOf(reach, id, 'profile', week)
    const { now: followers, change } = followersOf(reach, id, 7)
    return {
      name,
      yesterday: one ? `${plain(one.sum)}${unit}` : UNKNOWN,
      week: seven ? `${plain(seven.sum)}${unit}` : UNKNOWN,
      profile: opened ? `${plain(opened.sum)}번` : UNKNOWN,
      followers: followers === null ? UNKNOWN : `${plain(followers)}명`,
      change:
        change === null ? null : change === 0 ? '그대로' : `${change > 0 ? '+' : ''}${change}`,
      onlyDays: seven && seven.days < 7 ? seven.days : null,
      rule: reachRule(reach, id, ended.slice(0, REACH_RULE.days)),
    }
  })
}

/** 마지막으로 안 수와, 그보다 `back` 일 넘게 앞선 날의 수와의 차이. */
function followersOf(
  reach: ReachView,
  network: Network,
  back: number
): { now: number | null; change: number | null } {
  const known = reach.days.flatMap((d) => {
    const n = d[network].followers
    return n === null ? [] : [{ at: Date.parse(`${d.day}T00:00:00Z`), n }]
  })
  if (known.length === 0) return { now: null, change: null }
  const before = known.find(({ at }) => known[0].at - at >= back * 86_400_000)
  return { now: known[0].n, change: before ? known[0].n - before.n : null }
}

/** 14일을 보고 정한 규칙. AI 가 아니라 코드가 고른다. 수는 우리가 정한 어림수. */
export const REACH_RULE = {
  days: 14,
  /** 이보다 적게 보였으면 아무 말도 못 한다. */
  minViews: 1000,
  /** 글 하나가 이만큼도 안 보이면 거의 안 보여 주는 것. */
  viewsPerPost: 50,
  /** 1,000번 보일 때 프로필을 여는 횟수. */
  opensPerThousand: 5,
  minOpens: 20,
} as const

const HELPER = '참고하는 숫자예요. 목표는 판매예요.'

export function reachRule(reach: ReachView, network: Network, days: string[]): string {
  const views = sumOf(reach, network, 'views', days)
  const posts = sumOf(reach, network, 'posts', days)
  const opened = sumOf(reach, network, 'profile', days)
  const { change } = followersOf(reach, network, REACH_RULE.days - 1)
  const say = (text: string) => `${text} ${HELPER}`
  if (!views) return say('본 횟수를 못 읽어서 아직 몰라요.')
  if (views.sum < REACH_RULE.minViews) {
    return say(`14일 동안 ${plain(views.sum)}번 보여서, 말하기에는 너무 적어요.`)
  }
  if (posts && posts.sum > 0 && views.sum / posts.sum < REACH_RULE.viewsPerPost) {
    return say(
      `글 하나를 ${plain(Math.round(views.sum / posts.sum))}번쯤 봐요. 거의 안 보여 주고 있어요.`
    )
  }
  if (!opened) return say('보는 사람은 있어요. 프로필을 연 횟수는 못 읽었어요.')
  if (opened.sum / views.sum < REACH_RULE.opensPerThousand / 1000) {
    return say('보는 사람은 있는데 프로필을 거의 안 열어요. 누구인지 궁금해하지 않아요.')
  }
  if (change !== null && change > 0) return say('프로필을 열고 팔로우하는 사람이 있어요.')
  if (change !== null && opened.sum >= REACH_RULE.minOpens) {
    return say('프로필은 여는데 팔로우는 안 해요. 프로필에 팔로우할 까닭이 안 보여요.')
  }
  return say('프로필을 여는 사람이 있어요. 팔로우로 이어지는지는 아직 몰라요.')
}

export const THREADS_NOTE = '쓰레드는 사람 수를 안 알려 줘서 본 횟수예요.'

/** 접힌 줄: 어제. */
export function reachHint(reach: ReachView | null, now: string): string {
  if (!reach) return '못 읽었어요.'
  if (reach.days.length === 0) return '아직 모은 숫자가 없어요. 하루에 한 번 모아요.'
  return `어제: ${reachRows(reach, now)
    .map((row) => `${row.name} ${row.yesterday}`)
    .join(' · ')}`
}

/** 설정 때문에 계획대로 안 올라가는 것. */
export function reachFaults({ threads, topicRefused }: ReachView): string[] {
  const faults: string[] = []
  if (threads.limit < threads.planned) {
    faults.push(
      `쓰레드에 하루 ${threads.planned}개를 올리려고 하는데, 사이트 설정이 ${threads.limit}개까지만 허락해요.`
    )
  }
  if (topicRefused) {
    faults.push(`쓰레드가 글의 주제를 안 받아서, 주제 없이 올렸어요 (${dayText(topicRefused)}).`)
  }
  return faults
}
