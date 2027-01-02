// src/lib/social/publish/threads.ts
//
// Threads Graph API 발행 — 2단계: (1) 미디어 컨테이너 생성 (2) 게시.
// env: THREADS_USER_ID, THREADS_ACCESS_TOKEN. 글 또는 그림 1장, 만화(toon)는 캐러셀(2~10장).
// 문서: https://developers.facebook.com/docs/threads

import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { thrownText, withoutToken } from '../metaText'
import { getThreadsAccessToken } from '../threadsToken'
import type { PublishAdapter, PublishInput, PublishResult, PublishedMediaKind } from './types'
import { META_TIMEOUT_MS, NO_MARK, composeTextForThreads } from './types'

const GRAPH = 'https://graph.threads.net/v1.0'

// 게시가 429(잠시 뒤에)로 거절되면 짧게 쉬었다가 다시.
const PUBLISH_RETRY_DELAYS_MS = [1500, 4000, 8000]

/** 우리가 한 게시물에 올리는 그림 상한(만화). */
const CAROUSEL_MAX = 10
// 컨테이너가 FINISHED 가 될 때까지 기다리는 간격·횟수 — 합 ≈ 60초(크론 maxDuration 300 안).
const READY_POLL_MS = 3_000
const READY_POLLS = 20
// 그림 한 장: 상태를 못 읽는 채로 이만큼 물었으면 그냥 게시해 본다.
const BLIND_POLLS = 3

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
    signal: AbortSignal.timeout(META_TIMEOUT_MS),
  })
}

const failed = (error: string, uncertain = false): PublishResult => ({
  ok: false,
  platform: 'threads',
  error,
  ...(uncertain ? { uncertain: true } : {}),
})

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
    const t = withoutToken(await res.text().catch(() => ''), c.token)
    return { ok: false, status: res.status, error: `container: ${res.status} ${t.slice(0, 200)}` }
  }
  const { id } = (await res.json()) as { id?: string }
  return id ? { ok: true, id } : { ok: false, status: 200, error: 'no creation id' }
}

const TOPIC_REFUSED_KEY = 'social:threads:topic-refused'
const TOPIC_REFUSED_TTL_SECONDS = 90 * 86_400

/** ISO. When Threads last took a post only without its subject. null: not in the last 90 days, or not known. */
export async function readTopicRefused(): Promise<string | null> {
  const at = await cacheGet<unknown>(TOPIC_REFUSED_KEY)
  return typeof at === 'string' ? at : null
}

/**
 * The subject and the words for people who cannot see the picture are nice to have. Refused with 400: once more with
 * fewer of them, until it is taken. Nothing is public yet, so this never posts twice.
 */
async function makeContainerWith(
  c: Creds,
  params: Record<string, string>,
  extras: { topic_tag?: string; alt_text?: string }
): Promise<Created> {
  const topic: Record<string, string> = extras.topic_tag ? { topic_tag: extras.topic_tag } : {}
  const alt: Record<string, string> = extras.alt_text ? { alt_text: extras.alt_text } : {}
  const tries = [{ ...topic, ...alt }]
  if (extras.topic_tag && extras.alt_text) tries.push(topic, alt)
  if (extras.topic_tag || extras.alt_text) tries.push({})
  let last: Created = { ok: false, status: 0, error: 'container' }
  for (const some of tries) {
    last = await makeContainer(c, { ...params, ...some })
    if (last.ok && extras.topic_tag && !some.topic_tag) {
      await cacheSet(TOPIC_REFUSED_KEY, new Date().toISOString(), TOPIC_REFUSED_TTL_SECONDS)
    }
    if (last.ok || last.status !== 400) return last
    logger.warn('[publish/threads] container refused', {
      with: Object.keys(some),
      error: last.error,
    })
  }
  return last
}

/**
 * 컨테이너들이 다 준비될 때까지. 오류·만료·시간 초과면 사유를, 다 됐으면 null 을 돌려준다.
 * blindAfter = 상태를 한 번도 읽지 못한 채 이만큼 물었으면 null(그림 한 장짜리 글은 예전부터 상태를 보지
 * 않고 올렸다 — 상태 조회가 막혔다고 글이 멈추지 않게). 만화 캐러셀은 주지 않는다.
 */
async function waitUntilReady(
  c: Creds,
  ids: readonly string[],
  blindAfter = Infinity
): Promise<string | null> {
  let open = [...ids]
  let seen = false
  for (let i = 0; i < READY_POLLS; i++) {
    if (i >= blindAfter && !seen) return null
    if (i > 0) await sleep(READY_POLL_MS)
    const states = await Promise.all(
      open.map(async (id) => {
        const q = new URLSearchParams({ fields: 'status,error_message', access_token: c.token })
        const res = await fetch(`${GRAPH}/${id}?${q.toString()}`, {
          signal: AbortSignal.timeout(META_TIMEOUT_MS),
        }).catch(() => null)
        // 읽기 한 번의 실패는 다음 바퀴에 다시 본다.
        if (!res?.ok) return { id, status: 'IN_PROGRESS', why: '' }
        seen = true
        const j = (await res.json()) as { status?: string; error_message?: string }
        return { id, status: j.status ?? 'IN_PROGRESS', why: j.error_message ?? '' }
      })
    )
    const bad = states.find((s) => s.status === 'ERROR' || s.status === 'EXPIRED')
    if (bad) return `container ${bad.status}: ${withoutToken(bad.why, c.token).slice(0, 200)}`
    open = states.filter((s) => s.status !== 'FINISHED').map((s) => s.id)
    if (open.length === 0) return null
  }
  return 'container not ready in time'
}

