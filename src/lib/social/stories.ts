// src/lib/social/stories.ts
//
// Instagram 스토리 — 하루 2~3장, 자동(비즈니스 계정). 발행 크론(social-publish)이 피드 배치 뒤에
// 부른다(크론 항목은 그대로 — vercel.json). 스토리는 피드와 완전히 따로 산다:
//   · 피드 상한(IG_DAILY_HARD_CAP 3)·피드 몫·발행 마커·초안 기록을 건드리지 않는다(세지도 않는다).
//   · 실패해도 피드 게시를 막거나 늦추지 않는다(피드 다음에 돌고, 절대 throw 하지 않는다).
//   · 초안이 0 건·굶는 플랫폼 경보(초안 크론)는 스토리를 보지 않는다.
//
// 프레임(schedule.ts — IG_STORY_SLOT_HOURS_UTC·storyFramesForDate):
//   morning  ≈ 8am ET — 그날 일진: 60일 고리(Day N of 60) + 일주 인장 + "Today is a Wood Rat day" +
//            사주 초안 후크(없으면 엔진 타이밍 고정 문구) + "Good for" 목록(엔진 오행 타이밍 표 —
//            elementTiming.ts, 공휴일 표 포함). "조심할 것" 목록은 없다.
//   newpost  ≈ 2pm ET — "New on the feed": 그날 IG 피드에 *실제로 나간* 글(캐러셀 먼저 — 아직이면 마지막
//            슬롯까지 기다린다)의 커버 장 제목/후크 + 그 글의 그림·종이.
//            주간 글(week12 — 월요일 12띠 목록·띠별 다음 7일)이면 머리말은 "THIS WEEK", 월요일엔 12띠
//            목록 글을 먼저 고른다.
//   tarot    ≈ 8pm ET, 타로 날만 — 그날 타로 초안의 카드 + 후크(공휴일엔 밤 종이 X). 그 카드가 그날 IG
//            피드에 이미 나갔으면(새 글 스토리와 같은 그림) 건너뛴다.
//   countdown ≈ 6pm ET, 12/26 ~ 입춘 ET 날짜(2/3)만, 그 창에선 저녁 타로 대신 — "Days until your Korean
//            new year: N" + 입춘 분(ET·PT, 라벨 붙임 — 엔진 KASI 표). 입춘 당일은 "Tonight" 문구, 그 뒤엔 없다.
//            문구는 전부 코드 고정 문구 + 엔진 숫자(초안 없음).
// 문구는 전부 이미 검사를 지난 초안 문구(후크·캐러셀 커버 장) 또는 엔진 사실·고정 문구뿐 — 새 LLM 문구
// 없음, 그래서 안전 검사 호출도 없다. 그래도 이미지에 찍힐 모든 문구는 한 번 더 visualText.textProblem
// (금지 목록 + copySafetyHits, 그 날이 공휴일이면 공휴일 규칙까지)을 지나야 한다 — 걸리면 다음 후보, 없으면
// 그 프레임은 건너뛴다. 그림 키는 엔진 사실(inkArt)에서만.
//
// 멱등(피드 발행과 같은 꼴 — 락 + 내구 기록):
//   1. 상태 `social:story:{date}:{frame}` 를 읽어 끝난 프레임(게시·결과 불명·건너뜀·재시도 소진)이면 스킵.
//   2. 클레임 `social:lock:story:{date}:{frame}` SETNX(36시간) — 게시 *전에* 잡는다. 못 잡으면(다른
//      실행이 게시 중·이미 게시) 스킵, Redis 가 없으면(null) 게시하지 않는다(중복보다 한 장 쉬는 게 낫다).
//   3. 클레임 안에서 상태를 다시 읽고 → 게시 → 성공이면 상태 기록 + 클레임 유지(그날 다시 못 잡는다),
//      확정 실패면 상태(실패 코드·시도 수) 기록 + 클레임 해제(다음 슬롯이 재시도, 프레임당 최대 2번),
//      결과 불명(게시 단계 5xx·네트워크)이면 기록 + 클레임 유지 — 자동 재시도 금지.
// 오류는 코드로만 남긴다(토큰·응답 본문 없음). 어드민 상태(status.ts)는 readStoryStatus 를 본다.
// 서버 전용.

import { randomUUID } from 'crypto'
import { cacheDelIfValue, cacheGetManyResult, cacheSet, cacheSetNx } from '@/lib/cache/redis-cache'
import { logger } from '@/lib/logger'
import { postGoal } from '@/lib/sales/store'
import type { PostGoal } from '@/lib/sales/types'
import { siteBaseUrl } from '@/lib/tarot/shareLink'
import type { Animal } from './cardDesign/ink/art/zodiac'
import { BRANCH_TABLE, STEM_TABLE, artKeyString } from './cardDesign/ink/params'
import type { Element } from './cardDesign/ink/tokens'
import { allAnimalsPost, inkParamsOf, socialStoryImageUrl, tarotArtKey } from './cardImageUrl'
import { ipchunCountdownDays, ipchunZoneTimes, isAllAnimalListDraft } from './series'
import { getDrafts } from './draftStore'
import { ELEMENT_TIMING_EN, ELEMENT_TIMING_HOLIDAY_EN } from './elementTiming'
import { socialDayClock, socialDayKey } from './dayKey'
import { bioTarget } from './bioTarget'
import { artFactsFor, artFor, dateLabelOf } from './inkArt'
import { isPaused } from './pause'
import { autoPublishLocales } from './publish'
import {
  instagramAdapter,
  publishInstagramStory,
  type StoryPublishResult,
} from './publish/instagram'
import { markerMapKey, readPublishMarkers, type PublishMarkerMap } from './publish/marker'
import {
  IG_STORY_SLOT_HOURS_UTC,
  PUBLISH_SLOT_HOURS_UTC,
  bannedCopyHits,
  draftVisualKind,
  igStoriesEnabled,
  igStoriesPerDay,
  storyFramesForDate,
  storySlotPhase,
  type IgStoryFrame,
} from './schedule'
import { withTarotStoryDraft } from './toon/pipeline/tarotStory'
import { TOON_STORY_PART, toonPictureUrl } from './toon/pipeline/urls'
import { draftAngle, draftCategory, type SocialCategory, type SocialPostDraft } from './types'
import { oneAnimalTexts } from './publicTextRules'
import { textProblem } from './visualText'

