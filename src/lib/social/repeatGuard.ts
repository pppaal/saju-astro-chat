// src/lib/social/repeatGuard.ts
//
// Threads·Instagram 반복 방지 (순수). 두 플랫폼 모두 같은·비슷한 글을 반복하는 계정의 도달을
// 줄인다 — 하루 Threads 6 · IG 3 으로 늘리면서, 최근 글과 겹치는 초안은 *건너뛴다*(덜 올리는 게
// 반복보다 낫다). 플랫폼마다 그 플랫폼으로 나간 글끼리만 비교한다.
//
//   tooSimilar(a, b)     후크 + 캡션 첫 줄의 내용어 Jaccard ≥ 0.5, 또는 첫 세 단어가 같음
//   tooSimilarBody(a, b) 캡션 전체 — 6 단어 이상 같은 문장이 있거나 내용어 Jaccard ≥ 0.5
//                        (엔진 문장을 그대로 옮긴 글이 머리만 바꿔 다시 나가는 것을 잡는다).
//                        같은 문장 규칙에서 초안 자신의 소재(cardName·subjectDetails)에서 옮긴
//                        문장(내용어 80% 이상이 소재에 있음)과 시리즈 틀 단어만으로 된 문장은
//                        빼고 본다 — 시리즈 필수 사실("a January or early-February birthday counts
//                        as the year before")·엔진이 며칠마다 다시 쓰는 띠 문장 하나 때문에 다른
//                        글이 막히지 않게. 그런 문장이 대부분인 본문은 Jaccard 가 여전히 잡는다.
//   repeatsRecent(d, r)  (a) 같은 cardName(소재)이 최근 3 소셜일(오늘 포함) 안에 그 플랫폼으로 나감
//                        (b) 최근 7 소셜일의 그 플랫폼 글 중 하나와 tooSimilar 또는 tooSimilarBody
//   시리즈 글끼리(series.ts — y2027 와 week12 는 한 시리즈 가족: 2/6 → 2/7 에 이어진다)는 시리즈
//   틀 단어(goat·year·2027·week·ahead · 1월/2월 생일 경계 …)를 빼고 Jaccard 만 본다 — "2027 Fire
//   Goat year for Ox-year people" 같은 시리즈 머리는 의도된 반복이고, 매일 다른 띠·사실 부분이
//   겹치는지만 막는다.
//   시리즈 고정 사실 문장(1월·2월 초 생일 경계 "you count as the year before", 입춘·설 시각·카운트
//   다운 "it starts at ipchun, wed feb 3, 8:46pm et")은 시리즈 글끼리의 같은 문장 규칙에서 뺀다 —
//   브리프가 매번 그대로 쓰라고 주는 사실이라, 모델이 조금 바꿔 써도 반복이 아니다. 시리즈가 아닌
//   글끼리는 빼지 않는다(정규 글 둘이 "the version of you that counts is not the one from the year
//   before" 같은 문장을 그대로 다시 쓰면 반복이다). 시리즈 가족 안에서도 후크가 그대로 같으면
//   반복이다(첫 세 단어 규칙은 없지만 "Your Goat year starts with one small yes." 를 이틀 뒤 다시
//   쓰는 것은 막는다 — 같은 후크는 한쪽만 시리즈여도 막는다). 기능어(관사·소유격·전치사·"one")만
//   다른 후크도 같은 후크다("… with one small yes" ≈ "… with a small yes" — hookCore). 틀을 빼고
//   내용어가 3개 미만인 머리는 Jaccard 를 보지 않는다(입춘·음력 설 머리가 "starts" 하나로 막히던 것).
//   한쪽만 시리즈 글이면 첫 세 단어 규칙을 보지 않는다 — 시리즈는 브리프대로 "Horse-year people …"·
//   "Born in a Horse year? …" 로 열고, 같은 띠의 정규 띠운세 카드("Horse rising")가 며칠 안에 같은
//   말로 열 수 있다(그건 틀이 같은 것이지 글이 같은 게 아니다). 내용어 Jaccard·본문 비교는 그대로.
//
// 시계·I/O 없음. 호출자(schedule.ts)가 최근 글을 모아 넘긴다. SOCIAL_REPEAT_GUARD=off 로 끈다.

import { withoutLeadingHoliday } from './publicTextRules'
import type { SocialPlatform, SocialPostDraft, SocialSeries } from './types'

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

