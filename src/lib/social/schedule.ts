// src/lib/social/schedule.ts
//
// 자동 발행 스케줄링 — "한 번에 우르르"가 아니라 플랫폼별 하루 N개를 미국 시간대
// 슬롯에 나눠 사람처럼 게시한다. 발행 크론(social-publish)이 슬롯마다 돌며
// "지금까지 나갔어야 할 개수(duePublishCount)"와 실제 발행 수의 차이만큼만 게시한다
// — 한 번 빠진 슬롯은 다음 슬롯이 따라잡는다(catch-up). 하루 = America/New_York
// 달력일(dayKey.ts), 슬롯 판단은 시간 단위라 Vercel 크론의 시간 정밀도와 맞는다.
//
// 카테고리 우선순위는 날짜(JDN)로 로테이션 — 매일 같은 카테고리가 먼저
// 나가지 않도록. 발행 여부는 variant 기록 + 발행 마커(publish/marker.ts)를 함께
// 본다(초안 쓰기가 실패해도 중복 게시 없음). 서버 전용.

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { logger } from '@/lib/logger'
import { socialDayHourOrdinal } from './dayKey'
import { getDrafts } from './draftStore'
import { holidayNameEn } from './holidays'
import { bannedHits, copySafetyHits } from './publicTextRules'
import {
  DAY_PILLAR_FAMILY,
  SIMILAR_DAYS,
  draftCaption,
  draftPlatformText,
  repeatGuardEnabled,
  repeatsRecent,
  type RecentPost,
} from './repeatGuard'
import { instagramAdapter } from './publish/instagram'
import { extraSeriesFor, igSeriesRank, ipchunCountdownDays, socialSeriesEnabled } from './series'
import { markerMapKey, readPublishMarkers, type PublishMarkerMap } from './publish/marker'
import {
  SOCIAL_CATEGORIES,
  SOCIAL_PLATFORMS,
  draftAngle,
  draftCategory,
  type SocialAngle,
  type SocialCategory,
  type SocialPlatform,
  type SocialPostDraft,
} from './types'

/** 자동 발행을 지원하는 플랫폼 — 유튜브는 수동 유지. */
export type AutoPublishPlatform = 'threads' | 'instagram'

const AUTO_PLATFORMS: readonly AutoPublishPlatform[] = ['threads', 'instagram']

// 플랫폼별 하루 상한 env·기본값 — Threads 6(13 초안 중 반복 가드를 통과한 상위 6), IG 3
// (릴스 1 + 캐러셀 2). Threads 는 env 로 1~10, IG 는 오너 규칙으로 **최대 3** (더 큰 값은 경고 후 3).
const LIMIT_CONFIG: Record<AutoPublishPlatform, { env: string; fallback: number; cap: number }> = {
  threads: { env: 'SOCIAL_THREADS_DAILY_LIMIT', fallback: 6, cap: 10 },
  instagram: { env: 'SOCIAL_IG_DAILY_LIMIT', fallback: 3, cap: 3 },
}
/** IG 하루 게시 상한 — 오너 규칙 (피드 도배는 언팔로 직결). */
export const IG_DAILY_HARD_CAP = 3

let igClampWarned = false

/** 플랫폼별 하루 자동 발행 상한 (기본 Threads 6 · IG 3; env 로 Threads 1~10, IG 1~3). */
export function platformDailyLimit(platform: AutoPublishPlatform): number {
  const { env, fallback, cap } = LIMIT_CONFIG[platform]
  const raw = parseInt((process.env[env] || '').trim(), 10)
  if (Number.isFinite(raw) && raw > 0) {
    if (raw > cap && platform === 'instagram' && !igClampWarned) {
      igClampWarned = true
      logger.warn('[social/schedule] SOCIAL_IG_DAILY_LIMIT above the owner cap — clamped', {
        requested: raw,
        cap,
      })
    }
    return Math.min(raw, cap)
  }
  return fallback
}

/** 테스트 전용: IG 상한 경고를 다시 낼 수 있게. */
export function resetScheduleWarningsForTests(): void {
  igClampWarned = false
}

/**
 * 발행 크론 슬롯(UTC 시). vercel.json 의 social-publish 스케줄과 1:1.
 * 12 UTC ≈ 7~8am ET … 03 UTC ≈ 10~11pm ET. 04·05 UTC 는 슬롯이 아니다(하루 경계).
 */
export const PUBLISH_SLOT_HOURS_UTC: readonly number[] = [12, 13, 15, 17, 19, 21, 23, 1, 3]