/* ===================== 키·상태 ===================== */

/** 상태 보존 — 어드민이 지난 며칠도 볼 수 있게(초안 60일보다 짧게, 하루치 작은 JSON). */
export const STORY_STATE_TTL_SECONDS = 8 * 24 * 60 * 60
/** 클레임 — 그 ET 하루를 넘게(36시간). 게시에 성공한 프레임은 이 동안 다시 잡히지 않는다. */
export const STORY_CLAIM_TTL_SECONDS = 36 * 60 * 60
/** 프레임당 하루 최대 시도(확정 실패만 다시 시도한다). */
export const MAX_STORY_ATTEMPTS = 2
/** 한 번의 크론 실행에서 올리는 최대 스토리 수(따라잡기도 몰아 올리지 않게). */
export const MAX_STORIES_PER_RUN = 2

export const storyStateKey = (date: string, frame: IgStoryFrame) => `social:story:${date}:${frame}`
export const storyClaimKey = (date: string, frame: IgStoryFrame) =>
  `social:lock:story:${date}:${frame}`

export type StoryStateStatus = 'published' | 'failed' | 'uncertain' | 'skipped'

export interface StoryState {
  status: StoryStateStatus
  /** ISO — 마지막 기록 시각 */
  at: string
  /** 게시된 IG 미디어 id */
  id?: string
  /** 실패·건너뜀 코드(토큰·본문 없음) */
  code?: string
  /** 지금까지 게시 시도 수 */
  attempts: number
  /** 문구를 가져온 초안 id(있으면) */
  source?: string
}

const STATUSES: readonly StoryStateStatus[] = ['published', 'failed', 'uncertain', 'skipped']

function toState(v: unknown): StoryState | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (!STATUSES.includes(o.status as StoryStateStatus)) return null
  const attempts = typeof o.attempts === 'number' && Number.isFinite(o.attempts) ? o.attempts : 0
  return {
    status: o.status as StoryStateStatus,
    at: typeof o.at === 'string' ? o.at : '',
    attempts: Math.max(0, Math.floor(attempts)),
    ...(typeof o.id === 'string' ? { id: o.id } : {}),
    ...(typeof o.code === 'string' ? { code: o.code } : {}),
    ...(typeof o.source === 'string' ? { source: o.source } : {}),
  }
}

/** 더 시도하지 않는 상태인가 — 게시·결과 불명·건너뜀, 또는 시도를 다 쓴 실패. */
export function storyFinal(s: StoryState | null): boolean {
  if (!s) return false
  if (s.status === 'failed') return s.attempts >= MAX_STORY_ATTEMPTS
  return true
}

type StateRead = { ok: true; state: StoryState | null } | { ok: false }

async function readState(date: string, frame: IgStoryFrame): Promise<StateRead> {
  // 상태는 바뀌는 값(실패 → 게시)이라 인스턴스 L1 을 거치지 않는 MGET 으로 읽는다(cacheGetResult 의
  // L1 은 불변 값 전제 — 다른 인스턴스가 쓴 최신 상태를 놓칠 수 있다).
  const res = await cacheGetManyResult<unknown>([storyStateKey(date, frame)])
  if (res.hit) return { ok: true, state: toState(Array.isArray(res.data) ? res.data[0] : null) }
  // 오류(Redis 장애)면 모른다 — 게시하지 않는다. Redis 미설정은 "없음"(클레임이 따로 막는다).
  return res.error ? { ok: false } : { ok: true, state: null }
}

async function writeState(date: string, frame: IgStoryFrame, state: StoryState): Promise<void> {
  const ok = await cacheSet(storyStateKey(date, frame), state, STORY_STATE_TTL_SECONDS)
  if (!ok) {
    // 게시 성공 뒤라면 클레임(36시간)이 재게시를 막는다 — 기록 누락만 경고.
    logger.warn('[social/stories] story state not durable', { date, frame, status: state.status })
  }
}

/* ===================== 문구·그림 (순수) ===================== */

const ELEMENT_WORD: Record<Element, string> = {
  wood: 'Wood',
  fire: 'Fire',
  earth: 'Earth',
  metal: 'Metal',
  water: 'Water',
}
// 엔진 타이밍 표(elementTiming.ts)의 키 = 한글 오행.
const ELEMENT_KEY: Record<Element, string> = {
  wood: '목',
  fire: '화',
  earth: '토',
  metal: '금',
  water: '수',
}
const ANIMAL_WORD: Record<Animal, string> = {
  rat: 'Rat',
  ox: 'Ox',
  tiger: 'Tiger',
  rabbit: 'Rabbit',
  dragon: 'Dragon',
  snake: 'Snake',
  horse: 'Horse',
  goat: 'Goat',
  monkey: 'Monkey',
  rooster: 'Rooster',
  dog: 'Dog',
  pig: 'Pig',
}
/** "New on the feed" 프레임의 작은 머리말 — 카테고리 이름(고정 문구). */
const CATEGORY_WORD: Record<SocialCategory, string> = {
  saju: 'Saju',
  calendar: 'Saju calendar',
  zodiac: 'Korean zodiac',
  tarot: 'Tarot',
  astrology: 'Astrology',
  compatibility: 'Compatibility',
}

