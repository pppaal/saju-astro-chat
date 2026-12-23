// src/lib/social/shortVideoKit.ts
//
// 숏폼 키트 — 틱톡·유튜브 쇼츠 수동 업로드용 세로 영상(1080×1920) 목록과 즉석 렌더. 서버 전용.
//
// 틱톡은 심사받지 않은 앱이 올린 글을 비공개로 막아서 자동 발행을 못 한다. 그래서 어드민
// /admin/social 의 '숏폼 영상 키트' 패널이 오늘(미국 동부 소셜 하루) 초안마다
//  · 이미 만든 릴스(videoUrl — 키네틱/Ken Burns, Blob 공개 URL)가 있으면 그 파일을,
//  · 없으면 같은 렌더러(video.ts)로 즉석 렌더할 수 있는 영상을
// 보여 주고, 붙여 넣을 틱톡 캡션·쇼츠 제목/설명(shortVideoCopy.ts, 결정론)을 함께 준다.
//
// 즉석 렌더 계획(planShortVideo):
//  1) 초안에 검증된 비트(beats)가 있으면 그 비트로 키네틱 릴스
//  2) 없으면 초안 텍스트(후크 + IG 캡션 문장)에서 비트를 결정론으로 뽑아(deriveBeats) 같은
//     검증(validateBeats — 8단어·60자·금지어·브랜드·URL 등)을 통과하면 키네틱 릴스
//  3) 그것도 안 되면 카드 이미지 Ken Burns 릴스
// 새 LLM 호출은 없다. 렌더는 저장하지 않는다(초안 videoUrl 을 바꾸면 IG 발행이 릴스로 바뀐다).
// 키트 영상의 마지막 줄은 SHORT_VIDEO_CTA(직접 칠 수 있는 주소) — 틱톡 프로필은 팔로워 1,000명이나
// 확인된 사업자 계정부터 링크를 걸 수 있어, 'link on profile' 은 그 전까지 사실이 아니다. 저장 비트의
// IG CTA('link in bio')도 키트 렌더에선 이 문구로 바꾸고, 그 줄을 가장 길게 보여 준다(루프 직전 마지막
// 장면이자 유입을 만드는 유일한 줄).

import { siteBaseUrl } from '@/lib/tarot/shareLink'
import { publishableCardImage, socialBeatImageUrl } from './cardImageUrl'
import { getDrafts } from './draftStore'
import { buildShortVideoCopy, type ShortVideoCopy } from './shortVideoCopy'
import {
  draftAngle,
  draftCategory,
  type SocialAngle,
  type SocialCategory,
  type SocialDraftStatus,
  type SocialPostDraft,
  type SocialReelBeat,
} from './types'
import { renderCardReelMp4, renderKineticReelMp4 } from './video'
import {
  BEAT_MAX_CHARS,
  BEAT_MAX_WORDS,
  BEAT_SECONDS_MAX,
  BEATS_MAX,
  BEATS_MIN,
  CAROUSEL_CTA_HEADING,
  cardLook,
  textProblem,
  validateBeats,
} from './visuals'

/** 키네틱 렌더 제한 — 초안 크론(visuals.ts)과 같은 값. */
export const KIT_KINETIC_TIMEOUT_MS = 120_000
/** Ken Burns 렌더 제한 — 초안 크론과 같은 값. */
export const KIT_KENBURNS_TIMEOUT_MS = 90_000

/** 키트 영상(틱톡·쇼츠 공용)의 마지막 줄 — 링크를 걸 수 없는 계정에서도 맞는 말. */
export const SHORT_VIDEO_CTA = 'free reading — destinypal.com/free'
/** CTA 줄 최소 노출(초) — 다른 줄보다 짧으면 안 된다(검증이 8~12초로 비례 조정할 수 있다). */
const SHORT_VIDEO_CTA_SECONDS = 2.4

/* ===================== 결정론 비트 ===================== */

