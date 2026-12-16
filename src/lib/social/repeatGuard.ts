// src/lib/social/repeatGuard.ts
//
// Threads 반복 방지 (순수). Threads 는 같은·비슷한 글을 반복하는 계정의 도달을 줄인다 —
// 하루 6건으로 늘리면서, 최근 글과 겹치는 초안은 *건너뛴다*(덜 올리는 게 반복보다 낫다).
//
//   tooSimilar(a, b)     후크 + 캡션 첫 줄의 내용어 Jaccard ≥ 0.5, 또는 첫 세 단어가 같음
//   repeatsRecent(d, r)  (a) 같은 cardName(소재)이 최근 3 소셜일(오늘 포함) 안에 Threads 로 나감
//                        (b) 최근 7 소셜일의 Threads 글 중 하나와 tooSimilar
//   같은 시리즈(series.ts)끼리는 시리즈 틀 단어(goat·year·2027·week·ahead …)를 빼고 Jaccard 만
//   본다 — "2027 Fire Goat year for Ox-year people" 같은 시리즈 머리는 의도된 반복이고, 매일 다른
//   띠·사실 부분이 겹치는지만 막는다.
//
// 시계·I/O 없음. 호출자(schedule.ts)가 최근 글을 모아 넘긴다. SOCIAL_REPEAT_GUARD=off 로 끈다.

import type { SocialPostDraft, SocialSeries } from './types'

/** 같은 소재(cardName) 금지 창 — 오늘 포함 3 소셜일. */
export const SAME_SUBJECT_DAYS = 3
/** 비슷한 글 금지 창 — 오늘 포함 7 소셜일. */
export const SIMILAR_DAYS = 7
export const SIMILARITY_THRESHOLD = 0.5

/** SOCIAL_REPEAT_GUARD=off|false|0 ⇒ 가드 끔. 기본 켜짐. */
export function repeatGuardEnabled(): boolean {
  const v = (process.env.SOCIAL_REPEAT_GUARD ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

// 내용어가 아닌 흔한 말 (4자 이상만 대상이라 짧은 기능어는 이미 빠진다).
const STOPWORDS = new Set([
  'that',
  'this',
  'with',
  'from',
  'your',
  'you’re',
  "you're",
  'have',
  'what',
  'when',
  'where',
  'which',
  'while',
  'there',
  'their',
  'they',
  'them',
  'then',
  'than',
  'into',
  'about',
  'will',
  'would',
  'could',
  'should',
  'just',
  'like',
  'more',
  'most',
  'some',
  'been',
  'were',
  'does',
  'doesn’t',
  "doesn't",
  'don’t',
  "don't",
  'today',
  'tonight',
  'still',
  'even',
  'only',
  'every',
  'each',
  'over',
  'after',
  'before',
  'because',
  'it’s',
  "it's",
  'that’s',
  "that's",
  'here',
  'make',
  'know',
  'want',
  'need',
  'something',
  'thing',
  'things',
  'really',
  'also',
  'very',
])

function words(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/[^\p{L}\p{N}'’]+/u)
    .map((w) => w.replace(/^['’]+|['’]+$/g, ''))
    .filter(Boolean)
}

/** 내용어 — 소문자, 4글자 이상, 흔한 말 제외. */
export function contentTokens(text: string): Set<string> {
  const out = new Set<string>()
  for (const w of words(text)) {
    if ([...w].length < 4) continue
    if (STOPWORDS.has(w)) continue
    out.add(w)
  }
  return out
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let inter = 0
  for (const t of a) if (b.has(t)) inter += 1
  return inter / (a.size + b.size - inter)
}

/** 비교 대상 문구 — 후크 + 그 플랫폼 캡션 첫 줄. */
export function repeatText(hook: string, caption: string): string {
  const first = (caption || '').split('\n').find((l) => l.trim()) ?? ''
  return `${hook || ''}\n${first}`
}

/** Jaccard ≥ 0.5 (내용어) 또는 첫 세 단어 동일. */
export function tooSimilar(a: string, b: string): boolean {
  const wa = words(a)
  const wb = words(b)
  if (wa.length >= 3 && wb.length >= 3 && wa.slice(0, 3).join(' ') === wb.slice(0, 3).join(' ')) {
    return true
  }
  return jaccard(contentTokens(a), contentTokens(b)) >= SIMILARITY_THRESHOLD
}

// 시리즈 틀 단어 — 같은 시리즈 글끼리 비교할 때만 뺀다 (띠 이름·사실 단어는 남는다).
const SERIES_FRAME_WORDS = new Set([
  '2027',
  'fire',
  'goat',
  'goats',
  'sheep',
  'year',
  'years',
  'year’s',
  "year's",
  'people',
  'born',
  'animal',
  'animals',
  'birth',
  'zodiac',
  'week',
  'ahead',
  'days',
  'lunar',
  'ipchun',
  'seollal',
  'korean',
  'astrology',
])

/** 같은 시리즈 글끼리 — 틀 단어를 뺀 내용어 Jaccard ≥ 0.5 만 (첫 세 단어 규칙 없음). */
export function tooSimilarInSeries(a: string, b: string): boolean {
  const strip = (t: Set<string>) => new Set([...t].filter((w) => !SERIES_FRAME_WORDS.has(w)))
  return jaccard(strip(contentTokens(a)), strip(contentTokens(b))) >= SIMILARITY_THRESHOLD
}

/** 최근 Threads 글 하나 (어느 날 나갔는지 포함). */
export interface RecentThreadsPost {
  id: string
  /** 그 글이 나간 소셜 하루 (YYYY-MM-DD) */
  date: string
  cardName: string
  /** repeatText(hook, threads caption) */
  text: string
  /** 시리즈 글이면 그 시리즈 */
  series?: SocialSeries
}

/** 초안의 Threads 비교 문구. */
export function draftThreadsText(d: SocialPostDraft): string {
  const caption = d.variants.find((v) => v.platform === 'threads')?.caption ?? ''
  return repeatText(d.hook, caption)
}

function dayDiff(from: string, to: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d, 12)
  }
  return Math.round((ms(to) - ms(from)) / 86_400_000)
}

export type RepeatReason = 'same_subject' | 'similar_text'

/**
 * 초안이 최근 Threads 글을 반복하는가. today = 오늘 소셜 하루. 자기 자신(id)은 비교하지 않는다.
 * 반환: 반복이면 사유, 아니면 null.
 */
export function repeatsRecent(
  draft: SocialPostDraft,
  recent: readonly RecentThreadsPost[],
  today: string
): RepeatReason | null {
  const name = (draft.cardName || '').trim().toLowerCase()
  const text = draftThreadsText(draft)
  for (const r of recent) {
    if (r.id === draft.id) continue
    const age = dayDiff(r.date, today)
    if (age < 0 || age >= SIMILAR_DAYS) continue
    if (name && age < SAME_SUBJECT_DAYS && r.cardName.trim().toLowerCase() === name) {
      return 'same_subject'
    }
    const sameSeries = Boolean(draft.series) && r.series === draft.series
    if (sameSeries ? tooSimilarInSeries(text, r.text) : tooSimilar(text, r.text)) {
      return 'similar_text'
    }
  }
  return null
}

/** 사주·캘린더·띠운세 = 같은 일진에서 나온 "일진 가족". */
export const DAY_PILLAR_FAMILY: ReadonlySet<string> = new Set(['saju', 'calendar', 'zodiac'])