/** 60갑자 순번(0 = 甲子) — 천간 i·지지 j 에서 n ≡ i (mod 10), n ≡ j (mod 12). */
export function sexagenaryIndex(stemIndex: number, branchIndex: number): number {
  return (((6 * stemIndex - 5 * branchIndex) % 60) + 60) % 60
}

/**
 * 주간 글(week12 — 월요일 12띠 목록·띠별 다음 7일)의 "New on the feed" 스토리 머리말 — ko/en 짝(이미지는 EN).
 * 고정 문구라 대문자 그대로 그린다(초안 문구의 ALL CAPS 금지는 모델 문구용).
 */
export const WEEK_STORY_KICKER = { ko: '이번 주', en: 'THIS WEEK' } as const

/**
 * 입춘 카운트다운 스토리 문구 — ko/en 짝(이미지는 EN). N 은 엔진 입춘 ET 날짜까지 남은 날 수, 시각은 엔진
 * 입춘 순간을 ET·PT 로 바꾼 분. 운세·결과를 말하지 않는다(날짜 사실만). EN 본문은 'Saju' 를 한 번
 * "Korean astrology (Saju)" 로 풀어 쓴다(성장 계획의 공개 문구 · y2027 디테일 줄과 같은 말 — KO 는 사주 그대로).
 */
export const COUNTDOWN_STORY_COPY = {
  kicker: { ko: '입춘, 사주의 새해', en: 'Ipchun, the Saju new year' },
  headline: {
    ko: (n: number) => `한국식 새해까지: ${n}일`,
    en: (n: number) => `Days until your Korean new year: ${n}`,
  },
  body: {
    ko: '사주에서 2027년은 1월 1일이 아니라 입춘에 시작한다.',
    en: 'In Korean astrology (Saju), 2027 starts at Ipchun, not on Jan 1.',
  },
  tonightKicker: { ko: '입춘은 오늘 밤', en: 'Ipchun is tonight' },
  tonightHeadline: {
    ko: '한국식 새해가 오늘 밤 시작된다',
    en: 'Your Korean new year starts tonight',
  },
  tonightBody: {
    ko: '사주의 해가 아래 시각에 2027년으로 바뀐다.',
    en: 'The Saju year turns to 2027 at the minute below.',
  },
  eastern: { ko: '동부 시간', en: 'Eastern time' },
  pacific: { ko: '서부 시간', en: 'Pacific time' },
} as const

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/**
 * 아침 프레임의 "Good for" 항목 — 캘린더 초안과 같은 엔진 오행 타이밍 표(공휴일 표 우선).
 * 예: 목 → Starting · Planning · New conversations. 최대 3개.
 */
export function goodForItems(el: Element, holiday: boolean): string[] {
  const k = ELEMENT_KEY[el]
  const raw = (holiday ? ELEMENT_TIMING_HOLIDAY_EN[k] : undefined) ?? ELEMENT_TIMING_EN[k] ?? ''
  return raw
    .split(/,\s*|\s+and\s+/)
    .map((x) => cap(x.trim()))
    .filter(Boolean)
    .slice(0, 3)
}

/** 첫 번째로 공개 문구 검사를 지나는 후보(빈 문자열 제외). */
function firstOk(cands: Array<string | undefined | null>, onHoliday: boolean): string | null {
  for (const c of cands) {
    const s = (c ?? '').replace(/\s+/g, ' ').trim()
    if (s && textProblem(s, { onHoliday }) === null) return s
  }
  return null
}

function igVariant(d: SocialPostDraft) {
  return d.variants.find((v) => v.platform === 'instagram')
}

/** 스토리 문구 출처로 쓸 수 있는 초안 — 그날 EN 초안, 반려 아님, IG 캡션 있음(IG 보류 아님), 금지 문구 없음. */
function usableSource(d: SocialPostDraft, date: string): boolean {
  // 만화 날의 예시 카드·글은 스토리에 쓰지 않는다 — 새 글 스토리는 만화를, 저녁은 타로를 알린다.
  if (d.extra) return false
  if (d.date !== date || d.locale !== 'en' || d.status === 'rejected') return false
  if (d.vetoed?.instagram) return false
  if (!igVariant(d)?.caption) return false
  return bannedCopyHits(d, 'instagram').length === 0
}

/** 그날 IG 피드에 나간 초안인가(기록 또는 마커) + 언제. */
function igPublishedAt(d: SocialPostDraft, markers: PublishMarkerMap): string | null {
  const v = igVariant(d)
  const marker = markers.get(markerMapKey(d.id, 'instagram'))
  if (v?.publishedAt) return v.publishedAt
  if (marker) return marker.pending ? null : (marker.at ?? '')
  if (v?.externalId || v?.publishedUrl) return ''
  return null
}

/** 실제로 나간 미디어 종류 — 발행 기록(mediaKind)만 믿는다(마커만 있으면 모름). */
function igMediaKind(d: SocialPostDraft): 'carousel' | 'reel' | 'image' | null {
  const k = igVariant(d)?.mediaKind
  return k === 'carousel' || k === 'reel' || k === 'image' ? k : null
}