const EMOJI_RE = /\p{Extended_Pictographic}/gu
// 이모지를 지워도 남는 보이지 않는 조각 — ZWJ, 변형 선택자(FE0E/FE0F), 키캡(20E3), 피부색(1F3FB–1F3FF),
// 태그 문자(E0020–E007F). 남겨 두면 'Rest today ❤️' 가 'Rest today ️' 로 공개 프레임에 그려진다.
const EMOJI_LEFTOVER_RE = /[\u200d\ufe0e\ufe0f\u20e3\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/gu

function words(s: string): number {
  return s.split(' ').filter(Boolean).length
}

function fitsBeat(s: string): boolean {
  return s.length > 0 && words(s) <= BEAT_MAX_WORDS && Array.from(s).length <= BEAT_MAX_CHARS
}

/** 한 줄 정리 — 해시태그·이모지(남는 보이지 않는 조각까지)·제어문자 제거, 공백 접기, 끝의 쉼표·대시 제거. */
function cleanBeatText(s: string): string {
  return s
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1')
    .replace(EMOJI_RE, '')
    .replace(EMOJI_LEFTOVER_RE, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s,;:—–-]+$/, '')
    .trim()
}

// 절 경계 — 쉼표·세미콜론·콜론(뒤에 공백), 앞뒤 공백 있는 대시. 캡처해서 원래 구분자를 다시 붙인다.
const CLAUSE_SPLIT_RE = /(\s*[,;:—–]\s+|\s+[—–]\s*)/

/** 절 구분자 원형 — ', ' · ': ' · '; ' · ' — '. 쉼표로 바꿔 끼우면 줄의 뜻이 달라질 수 있다. */
function clauseJoiner(sep: string): string {
  const c = sep.trim()
  return c === '—' || c === '–' ? ` ${c} ` : `${c} `
}

/**
 * 문장 → 비트 줄들. 8단어·60자 안이면 한 줄. 넘으면 절 경계(, ; : — –)에서 나눠 앞에서부터
 * 붙일 수 있는 만큼 붙인다 — 붙일 때는 원래 구분자 그대로(콜론이 쉼표가 되지 않게). 그래도 넘는
 * 조각이 있으면 null(단어 중간 끊기 대신 버린다).
 */
function sentenceToBeats(sentence: string): string[] | null {
  const s = cleanBeatText(sentence)
  if (!s) return null
  if (fitsBeat(s)) return [s]
  const tokens = s.split(CLAUSE_SPLIT_RE)
  const parts: Array<{ text: string; joiner: string }> = []
  for (let i = 0; i < tokens.length; i += 2) {
    const text = cleanBeatText(tokens[i])
    if (!text) continue
    parts.push({ text, joiner: i > 0 ? clauseJoiner(tokens[i - 1]) : '' })
  }
  if (parts.length < 2) return null
  const out: string[] = []
  let cur = ''
  for (const part of parts) {
    if (!fitsBeat(part.text)) return null
    const joined = cur ? `${cur}${part.joiner || ', '}${part.text}` : part.text
    if (fitsBeat(joined)) cur = joined
    else {
      out.push(cur)
      cur = part.text
    }
  }
  if (cur) out.push(cur)
  return out
}

