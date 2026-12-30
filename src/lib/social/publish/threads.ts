// src/lib/social/publish/threads.ts
//
// Threads Graph API 발행 — 2단계: (1) 미디어 컨테이너 생성 (2) 게시.
// env: THREADS_USER_ID, THREADS_ACCESS_TOKEN. 글 또는 그림 1장, 만화(toon)는 캐러셀(2~10장).
// 문서: https://developers.facebook.com/docs/threads

import { logger } from '@/lib/logger'
import { getThreadsAccessToken } from '../threadsToken'
import type { PublishAdapter, PublishInput, PublishResult } from './types'
import { composeTextForThreads } from './types'

const GRAPH = 'https://graph.threads.net/v1.0'

// 컨테이너 생성 → 게시 사이 서버 처리 대기. 텍스트는 보통 즉시지만 이미지는
// 지연이 있어, 게시가 "media not ready" 로 실패하면 짧게 backoff 후 재시도.
const PUBLISH_RETRY_DELAYS_MS = [1500, 4000, 8000]

/** 우리가 한 게시물에 올리는 그림 상한(만화). */
const CAROUSEL_MAX = 10
// 컨테이너가 FINISHED 가 될 때까지 기다리는 간격·횟수 — 합 ≈ 60초(크론 maxDuration 300 안).
const READY_POLL_MS = 3_000
const READY_POLLS = 20

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 설정 여부는 env 기준(동기) — 실제 토큰은 발행 시점에 Redis(자동 갱신본)
// 우선으로 읽는다 (threadsToken.ts).
function envUserId(): string | null {
  const userId = (process.env.THREADS_USER_ID || '').trim()
  return userId || null
}

function isEnvConfigured(): boolean {
  return envUserId() !== null && (process.env.THREADS_ACCESS_TOKEN || '').trim() !== ''
}

async function creds(): Promise<{ userId: string; token: string } | null> {
  const userId = envUserId()
  const token = await getThreadsAccessToken()
  return userId && token ? { userId, token } : null
}

async function postForm(url: string, params: Record<string, string>): Promise<Response> {
  const body = new URLSearchParams(params)
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  })
}

/**
 * Threads topic_tag 정리 — '#' 접두 제거, 마침표·앰퍼샌드 제거(API 가 거부), 50자 상한.
 */