export interface StoryBuildInput {
  date: string
  drafts: readonly SocialPostDraft[]
  /** IG 발행 마커(publish/marker) */
  markers: PublishMarkerMap
  /** 이 프레임의 마지막 따라잡기 실행인가 — 새 글 프레임은 캐러셀을 더 기다리지 않는다. */
  last: boolean
  /** 그날 게시물이 이끄는 곳(판매 AI 의 post_goal) — 마지막 줄이 프로필 링크와 같은 것을 말하게. */
  goal?: PostGoal
}

export type StoryBuild =
  | {
      kind: 'ready'
      frame: IgStoryFrame
      /** 상대 카드 URL(s=story, 1080×1920 JPEG) */
      url: string
      /** 문구를 가져온 초안(없으면 고정 문구만) */
      source?: string
      /** 이미지에 찍히는 우리 문구 — 전부 textProblem 통과 */
      texts: string[]
    }
  | { kind: 'wait'; code: string }
  | { kind: 'none'; code: string }

/** 아침 · 타로 스토리의 마지막 줄은 그날 프로필 링크가 실제로 여는 것만 말한다(ink/request.tsx). */
const dayStoryKind = ({ date, goal }: StoryBuildInput) => bioTarget(date, process.env, goal).story

function morningFrame(input: StoryBuildInput): StoryBuild {
  const { date, drafts } = input
  const facts = artFactsFor(date)
  const stem = STEM_TABLE[facts.stemIndex]
  const branch = BRANCH_TABLE[facts.branchIndex]
  if (!stem || !branch) return { kind: 'none', code: 'bad_date' }
  const holiday = facts.holiday
  const el = ELEMENT_WORD[stem.el]
  const kicker = `Today is ${/^[AEIOU]/.test(el) ? 'an' : 'a'} ${el} ${ANIMAL_WORD[branch.animal]} day`
  const items = goodForItems(stem.el, holiday).filter(
    (x) => textProblem(x, { onHoliday: holiday }) === null
  )
  // 사주 초안 후크(각도 A 먼저) → 캘린더 초안 후크 → 엔진 타이밍 고정 문구.
  const rank = (d: SocialPostDraft) =>
    (draftCategory(d) === 'saju' ? 0 : 2) + (draftAngle(d) === 'A' ? 0 : 1)
  const sources = drafts
    .filter((d) => !d.series && (draftCategory(d) === 'saju' || draftCategory(d) === 'calendar'))
    .filter((d) => usableSource(d, date))
    .sort((a, b) => rank(a) - rank(b))
  const fixed = items.length
    ? `A day for ${items
        .slice(0, 2)
        .map((x) => x.toLowerCase())
        .join(' and ')}.`
    : `${el} day, ${dateLabelOf(date) ?? date}.`
  const pick = sources.find((d) => firstOk([d.hook], holiday) !== null)
  const headline = (pick ? firstOk([pick.hook], holiday) : null) ?? firstOk([fixed], holiday)
  if (!headline || textProblem(kicker, { onHoliday: holiday }) !== null) {
    return { kind: 'none', code: 'copy_blocked' }
  }
  const lists = items.length ? `Good for:${items.join('|')}` : undefined
  const dl = dateLabelOf(date)
  const url = socialStoryImageUrl({
    category: 'saju',
    kind: dayStoryKind(input),
    title: kicker,
    hook: headline,
    ...(lists ? { lists } : {}),
    glyph: `${stem.ch}${branch.ch}`,
    ink: {
      art: `ring:${sexagenaryIndex(facts.stemIndex, facts.branchIndex)}`,
      tone: 'day',
      ...(dl ? { dateLabel: dl } : {}),
    },
  })
  return {
    kind: 'ready',
    frame: 'morning',
    url,
    ...(pick ? { source: pick.id } : {}),
    texts: [kicker, headline, ...items],
  }
}

