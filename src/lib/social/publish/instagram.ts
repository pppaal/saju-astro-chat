// src/lib/social/publish/instagram.ts
//
// Instagram API(Instagram Login) 발행 — 2단계: (1) 미디어 컨테이너(이미지/영상 URL
// 필수) (2) media_publish. env: IG_USER_ID, IG_ACCESS_TOKEN. 미디어가 없으면
// 자동발행 불가(IG 는 텍스트 전용 게시 미지원) → unsupported.
//
// 미디어 우선순위: 릴스(videoUrl) > 캐러셀(carouselImageUrls 2~10장) > 단일 이미지.
// 캐러셀 = 슬라이드마다 자식 컨테이너(is_carousel_item) → CAROUSEL 컨테이너(children)
// → media_publish. 릴스·캐러셀 모두 게시가 일어나지 않았음이 확실한 실패는 같은 호출에서
// 단일 이미지로 폴백한다(게시 안 된 컨테이너는 무해 — 24시간 뒤 만료). 게시 단계의
// 5xx·네트워크 예외는 결과 불명(uncertain) — 폴백도 자동 재시도도 하지 않는다.
//
// 스토리(publishInstagramStory — stories.ts 전용): media_type=STORIES + image_url → media_publish.
// 피드 어댑터(publish)와 별개 진입점이라 초안·발행 마커·피드 상한을 건드리지 않는다.
//
// 호스트는 graph.instagram.com — Instagram Login 으로 발급한 토큰은
// graph.facebook.com 에서 동작하지 않는다. 실제 토큰은 발행 시점에
// Redis(주간 자동 갱신본) 우선으로 읽는다 (igToken.ts).
// The version of the API is in igVersion.ts; the older one is the net behind it (createContainer).
// 문서: https://developers.facebook.com/docs/instagram-platform/content-publishing

import { logger } from '@/lib/logger'
import { getIgAccessToken } from '../igToken'
import { igGraph, igGraphVersion, noteOlderIgVersion, olderIgVersion } from '../igVersion'
import { thrownText, withoutToken } from '../metaText'
import type { PublishAdapter, PublishInput, PublishResult } from './types'
import { META_TIMEOUT_MS, NO_MARK, composeText } from './types'

// 컨테이너 생성 → 게시 사이 이미지 처리 대기 — 준비 전이면 Meta 가 실패를
// 주므로 짧은 backoff 후 재시도(threads 어댑터와 동일 패턴).
const PUBLISH_RETRY_DELAYS_MS = [1500, 4000, 8000]
// REELS 는 Meta 서버측 영상 인코딩이 있어 컨테이너 준비가 훨씬 느리다(보통
// 15~60초). 컨테이너 상태(GET /{id}?fields=status_code)를 폴링해 FINISHED 면 게시,
// ERROR/EXPIRED 또는 예산 초과면 확정 실패 → 같은 호출에서 단일 이미지로 폴백.
// 예산 75초 + 게시 재시도 ~14초 + 폴백 ~15초 ≈ 105초 — 발행 크론(새 게시는 175초까지
// 시작)·어드민 발행 라우트(maxDuration 300) 안.
const REEL_STATUS_POLL_MS = 5000
const REEL_STATUS_BUDGET_MS = 75_000
// 상태 조회가 안 되는(필드 미지원·4xx) 경우의 예전 방식 — 게시 재시도 백오프(합계 ~50초).
const REELS_RETRY_DELAYS_MS = [5000, 8000, 12000, 12000, 12000]
// 캐러셀은 자식 이미지 전부가 처리돼야 게시된다 — 단일 이미지보다 조금 길게(합계 ~25초).
const CAROUSEL_RETRY_DELAYS_MS = [2000, 5000, 8000, 10000]
// CAROUSEL 컨테이너 생성도 자식 처리 전이면 "not ready" 를 줄 수 있다 — 짧게 재시도.
const CAROUSEL_CONTAINER_RETRY_DELAYS_MS = [2000, 5000]