/**
 * Jaccard ≥ 0.5 (내용어) 또는 첫 세 단어 동일. firstWords=false 면 첫 세 단어 규칙을 건너뛴다
 * (한쪽만 시리즈 글일 때 — repeatsRecent). 첫 세 단어는 머리의 공휴일 이름(+ happy/merry)을 빼고
 * 본다 — 공휴일엔 타로·사주가 둘 다 "New Year's Day …" 로 연다.
 */
export function tooSimilar(a: string, b: string, firstWords = true): boolean {
  const wa = words(withoutLeadingHoliday(a))
  const wb = words(withoutLeadingHoliday(b))
  if (
    firstWords &&
    wa.length >= 3 &&
    wb.length >= 3 &&
    wa.slice(0, 3).join(' ') === wb.slice(0, 3).join(' ')
  ) {
    return true
  }
  return jaccard(contentTokens(a), contentTokens(b)) >= SIMILARITY_THRESHOLD
}

/** 후크(비교 문구 첫 줄)를 정리한 말 — 대소문자·문장부호 무시. */
function hookKey(text: string): string {
  return words((text || '').split('\n')[0] ?? '').join(' ')
}

// 후크 비교에서 빼는 기능어 — 관사·소유격·전치사·be 동사·"one" 한 단어만 바꾼 후크("Your Goat year
// starts with one small yes." ↔ "… with a small yes.")는 같은 후크다.
const HOOK_FILLER = new Set([
  'a',
  'an',
  'the',
  'one',
  'your',
  'my',
  'our',
  'their',
  'its',
  'with',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'and',
  'or',
  'is',
  'are',
  'be',
  'so',
  'just',
  'this',
  'that',
])
/** 후크 핵심어 — 소문자·문장부호·기능어 무시. 내용어가 3개 미만이면 '' (너무 짧아 비교 안 함). */
export function hookCore(text: string): string {
  const core = words((text || '').split('\n')[0] ?? '').filter((w) => !HOOK_FILLER.has(w))
  return core.length >= 3 ? core.join(' ') : ''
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
  // 1월·2월 초 생일 경계 · 입춘 카운트다운 — 시리즈마다 그대로 쓰는 고정 사실의 단어.
  'january',
  'february',
  'early',
  'birthday',
  'birthdays',
  'count',
  'counts',
  'spring',
  'saju',
])

// 시각 토큰 ("8:46pm" → "46pm") — 입춘 시각은 매 글 같은 고정 사실.
const TIME_TOKEN_RE = /^\d{1,2}(am|pm)$/

const stripFrame = (t: Set<string>) =>
  new Set([...t].filter((w) => !SERIES_FRAME_WORDS.has(w) && !TIME_TOKEN_RE.test(w)))

// 고정 사실 문장 — words() 로 정리한 문장(소문자, 문장부호·하이픈 → 공백)에 맞춘다.
const CUTOFF_MONTHS_RE = /\b(jan|january)\b.*\b(feb|february)\b/
const CUTOFF_BIRTH_RE = /\b(birthdays?|born|birth)\b/
const CUTOFF_RULE_RE =
  /\b(counts?|counted|belongs?|makes? you)\b.*\b(year before|previous (animal|year|sign))\b|\bprevious animal\b/
const COUNTDOWN_EVENT_RE = /\b(ipchun|lunar new year|seollal)\b/
const COUNTDOWN_WHEN_RE =
  /\b\d{1,2} \d{2}(am|pm)\b|\b\d{1,2}(am|pm)\b|\b(jan|feb|january|february) \d{1,2}\b|\bdays? away\b|\b(tonight|tomorrow)\b|\b(mon|tue|wed|thu|fri|sat|sun)(day)?\b/

/**
 * 시리즈 고정 사실 문장인가 — 1월·2월 초 생일 경계("a january or early-february birthday counts
 * as the year before", "you count as the year before") 또는 입춘·설 날짜·시각·카운트다운("it starts
 * at ipchun, wed feb 3, 8:46pm et"). 같은 문장 규칙에서 뺀다(Jaccard 에는 남는다). 인자는 words()
 * 로 정리한 문장이어도, 원문이어도 된다.
 */
export function isSeriesFixedFactSentence(sentence: string): boolean {
  const s = words(sentence).join(' ')
  if (!s) return false
  if (CUTOFF_RULE_RE.test(s)) return true
  if (CUTOFF_MONTHS_RE.test(s) && CUTOFF_BIRTH_RE.test(s)) return true
  return COUNTDOWN_EVENT_RE.test(s) && COUNTDOWN_WHEN_RE.test(s)
}