function newPostFrame(input: StoryBuildInput): StoryBuild {
  const { date, drafts, markers, last } = input
  const holiday = artFactsFor(date).holiday
  const published = drafts.filter(
    (d) => usableSource(d, date) && igPublishedAt(d, markers) !== null
  )
  const carouselOut = published.some((d) => igMediaKind(d) === 'carousel')
  // 캐러셀이 아직이면(그날 IG 순서: 릴스 → 캐러셀) 마지막 슬롯 전까지 기다린다.
  const carouselPending = drafts.some((d) => {
    const v = igVariant(d)
    return (
      usableSource(d, date) &&
      igPublishedAt(d, markers) === null &&
      draftVisualKind(d) === 'carousel' &&
      !v?.publishError &&
      !v?.publishUncertain
    )
  })
  if (!carouselOut && carouselPending && !last)
    return { kind: 'wait', code: 'waiting_for_carousel' }
  if (published.length === 0) {
    return last
      ? { kind: 'none', code: 'no_feed_post' }
      : { kind: 'wait', code: 'no_feed_post_yet' }
  }
  const kindRank = (d: SocialPostDraft) => {
    const k = igMediaKind(d)
    return k === 'carousel' ? 0 : k === 'reel' ? 1 : k === 'image' ? 2 : 3
  }
  const atMs = (d: SocialPostDraft) => {
    const t = Date.parse(igPublishedAt(d, markers) ?? '')
    return Number.isFinite(t) ? t : 0
  }
  // 월요일 12띠 목록(week12 'all') — "THIS WEEK" 스토리가 그 글을 먼저 알린다(나갔으면 미디어 종류와 무관).
  const weekListRank = (d: SocialPostDraft) => (isAllAnimalListDraft(d) ? 0 : 1)
  const ordered = [...published].sort(
    (a, b) => weekListRank(a) - weekListRank(b) || kindRank(a) - kindRank(b) || atMs(b) - atMs(a)
  )
  for (const d of ordered) {
    // 만화 — 첫 그림(후크가 크게 있는 표지)을 9:16 종이에 그대로 올린다.
    if (d.toon) {
      const toonHook = firstOk([d.hook], holiday)
      if (!toonHook) continue
      return {
        kind: 'ready',
        frame: 'newpost',
        url: toonPictureUrl(d.date, d.id, TOON_STORY_PART),
        source: d.id,
        texts: [toonHook],
      }
    }
    const kind = igMediaKind(d)
    const cover = kind === 'carousel' && d.slides?.[0]?.kind === 'cover' ? d.slides[0] : null
    const cat = draftCategory(d)
    const ink = inkParamsOf(d.cardImage)
    const art = ink.art ?? artKeyString(artFor(d))
    // 띠운세 — 이미지엔 그 글의 그림 띠 한 마리만(조심할 띠는 Threads 본문에만). 문구 기록(texts)도
    // 찍히는 그대로. 모든 띠 글(월요일 12띠·입춘·설)은 띠를 나열하는 것이 내용이라 그대로.
    const allAnimals = cat === 'zodiac' && allAnimalsPost(d)
    const zodiac = cat === 'zodiac' && !allAnimals
    const anchor = zodiac ? /^animal:([a-z]+):/.exec(art)?.[1] : undefined
    const [coverHeading, coverBody] =
      cover && zodiac
        ? oneAnimalTexts([cover.heading, cover.body ?? ''], anchor)
        : [cover?.heading, cover?.body]
    const hook = zodiac ? oneAnimalTexts([d.hook ?? ''], anchor)[0] : d.hook
    const headline = firstOk([coverHeading, hook], holiday)
    if (!headline) continue
    const body =
      coverBody && headline === coverHeading?.replace(/\s+/g, ' ').trim()
        ? firstOk([coverBody], holiday)
        : null
    const n = d.slides?.length ?? d.slideImageUrls?.length ?? 0
    const kicker =
      d.series === 'week12'
        ? WEEK_STORY_KICKER.en
        : kind === 'carousel' && n >= 2
          ? `${CATEGORY_WORD[cat]} · ${n} slides`
          : kind === 'reel'
            ? `${CATEGORY_WORD[cat]} · New reel`
            : CATEGORY_WORD[cat]
    const dl = dateLabelOf(date)
    // 그 글의 종이(그리드에서 본 그대로). 공휴일엔 밤 종이를 쓰지 않는다(inkArt.toneFor 규칙).
    const tone = holiday ? (d.tone && d.tone !== 'night' ? d.tone : 'day') : d.tone
    const url = socialStoryImageUrl({
      category: cat,
      kind: 'newpost',
      title: kicker,
      hook: headline,
      ...(body ? { body } : {}),
      ink: {
        art,
        ...(tone ? { tone } : {}),
        ...(dl ? { dateLabel: dl } : {}),
        ...(allAnimals ? { animals: 'all' as const } : {}),
      },
    })
    return {
      kind: 'ready',
      frame: 'newpost',
      url,
      source: d.id,
      texts: [kicker, headline, ...(body ? [body] : [])],
    }
  }
  return { kind: 'none', code: 'copy_blocked' }
}

/** 초안 그림의 타로 카드 번호(정·역 구분 없이 — 같은 그림이다). 타로 카드가 아니면 null. */
function tarotCardOf(d: SocialPostDraft): string | null {
  const art =
    inkParamsOf(d.cardImage).art ??
    (draftCategory(d) === 'tarot' ? tarotArtKey(d.cardName ?? '', d.isReversed) : undefined)
  return /^tarot:(\d+)/.exec(art ?? '')?.[1] ?? null
}

function tarotFrame(input: StoryBuildInput): StoryBuild {
  const { date, markers } = input
  // 만화와 그 곁의 글(extra)은 타로 카드 한 장의 글이 아니다 — 저녁 스토리의 카드로도, "오늘 나간 카드"로도
  // 세지 않는다.
  const drafts = input.drafts.filter((d) => !d.toon && !d.extra)
  const holiday = artFactsFor(date).holiday
  // 그날 IG 피드(릴스·캐러셀·단일)에 나간 카드는 저녁 스토리에 다시 쓰지 않는다 — 피드와 "새 글" 스토리에서
  // 이미 본 그림이다. 저녁 슬롯(01–03 UTC)엔 그날 피드 슬롯(15·19·23 UTC)이 다 지나 있어 같은 날이면 같은
  // 결과다. 그날 타로 초안은 모두 그날의 카드 하나라(subjectFor) 다른 카드가 없으면 건너뛴다.
  const onFeed = new Set(
    drafts
      .filter((d) => d.date === date && igPublishedAt(d, markers) !== null)
      .map(tarotCardOf)
      .filter((c): c is string => c !== null)
  )
  // 각도 A 먼저.
  const rank = (d: SocialPostDraft) => (draftAngle(d) === 'A' ? 0 : 1)
  const all = drafts.filter(
    (d) => draftCategory(d) === 'tarot' && !d.series && usableSource(d, date)
  )
  if (all.length === 0) return { kind: 'none', code: 'no_tarot_draft' }
  const cands = all
    .filter((d) => {
      const card = tarotCardOf(d)
      return card === null || !onFeed.has(card)
    })
    .sort((a, b) => rank(a) - rank(b))
  if (cands.length === 0) return { kind: 'none', code: 'tarot_card_on_feed' }
  for (const d of cands) {
    const art = tarotArtKey(d.cardName ?? '', d.isReversed)
    if (!art) continue
    const headline = firstOk([d.hook], holiday)
    const title = firstOk([d.cardName], holiday)
    if (!headline || !title) continue
    const dl = dateLabelOf(date)
    const url = socialStoryImageUrl({
      category: 'tarot',
      kind: dayStoryKind(input),
      title,
      hook: headline,
      // 공휴일엔 밤 종이를 쓰지 않는다(inkArt.toneFor 와 같은 규칙).
      ink: { art, tone: holiday ? 'day' : 'night', ...(dl ? { dateLabel: dl } : {}) },
    })
    return { kind: 'ready', frame: 'tarot', url, source: d.id, texts: [title, headline] }
  }
  return { kind: 'none', code: 'copy_blocked' }
}