// IG API 캐러셀 장수 범위(공식 2~10).
const CAROUSEL_MIN_ITEMS = 2
const CAROUSEL_MAX_ITEMS = 10

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 설정 여부는 env 기준(동기) — UI 버튼 노출/크론 게이트 판단용.
function envUserId(): string | null {
  const userId = (process.env.IG_USER_ID || '').trim()
  return userId || null
}

function isEnvConfigured(): boolean {
  return envUserId() !== null && (process.env.IG_ACCESS_TOKEN || '').trim() !== ''
}

interface Creds {
  userId: string
  token: string
  /** Changes for the rest of this post when only the older version takes its picture (createContainer). */
  version: string
}

async function creds(): Promise<Creds | null> {
  const userId = envUserId()
  const token = await getIgAccessToken()
  return userId && token ? { userId, token, version: igGraphVersion() } : null
}

async function postForm(url: string, params: Record<string, string>): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(META_TIMEOUT_MS),
  })
}

/** Meta 의 "미디어 아직 준비 안 됨" 응답(9007 / not available / not ready). */
function isMediaNotReady(bodyText: string): boolean {
  return bodyText.includes('9007') || /not available|not ready/i.test(bodyText)
}

/** 재시도해도 소용없는 4xx 인가(권한·잘못된 요청). 429·미준비는 재시도 대상. */
function isPermanent4xx(status: number, bodyText: string): boolean {
  return status >= 400 && status < 500 && status !== 429 && !isMediaNotReady(bodyText)
}

/** refused: Meta clearly said no (4xx), so nothing of it exists and it may be asked again in another way. */
type ContainerResult = { ok: true; id: string } | { ok: false; error: string; refused?: true }

/**
 * Makes a container. Clearly refused with our version of the API: the same once more with the older one, and the rest
 * of this post stays with what worked. A container is not public, so this can never post twice; an unclear answer
 * (5xx, no answer) gets no second try.
 */
async function createContainer(
  c: Creds,
  params: Record<string, string>,
  label: string,
  retryDelays: readonly number[] = []
): Promise<ContainerResult> {
  const first = await askContainer(c, params, label, retryDelays)
  const now = new Date()
  const older = olderIgVersion(now)
  if (first.ok || !first.refused || !older || c.version === older) return first
  const second = await askContainer({ ...c, version: older }, params, label, retryDelays)
  if (!second.ok) return first
  logger.warn('[publish/instagram] only the older version took the picture', {
    refused: c.version,
    used: older,
    error: first.error,
  })
  c.version = older
  await noteOlderIgVersion(older, now).catch(() => undefined)
  return second
}

/** 컨테이너 생성 1회(+미준비 재시도). 네트워크 예외는 호출부로 던진다. */
async function askContainer(
  c: Creds,
  params: Record<string, string>,
  label: string,
  retryDelays: readonly number[]
): Promise<ContainerResult> {
  let lastErr = ''
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    if (attempt > 0) await sleep(retryDelays[attempt - 1])
    const res = await postForm(`${igGraph(c.version)}/${c.userId}/media`, {
      ...params,
      access_token: c.token,
    })
    if (res.ok) {
      const { id } = (await res.json()) as { id?: string }
      if (!id) return { ok: false, error: `${label}: no creation id` }
      return { ok: true, id }
    }
    const bodyText = withoutToken(await res.text().catch(() => ''), c.token).slice(0, 300)
    lastErr = `${label}: ${res.status} ${bodyText.slice(0, 200)}`
    if (isPermanent4xx(res.status, bodyText)) return { ok: false, error: lastErr, refused: true }
    if (!isMediaNotReady(bodyText)) break
  }
  return { ok: false, error: lastErr }
}