/** 시리즈 머리 Jaccard 를 보는 최소 내용어 수 — 틀을 빼고 1~2 개만 남으면 한 단어로 0.5 가 된다. */
export const SERIES_MIN_TOKENS = 3

/**
 * 시리즈 글끼리(같은 가족) — 틀 단어를 뺀 내용어 Jaccard ≥ 0.5 만 (첫 세 단어 규칙 없음). 틀을
 * 빼고 어느 한쪽 내용어가 3개 미만이면 보지 않는다 — 입춘 "The Fire Goat year starts tonight" 와
 * 음력 설 "Happy Lunar New Year: the Goat year starts today" 가 "starts" 하나로 막히던 것.
 * (후크가 그대로 같은 것은 repeatsRecent 가 따로 잡고, 본문은 tooSimilarBody 가 본다.)
 */
export function tooSimilarInSeries(a: string, b: string): boolean {
  const ta = stripFrame(contentTokens(a))
  const tb = stripFrame(contentTokens(b))
  if (ta.size < SERIES_MIN_TOKENS || tb.size < SERIES_MIN_TOKENS) return false
  return jaccard(ta, tb) >= SIMILARITY_THRESHOLD
}

/** 같은 문장으로 보는 최소 단어 수 — 짧은 맺음 질문(두 단어 고르기 같은)은 겹쳐도 된다. */
export const SHARED_SENTENCE_MIN_WORDS = 6

function longSentences(text: string): Set<string> {
  const out = new Set<string>()
  for (const part of (text || '').split(/[.!?…\n]+/)) {
    const w = words(part)
    if (w.length >= SHARED_SENTENCE_MIN_WORDS) out.add(w.join(' '))
  }
  return out
}

/**
 * 두 글에 6 단어 이상의 같은 문장이 있는가 (대소문자·문장부호 무시). ignore(문장) 이 true 인
 * 문장은 세지 않는다.
 */
export function sharesSentence(
  a: string,
  b: string,
  ignore?: (sentence: string) => boolean
): boolean {
  const sb = longSentences(b)
  if (sb.size === 0) return false
  for (const x of longSentences(a)) if (sb.has(x) && !ignore?.(x)) return true
  return false
}

/** 소재에서 옮긴 문장으로 보는 비율 — 문장 내용어 중 소재에 있는 몫. */
export const COPIED_SENTENCE_COVERAGE = 0.8

/**
 * 같은 문장 규칙에서 뺄 문장인가 — 초안 자신의 소재에서 옮긴 문장(내용어 80% 이상이 소재에
 * 있음), 또는 같은 시리즈끼리면 틀 단어만으로 된 문장. 소재가 없으면 시리즈 틀 문장만.
 */
function copiedOrFrame(
  sentence: string,
  subjectTokens: ReadonlySet<string>,
  sameSeries: boolean
): boolean {
  const all = contentTokens(sentence)
  const t = sameSeries ? stripFrame(all) : all
  if (t.size === 0) return sameSeries && all.size > 0
  if (subjectTokens.size === 0) return false
  let hit = 0
  for (const w of t) if (subjectTokens.has(w)) hit += 1
  return hit / t.size >= COPIED_SENTENCE_COVERAGE
}

/**
 * 캡션 전체 비교 — 같은 긴 문장이 있거나 내용어 Jaccard ≥ 0.5. 같은 시리즈끼리는 틀 단어와 시리즈
 * 고정 사실 문장을 뺀다.
 * (후크·첫 줄만 보면 머리만 바꾼 같은 본문이 지나간다 — 엔진 문장 반복을 잡는 두 번째 그물.)
 * subjectText = 초안 a 의 소재(cardName + subjectDetails) — 거기서 옮긴 문장은 같은 문장
 * 규칙에서 빠진다(Jaccard 에는 남는다).
 */
export function tooSimilarBody(
  a: string,
  b: string,
  sameSeries = false,
  subjectText = ''
): boolean {
  if (!a.trim() || !b.trim()) return false
  const subjectTokens = contentTokens(subjectText)
  // 시리즈 고정 사실 문장은 시리즈 글끼리만 뺀다 — 정규 글끼리 같은 문장은 반복이다.
  const ignore = (x: string) =>
    (sameSeries && isSeriesFixedFactSentence(x)) || copiedOrFrame(x, subjectTokens, sameSeries)
  if (sharesSentence(a, b, ignore)) return true
  const ta = contentTokens(a)
  const tb = contentTokens(b)
  return (
    (sameSeries ? jaccard(stripFrame(ta), stripFrame(tb)) : jaccard(ta, tb)) >= SIMILARITY_THRESHOLD
  )
}