/**
 * 입춘 카운트다운 — 초안을 보지 않는다(고정 문구 + 엔진 숫자). 창 밖(12/26 전·입춘 뒤)이면 none. 그림은
 * 2027 丁未 = 불의 양 한 마리(y2027 고정 소재 날과 같은 그림), 종이는 불(공휴일에도 밤 종이가 아니다).
 */
function countdownFrame(input: StoryBuildInput): StoryBuild {
  const { date } = input
  const n = ipchunCountdownDays(date)
  if (n === null) return { kind: 'none', code: 'outside_countdown' }
  const holiday = artFactsFor(date).holiday
  const c = COUNTDOWN_STORY_COPY
  const tonight = n === 0
  const kicker = (tonight ? c.tonightKicker : c.kicker).en
  const headline = tonight ? c.tonightHeadline.en : c.headline.en(n)
  const body = (tonight ? c.tonightBody : c.body).en
  const { et, pt } = ipchunZoneTimes()
  const groups: Array<[string, string[]]> = [
    [c.eastern.en, [et.day, et.time]],
    [c.pacific.en, [pt.day, pt.time]],
  ]
  const texts = [kicker, headline, body, ...groups.flatMap(([label, items]) => [label, ...items])]
  // 고정 문구 + 숫자뿐이지만 이미지에 찍히는 모든 문구는 같은 검사를 지난다(공휴일이면 공휴일 규칙까지).
  if (texts.some((x) => textProblem(x, { onHoliday: holiday }) !== null)) {
    return { kind: 'none', code: 'copy_blocked' }
  }
  const dl = dateLabelOf(date)
  const url = socialStoryImageUrl({
    category: 'saju',
    kind: 'countdown',
    title: kicker,
    hook: headline,
    body,
    lists: groups.map(([label, items]) => `${label}:${items.join('|')}`).join(';'),
    glyph: '丁未',
    ink: { art: 'animal:goat:fire', tone: 'fire', ...(dl ? { dateLabel: dl } : {}) },
  })
  return { kind: 'ready', frame: 'countdown', url, texts }
}

/** 한 프레임의 이미지 URL + 문구 — 순수(시계·네트워크 없음). */
export function buildStoryFrame(frame: IgStoryFrame, input: StoryBuildInput): StoryBuild {
  switch (frame) {
    case 'morning':
      return morningFrame(input)
    case 'newpost':
      return newPostFrame(input)
    case 'tarot':
      return tarotFrame(input)
    case 'countdown':
      return countdownFrame(input)
  }
}

/* ===================== 실행 ===================== */

export type StoryFrameResult =
  | 'published'
  | 'failed'
  | 'uncertain'
  | 'skipped'
  | 'waiting'
  | 'done'
  | 'locked'
  | 'no_lock'
  | 'state_unreadable'
  | 'paused'
  | 'later'

export interface StoryFrameOutcome {
  frame: IgStoryFrame
  result: StoryFrameResult
  code?: string
  id?: string
}

export interface StoryRunSummary {
  status: 'off' | 'none_planned' | 'not_configured' | 'no_slot' | 'paused' | 'ran' | 'error'
  published: number
  frames: StoryFrameOutcome[]
}

async function releaseClaim(date: string, frame: IgStoryFrame, token: string): Promise<void> {
  const released = await cacheDelIfValue(storyClaimKey(date, frame), token)
  if (released !== true) {
    // 못 풀면 그날 이 프레임은 다시 시도하지 않는다(중복보다 한 장 쉬는 게 낫다).
    logger.warn('[social/stories] story claim not released', { date, frame })
  }
}