/**
 * alt_text 를 단 이미지 컨테이너. 거절되면 alt_text 없이 한 번 더 — 읽어 주는 글 때문에 게시물이
 * 통째로 실패하지 않게(컨테이너는 게시 전이라 중복이 아니다). altText 가 없으면 createContainer 그대로.
 */
async function createImageContainer(
  c: Creds,
  params: Record<string, string>,
  label: string,
  altText: string | undefined
): Promise<ContainerResult> {
  if (!altText) return createContainer(c, params, label)
  // Without the words first, then the older version: words that are refused say nothing about the version.
  const withAlt = await askContainer(c, { ...params, alt_text: altText }, label, [])
  if (withAlt.ok) return withAlt
  logger.warn('[publish/instagram] container rejected with alt_text, retrying without it', {
    error: withAlt.error,
  })
  return createContainer(c, params, label)
}

type PublishOutcome =
  | { ok: true; id?: string; attempt: number }
  // definitive = Meta 가 모든 시도를 HTTP 오류 응답으로 거절함(게시 안 됨이 확실).
  | { ok: false; error: string; definitive: boolean }

/** 게시 요청이 나갔고 결과를 아직 모르는 동안 asked — 그때의 예외만 "올라갔을 수 있다"이다. */
interface PublishStep {
  before?: PublishInput['beforePublish']
  asked: boolean
}

/**
 * media_publish — 미디어 처리 전이면 Meta 가 HTTP 400 + code 9007("Media ID is
 * not available")을 주므로 그 경우만 backoff 재시도. 그 외 4xx(권한 등)는
 * 재시도해도 소용없으니 즉시 중단. 네트워크 예외는 호출부로 던진다(결과 불명).
 */
async function publishContainer(
  c: Creds,
  creationId: string,
  delays: readonly number[],
  step: PublishStep = { asked: false }
): Promise<PublishOutcome> {
  if (step.before && !(await step.before())) return { ok: false, error: NO_MARK, definitive: true }
  step.asked = true
  let lastErr = ''
  let saw5xx = false
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    if (attempt > 0) await sleep(delays[attempt - 1])
    const pubRes = await postForm(`${igGraph(c.version)}/${c.userId}/media_publish`, {
      creation_id: creationId,
      access_token: c.token,
    })
    if (pubRes.ok) {
      const { id } = (await pubRes.json()) as { id?: string }
      return { ok: true, id, attempt }
    }
    const bodyText = withoutToken(await pubRes.text().catch(() => ''), c.token).slice(0, 300)
    lastErr = `${pubRes.status} ${bodyText.slice(0, 200)}`
    if (pubRes.status >= 500) saw5xx = true
    if (isPermanent4xx(pubRes.status, bodyText)) break
  }
  // 5xx 가 한 번이라도 있었으면 실제 게시 여부가 불명 — 폴백(다른 미디어로 재게시)하지 않는다.
  step.asked = saw5xx
  return { ok: false, error: `publish: ${lastErr}`, definitive: !saw5xx }
}

function fail(error: string, uncertain = false): PublishResult {
  return { ok: false, platform: 'instagram', error, ...(uncertain ? { uncertain: true } : {}) }
}

async function publishSingleImage(
  c: Creds,
  step: PublishStep,
  imageUrl: string,
  caption: string,
  altText?: string
): Promise<PublishResult> {
  const created = await createImageContainer(
    c,
    { image_url: imageUrl, caption },
    'container',
    altText
  )
  if (!created.ok) return fail(created.error)
  const pub = await publishContainer(c, created.id, PUBLISH_RETRY_DELAYS_MS, step)
  if (!pub.ok) return fail(pub.error, !pub.definitive)
  logger.info('[publish/instagram] published', { id: pub.id, attempt: pub.attempt, kind: 'image' })
  return { ok: true, platform: 'instagram', externalId: pub.id, mediaKind: 'image' }
}

type ReelContainerState = 'finished' | 'failed' | 'timeout' | 'unknown'