export function sanitizeTopicTag(raw: string): string {
  return raw.replace(/^#+/, '').trim().replace(/[.&]/g, '').slice(0, 50).trim()
}

interface Creds {
  userId: string
  token: string
}

type Created = { ok: true; id: string } | { ok: false; status: number; error: string }

async function makeContainer(c: Creds, params: Record<string, string>): Promise<Created> {
  const res = await postForm(`${GRAPH}/${c.userId}/threads`, { ...params, access_token: c.token })
  if (!res.ok) {
    const t = await res.text().catch(() => '')
    return { ok: false, status: res.status, error: `container: ${res.status} ${t.slice(0, 200)}` }
  }
  const { id } = (await res.json()) as { id?: string }
  return id ? { ok: true, id } : { ok: false, status: 200, error: 'no creation id' }
}

/** 꼭 필요하지 않은 값(토픽·읽어 주는 글) 때문에 400 이면 그 값 없이 한 번만 다시. */
async function makeContainerWith(
  c: Creds,
  params: Record<string, string>,
  optional: 'topic_tag' | 'alt_text',
  value: string | undefined
): Promise<Created> {
  if (!value) return makeContainer(c, params)
  const first = await makeContainer(c, { ...params, [optional]: value })
  if (first.ok || first.status !== 400) return first
  logger.warn(`[publish/threads] container rejected with ${optional}, retrying without it`, {
    error: first.error,
  })
  return makeContainer(c, params)
}

/** 컨테이너들이 다 준비될 때까지. 오류·만료·시간 초과면 사유를, 다 됐으면 null 을 돌려준다. */
async function waitUntilReady(c: Creds, ids: readonly string[]): Promise<string | null> {
  let open = [...ids]
  for (let i = 0; i < READY_POLLS; i++) {
    if (i > 0) await sleep(READY_POLL_MS)
    const states = await Promise.all(
      open.map(async (id) => {
        const q = new URLSearchParams({ fields: 'status,error_message', access_token: c.token })
        const res = await fetch(`${GRAPH}/${id}?${q.toString()}`)
        // 읽기 한 번의 실패는 다음 바퀴에 다시 본다.
        if (!res.ok) return { id, status: 'IN_PROGRESS', why: '' }
        const j = (await res.json()) as { status?: string; error_message?: string }
        return { id, status: j.status ?? 'IN_PROGRESS', why: j.error_message ?? '' }
      })
    )
    const bad = states.find((s) => s.status === 'ERROR' || s.status === 'EXPIRED')
    if (bad) return `container ${bad.status}: ${bad.why.slice(0, 200)}`
    open = states.filter((s) => s.status !== 'FINISHED').map((s) => s.id)
    if (open.length === 0) return null
  }
  return 'container not ready in time'
}

/**
 * 만화 캐러셀 — 그림마다 자식 컨테이너(is_carousel_item) → 다 준비되면 CAROUSEL 컨테이너 → 게시.
 * 한 장이라도 안 되면 아무것도 올리지 않는다. 게시 전 단계의 실패는 다시 시도해도 안전하고, 게시 요청이
 * 끊기거나 5xx 로 끝나면 실제로 나갔을 수 있어 uncertain 으로 돌려준다(자동 재시도 금지 → 중복 없음).
 */
async function publishCarousel(
  c: Creds,
  urls: readonly string[],
  text: string,
  topicTag: string,
  altText: string | undefined
): Promise<PublishResult> {
  const fail = (error: string, uncertain = false): PublishResult => ({
    ok: false,
    platform: 'threads',
    error,
    ...(uncertain ? { uncertain: true } : {}),
  })
  const children: string[] = []
  for (const [i, url] of urls.entries()) {
    const child = await makeContainerWith(
      c,
      { media_type: 'IMAGE', image_url: url, is_carousel_item: 'true' },
      'alt_text',
      i === 0 ? altText : undefined
    )
    if (!child.ok) return fail(`carousel item ${i + 1} ${child.error}`)
    children.push(child.id)
  }
  const childProblem = await waitUntilReady(c, children)
  if (childProblem) return fail(`carousel items: ${childProblem}`)

  const parent = await makeContainerWith(
    c,
    { media_type: 'CAROUSEL', children: children.join(','), text },
    'topic_tag',
    topicTag || undefined
  )
  if (!parent.ok) return fail(`carousel ${parent.error}`)
  const parentProblem = await waitUntilReady(c, [parent.id])
  if (parentProblem) return fail(`carousel: ${parentProblem}`)

  let lastErr = ''
  let uncertain = false
  for (let attempt = 0; attempt <= PUBLISH_RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(PUBLISH_RETRY_DELAYS_MS[attempt - 1])
    let res: Response
    try {
      res = await postForm(`${GRAPH}/${c.userId}/threads_publish`, {
        creation_id: parent.id,
        access_token: c.token,
      })
    } catch (error) {
      return fail(`publish: ${error instanceof Error ? error.message : 'network'}`, true)
    }
    if (res.ok) {
      const { id } = (await res.json().catch(() => ({}))) as { id?: string }
      logger.info('[publish/threads] carousel published', { id, attempt, pictures: urls.length })
      return {
        ok: true,
        platform: 'threads',
        externalId: id,
        url: id ? `https://www.threads.net/t/${id}` : undefined,
        mediaKind: 'carousel',
      }
    }
    lastErr = `${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`
    if (res.status >= 500) uncertain = true
    // 4xx(잘못된 요청·중복 등)는 재시도해도 소용없으니 즉시 중단.
    if (res.status >= 400 && res.status < 500 && res.status !== 429) break
  }
  return fail(`publish: ${lastErr}`, uncertain)
}

export const threadsAdapter: PublishAdapter = {
  platform: 'threads',
  isConfigured: () => isEnvConfigured(),

  async publish(input: PublishInput): Promise<PublishResult> {
    const c = await creds()
    if (!c) return { ok: false, platform: 'threads', skipped: 'not_configured' }

    // 해시태그는 *본문에 넣지 않는다* — 본문 끝 "#koreanastrology" 는 Threads
    // 에서 어색한 꼬리 줄로 렌더된다. 대신 토픽을 API 의 topic_tag 로 넘겨
    // 토픽 칩(계정명 옆)만 달고 본문은 깨끗하게 유지한다. 토픽은 오케스트레이터가 주는
    // 카테고리별 고정값(input.topicTag), 없으면 예전처럼 첫 태그.
    const topicTag = sanitizeTopicTag(input.topicTag ?? input.hashtags[0] ?? '')
    // 500자 상한에 맞춰 안전 조립 — 초과 시 캡션 트림.
    const { text, trimmed } = composeTextForThreads({ ...input, hashtags: [] })
    if (trimmed) logger.warn('[publish/threads] text trimmed to fit 500-char limit')
    const carousel = input.carouselImageUrls ?? []
    if (carousel.length > CAROUSEL_MAX) {
      return { ok: false, platform: 'threads', error: `too many pictures: ${carousel.length}` }
    }
    try {
      if (carousel.length >= 2) {
        return await publishCarousel(c, carousel, text, topicTag, input.altText)
      }
      // 1) 컨테이너 생성 (이미지 있으면 IMAGE, 없으면 TEXT).
      const containerParams: Record<string, string> = input.imageUrl
        ? { media_type: 'IMAGE', image_url: input.imageUrl, text, access_token: c.token }
        : { media_type: 'TEXT', text, access_token: c.token }
      if (topicTag) containerParams.topic_tag = topicTag
      let createRes = await postForm(`${GRAPH}/${c.userId}/threads`, containerParams)
      // 토픽 태그가 거절되면(400) 토픽 없이 한 번만 다시 만든다 — 토픽 칩 하나 때문에 그 글이
      // 통째로 실패하지 않게. 컨테이너는 게시 전이라 다시 만들어도 중복 게시가 아니다.
      if (!createRes.ok && createRes.status === 400 && containerParams.topic_tag) {
        const t = await createRes.text().catch(() => '')
        logger.warn('[publish/threads] container rejected with topic_tag, retrying without it', {
          topicTag,
          status: createRes.status,
          body: t.slice(0, 200),
        })
        delete containerParams.topic_tag
        createRes = await postForm(`${GRAPH}/${c.userId}/threads`, containerParams)
      }
      if (!createRes.ok) {
        const t = await createRes.text().catch(() => '')
        return {
          ok: false,
          platform: 'threads',
          error: `container: ${createRes.status} ${t.slice(0, 200)}`,
        }
      }
      const { id: creationId } = (await createRes.json()) as { id?: string }
      if (!creationId) return { ok: false, platform: 'threads', error: 'no creation id' }

      // 2) 게시 — 컨테이너가 아직 준비 전이면 Meta 가 실패를 준다. 짧은
      //    backoff 로 재시도(특히 이미지). 마지막 시도까지 실패하면 에러 반환.
      let lastErr = ''
      for (let attempt = 0; attempt <= PUBLISH_RETRY_DELAYS_MS.length; attempt++) {
        if (attempt > 0) await sleep(PUBLISH_RETRY_DELAYS_MS[attempt - 1])
        const pubRes = await postForm(`${GRAPH}/${c.userId}/threads_publish`, {
          creation_id: creationId,
          access_token: c.token,
        })
        if (pubRes.ok) {
          const { id } = (await pubRes.json()) as { id?: string }
          logger.info('[publish/threads] published', { id, attempt })
          return {
            ok: true,
            platform: 'threads',
            externalId: id,
            url: id ? `https://www.threads.net/t/${id}` : undefined,
            mediaKind: input.imageUrl ? 'image' : 'text',
          }
        }
        lastErr = `${pubRes.status} ${(await pubRes.text().catch(() => '')).slice(0, 200)}`
        // 4xx(잘못된 요청·중복 등)는 재시도해도 소용없으니 즉시 중단.
        if (pubRes.status >= 400 && pubRes.status < 500 && pubRes.status !== 429) break
      }
      return { ok: false, platform: 'threads', error: `publish: ${lastErr}` }
    } catch (error) {
      logger.error('[publish/threads] failed', { error })
      return {
        ok: false,
        platform: 'threads',
        error: error instanceof Error ? error.message : 'unknown',
      }
    }
  },
}