// 문장 끝이 아닌 마침표 — 흔한 약어(Mr. Dr. St. vs. e.g. i.e.)와 이니셜(J. · U.S.). 여기서 나누면
// 'Mr.' 한 단어짜리 비트가 생긴다.
const ABBREVIATION_END_RE = /(?:^|[\s(.])(?:Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|e\.g|i\.e|[A-Z])\.$/

function sentencesOf(text: string): string[] {
  const out: string[] = []
  for (const line of (text || '').split(/\r?\n/)) {
    let cur = ''
    for (const piece of line.split(/(?<=[.!?])\s+/)) {
      cur = cur ? `${cur} ${piece}` : piece
      if (!ABBREVIATION_END_RE.test(cur.trim())) {
        out.push(cur)
        cur = ''
      }
    }
    if (cur) out.push(cur)
  }
  return out.map((s) => s.trim()).filter(Boolean)
}

/** 비트 노출 초(검증 전) — 단어가 많을수록 길게. validateBeats 가 합을 8~12초로 맞춘다. */
function beatSeconds(text: string): number {
  return Math.min(2.8, Math.max(1.4, 1.3 + 0.18 * words(text)))
}

/**
 * 초안 텍스트 → 키네틱 비트 4~6개(결정론) 또는 null. 후크(1~2줄, 필수) → IG 캡션 문장들
 * (규칙 위반·링크·"link in bio" 문장은 건너뜀) → 마지막 SHORT_VIDEO_CTA(가장 긴 줄).
 * 결과는 validateBeats(초안 크론과 같은 검증)를 통과한 것만.
 */
export function deriveBeats(d: SocialPostDraft): SocialReelBeat[] | null {
  // 후크는 통째로 보여야 한다 — 한 문장이라도 비트로 못 나누면 결정론 비트를 포기한다.
  const hookParts = sentencesOf(d.hook || '').map(sentenceToBeats)
  if (hookParts.some((p) => p === null)) return null
  const hookBeats = hookParts.flatMap((p) => p ?? [])
  if (hookBeats.length === 0 || hookBeats.length > 2) return null
  if (hookBeats.some((b) => textProblem(b) !== null)) return null

  const lines: string[] = [...hookBeats]
  const seen = new Set(lines.map((l) => l.toLowerCase()))
  const ig = d.variants?.find((v) => v.platform === 'instagram')
  const body = ig?.caption || d.variants?.find((v) => v.platform === 'threads')?.caption || ''
  for (const sentence of sentencesOf(body)) {
    if (lines.length >= BEATS_MAX - 1) break
    if (/\blink in (?:the )?bio\b/i.test(sentence)) continue
    const beats = sentenceToBeats(sentence)
    if (!beats || beats.length > BEATS_MAX - 1 - lines.length) continue
    if (beats.some((b) => textProblem(b) !== null || seen.has(b.toLowerCase()))) continue
    for (const b of beats) {
      lines.push(b)
      seen.add(b.toLowerCase())
    }
  }
  if (lines.length < BEATS_MIN - 1) return null
  const content = lines.map((text) => ({ text, seconds: beatSeconds(text) }))
  return withShortVideoCta(content, ctaSeconds(content))
}

/**
 * 줄들 + SHORT_VIDEO_CTA, 초안 크론과 같은 검증을 지난 것만. 검증은 주소가 든 줄을 막는다 — 그 규칙은 그대로
 * 두고 우리 고정 줄만 예외다. IG CTA 를 대신 넣어 검사하고 나서 우리 줄로 바꾼다.
 */
function withShortVideoCta(content: SocialReelBeat[], seconds: number): SocialReelBeat[] | null {
  const checked = validateBeats([...content, { text: CAROUSEL_CTA_HEADING, seconds }])
  return (
    checked?.map((b, i) => (i === content.length ? { ...b, text: SHORT_VIDEO_CTA } : b)) ?? null
  )
}

/** CTA 줄 노출(초) — 2.4초 이상, 다른 줄 중 가장 긴 것보다 0.2초 길게(3초 상한). */
function ctaSeconds(content: readonly SocialReelBeat[]): number {
  const longest = Math.max(0, ...content.map((b) => b.seconds))
  return Math.min(BEAT_SECONDS_MAX, Math.max(SHORT_VIDEO_CTA_SECONDS, longest + 0.2))
}

/**
 * 저장 비트(IG 릴스용) → 키트 렌더용. 마지막 줄이 IG CTA 면 SHORT_VIDEO_CTA 로 바꾸고 가장 길게.
 * 길이 조정이 검증(8~12초, 줄당 1.2~3초)에 안 맞으면 문구만 바꾼다. CTA 가 없으면 그대로.
 */
function forShortVideo(beats: SocialReelBeat[]): SocialReelBeat[] {
  const last = beats[beats.length - 1]
  if (last?.text !== CAROUSEL_CTA_HEADING) return beats
  const content = beats.slice(0, -1)
  return (
    withShortVideoCta(content, ctaSeconds(content)) ??
    withShortVideoCta(content, last.seconds) ??
    beats
  )
}

/* ===================== 계획 ===================== */

export type ShortVideoPlan =
  | { kind: 'kinetic'; beats: SocialReelBeat[]; beatsSource: 'draft' | 'derived' }
  | { kind: 'kenburns' }
  | { kind: 'none' }

/** Ken Burns 입력 카드(상대/절대) — 타로 아트(WebP)는 브랜디드 카드(JPEG)로. 없으면 null. */
function kenBurnsCard(d: SocialPostDraft): string | null {
  return (
    publishableCardImage({ cardImage: d.cardImage, cardName: d.cardName || '', hook: d.hook }) ??
    null
  )
}

/** 즉석 렌더 계획 — 저장된 비트 → 결정론 비트 → Ken Burns → 없음. */
export function planShortVideo(d: SocialPostDraft): ShortVideoPlan {
  const stored = d.beats?.length ? validateBeats(d.beats) : null
  if (stored) return { kind: 'kinetic', beats: forShortVideo(stored), beatsSource: 'draft' }
  const derived = deriveBeats(d)
  if (derived) return { kind: 'kinetic', beats: derived, beatsSource: 'derived' }
  if (kenBurnsCard(d)) return { kind: 'kenburns' }
  return { kind: 'none' }
}

/* ===================== 목록 ===================== */

export interface ShortVideoKitItem {
  draftId: string
  date: string
  category: SocialCategory
  angle: SocialAngle
  status: SocialDraftStatus
  hook: string
  /** 이미 만든 릴스(Blob 공개 URL) — 없으면 null. */
  storedVideo: { url: string; downloadUrl: string; kind: 'kinetic' | 'kenburns' | null } | null
  /** 즉석 렌더 시 만들 영상 종류 — 렌더할 수 없으면 null. */
  renderKind: 'kinetic' | 'kenburns' | null
  /** 화면 문구(키네틱일 때) — 어드민 확인용. */
  beats: SocialReelBeat[] | null
  beatsSource: 'draft' | 'derived' | null
  /** 저장할 파일 이름. */
  fileName: string
  /** IG 로 이미 나갔나(같은 영상을 틱톡·쇼츠에 올려도 된다 — 표시만). */
  instagramPublished: boolean
  copy: ShortVideoCopy
}

/** Vercel Blob 공개 URL 이면 강제 다운로드 쿼리(download=1)를 붙인다. 그 밖은 그대로. */
export function blobDownloadUrl(url: string): string {
  try {
    const u = new URL(url)
    if (!u.hostname.endsWith('.blob.vercel-storage.com')) return url
    u.searchParams.set('download', '1')
    return u.toString()
  } catch {
    return url
  }
}

function safeName(s: string): string {
  return s.replace(/[^A-Za-z0-9-]/g, '').slice(0, 24)
}

/** 키트에 올릴 초안 — 영어 · 반려 아님 · 후크나 캡션이 있음. */
function kitEligible(d: SocialPostDraft): boolean {
  if (d.locale !== 'en' || d.status === 'rejected') return false
  const hasText = Boolean(
    (d.hook || '').trim() ||
    d.variants?.some((v) => v.platform !== 'youtube' && (v.caption || '').trim())
  )
  return hasText
}

export function buildKitItem(d: SocialPostDraft): ShortVideoKitItem {
  const plan = planShortVideo(d)
  const category = draftCategory(d)
  const angle = draftAngle(d)
  const ig = d.variants?.find((v) => v.platform === 'instagram')
  const storedUrl = (d.videoUrl || '').trim()
  return {
    draftId: d.id,
    date: d.date,
    category,
    angle,
    status: d.status,
    hook: d.hook || '',
    storedVideo: /^https?:\/\//.test(storedUrl)
      ? { url: storedUrl, downloadUrl: blobDownloadUrl(storedUrl), kind: d.videoKind ?? null }
      : null,
    renderKind: plan.kind === 'none' ? null : plan.kind,
    beats: plan.kind === 'kinetic' ? plan.beats : null,
    beatsSource: plan.kind === 'kinetic' ? plan.beatsSource : null,
    fileName: `destinypal-${d.date}-${category}-${angle.toLowerCase()}-${safeName(d.id.slice(0, 8))}.mp4`,
    instagramPublished: Boolean(ig && (ig.externalId || ig.publishedUrl || ig.publishedAt)),
    copy: buildShortVideoCopy(d),
  }
}

/** 키트 정렬 — 이미 만든 영상 먼저, 그다음 IG 심사 점수 높은 순, 같으면 원래 순서. */
export function kitItemsFromDrafts(drafts: SocialPostDraft[]): ShortVideoKitItem[] {
  const score = (d: SocialPostDraft) => {
    const s = d.judge?.instagram
    return typeof s === 'number' && Number.isFinite(s) ? s : 0
  }
  return drafts
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => kitEligible(d))
    .sort(
      (a, b) =>
        Number(Boolean(b.d.videoUrl)) - Number(Boolean(a.d.videoUrl)) ||
        score(b.d) - score(a.d) ||
        a.i - b.i
    )
    .map(({ d }) => buildKitItem(d))
}