/**
 * 릴스 컨테이너 인코딩 대기. 'unknown' = 상태를 읽을 수 없음(필드 미지원·4xx) → 호출부가
 * 예전 방식(게시 재시도 백오프)으로. 5xx·네트워크 오류는 예산 안에서 계속 폴링.
 */
async function waitForReelContainer(c: Creds, creationId: string): Promise<ReelContainerState> {
  const started = Date.now()
  let sawStatus = false
  for (;;) {
    let code = ''
    try {
      const res = await fetch(
        `${igGraph(c.version)}/${creationId}?fields=status_code&access_token=${encodeURIComponent(c.token)}`,
        { signal: AbortSignal.timeout(META_TIMEOUT_MS) }
      )
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { status_code?: unknown } | null
        code = typeof body?.status_code === 'string' ? body.status_code.toUpperCase() : ''
        if (!code) return sawStatus ? 'timeout' : 'unknown'
      } else if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        return sawStatus ? 'timeout' : 'unknown'
      }
    } catch {
      /* 네트워크 — 다음 폴링 */
    }
    if (code === 'FINISHED' || code === 'PUBLISHED') return 'finished'
    if (code === 'ERROR' || code === 'EXPIRED') return 'failed'
    if (code) sawStatus = true
    if (Date.now() - started + REEL_STATUS_POLL_MS > REEL_STATUS_BUDGET_MS) {
      return sawStatus ? 'timeout' : 'unknown'
    }
    await sleep(REEL_STATUS_POLL_MS)
  }
}

type ReelOutcome =
  | { ok: true; result: PublishResult }
  // fallbackSafe = 게시가 일어나지 않았음이 확실 → 단일 이미지로 다시 게시해도 중복 없음.
  | { ok: false; error: string; fallbackSafe: boolean }

async function publishReel(
  c: Creds,
  step: PublishStep,
  videoUrl: string,
  caption: string,
  coverUrl?: string
): Promise<ReelOutcome> {
  // share_to_feed 로 피드에도 같이 노출. cover_url = 그리드 타일(ink 커버 JPEG) — 없으면 IG 가 첫 프레임.
  const created = await createContainer(
    c,
    {
      media_type: 'REELS',
      video_url: videoUrl,
      share_to_feed: 'true',
      caption,
      ...(coverUrl ? { cover_url: coverUrl } : {}),
    },
    'container'
  )
  if (!created.ok) return { ok: false, error: created.error, fallbackSafe: true }
  const state = await waitForReelContainer(c, created.id)
  if (state === 'failed') {
    return { ok: false, error: 'reel container: ERROR', fallbackSafe: true }
  }
  if (state === 'timeout') {
    // 게시(media_publish)를 부르지 않았다 — 인코딩 중인 컨테이너는 게시 없이 만료된다.
    return { ok: false, error: 'reel container: not ready in time', fallbackSafe: true }
  }
  const pub = await publishContainer(
    c,
    created.id,
    state === 'finished' ? PUBLISH_RETRY_DELAYS_MS : REELS_RETRY_DELAYS_MS,
    step
  )
  if (!pub.ok) return { ok: false, error: pub.error, fallbackSafe: pub.definitive }
  logger.info('[publish/instagram] published', { id: pub.id, attempt: pub.attempt, kind: 'reel' })
  return {
    ok: true,
    result: { ok: true, platform: 'instagram', externalId: pub.id, mediaKind: 'reel' },
  }
}

type CarouselOutcome =
  | { ok: true; result: PublishResult }
  // fallbackSafe = 게시가 일어나지 않았음이 확실 → 단일 이미지로 다시 게시해도 중복 없음.
  | { ok: false; error: string; fallbackSafe: boolean }