/** 최근 글 하나 (어느 날 나갔는지 포함). 플랫폼마다 따로 모은다. */
export interface RecentThreadsPost {
  id: string
  /** 그 글이 나간 소셜 하루 (YYYY-MM-DD) */
  date: string
  cardName: string
  /** repeatText(hook, 그 플랫폼 caption) */
  text: string
  /** 그 플랫폼 캡션 전체 (없으면 본문 비교 생략 — 예전 호출자 호환) */
  body?: string
  /** 시리즈 글이면 그 시리즈 */
  series?: SocialSeries
}
/** 플랫폼 중립 이름. */
export type RecentPost = RecentThreadsPost

/** 초안의 그 플랫폼 캡션 전체. */
export function draftCaption(d: SocialPostDraft, platform: SocialPlatform = 'threads'): string {
  return d.variants.find((v) => v.platform === platform)?.caption ?? ''
}

/** 초안의 그 플랫폼 비교 문구 (후크 + 캡션 첫 줄). */
export function draftPlatformText(d: SocialPostDraft, platform: SocialPlatform): string {
  return repeatText(d.hook, draftCaption(d, platform))
}

/** 초안의 Threads 비교 문구. */
export function draftThreadsText(d: SocialPostDraft): string {
  return draftPlatformText(d, 'threads')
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
 * 초안이 최근 그 플랫폼 글을 반복하는가. today = 오늘 소셜 하루. 자기 자신(id)은 비교하지 않는다.
 * recent 는 같은 플랫폼 글만 (호출자가 모은다). 반환: 반복이면 사유, 아니면 null.
 */
export function repeatsRecent(
  draft: SocialPostDraft,
  recent: readonly RecentThreadsPost[],
  today: string,
  platform: SocialPlatform = 'threads'
): RepeatReason | null {
  const name = (draft.cardName || '').trim().toLowerCase()
  const text = draftPlatformText(draft, platform)
  const body = draftCaption(draft, platform)
  const subjectText = [draft.cardName || '', ...(draft.subjectDetails ?? [])].join('\n')
  for (const r of recent) {
    if (r.id === draft.id) continue
    const age = dayDiff(r.date, today)
    if (age < 0 || age >= SIMILAR_DAYS) continue
    if (name && age < SAME_SUBJECT_DAYS && r.cardName.trim().toLowerCase() === name) {
      return 'same_subject'
    }
    // y2027 와 week12 는 한 시리즈 가족 — 2/6(y2027 끝) 다음 날 2/7(week12)로 이어진다.
    const sameSeries = Boolean(draft.series) && Boolean(r.series)
    // 한쪽만 시리즈 — 시리즈의 띠 머리("Horse-year people …")와 정규 띠운세가 같은 말로 연다.
    const oneSeries = Boolean(draft.series) !== Boolean(r.series)
    // 후크가 그대로 같으면 어느 쪽이든 반복이다 — 후크는 카드 이미지에 박히는 머리다(한쪽만 시리즈
    // 글이어도: 정규 "Horse-year people: ask for the favor." 를 이틀 뒤 시리즈가 그대로 쓰는 것).
    const hook = hookKey(text)
    if (hook && hook === hookKey(r.text)) return 'similar_text'
    // 기능어만 다른 후크 — 짧은 시리즈 머리는 Jaccard 를 건너뛰므로 여기서 잡는다.
    const core = hookCore(text)
    if (core && core === hookCore(r.text)) return 'similar_text'
    if (sameSeries) {
      if (tooSimilarInSeries(text, r.text)) return 'similar_text'
    } else if (tooSimilar(text, r.text, !oneSeries)) {
      return 'similar_text'
    }
    if (r.body && tooSimilarBody(body, r.body, sameSeries, subjectText)) return 'similar_text'
  }
  return null
}

/** 사주·캘린더·띠운세 = 같은 일진에서 나온 "일진 가족". */
export const DAY_PILLAR_FAMILY: ReadonlySet<string> = new Set(['saju', 'calendar', 'zodiac'])