async function runFrame(frame: IgStoryFrame, ctx: StoryBuildInput): Promise<StoryFrameOutcome> {
  const { date } = ctx
  const prev = await readState(date, frame)
  if (!prev.ok) return { frame, result: 'state_unreadable' }
  if (storyFinal(prev.state)) return { frame, result: 'done', code: prev.state?.status }

  const built = buildStoryFrame(frame, ctx)
  if (built.kind === 'wait') return { frame, result: 'waiting', code: built.code }
  if (built.kind === 'none') {
    if (!ctx.last) return { frame, result: 'waiting', code: built.code }
    // 마지막 따라잡기에도 올릴 것이 없다 — 그날은 건너뜀으로 남긴다(어드민 표시).
    await writeState(date, frame, {
      status: 'skipped',
      at: new Date().toISOString(),
      code: built.code,
      attempts: prev.state?.attempts ?? 0,
    })
    logger.info('[social/stories] story skipped', { date, frame, code: built.code })
    return { frame, result: 'skipped', code: built.code }
  }

  // 게시 전에 클레임 — 겹친 실행·재시도가 같은 프레임을 두 번 올리지 않게.
  const token = randomUUID()
  const claim = await cacheSetNx(storyClaimKey(date, frame), token, STORY_CLAIM_TTL_SECONDS)
  if (claim === null) return { frame, result: 'no_lock' }
  if (claim === false) return { frame, result: 'locked' }

  const again = await readState(date, frame)
  if (!again.ok) {
    await releaseClaim(date, frame, token)
    return { frame, result: 'state_unreadable' }
  }
  if (storyFinal(again.state)) {
    await releaseClaim(date, frame, token)
    return { frame, result: 'done', code: again.state?.status }
  }
  // 게시 직전 정지 재확인(피드와 같다 — 실행 도중 걸린 정지도 막는다).
  const paused = await isPaused('instagram')
  if (paused.paused) {
    await releaseClaim(date, frame, token)
    return { frame, result: 'paused' }
  }

  const attempts = (again.state?.attempts ?? 0) + 1
  let res: StoryPublishResult
  try {
    res = await publishInstagramStory(`${siteBaseUrl()}${built.url}`)
  } catch {
    // 토큰 읽기 등 게시 전 단계의 예외 — 게시는 일어나지 않았다.
    res = { ok: false, code: 'story_threw', uncertain: false }
  }
  const at = new Date().toISOString()
  const source = built.source ? { source: built.source } : {}
  if (res.ok) {
    await writeState(date, frame, {
      status: 'published',
      at,
      attempts,
      ...(res.id ? { id: res.id } : {}),
      ...source,
    })
    logger.info('[social/stories] story published', { date, frame, id: res.id, attempts })
    return { frame, result: 'published', ...(res.id ? { id: res.id } : {}) }
  }
  if (res.uncertain) {
    // 실제로 올라갔을 수 있다 — 클레임을 쥔 채 기록만(자동 재시도 금지).
    await writeState(date, frame, { status: 'uncertain', at, attempts, code: res.code, ...source })
    logger.warn('[social/stories] story result uncertain', { date, frame, code: res.code })
    return { frame, result: 'uncertain', code: res.code }
  }
  await writeState(date, frame, { status: 'failed', at, attempts, code: res.code, ...source })
  await releaseClaim(date, frame, token)
  logger.warn('[social/stories] story failed', { date, frame, code: res.code, attempts })
  return { frame, result: 'failed', code: res.code }
}

async function runInner(opts: {
  date: string
  now: Date
  deadlineMs: number
}): Promise<StoryRunSummary> {
  const { date, now } = opts
  const empty = (status: StoryRunSummary['status']): StoryRunSummary => ({
    status,
    published: 0,
    frames: [],
  })
  if (!igStoriesEnabled()) return empty('off')
  const frames = storyFramesForDate(date)
  if (frames.length === 0) return empty('none_planned')
  if (!instagramAdapter.isConfigured()) return empty('not_configured')
  const due = frames
    .map((frame) => ({ frame, phase: storySlotPhase(frame, now) }))
    .filter((x) => x.phase === 'open' || x.phase === 'last')
  if (due.length === 0) return empty('no_slot')
  const paused = await isPaused('instagram', now)
  if (paused.paused) return empty('paused')

  const stored = await getDrafts(date)
  const [markers, goal] = await Promise.all([
    readPublishMarkers(stored, ['instagram']),
    postGoal(date),
  ])
  // 만화 날엔 타로 초안이 없다 — 저녁 타로 스토리는 그날의 카드로 만든 고정 문구를 쓴다(AI 없음).
  const drafts = due.some((x) => x.frame === 'tarot')
    ? await withTarotStoryDraft(date, stored)
    : stored
  const out: StoryFrameOutcome[] = []
  let posted = 0
  let tried = 0
  for (const { frame, phase } of due) {
    if (tried >= MAX_STORIES_PER_RUN || Date.now() > opts.deadlineMs) {
      out.push({ frame, result: 'later' })
      continue
    }
    try {
      const r = await runFrame(frame, { date, drafts, markers, last: phase === 'last', goal })
      if (r.result === 'published' || r.result === 'failed' || r.result === 'uncertain') tried += 1
      if (r.result === 'published') posted += 1
      out.push(r)
    } catch (error) {
      // 한 프레임의 예외가 다음 프레임을 막지 않게.
      logger.error('[social/stories] story frame threw', {
        date,
        frame,
        error: error instanceof Error ? error.message : 'unknown',
      })
      out.push({ frame, result: 'failed', code: 'frame_threw' })
    }
  }
  return { status: 'ran', published: posted, frames: out }
}

/**
 * 발행 크론의 스토리 단계 — 지금 슬롯인 프레임만, 실행당 최대 2장, deadlineMs(epoch ms) 뒤엔 새 게시를
 * 시작하지 않는다. **절대 throw 하지 않는다**(피드 결과·응답 코드에 영향 없음).
 */