async function publishCarousel(
  c: Creds,
  step: PublishStep,
  imageUrls: string[],
  caption: string,
  altTexts: readonly string[] = []
): Promise<CarouselOutcome> {
  // 1) 자식 컨테이너 — 순서 보장을 위해 순차 생성.
  const children: string[] = []
  for (let i = 0; i < imageUrls.length; i++) {
    const child = await createImageContainer(
      c,
      { image_url: imageUrls[i], is_carousel_item: 'true' },
      `carousel item ${i + 1}`,
      altTexts[i]
    )
    if (!child.ok) return { ok: false, error: child.error, fallbackSafe: true }
    children.push(child.id)
  }
  // 2) CAROUSEL 컨테이너.
  const parent = await createContainer(
    c,
    { media_type: 'CAROUSEL', children: children.join(','), caption },
    'carousel container',
    CAROUSEL_CONTAINER_RETRY_DELAYS_MS
  )
  if (!parent.ok) return { ok: false, error: parent.error, fallbackSafe: true }
  // 3) 게시. 네트워크 예외는 결과 불명이라 위로 던져 폴백하지 않는다.
  const pub = await publishContainer(c, parent.id, CAROUSEL_RETRY_DELAYS_MS, step)
  if (!pub.ok) return { ok: false, error: pub.error, fallbackSafe: pub.definitive }
  logger.info('[publish/instagram] published', {
    id: pub.id,
    attempt: pub.attempt,
    kind: 'carousel',
    items: children.length,
  })
  return {
    ok: true,
    result: { ok: true, platform: 'instagram', externalId: pub.id, mediaKind: 'carousel' },
  }
}

/**
 * 스토리 발행 결과. code = 로그·어드민 표시용 짧은 코드(토큰·응답 본문 없음, [a-z0-9_] 만).
 * uncertain = 게시 단계 5xx·네트워크 예외(실제로 올라갔을 수 있음 → 자동 재시도 금지).
 */
export type StoryPublishResult =
  | { ok: true; id?: string }
  | { ok: false; code: string; uncertain: boolean }

/**
 * 실패 문자열(createContainer/publishContainer 가 만든 `label: 400 {body}`)에서 코드만 —
 * 단계 + HTTP 상태 + Meta 오류 code/subcode. 본문 원문·토큰은 담지 않는다.
 * 예: container_400_m10_2207050 · publish_not_ready · container_no_id.
 */
export function storyErrorCode(phase: 'container' | 'publish', error: string): string {
  if (/no creation id/.test(error)) return `${phase}_no_id`
  if (isMediaNotReady(error)) return `${phase}_not_ready`
  const status = /:\s(\d{3})\b/.exec(error)?.[1]
  const meta = /"code"\s*:\s*(\d{1,6})/.exec(error)?.[1]
  const sub = /"error_subcode"\s*:\s*(\d{1,9})/.exec(error)?.[1]
  return [phase, status ?? 'error', meta ? `m${meta}` : '', sub ?? ''].filter(Boolean).join('_')
}

/**
 * IG 스토리 1장 — 2단계: 컨테이너(media_type=STORIES + image_url; JPEG ≤ 8MB, 9:16) → media_publish.
 * 캡션·스티커는 없다(API 가 스티커를 지원하지 않는다 — 그림에 "link in bio" 가 찍혀 있다). 미준비(9007)는
 * 피드와 같은 백오프로 재시도. 컨테이너 단계 실패·예외는 게시 안 됨이 확실(재시도 가능), 게시 단계의
 * 5xx·네트워크 예외는 결과 불명(uncertain).
 */
async function publishStory(c: Creds, imageUrl: string): Promise<StoryPublishResult> {
  let created: ContainerResult
  try {
    created = await createContainer(c, { media_type: 'STORIES', image_url: imageUrl }, 'container')
  } catch {
    return { ok: false, code: 'container_network', uncertain: false }
  }
  if (!created.ok) {
    return { ok: false, code: storyErrorCode('container', created.error), uncertain: false }
  }
  let pub: PublishOutcome
  try {
    pub = await publishContainer(c, created.id, PUBLISH_RETRY_DELAYS_MS)
  } catch {
    return { ok: false, code: 'publish_network', uncertain: true }
  }
  if (!pub.ok) {
    return {
      ok: false,
      code: storyErrorCode('publish', pub.error),
      uncertain: !pub.definitive,
    }
  }
  logger.info('[publish/instagram] published', { id: pub.id, attempt: pub.attempt, kind: 'story' })
  return { ok: true, id: pub.id }
}