/**
 * 플랫폼별 발행 슬롯 — IG 는 하루 3번(오전·오후·저녁 퇴근길)만. 상한이 슬롯 수보다 적으면
 * 앞 슬롯부터 채우고(duePublishCount 의 올림) 뒤 슬롯은 놓친 게시를 채우는 따라잡기 몫이다
 * — 예: IG 상한 2 면 15·19 UTC 에 게시, 23 UTC 는 앞 슬롯이 실패했을 때만 쓰인다. 기본 IG 3
 * 이면 세 슬롯에 1건씩(따라잡기 슬롯 없음 — 실패한 게시는 그날 건너뛴다). Threads 6 은 9 슬롯에
 * 1·2·2·3·4·4·5·6·6 (03 UTC 는 따라잡기).
 */
export const PLATFORM_SLOT_HOURS_UTC: Record<AutoPublishPlatform, readonly number[]> = {
  threads: [12, 13, 15, 17, 19, 21, 23, 1, 3], // ≈ 7–8am … 10–11pm ET
  instagram: [15, 19, 23], // ≈ 10–11am, 2–3pm, 6–7pm ET
}

/** 한 번의 크론 실행에서 플랫폼당 최대 게시 수 — 따라잡기도 한 번에 몰리지 않게. */
export const MAX_PUBLISH_PER_RUN = 3

/* ===================== Instagram 스토리 (피드와 별개) ===================== */

/**
 * 스토리 프레임 — 아침 일진(morning) · 오늘 새 피드 글 알림(newpost) · 저녁 타로(tarot, 어떤 날만) ·
 * 저녁 입춘 카운트다운(countdown, 12/26 ~ 입춘 ET 날짜만 — 그 창에선 저녁 타로 대신).
 * 스토리는 피드 상한(IG_DAILY_HARD_CAP)에 **들어가지 않는다** — 초안·발행 마커를 쓰지 않고, 피드 몫
 * (duePublishCount·publishedPlatformCount)도 스토리를 세지 않는다. 발행은 stories.ts.
 */
export type IgStoryFrame = 'morning' | 'newpost' | 'tarot' | 'countdown'
export const IG_STORY_FRAMES: readonly IgStoryFrame[] = ['morning', 'newpost', 'tarot', 'countdown']

/**
 * 스토리 슬롯 — 발행 크론 시각(PUBLISH_SLOT_HOURS_UTC) 중 [first, last]. first 에 올리고, 놓치거나
 * 실패하면 last 까지의 크론이 따라잡는다. 크론 항목은 늘리지 않는다(vercel.json 그대로).
 *   morning 13–17 UTC ≈ 8am–noon EST (9am–1pm EDT)
 *   newpost 19–23 UTC ≈ 2–6pm EST — IG 피드 순서(릴스 15 → 캐러셀 19 → 단일 23)상 그날 캐러셀이 나간 뒤
 *   tarot   01–03 UTC ≈ 8–10pm EST (같은 ET 하루의 저녁)
 *   countdown 23–01 UTC ≈ 6–8pm EST (3–5pm PST) — 입춘 당일(2/3)도 마지막 실행(01:05 UTC)이 입춘 순간
 *           (8:46pm ET · 5:46pm PT = 01:46 UTC)보다 앞서 "Tonight" 가 두 해안 모두 맞다.
 */
export const IG_STORY_SLOT_HOURS_UTC: Record<IgStoryFrame, { first: number; last: number }> = {
  morning: { first: 13, last: 17 },
  newpost: { first: 19, last: 23 },
  tarot: { first: 1, last: 3 },
  countdown: { first: 23, last: 1 },
}

/** 스토리 하루 상한 — 기본 2(아침·새 글), 저녁 한 장(타로·카운트다운)이 있는 날 3. 이보다 큰 env 는 3. */
export const IG_STORIES_HARD_CAP = 3
export const DEFAULT_IG_STORIES_PER_DAY = 2

