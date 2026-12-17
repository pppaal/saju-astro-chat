// src/lib/social/draftTemplates.ts
//
// 결정론 템플릿 카피 — 소셜 Claude 예산이 off(킬스위치·예산 소진·키 없음)이고
// SOCIAL_TEMPLATE_FALLBACK=on 일 때만 쓴다. 소재(엔진 결정론)의 이름·디테일을
// 그대로 엮을 뿐 지어내는 문장이 없다 — 숫자·후기·출생정보 요청·URL 없음.
// 각도 A 슬롯만 만든다(같은 카테고리의 B 를 같은 문구로 또 내면 중복 게시물).
//
// 서버 전용(초안 조립).

import { randomUUID } from 'crypto'
import { socialCardImageUrl } from './cardImageUrl'
import { oneAnimalTitle } from './cardDesign/ink/params'
import { draftCardFields } from './inkArt'
import type { DraftCandidate } from './draftJudge'
import type { Subject } from './generateDrafts'
import type { SocialCategory, SocialPostDraft, SocialVariant } from './types'

export const TEMPLATE_CTA_LINE = 'free reading — link in bio'

const HOOK_MAX = 60
const THREADS_MAX = 420

/** SOCIAL_TEMPLATE_FALLBACK=on|true|1 일 때만(기본 off). */
export function templateFallbackEnabled(): boolean {
  const v = (process.env.SOCIAL_TEMPLATE_FALLBACK || '').trim().toLowerCase()
  return v === 'on' || v === 'true' || v === '1'
}

// 실제 검색되는 기존 태그만(생성 프롬프트의 카테고리 앵커와 같은 계열), 3~5개(IG 상한 5).
// 타로엔 #koreanastrology 를 붙이지 않는다. 띠운세는 소재 태그(#yearofthe…)를 뒤에 붙인다.
const TEMPLATE_TAGS: Record<SocialCategory, string[]> = {
  tarot: ['#tarot', '#dailytarot', '#tarotreading', '#tarotcards'],
  saju: ['#koreanastrology', '#saju', '#astrology', '#dailyhoroscope', '#horoscope'],
  astrology: ['#astrology', '#horoscope', '#zodiacsigns', '#dailyhoroscope', '#koreanastrology'],
  compatibility: [
    '#astrologycompatibility',
    '#relationships',
    '#astrology',
    '#horoscope',
    '#koreanastrology',
  ],
  calendar: ['#astrology', '#dailyhoroscope', '#horoscope', '#zodiacsigns', '#koreanastrology'],
  zodiac: ['#chinesezodiac', '#koreanastrology', '#saju'],
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

function sentence(s: string): string {
  const t = capitalize(s.trim())
  if (!t) return ''
  return /[.!?)]$/.test(t) ? t : `${t}.`
}

function clampChars(s: string, max: number): string {
  const chars = [...s]
  return chars.length <= max ? s : chars.slice(0, max).join('')
}

/**
 * 카드 후크 — nameEn 을 60자 안으로. 넘치면 단어 경계에서 자르고 끝의 구두점을
 * 떼어낸다("…" 로 끝나는 카드 = 실패작이므로 말줄임표를 붙이지 않는다).
 */
export function templateHook(nameEn: string): string {
  const name = nameEn.trim()
  if ([...name].length <= HOOK_MAX) return name
  const cut = clampChars(name, HOOK_MAX)
  const atWord = cut.lastIndexOf(' ') > 20 ? cut.slice(0, cut.lastIndexOf(' ')) : cut
  return atWord.replace(/[\s,;:—–·\-(]+$/, '').trim()
}

/** 템플릿 카피(후보와 같은 모양) — 검증 함수를 그대로 통과하도록 만든다. */
export function buildTemplateCopy(
  category: SocialCategory,
  subject: Pick<Subject, 'nameEn' | 'keywordsEn' | 'tagsEn'>,
  ctaUrl: string
): DraftCandidate {
  // 후크는 카드·릴스 커버·스토리 이미지에 찍힌다 — 띠운세는 주의 띠를 뺀 한 마리만
  // ("Snake rising · Goat caution" 이 한 장에 두 띠 = 궁합처럼 읽힌다, 카드 제목과 같은 규칙).
  const hook = templateHook(oneAnimalTitle(subject.nameEn, category))
  const kws = subject.keywordsEn
    .slice(0, 2)
    .map((k) => k.trim())
    .filter(Boolean)
  const igCaption = [
    sentence(subject.nameEn),
    kws.map(sentence).join('\n'),
    sentence(capitalize(TEMPLATE_CTA_LINE)),
  ]
    .filter(Boolean)
    .join('\n\n')
  const threadsCaption = clampChars(
    [subject.nameEn.toLowerCase(), kws.map((k) => k.toLowerCase()).join(' · '), TEMPLATE_CTA_LINE]
      .filter(Boolean)
      .join('\n\n'),
    THREADS_MAX
  )
  const script = [
    sentence(hook),
    kws[0] ? sentence(kws[0]) : '',
    `Free reading, no sign-up: ${ctaUrl}`,
  ]
    .filter(Boolean)
    .join(' ')
  return {
    hook,
    instagram: {
      caption: igCaption,
      hashtags: [...TEMPLATE_TAGS[category], ...(subject.tagsEn ?? [])].slice(0, 5),
    },
    threads: { caption: threadsCaption, hashtags: ['#koreanastrology'] },
    youtube: { caption: clampChars(subject.nameEn, 90), script, hashtags: ['#Shorts'] },
  }
}

/** 템플릿 초안 1건(각도 A, classic, copySource=template). */
export function buildTemplateDraft(input: {
  date: string
  category: SocialCategory
  subject: Subject
  ctaUrl: string
  bg?: string
  now?: Date
}): SocialPostDraft {
  const { date, category, subject } = input
  const copy = buildTemplateCopy(category, subject, input.ctaUrl)
  const at = (input.now ?? new Date()).toISOString()
  const variants: SocialVariant[] = [
    { platform: 'instagram', caption: copy.instagram.caption, hashtags: copy.instagram.hashtags },
    { platform: 'threads', caption: copy.threads.caption, hashtags: copy.threads.hashtags },
    {
      platform: 'youtube',
      caption: copy.youtube.caption,
      hashtags: copy.youtube.hashtags,
      script: copy.youtube.script,
    },
  ]
  // ink 카드 필드(그림·일주·날짜 라벨·첫 종이) — LLM 초안과 같은 규칙(inkArt.ts).
  const card = draftCardFields({
    category,
    date,
    cardName: subject.nameEn,
    isReversed: subject.isReversed ?? false,
  })
  return {
    id: randomUUID(),
    date,
    locale: 'en',
    category,
    cardName: subject.nameEn,
    cardImage:
      subject.image ||
      socialCardImageUrl({
        category,
        title: card.title,
        hook: copy.hook || card.title,
        locale: 'en',
        glyph: subject.glyph,
        bg: input.bg,
        ink: card.ink,
      }),
    isReversed: subject.isReversed ?? false,
    tone: card.tone,
    hook: copy.hook,
    variants,
    status: 'pending',
    createdAt: at,
    updatedAt: at,
    angle: 'A',
    format: 'classic',
    subjectDetails: [...subject.keywordsEn],
    copySource: 'template',
  }
}