export async function loadShortVideoKit(date: string): Promise<ShortVideoKitItem[]> {
  return kitItemsFromDrafts(await getDrafts(date))
}

/* ===================== 즉석 렌더 ===================== */

function absoluteUrl(path: string, baseUrl: string): string {
  if (/^https?:\/\//.test(path)) return path
  return `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? '' : '/'}${path}`
}

/**
 * 초안 하나를 세로 영상 MP4 로(업로드·저장 없음). 키네틱 계획이면 비트 프레임(카드 라우트
 * s=beat)을 받아 키네틱 릴스, 실패하면 Ken Burns 로 폴백. 둘 다 안 되면 null.
 * ffmpeg 타임아웃·프로세스 그룹 kill 은 video.ts 의 runFfmpeg 그대로.
 */
export async function renderShortVideo(
  d: SocialPostDraft,
  opts: { deadlineMs: number; baseUrl?: string }
): Promise<{ mp4: Buffer; kind: 'kinetic' | 'kenburns' } | null> {
  const base = opts.baseUrl ?? siteBaseUrl()
  const category = draftCategory(d)
  const plan = planShortVideo(d)

  if (plan.kind === 'kinetic') {
    const look = cardLook(d)
    const frameUrls = plan.beats.map((b, i) =>
      absoluteUrl(socialBeatImageUrl({ category, text: b.text, index: i + 1, ...look }), base)
    )
    const left = opts.deadlineMs - Date.now()
    if (left > 10_000) {
      const mp4 = await renderKineticReelMp4({
        frameUrls,
        seconds: plan.beats.map((b) => b.seconds),
        draftId: d.id,
        timeoutMs: Math.min(KIT_KINETIC_TIMEOUT_MS, left),
      })
      if (mp4) return { mp4, kind: 'kinetic' }
    }
  }

  const card = kenBurnsCard(d)
  const left = opts.deadlineMs - Date.now()
  if (!card || left < 10_000) return null
  const mp4 = await renderCardReelMp4({
    cardImageUrl: absoluteUrl(card, base),
    category,
    timeoutMs: Math.min(KIT_KENBURNS_TIMEOUT_MS, left),
  })
  return mp4 ? { mp4, kind: 'kenburns' } : null
}