/** SOCIAL_IG_STORIES=off|false|0 이면 스토리 단계 전체를 끈다(킬스위치). 기본 켜짐. */
export function igStoriesEnabled(): boolean {
  const v = (process.env.SOCIAL_IG_STORIES || '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

/** SOCIAL_IG_STORIES_PER_DAY — 0~3 (기본 2). 0 = 스토리 없음. 숫자가 아니면 기본값. */
export function igStoriesPerDay(): number {
  const raw = parseInt((process.env.SOCIAL_IG_STORIES_PER_DAY || '').trim(), 10)
  if (!Number.isFinite(raw) || raw < 0) return DEFAULT_IG_STORIES_PER_DAY
  return Math.min(raw, IG_STORIES_HARD_CAP)
}

/** 저녁 타로 프레임이 있는 날 — JDN 짝수(이틀에 한 번, 결정론). */
export function storyTarotDay(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const [y, m, d] = date.split('-').map(Number)
  return computeDayPillarIndices(y, m, d).jdn % 2 === 0
}

/**
 * 입춘 카운트다운 스토리 날 — 12/26 ~ 입춘 ET 날짜(엔진: 2027-02-03, 당일 "Tonight"), 입춘 뒤엔 없다.
 * SOCIAL_SERIES=off 면 y2027 시리즈와 함께 꺼진다(countdownOn).
 */
export function storyCountdownDay(
  date: string,
  countdownOn: boolean = socialSeriesEnabled()
): boolean {
  return countdownOn && ipchunCountdownDays(date) !== null
}

/**
 * 그날 계획된 스토리 프레임(순서대로). perDay 1 = 아침만, 2(기본) = 아침 + 새 글 + 저녁 한 장(카운트다운
 * 창이면 입춘 카운트다운 — 매일, 아니면 타로 날의 타로), 3 = 매일 세 장(저녁 = 카운트다운 창이면
 * 카운트다운, 아니면 타로). 저녁은 한 장뿐이라 카운트다운 창에선 타로 스토리가 쉰다. 언제나
 * IG_STORIES_HARD_CAP(3) 이하.
 */
export function storyFramesForDate(
  date: string,
  perDay: number = igStoriesPerDay(),
  countdownOn: boolean = socialSeriesEnabled()
): IgStoryFrame[] {
  const n = Math.max(0, Math.min(IG_STORIES_HARD_CAP, Math.floor(perDay) || 0))
  const base: IgStoryFrame[] = (['morning', 'newpost'] as const).slice(0, Math.min(n, 2))
  const evening: IgStoryFrame | null =
    n >= 2 && storyCountdownDay(date, countdownOn)
      ? 'countdown'
      : n >= 3 || (n === 2 && storyTarotDay(date))
        ? 'tarot'
        : null
  return (evening ? [...base, evening] : base).slice(0, IG_STORIES_HARD_CAP)
}

/**
 * 지금이 그 프레임 슬롯의 어디인가 — 'before'(아직) · 'open'(올릴 수 있음) · 'last'(마지막 따라잡기
 * 실행) · 'after'(지남). 소셜 하루(ET) 안의 시 순서로 비교한다(01·03 UTC 는 그 ET 하루의 저녁).
 */
export function storySlotPhase(
  frame: IgStoryFrame,
  now: Date
): 'before' | 'open' | 'last' | 'after' {
  const { first, last } = IG_STORY_SLOT_HOURS_UTC[frame]
  const ord = socialDayHourOrdinal(now.getUTCHours())
  const a = socialDayHourOrdinal(first)
  const b = socialDayHourOrdinal(last)
  if (ord < a) return 'before'
  if (ord > b) return 'after'
  return ord === b ? 'last' : 'open'
}

/**
 * `now` 시점까지 이 플랫폼에 나가 있어야 할 게시 수(따라잡기 포함).
 * slotsPassed = 소셜 하루 안에서 지금 시각 이하인 슬롯 수,
 * due = min(limit, ceil(limit × slotsPassed / 슬롯 수)).
 */
export function duePublishCount(
  platform: AutoPublishPlatform,
  now: Date,
  limit: number = platformDailyLimit(platform)
): number {
  const slots = PLATFORM_SLOT_HOURS_UTC[platform]
  if (!Number.isFinite(limit) || limit <= 0 || slots.length === 0) return 0
  const nowOrdinal = socialDayHourOrdinal(now.getUTCHours())
  const passed = slots.filter((h) => socialDayHourOrdinal(h) <= nowOrdinal).length
  return Math.min(limit, Math.ceil((limit * passed) / slots.length))
}

/** 이 variant 가 그 플랫폼으로 이미 나갔는가(기록 기준). publishedAt 도 발행 증거로 본다. */
function variantPublished(draft: SocialPostDraft, platform: SocialPlatform): boolean {
  return draft.variants.some(
    (v) => v.platform === platform && Boolean(v.publishedUrl || v.externalId || v.publishedAt)
  )
}

function isPublishedOn(
  draft: SocialPostDraft,
  platform: SocialPlatform,
  markers?: PublishMarkerMap
): boolean {
  if (variantPublished(draft, platform)) return true
  return Boolean(markers?.has(markerMapKey(draft.id, platform)))
}

/**
 * 오늘 이미 해당 플랫폼으로 발행된 초안 수(멱등 카운트 — 발행 기록 기준).
 * markers 를 주면 초안 기록이 없더라도 발행 마커가 있는 초안을 함께 센다.
 */
export function publishedPlatformCount(
  drafts: SocialPostDraft[],
  platform: SocialPlatform,
  markers?: PublishMarkerMap
): number {
  let n = 0
  for (const d of drafts) if (isPublishedOn(d, platform, markers)) n += 1
  return n
}

/** 날짜별 카테고리 우선순위 — JDN 만큼 회전시켜 매일 순서를 바꾼다. */
export function categoryOrderForDate(date: string): SocialCategory[] {
  const [y, m, d] = date.split('-').map(Number)
  const { jdn } = computeDayPillarIndices(y, m, d)
  const shift = jdn % SOCIAL_CATEGORIES.length
  return [...SOCIAL_CATEGORIES.slice(shift), ...SOCIAL_CATEGORIES.slice(0, shift)]
}

/**
 * 날짜별 로케일 우선순위 — JDN(+플랫폼 오프셋) 홀짝으로 교대. IG 처럼 하루
 * 적게 나가는 플랫폼도 날마다 ko/en 을 번갈아 커버하게 된다.
 */
export function localeOrderForDate(
  date: string,
  locales: Array<'ko' | 'en'>,
  platform: AutoPublishPlatform
): Array<'ko' | 'en'> {
  if (locales.length < 2) return locales
  const [y, m, d] = date.split('-').map(Number)
  const { jdn } = computeDayPillarIndices(y, m, d)
  const offset = platform === 'instagram' ? 1 : 0
  return (jdn + offset) % 2 === 0 ? locales : [...locales].reverse()
}

/** IG 비주얼 종류 — 어댑터 우선순위(릴스 > 캐러셀)와 같은 판정. 없으면 null. */
export function draftVisualKind(d: SocialPostDraft): 'reel' | 'carousel' | null {
  if (d.videoUrl) return 'reel'
  const n = d.slideImageUrls?.length ?? 0
  if (n >= 2 && n <= 10) return 'carousel'
  return null
}

/**
 * 공개 문구(후크 + 그 플랫폼 캡션)의 금지 패턴(참여 유도·말버릇 등, publicTextRules)과 안전
 * 패턴(두려움·돈/건강/안전 약속·띠 짝짓기, 'unsafe:' 접두) — 저장된
 * 초안이 예전 규칙으로 만들어졌거나 어드민이 직접 고친 경우에도 자동 발행이 금지 문구를
 * 내보내지 않게. 초안 날짜가 공휴일이면(holidayNameEn — 초안 생성과 같은 판정) 인사가 없어도
 * 공휴일 당일 규칙("Today is a careful day for …")을 건다. 없으면 빈 배열.
 */
export function bannedCopyHits(draft: SocialPostDraft, platform: SocialPlatform): string[] {
  const caption = draft.variants.find((v) => v.platform === platform)?.caption ?? ''
  const hook = draft.hook ?? ''
  const text = [hook, caption].join('\n')
  const onHoliday = typeof draft.date === 'string' && holidayNameEn(draft.date) !== null
  // 후크는 이미지에 한 줄로 그려진다 — 그 꼴(field)도 본다.
  const banned = new Set([...bannedHits(text), ...bannedHits(hook, { field: true })])
  const unsafe = new Set([
    ...copySafetyHits(text, { onHoliday }),
    ...copySafetyHits(hook, { onHoliday, field: true }),
  ])
  return [...banned, ...[...unsafe].map((n) => `unsafe:${n}`)]
}

/**
 * 어드민이 [발행 완료 표시]만 누른 초안 — 상태는 published 인데 어느 플랫폼에도 발행 기록이
 * 없다. 손으로 올렸다는 뜻이라, 자동 발행이 고르면 같은 글이 두 번 올라간다.
 */
function markedByHand(draft: SocialPostDraft, markers: PublishMarkerMap): boolean {
  return (
    draft.status === 'published' && !SOCIAL_PLATFORMS.some((p) => isPublishedOn(draft, p, markers))
  )
}

/**
 * 해당 플랫폼으로 발행 가능한가 — 반려·손 발행 표시 아님 + 그 플랫폼 variant 에 캡션 있음 +
 * 그 플랫폼 미발행(기록·마커) + 금지 문구 없음. status='published' 자체는 배제하지 않는다:
 * 한 초안이 Threads 로 먼저 나가도 IG variant 는 아직 미발행일 수 있다(플랫폼별 독립 판단).
 * 금지 문구는 *건너뛴다*(실패로 만들지 않는다) — 크론은 첫 실패에서 그 플랫폼을 멈추므로.
 */
function isEligibleFor(
  draft: SocialPostDraft,
  platform: SocialPlatform,
  markers: PublishMarkerMap
): boolean {
  if (draft.status === 'rejected' || markedByHand(draft, markers)) return false
  const variant = draft.variants.find((v) => v.platform === platform)
  if (!variant || !variant.caption) return false
  if (isPublishedOn(draft, platform, markers)) return false
  return bannedCopyHits(draft, platform).length === 0
}

/**
 * 그날 초안 중 플랫폼별로 나갈 수 있는 초안 수 — 반려 아님 + 그 플랫폼 캡션 있음 + 금지 문구
 * 없음(isEligibleFor 에서 발행 여부만 뺀 것: 이미 나간 초안도 그 플랫폼 몫이다). 심사·안전 검사가
 * 한 플랫폼만 보류한 초안은 그 플랫폼 캡션이 없어 여기서 빠진다.
 */
export function platformDraftCounts(drafts: readonly SocialPostDraft[]): {
  threads: number
  instagram: number
} {
  const count = (platform: AutoPublishPlatform): number =>
    drafts.filter((d) => {
      if (d.status === 'rejected') return false
      const v = d.variants.find((x) => x.platform === platform)
      return Boolean(v?.caption) && bannedCopyHits(d, platform).length === 0
    }).length
  return { threads: count('threads'), instagram: count('instagram') }
}

/** 경보 코드에 쓰는 플랫폼 이름 — platform_starved:ig / platform_starved:threads. */
export type StarvedPlatformCode = 'ig' | 'threads'

/**
 * 초안은 있는데 한 플랫폼이 나갈 초안 0 건 — 그 플랫폼은 그날 게시 0 (심사·안전 검사 보류가 한
 * 플랫폼에만 몰린 경우). 초안이 아예 없으면 빈 배열(그건 no_drafts 경보 몫). 두 플랫폼 다 0 이면
 * 둘 다 돌려준다(초안은 있지만 전부 반려·금지 문구).
 */
export function starvedPlatforms(
  counts: { threads: number; instagram: number },
  totalDrafts: number
): StarvedPlatformCode[] {
  if (totalDrafts === 0) return []
  const out: StarvedPlatformCode[] = []
  if (counts.instagram === 0) out.push('ig')
  if (counts.threads === 0) out.push('threads')
  return out
}

/**
 * 그날(socialDayKey) 초안 크론이 다 끝났다고 볼 시각 — 마지막 실행 10:35 UTC(vercel.json) + 함수
 * 상한 300초 뒤. 어드민 상태는 그 뒤에만 "굶는 플랫폼"을 띄운다(뒤 실행이 아직 채울 수 있을 때
 * 경보를 내지 않는다). 소셜 하루(America/New_York)의 UTC 날짜 = dayKey 인 아침에 돈다.
 */
export const DRAFT_RUNS_DONE_UTC_MINUTE = 10 * 60 + 45

export function draftRunsDoneFor(dayKey: string, now: Date = new Date()): boolean {
  const hh = String(Math.floor(DRAFT_RUNS_DONE_UTC_MINUTE / 60)).padStart(2, '0')
  const mm = String(DRAFT_RUNS_DONE_UTC_MINUTE % 60).padStart(2, '0')
  const doneAt = Date.parse(`${dayKey}T${hh}:${mm}:00Z`)
  return Number.isFinite(doneAt) && now.getTime() >= doneAt
}

// 같은 초안이 두 플랫폼에 같은 시간대에 나가면 "복붙 계정"처럼 보인다 — 다른
// 플랫폼으로 최근 60분 안에 나간 초안은 이번엔 고르지 않는다.
const CROSS_PLATFORM_GAP_MS = 60 * 60 * 1000

function publishedElsewhereRecently(
  draft: SocialPostDraft,
  platform: SocialPlatform,
  markers: PublishMarkerMap,
  now: Date
): boolean {
  const times: string[] = []
  for (const v of draft.variants) {
    if (v.platform !== platform && v.publishedAt) times.push(v.publishedAt)
  }
  for (const other of AUTO_PLATFORMS) {
    if (other === platform) continue
    const at = markers.get(markerMapKey(draft.id, other))?.at
    if (at) times.push(at)
  }
  const nowMs = now.getTime()
  return times.some((t) => {
    const ms = Date.parse(t)
    return Number.isFinite(ms) && nowMs - ms < CROSS_PLATFORM_GAP_MS
  })
}

/** 이 플랫폼 variant 의 마지막 발행 실패 기록(성공하면 지워진다). */
function failedOn(d: SocialPostDraft, platform: SocialPlatform): boolean {
  return Boolean(d.variants.find((v) => v.platform === platform)?.publishError)
}

/** 결과 불명 실패(게시됐을 수 있음) — 자동 발행은 다시 고르지 않는다. */
function uncertainOn(d: SocialPostDraft, platform: SocialPlatform): boolean {
  return d.variants.find((v) => v.platform === platform)?.publishUncertain === true
}

/** 이 플랫폼으로 실제 나간 미디어 종류(기록 우선, 구버전은 초안에서 추정). */
function publishedMediaKind(d: SocialPostDraft, platform: SocialPlatform): string {
  const v = d.variants.find((x) => x.platform === platform)
  if (v?.mediaKind) return v.mediaKind
  return draftVisualKind(d) ?? 'image'
}

/** date 이전 n 소셜일 (date 제외, 최근 것부터). 달력 산술은 UTC 정오 기준. */
function previousDays(date: string, n: number): string[] {
  const [y, m, d] = date.split('-').map(Number)
  const base = Date.UTC(y, m - 1, d, 12)
  return Array.from({ length: Math.max(0, n) }, (_, i) =>
    new Date(base - (i + 1) * 86_400_000).toISOString().slice(0, 10)
  )
}

/**
 * 최근 7 소셜일(오늘 포함)의 그 플랫폼 글 — 반복 가드 입력. 지난 날은 그 날짜 키의 초안 중
 * 그 플랫폼으로 나간 것(기록 기준), 오늘은 이미 읽은 drafts + 마커. 읽기 실패한 날은 빠진다.
 */
async function recentPlatformPosts(
  date: string,
  today: SocialPostDraft[],
  markers: PublishMarkerMap,
  platform: AutoPublishPlatform
): Promise<RecentPost[]> {
  const out: RecentPost[] = []
  const push = (d: SocialPostDraft, day: string) =>
    out.push({
      id: d.id,
      date: day,
      cardName: d.cardName || '',
      text: draftPlatformText(d, platform),
      body: draftCaption(d, platform),
      ...(d.series ? { series: d.series } : {}),
    })
  for (const d of today) if (isPublishedOn(d, platform, markers)) push(d, date)
  const days = previousDays(date, SIMILAR_DAYS - 1)
  const lists = await Promise.all(
    days.map((day) =>
      getDrafts(day).catch((error) => {
        logger.warn('[social/schedule] repeat guard could not read a past day', { day, error })
        return [] as SocialPostDraft[]
      })
    )
  )
  days.forEach((day, i) => {
    for (const d of lists[i] ?? []) {
      // 그 날짜 키의 초안만 — 다른 날 초안이 섞여 들어와도 날짜를 잘못 매기지 않게.
      if (d.date !== day) continue
      if (variantPublished(d, platform)) push(d, day)
    }
  })
  return out
}

/**
 * 반복 가드가 지금 그 플랫폼에서 뺄 초안 id — 비주얼 대상 선정(visuals.ts)이 IG 가 올리지 못할
 * 초안에 캐러셀·릴스를 만들지 않게(발행 선택과 같은 repeatsRecent·같은 최근 글).
 * 가드 꺼짐 ⇒ 빈 집합. 최근 글을 못 읽으면 빈 집합(예전처럼 고른다) — 던지지 않는다.
 */
export async function repeatBlockedIds(
  date: string,
  drafts: SocialPostDraft[],
  markers: PublishMarkerMap,
  platform: AutoPublishPlatform
): Promise<Set<string>> {
  const out = new Set<string>()
  if (!repeatGuardEnabled() || drafts.length === 0) return out
  try {
    const recent = await recentPlatformPosts(date, drafts, markers, platform)
    for (const d of drafts) if (repeatsRecent(d, recent, date, platform)) out.add(d.id)
  } catch (error) {
    logger.warn('[social/schedule] repeat guard ids unavailable', {
      date,
      platform,
      error: error instanceof Error ? error.message : String(error),
    })
  }
  return out
}

/**
 * 다음에 발행할 초안 1개를 고른다(하루 상한·슬롯 체크는 호출부 크론이 한다).
 *
 * 공통: 반려 제외 · 그 플랫폼 미발행(기록·마커) · 다른 플랫폼으로 60분 안에 나간
 * 초안 제외 · 허용 로케일만 · 결과 불명 실패(publishUncertain) 제외 · 이 플랫폼으로
 * 이미 실패한 초안은 맨 뒤 · 반복 가드(repeatGuard.ts, SOCIAL_REPEAT_GUARD=off 로 끔): 최근 3
 * 소셜일 안에 같은 소재(cardName)가 그 플랫폼으로 나갔거나, 최근 7 소셜일 그 플랫폼 글과
 * 머리·본문이 너무 비슷한 초안은 *뺀다*(덜 올리는 게 반복보다 낫다 — id 만 로그).
 *
 * Instagram:
 *   1. 릴스(videoUrl)·캐러셀(slideImageUrls) 초안 먼저 — 오늘 덜 나간 종류 먼저
 *      (릴스/캐러셀 교대로 둘 다 쓰이게)
 *   1. 시리즈 초안 먼저(12띠 목록 → 다른 시리즈, series.igSeriesRank) — y2027 창 월요일엔 목록이 캐러셀이고
 *      y2027 은 단일 카드라, 단일 자리에서 y2027 이 judge 점수와 무관하게 먼저 나간다
 *   2. judge.instagram 높은 순
 *   3. (동점) 오늘 아직 안 나간 카테고리 먼저
 *   4. 카테고리 로테이션(Threads 와 한 칸 어긋나게 — 같은 날 다른 주제)
 * Threads:
 *   0. (두 플랫폼 공통 — 아래 참조) 반복 가드.
 *   0. IG 몫(IG 설정됨 + 캐러셀/릴스가 있고 IG 미발행·미실패)은 빼둔다 — 다른 후보가
 *      없을 때만 허용. 시리즈 초안(series)은 IG 몫에서 제외 — 두 플랫폼 모두 나간다.
 *   1. 시리즈 초안 먼저 (12 UTC 첫 글 → 셀프 링크 대상)
 *   1. 일진 가족(사주·캘린더·띠운세, 시리즈 포함)이 오늘 이미 2건이면 세 번째 가족은 맨 뒤
 *   1. 오늘 아직 안 나간 카테고리 먼저
 *   2. judge.threads 높은 순
 *   3. 각도 A/B 교대(오늘 덜 나간 각도 먼저)
 *   4. 카테고리 로테이션
 * 마지막 동점은 오늘 안 나간 로케일 → 날짜별 로케일 교대 순.
 *
 * focus(이번 주 방향의 집중 카테고리, direction.ts): Threads 는 "오늘 아직 안 나간 카테고리"
 * 바로 뒤, Instagram 은 비주얼 순위 바로 뒤에 집중 카테고리를 먼저 둔다 — 카테고리 다양화와
 * 릴스/캐러셀 몫은 그대로 두고 남는 자리에서만 기운다. focus = [] 면 기존 순서와 같다.
 */
export async function pickNextPlatformDraft(
  date: string,
  locales: Array<'ko' | 'en'>,
  platform: AutoPublishPlatform,
  now: Date = new Date(),
  focus: readonly SocialCategory[] = []
): Promise<SocialPostDraft | null> {
  const drafts = await getDrafts(date)
  if (drafts.length === 0) return null
  const markers = await readPublishMarkers(drafts, AUTO_PLATFORMS)

  const baseOrder = categoryOrderForDate(date)
  const order = platform === 'instagram' ? [...baseOrder.slice(1), baseOrder[0]] : baseOrder
  const rank = (c: SocialCategory) => {
    const i = order.indexOf(c)
    return i < 0 ? 999 : i
  }
  const localeOrder = localeOrderForDate(date, locales, platform)

  // 오늘 이 플랫폼으로 이미 나간 카테고리/로케일/각도/미디어 — 다양화 기준.
  const publishedCats = new Set<SocialCategory>()
  const publishedLocales = new Set<'ko' | 'en'>()
  const angleCount: Record<SocialAngle, number> = { A: 0, B: 0 }
  let reels = 0
  let carousels = 0
  for (const d of drafts) {
    if (!isPublishedOn(d, platform, markers)) continue
    publishedCats.add(draftCategory(d))
    publishedLocales.add(d.locale)
    angleCount[draftAngle(d)] += 1
    const kind = publishedMediaKind(d, platform)
    if (kind === 'reel') reels += 1
    else if (kind === 'carousel') carousels += 1
  }
  const preferredAngle: SocialAngle = angleCount.A <= angleCount.B ? 'A' : 'B'
  const preferredVisual: 'reel' | 'carousel' = reels <= carousels ? 'reel' : 'carousel'

  let eligible = drafts.filter(
    (d) =>
      locales.includes(d.locale) &&
      isEligibleFor(d, platform, markers) &&
      !uncertainOn(d, platform) &&
      !publishedElsewhereRecently(d, platform, markers, now)
  )
  // 금지 문구로 건너뛴 미발행 초안 — 어드민이 고치거나 다시 만들 수 있게 남긴다(본문 없음).
  const bannedSkipped = drafts
    .filter((d) => locales.includes(d.locale) && d.status !== 'rejected')
    .filter((d) => !isPublishedOn(d, platform, markers))
    .map((d) => ({ id: d.id, hits: bannedCopyHits(d, platform) }))
    .filter((x) => x.hits.length > 0)
  if (bannedSkipped.length > 0) {
    logger.info('[social/schedule] skipped drafts with banned copy', {
      date,
      platform,
      skipped: bannedSkipped,
    })
  }

  // 반복 가드 — 두 플랫폼 모두, 그 플랫폼으로 나간 최근 글끼리만 비교한다.
  if (repeatGuardEnabled() && eligible.length > 0) {
    const recent = await recentPlatformPosts(date, drafts, markers, platform)
    const skipped: Array<{ id: string; reason: string }> = []
    eligible = eligible.filter((d) => {
      const reason = repeatsRecent(d, recent, date, platform)
      if (reason) skipped.push({ id: d.id, reason })
      return !reason
    })
    if (skipped.length > 0) {
      logger.info('[social/schedule] repeat guard skipped drafts', { date, platform, skipped })
    }
  }

  let familyToday = 0
  if (platform === 'threads') {
    for (const d of drafts) {
      if (isPublishedOn(d, 'threads', markers) && DAY_PILLAR_FAMILY.has(draftCategory(d))) {
        familyToday += 1
      }
    }
    // IG 몫 — IG 가 실제로 가져갈 비주얼 초안은 Threads 가 먼저 쓰지 않는다.
    // (IG 미설정 · IG 발행 실패/불명이면 IG 몫이 아니다. 시리즈 초안은 양쪽 모두 나간다.)
    const igOn = instagramAdapter.isConfigured()
    const reservedForIg = (d: SocialPostDraft) =>
      igOn &&
      !d.series &&
      draftVisualKind(d) !== null &&
      isEligibleFor(d, 'instagram', markers) &&
      !failedOn(d, 'instagram') &&
      !uncertainOn(d, 'instagram')
    const free = eligible.filter((d) => !reservedForIg(d))
    if (free.length > 0) eligible = free
  }

  const judgeScore = (d: SocialPostDraft) => {
    const s = platform === 'instagram' ? d.judge?.instagram : d.judge?.threads
    return typeof s === 'number' && Number.isFinite(s) ? s : 0
  }
  const focusRank = (c: SocialCategory) => (focus.includes(c) ? 0 : 1)
  const visualRank = (d: SocialPostDraft) => {
    const kind = draftVisualKind(d)
    if (kind === null) return 2
    return kind === preferredVisual ? 0 : 1
  }

  /**
   * Threads 시리즈 순서 — y2027 글이 그날 첫 글(셀프 링크 /2027)이고, week12 가 다음. y2027 창 안
   * 월요일의 두 번째 시리즈(12띠 목록, extraSeriesFor)는 일진 가족 상한을 지킨다: 그날 사주·캘린더·
   * 띠운세가 이미 2번 나갔으면 시리즈 우선권 없이 세 번째 가족 글처럼 맨 뒤로 간다.
   */
  const seriesRank = (d: SocialPostDraft): number => {
    if (!d.series) return 2
    if (d.series === 'y2027') return 0
    if (familyToday >= 2 && extraSeriesFor(d.date) === d.series) return 2
    return 1
  }

  eligible.sort((a, b) => {
    // 이 플랫폼으로 이미 실패한 초안은 맨 뒤 — 같은 초안이 슬롯마다 다시 실패하며
    // 하루치 슬롯을 다 막지 않게(다른 후보가 없을 때만 다시 시도).
    const byFailed = Number(failedOn(a, platform)) - Number(failedOn(b, platform))
    if (byFailed !== 0) return byFailed
    const catA = draftCategory(a)
    const catB = draftCategory(b)
    const seenCat = Number(publishedCats.has(catA)) - Number(publishedCats.has(catB))
    const byFocus = focusRank(catA) - focusRank(catB)
    if (platform === 'instagram') {
      const byVisual = visualRank(a) - visualRank(b)
      if (byVisual !== 0) return byVisual
      const bySeries = igSeriesRank(a) - igSeriesRank(b)
      if (bySeries !== 0) return bySeries
      if (byFocus !== 0) return byFocus
      const byJudge = judgeScore(b) - judgeScore(a)
      if (byJudge !== 0) return byJudge
      if (seenCat !== 0) return seenCat
    } else {
      const bySeries = seriesRank(a) - seriesRank(b)
      if (bySeries !== 0) return bySeries
      const thirdFamily = (d: SocialPostDraft) =>
        Number(familyToday >= 2 && DAY_PILLAR_FAMILY.has(draftCategory(d)))
      const byFamily = thirdFamily(a) - thirdFamily(b)
      if (byFamily !== 0) return byFamily
      if (seenCat !== 0) return seenCat
      if (byFocus !== 0) return byFocus
      const byJudge = judgeScore(b) - judgeScore(a)
      if (byJudge !== 0) return byJudge
      const byAngle =
        Number(draftAngle(a) !== preferredAngle) - Number(draftAngle(b) !== preferredAngle)
      if (byAngle !== 0) return byAngle
    }
    const byCat = rank(catA) - rank(catB)
    if (byCat !== 0) return byCat
    const seenLoc = Number(publishedLocales.has(a.locale)) - Number(publishedLocales.has(b.locale))
    if (seenLoc !== 0) return seenLoc
    return localeOrder.indexOf(a.locale) - localeOrder.indexOf(b.locale)
  })
  return eligible[0] ?? null
}