/**
 * 게시 요청 — 글·그림·캐러셀이 모두 이 길로 나간다. 요청 직전에 "게시 중" 표시를 남기고(beforePublish),
 * 끊기거나 5xx 면 실제로 나갔을 수 있으니 다시 부르지 않고 uncertain 으로 끝낸다(중복 게시 방지).
 */
async function publishContainer(
  c: Creds,
  creationId: string,
  mediaKind: PublishedMediaKind,
  beforePublish: PublishInput['beforePublish']
): Promise<PublishResult> {
  if (beforePublish && !(await beforePublish())) return failed(NO_MARK)
  let lastErr = ''
  for (let attempt = 0; attempt <= PUBLISH_RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(PUBLISH_RETRY_DELAYS_MS[attempt - 1])
    let res: Response
    try {
      res = await postForm(`${GRAPH}/${c.userId}/threads_publish`, {
        creation_id: creationId,
        access_token: c.token,
      })
    } catch (error) {
      return failed(`publish: ${thrownText(error, c.token, 'network')}`, true)
    }
    if (res.ok) {
      const { id } = (await res.json().catch(() => ({}))) as { id?: string }
      logger.info('[publish/threads] published', { id, attempt, kind: mediaKind })
      return {
        ok: true,
        platform: 'threads',
        externalId: id,
        url: id ? `https://www.threads.net/t/${id}` : undefined,
        mediaKind,
      }
    }
    const why = withoutToken(await res.text().catch(() => ''), c.token)
    lastErr = `${res.status} ${why.slice(0, 200)}`
    if (res.status >= 500) return failed(`publish: ${lastErr}`, true)
    // 429 말고 다른 거절(잘못된 요청·중복 등)은 재시도해도 소용없으니 즉시 중단.
    if (res.status !== 429) break
  }
  return failed(`publish: ${lastErr}`)
}

/**
 * 만화 캐러셀 — 그림마다 자식 컨테이너(is_carousel_item) → 다 준비되면 CAROUSEL 컨테이너 → 게시.
 * 한 장이라도 안 되면 아무것도 올리지 않는다. 게시 전 단계의 실패는 다시 시도해도 안전하다.
 */
async function publishCarousel(
  c: Creds,
  urls: readonly string[],
  text: string,
  topicTag: string,
  input: PublishInput
): Promise<PublishResult> {
  const children: string[] = []
  for (const [i, url] of urls.entries()) {
    const child = await makeContainerWith(
      c,
      { media_type: 'IMAGE', image_url: url, is_carousel_item: 'true' },
      { alt_text: input.altTexts?.[i] }
    )
    if (!child.ok) return failed(`carousel item ${i + 1} ${child.error}`)
    children.push(child.id)
  }
  const childProblem = await waitUntilReady(c, children)
  if (childProblem) return failed(`carousel items: ${childProblem}`)

  const parent = await makeContainerWith(
    c,
    { media_type: 'CAROUSEL', children: children.join(','), text },
    { topic_tag: topicTag }
  )
  if (!parent.ok) return failed(`carousel ${parent.error}`)
  const parentProblem = await waitUntilReady(c, [parent.id])
  if (parentProblem) return failed(`carousel: ${parentProblem}`)

  return publishContainer(c, parent.id, 'carousel', input.beforePublish)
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
        return await publishCarousel(c, carousel, text, topicTag, input)
      }
      // 1) 컨테이너 생성 (이미지 있으면 IMAGE, 없으면 TEXT). 토픽 태그가 거절되면(400) 토픽 없이 한 번만
      //    다시 — 토픽 칩 하나 때문에 글이 통째로 실패하지 않게. 게시 전이라 중복 게시가 아니다.
      const made = await makeContainerWith(
        c,
        input.imageUrl
          ? { media_type: 'IMAGE', image_url: input.imageUrl, text }
          : { media_type: 'TEXT', text },
        { topic_tag: topicTag, ...(input.imageUrl ? { alt_text: input.altTexts?.[0] } : {}) }
      )
      if (!made.ok) return failed(made.error)
      // 2) 그림은 Meta 가 받아 갈 때까지 기다린다 — 준비 전에 게시하면 400 으로 끝난다.
      const problem = input.imageUrl ? await waitUntilReady(c, [made.id], BLIND_POLLS) : null
      if (problem) return failed(problem)
      // 3) 게시.
      return await publishContainer(
        c,
        made.id,
        input.imageUrl ? 'image' : 'text',
        input.beforePublish
      )
    } catch (error) {
      // 게시 요청의 예외는 publishContainer 가 잡는다 — 여기 오면 아직 아무것도 올라가지 않았다.
      logger.error('[publish/threads] failed', { error })
      return failed(thrownText(error, c.token, 'unknown'))
    }
  },
}
