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
import { bannedHits } from './publicTextRules'
import { instagramAdapter } from './publish/instagram'
import { markerMapKey, readPublishMarkers, type PublishMarkerMap } from './publish/marker'
import {
  SOCIAL_CATEGORIES,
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

// 플랫폼별 하루 상한 env·기본값 — Threads 8(카테고리 6종 × 각도 2 = 12 초안 중
// 상위 8), IG 3(피드 도배는 언팔로 직결 — 릴스·캐러셀·이미지 각 1 정도). 최대 10.
const LIMIT_CONFIG: Record<AutoPublishPlatform, { env: string; fallback: number }> = {
  threads: { env: 'SOCIAL_THREADS_DAILY_LIMIT', fallback: 8 },
  instagram: { env: 'SOCIAL_IG_DAILY_LIMIT', fallback: 3 },
}
const DAILY_LIMIT_CAP = 10

/** 플랫폼별 하루 자동 발행 상한 (기본 Threads 8 · IG 3, env 로 1~10). */
export function platformDailyLimit(platform: AutoPublishPlatform): number {
  const { env, fallback } = LIMIT_CONFIG[platform]
  const raw = parseInt((process.env[env] || '').trim(), 10)
  if (Number.isFinite(raw) && raw > 0) return Math.min(raw, DAILY_LIMIT_CAP)
  return fallback
}

/**
 * 발행 크론 슬롯(UTC 시). vercel.json 의 social-publish 스케줄과 1:1.
 * 12 UTC ≈ 7~8am ET … 03 UTC ≈ 10~11pm ET. 04·05 UTC 는 슬롯이 아니다(하루 경계).
 */
export const PUBLISH_SLOT_HOURS_UTC: readonly number[] = [12, 13, 15, 17, 19, 21, 23, 1, 3]

/**
 * 플랫폼별 발행 슬롯 — IG 는 하루 3번(오전·오후·저녁 퇴근길)만. 상한이 슬롯 수보다 적으면
 * 앞 슬롯부터 채우고(duePublishCount 의 올림) 뒤 슬롯은 놓친 게시를 채우는 따라잡기 몫이다
 * — 예: IG 상한 2 면 15·19 UTC 에 게시, 23 UTC 는 앞 슬롯이 실패했을 때만 쓰인다.
 */
export const PLATFORM_SLOT_HOURS_UTC: Record<AutoPublishPlatform, readonly number[]> = {
  threads: [12, 13, 15, 17, 19, 21, 23, 1, 3], // ≈ 7–8am … 10–11pm ET
  instagram: [15, 19, 23], // ≈ 10–11am, 2–3pm, 6–7pm ET
}

/** 한 번의 크론 실행에서 플랫폼당 최대 게시 수 — 따라잡기도 한 번에 몰리지 않게. */
export const MAX_PUBLISH_PER_RUN = 3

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
 * 공개 문구(후크 + 그 플랫폼 캡션)의 금지 패턴(참여 유도·말버릇 등, publicTextRules) — 저장된
 * 초안이 예전 규칙으로 만들어졌거나 어드민이 직접 고친 경우에도 자동 발행이 금지 문구를
 * 내보내지 않게. 없으면 빈 배열.
 */
export function bannedCopyHits(draft: SocialPostDraft, platform: SocialPlatform): string[] {
  const caption = draft.variants.find((v) => v.platform === platform)?.caption ?? ''
  return bannedHits([draft.hook ?? '', caption].join('\n'))
}

/**
 * 해당 플랫폼으로 발행 가능한가 — 반려 아님 + 그 플랫폼 variant 에 캡션 있음 +
 * 그 플랫폼 미발행(기록·마커) + 금지 문구 없음. status='published' 는 배제하지 않는다:
 * 한 초안이 Threads 로 먼저 나가도 IG variant 는 아직 미발행일 수 있다(플랫폼별 독립 판단).
 * 금지 문구는 *건너뛴다*(실패로 만들지 않는다) — 크론은 첫 실패에서 그 플랫폼을 멈추므로.
 */
function isEligibleFor(
  draft: SocialPostDraft,
  platform: SocialPlatform,
  markers: PublishMarkerMap
): boolean {
  if (draft.status === 'rejected') return false
  const variant = draft.variants.find((v) => v.platform === platform)
  if (!variant || !variant.caption) return false
  if (isPublishedOn(draft, platform, markers)) return false
  return bannedCopyHits(draft, platform).length === 0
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

/**
 * 다음에 발행할 초안 1개를 고른다(하루 상한·슬롯 체크는 호출부 크론이 한다).
 *
 * 공통: 반려 제외 · 그 플랫폼 미발행(기록·마커) · 다른 플랫폼으로 60분 안에 나간
 * 초안 제외 · 허용 로케일만 · 결과 불명 실패(publishUncertain) 제외 · 이 플랫폼으로
 * 이미 실패한 초안은 맨 뒤.
 *
 * Instagram:
 *   1. 릴스(videoUrl)·캐러셀(slideImageUrls) 초안 먼저 — 오늘 덜 나간 종류 먼저
 *      (릴스/캐러셀 교대로 둘 다 쓰이게)
 *   2. judge.instagram 높은 순
 *   3. (동점) 오늘 아직 안 나간 카테고리 먼저
 *   4. 카테고리 로테이션(Threads 와 한 칸 어긋나게 — 같은 날 다른 주제)
 * Threads:
 *   0. IG 몫(IG 설정됨 + 캐러셀/릴스가 있고 IG 미발행·미실패)은 빼둔다 — 다른 후보가
 *      없을 때만 허용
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

  if (platform === 'threads') {
    // IG 몫 — IG 가 실제로 가져갈 비주얼 초안은 Threads 가 먼저 쓰지 않는다.
    // (IG 미설정 · IG 발행 실패/불명이면 IG 몫이 아니다.)
    const igOn = instagramAdapter.isConfigured()
    const reservedForIg = (d: SocialPostDraft) =>
      igOn &&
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
      if (byFocus !== 0) return byFocus
      const byJudge = judgeScore(b) - judgeScore(a)
      if (byJudge !== 0) return byJudge
      if (seenCat !== 0) return seenCat
    } else {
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