export async function runIgStories(opts: {
  date: string
  now: Date
  deadlineMs: number
}): Promise<StoryRunSummary> {
  try {
    return await runInner(opts)
  } catch (error) {
    logger.error('[social/stories] story run failed', {
      date: opts.date,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return { status: 'error', published: 0, frames: [] }
  }
}

/* ===================== 어드민 상태 ===================== */

export type IgStoryFrameStatus =
  | 'planned'
  | 'published'
  | 'failed'
  | 'uncertain'
  | 'skipped'
  | 'missed'

export interface IgStoryFrameView {
  frame: IgStoryFrame
  status: IgStoryFrameStatus
  code?: string
  at?: string
  attempts?: number
  /** 실패했지만 슬롯이 남아 다음 크론이 다시 시도한다 */
  retrying?: boolean
}

export interface IgStoryStatus {
  enabled: boolean
  /** IG 키(IG_USER_ID·IG_ACCESS_TOKEN)가 있는가 — 없으면 스토리 단계가 돌지 않는다(계획 0). */
  configured: boolean
  /**
   * SOCIAL_AUTO_PUBLISH 가 켜져 있는가 — 꺼져 있으면 발행 크론이 스토리 단계 전에 auto_publish_off 로
   * 끝난다(계획 0, 예정·놓침으로 보이지 않게).
   */
  autoPublish: boolean
  perDay: number
  /** 상태 기록을 읽었는가(Redis) — false 면 frames 는 계획만 */
  readable: boolean
  planned: number
  published: number
  /** 실패 + 결과 불명 */
  failed: number
  /** 가장 최근 실패·결과 불명의 코드 */
  lastErrorCode: string | null
  frames: IgStoryFrameView[]
}

/** 발행 크론은 매 슬롯 시각 :05 에 돈다(vercel.json). 늦게 도는 경우를 봐 10분 더 기다린다. */
const PUBLISH_RUN_MINUTE = 5
const PUBLISH_RUN_GRACE_MINUTES = 10

/**
 * 이 프레임을 (다시) 올릴 발행 크론이 그날 아직 남았는가 — 그 프레임 슬롯 창([first, last]) 안의 크론
 * 실행 중 (1) 지금보다 뒤이고 (2) 마지막 시도가 있던 시(時)보다 뒤인 것. 창의 마지막 크론이 이미 돌았거나
 * 마지막 시도가 바로 그 크론이었으면 없다 — 실패는 그날 실패로, 기록 없는 프레임은 놓침으로 끝난다.
 * 시각은 ET 하루 시계로 잰다(socialDayClock) — EST 에선 04 UTC 가 그날의 마지막 시간이다(r5: 23:30 ET 에
 * 그날 프레임이 전부 '예정'으로 보였다). date 를 주면 그날이 이미 지났는지·아직인지도 본다.
 */
export function storyRunAhead(
  frame: IgStoryFrame,
  now: Date,
  lastTryAt?: string,
  date?: string
): boolean {
  if (date) {
    const today = socialDayKey(now)
    if (date < today) return false
    if (date > today) return true
  }
  const { first, last } = IG_STORY_SLOT_HOURS_UTC[frame]
  const { minute: nowMin, utcOffsetHours } = socialDayClock(now)
  const ord = (utcHour: number) => (((utcHour - utcOffsetHours) % 24) + 24) % 24
  const lo = ord(first)
  const hi = ord(last)
  const tried = lastTryAt ? new Date(lastTryAt) : null
  const triedOrd = tried && Number.isFinite(tried.getTime()) ? ord(tried.getUTCHours()) : -1
  return PUBLISH_SLOT_HOURS_UTC.some((h) => {
    const o = ord(h)
    const runEnd = o * 60 + PUBLISH_RUN_MINUTE + PUBLISH_RUN_GRACE_MINUTES
    return o >= lo && o <= hi && o > triedOrd && runEnd > nowMin
  })
}

/** 오늘(그 날짜) 스토리 상태 — 계획·게시·실패. 읽기 전용, Meta 호출 없음. */
export async function readStoryStatus(
  date: string,
  now: Date = new Date()
): Promise<IgStoryStatus> {
  const enabled = igStoriesEnabled()
  const configured = instagramAdapter.isConfigured()
  const autoPublish = autoPublishLocales().length > 0
  const perDay = igStoriesPerDay()
  const frames = enabled && configured && autoPublish ? storyFramesForDate(date, perDay) : []
  const base = { enabled, configured, autoPublish, perDay, planned: frames.length }
  if (frames.length === 0) {
    return {
      ...base,
      readable: true,
      published: 0,
      failed: 0,
      lastErrorCode: null,
      frames: [],
    }
  }
  const res = await cacheGetManyResult<unknown>(frames.map((f) => storyStateKey(date, f)))
  const readable = res.hit && Array.isArray(res.data)
  const values: unknown[] = readable ? (res.data as unknown[]) : []
  const views: IgStoryFrameView[] = frames.map((frame, i) => {
    const s = toState(values[i])
    if (!s) {
      return { frame, status: storyRunAhead(frame, now, undefined, date) ? 'planned' : 'missed' }
    }
    const retrying =
      s.status === 'failed' &&
      s.attempts < MAX_STORY_ATTEMPTS &&
      storyRunAhead(frame, now, s.at || undefined, date)
    return {
      frame,
      status: s.status,
      ...(s.code ? { code: s.code } : {}),
      ...(s.at ? { at: s.at } : {}),
      attempts: s.attempts,
      ...(retrying ? { retrying: true } : {}),
    }
  })
  const failures = views
    .filter((v) => v.status === 'failed' || v.status === 'uncertain')
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
  return {
    ...base,
    readable,
    published: views.filter((v) => v.status === 'published').length,
    failed: failures.length,
    lastErrorCode: failures[0]?.code ?? null,
    frames: views,
  }
}
