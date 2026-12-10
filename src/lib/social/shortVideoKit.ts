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

/* ===================== 결정론 비트 ===================== */

const EMOJI_RE = /\p{Extended_Pictographic}/gu

function words(s: string): number {
  return s.split(' ').filter(Boolean).length
}

function fitsBeat(s: string): boolean {
  return s.length > 0 && words(s) <= BEAT_MAX_WORDS && Array.from(s).length <= BEAT_MAX_CHARS
}

/** 한 줄 정리 — 해시태그·이모지·제어문자 제거, 공백 접기, 끝의 쉼표·대시 제거. */
function cleanBeatText(s: string): string {
  return s
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1')
    .replace(EMOJI_RE, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s,;:—–-]+$/, '')
    .trim()
}

/**
 * 문장 → 비트 줄들. 8단어·60자 안이면 한 줄. 넘으면 절 경계(, ; : — –)에서 나눠 앞에서부터
 * 붙일 수 있는 만큼 붙인다. 그래도 넘는 조각이 있으면 null(단어 중간 끊기 대신 버린다).
 */
function sentenceToBeats(sentence: string): string[] | null {
  const s = cleanBeatText(sentence)
  if (!s) return null
  if (fitsBeat(s)) return [s]
  const parts = s
    .split(/\s*[,;:—–]\s+|\s+[—–]\s*/)
    .map(cleanBeatText)
    .filter(Boolean)
  if (parts.length < 2) return null
  const out: string[] = []
  let cur = ''
  for (const part of parts) {
    if (!fitsBeat(part)) return null
    const joined = cur ? `${cur}, ${part}` : part
    if (fitsBeat(joined)) cur = joined
    else {
      out.push(cur)
      cur = part
    }
  }
  if (cur) out.push(cur)
  return out
}

function sentencesOf(text: string): string[] {
  return (text || '')
    .split(/\r?\n/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 비트 노출 초(검증 전) — 단어가 많을수록 길게. validateBeats 가 합을 8~12초로 맞춘다. */
function beatSeconds(text: string): number {
  return Math.min(2.8, Math.max(1.4, 1.3 + 0.18 * words(text)))
}

/**
 * 초안 텍스트 → 키네틱 비트 4~6개(결정론) 또는 null. 후크(1~2줄, 필수) → IG 캡션 문장들
 * (규칙 위반·링크·"link in bio" 문장은 건너뜀) → 마지막 "free reading — link in bio".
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
  lines.push(CAROUSEL_CTA_HEADING)
  return validateBeats(lines.map((text) => ({ text, seconds: beatSeconds(text) })))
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
  if (stored) return { kind: 'kinetic', beats: stored, beatsSource: 'draft' }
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