/**
 * 스토리 게시(자동 발행 크론의 스토리 단계 전용 — stories.ts). 피드 어댑터와 같은 토큰·호스트·
 * 재시도 규칙. 피드 상한(IG_DAILY_HARD_CAP)과 무관하다 — 초안·발행 마커를 건드리지 않는다.
 */
export async function publishInstagramStory(imageUrl: string): Promise<StoryPublishResult> {
  if (!/^https:\/\//.test(imageUrl)) return { ok: false, code: 'bad_image_url', uncertain: false }
  const c = await creds()
  if (!c) return { ok: false, code: 'not_configured', uncertain: false }
  return publishStory(c, imageUrl)
}

function carouselUrls(input: PublishInput): string[] | null {
  const urls = (input.carouselImageUrls ?? []).filter(
    (u) => typeof u === 'string' && /^https?:\/\//.test(u)
  )
  if (urls.length < CAROUSEL_MIN_ITEMS || urls.length > CAROUSEL_MAX_ITEMS) return null
  return urls
}

export const instagramAdapter: PublishAdapter = {
  platform: 'instagram',
  isConfigured: () => isEnvConfigured(),

  async publish(input: PublishInput): Promise<PublishResult> {
    const c = await creds()
    if (!c) return { ok: false, platform: 'instagram', skipped: 'not_configured' }
    const carousel = input.videoUrl ? null : carouselUrls(input)
    if (!input.imageUrl && !input.videoUrl && !carousel) {
      // IG 피드는 미디어가 필수 — 이미지/영상 없으면 자동발행 불가.
      return { ok: false, platform: 'instagram', skipped: 'unsupported', error: 'media required' }
    }

    const caption = composeText(input)
    const step: PublishStep = { before: input.beforePublish, asked: false }
    try {
      // 영상이 있으면 REELS 로 — 정적 이미지 대비 알고리즘 노출이 월등하다.
      // 확정 실패(인코딩 ERROR·시간 초과·Meta 거절)면 같은 호출에서 카드 이미지로 폴백 —
      // 같은 릴스가 슬롯마다 다시 실패하며 IG 하루치를 막지 않게.
      if (input.videoUrl) {
        const reel = await publishReel(c, step, input.videoUrl, caption, input.coverUrl)
        if (reel.ok) return reel.result
        if (!reel.fallbackSafe) return fail(reel.error, true)
        if (!input.imageUrl) return fail(reel.error)
        logger.warn('[publish/instagram] reel failed — falling back to single image', {
          error: reel.error,
        })
        return await publishSingleImage(c, step, input.imageUrl, caption)
      }

      if (carousel) {
        const out = await publishCarousel(c, step, carousel, caption, input.altTexts)
        if (out.ok) return out.result
        if (!out.fallbackSafe) return fail(out.error, true)
        if (!input.imageUrl) return fail(out.error)
        logger.warn('[publish/instagram] carousel failed — falling back to single image', {
          error: out.error,
        })
        return await publishSingleImage(c, step, input.imageUrl, caption)
      }

      return await publishSingleImage(c, step, input.imageUrl!, caption, input.altTexts?.[0])
    } catch (error) {
      // 네트워크 예외 — 게시 단계였다면 실제로 나갔을 수 있다(결과 불명 → 자동 재시도 금지). 그 전이면
      // 그냥 실패다(다음 실행이 다시 시도한다).
      logger.error('[publish/instagram] failed', { error })
      return fail(thrownText(error, c.token, 'unknown'), step.asked)
    }
  },
}
