/**
 * 쉬운 달력 공유 본문(성장 계획 #5) — 'Share my January' · 'Share this day' 가 기존 공유 라우트
 * (POST /api/calendar/share · /api/calendar/day/share)에 보내는 본문을 PlainMonth 에서 만든다.
 * 받은 사람은 /r/{token} 에서 본다.
 *
 * 싣는 것: 기간 · 날짜 라벨, 표시(최고 · 좋음 · 들쭉날쭉 · 보통 · 쉬어 가기), 날짜 목록, 그날의 할 일 ·
 * 그만둘 일 글, 최고의 날이 무엇을 하는 날인지(없는 날은 짧은 경향 한 구절 · 'Good for' 몇 가지), 그날의 종류와
 * 이름(act — 그림을 고르고, 다른 말로 다시 셈하지 않게). 싣지 않는 것: 그 이유(acts 의 why · sajuWhy · skyWhy ·
 * mark)와 네 자리 — 태어난 해 · 달 · 날의 동물을 알려 준다 —, 이름 · 생년월일 · 출생 시각 · 출생지 · 좌표 · 존,
 * 근거 카드(ev — '출생 해의 원숭이' 같은 원국 말이 들어 있다), 배경(대운 · 세운), 점수 화면.
 * 점수(score)는 하루 라우트가 필수로 받아 저장만 한다(공개 페이지 · 미리보기는 표시 이름을 그린다).
 *
 * 순수 · 결정론(시계 없음) · 서버/클라 공용. 문장은 ko/en 쌍.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { encodeMarks } from '@/lib/share/dayMarks'
import type { DayKind, PlainDay, PlainMonth, SharedAct } from './plainTypes'
import { actRows } from './dayAnswer'
import { gloss, longDate, monthDay, shortDate, ui } from './plainWords'

/** POST /api/calendar/share 본문(라우트 zod 와 같은 꼴 · 길이). */
export interface MonthShareBody {
  isKo: boolean
  periodLabel: string
  headline: string
  highlights: string[]
  /** 이달 칸마다 표시 한 글자(dayMarks.encodeMarks). */
  marks: string
  /** 1일의 요일(0=일). */
  firstDow: number
  /** The kind and the name of the best day, for its picture. */
  best?: SharedAct
}

export type DayShareTone = 'positive' | 'mixed' | 'caution'

/** POST /api/calendar/day/share 본문. */
export interface DayShareBody {
  isKo: boolean
  dateLabel: string
  /** 라우트 필수값이라 보낸다 — 공개 페이지는 mark 가 있으면 숫자를 그리지 않는다. */
  score: number
  tone: DayShareTone
  mark: DayKind
  headline: string
  subline?: string
  act?: SharedAct
}

export const TONE_OF_MARK: Readonly<Record<DayKind, DayShareTone>> = {
  best: 'positive',
  good: 'positive',
  mixed: 'mixed',
  ordinary: 'mixed',
  easy: 'caution',
}

/** 길이 상한 — 낱말 경계에서 자르고 '…'. */
export function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:·]+$/, '')}…`
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const lower = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s)

// 시트 한 줄(dayCrossWords sheetLine)의 앞머리 — '내 사주가 … 이야기를 꺼내요'는 공유를 받은 사람에게는
// 남의 차트라, 공유에는 뒤의 경향 구절만 싣는다('speaking up tends to land well.').
const EN_LEAD =
  /^(?:Your saju and astrology both bring up|Your saju brings up|Astrology brings up) .+? today: (.+)$/
const EN_QUIET = /^A quiet day in both charts\./
const KO_LEAD = /^오늘(?:은 사주와 점성 모두| 사주는| 점성은) .+? 이야기를 꺼내요\. (.+)$/
const KO_QUIET = /^오늘은 두 차트 모두 조용한 날이에요\./

/**
 * 그날 한 줄 → 공유용 한 구절. 날짜 중립('today' → 'that day')이고 '내/your' 차트 말이 없다.
 * 모델이 줄을 나눠 두었으면(PlainDay.lineParts — 틀 없는 나머지 글) 그것을 쓰고, 없으면(옛 캐시 행)
 * 앞머리 정규식으로 자른다. 모르는 꼴이면 날짜만 중립으로 바꾼 원문.
 */
export function shareClause(line: string, L: AppLocale, parts?: PlainDay['lineParts']): string {
  const ko = L === 'ko'
  if (parts?.rest) return cap(undateText(parts.rest, ko))
  const m = (ko ? KO_LEAD : EN_LEAD).exec(line)
  if (m) return cap(undateText(m[1], ko))
  if ((ko ? KO_QUIET : EN_QUIET).test(line))
    return ko ? '두 차트 모두 조용한 날이에요.' : 'A quiet day in both charts.'
  return undateText(line, ko)
}

/**
 * The line a friend sees for a day: what to do or to leave, never why (the why names birth signs). It is the
 * line of the side the day is named for: under 'Good day for rest' never the thing to leave, which stands
 * first on a day to take it easy.
 */
const dayLine = (day: PlainDay, L: AppLocale): string => {
  const rows = actRows(day)
  const row = rows.find((r) => r.side === day.acts?.side) ?? rows[0]
  return row?.text ?? gloss(shareClause(day.line, L, day.lineParts), L)
}

const isoOf = (m: PlainMonth, d: number) => `${m.ym}-${String(d).padStart(2, '0')}`

/** 'Dec 1, 2, 8' · '12월 1, 2, 8일'. */
function dayList(m: PlainMonth, days: PlainDay[], L: AppLocale): string {
  const ds = days.map((d) => d.d).join(', ')
  return L === 'ko' ? `${m.m}월 ${ds}일` : `${monthDay(isoOf(m, days[0].d), L).split(' ')[0]} ${ds}`
}

export const shareWords = {
  period: (m: PlainMonth, L: AppLocale) => (L === 'ko' ? `${m.y}년 ${m.m}월` : `${m.name} ${m.y}`),
  monthHeadline: (m: PlainMonth, L: AppLocale) => {
    const n = m.counts.good
    return L === 'ko'
      ? `나의 ${m.name}: 좋은 날 ${n}일`
      : `My ${m.name}: ${n} good day${n === 1 ? '' : 's'}`
  },
  best: (iso: string, clause: string, L: AppLocale) =>
    L === 'ko'
      ? `최고의 날: ${shortDate(iso, L)}. ${clause}`
      : `Best day: ${shortDate(iso, L)}. ${clause}`,
  goodDays: (list: string, L: AppLocale) =>
    L === 'ko' ? `좋은 날: ${list}` : `Good days: ${list}`,
  easyDays: (list: string, L: AppLocale) =>
    L === 'ko' ? `쉬어 갈 날: ${list}` : `Take it easy: ${list}`,
  dateLabel: (iso: string, L: AppLocale) => {
    const y = iso.slice(0, 4)
    return L === 'ko' ? `${y}년 ${shortDate(iso, L)}` : `${shortDate(iso, L)}, ${y}`
  },
  goodFor: (items: string[], L: AppLocale) =>
    L === 'ko'
      ? `${ui('goodFor', L)}: ${items.join(' · ')}`
      : `${ui('goodFor', L)}: ${items.map(lower).join(', ')}`,
}

/** 'Share my January' 본문. */
export function monthShareBody(m: PlainMonth, L: AppLocale): MonthShareBody {
  const good = m.days.filter((d) => d.k === 'good' || d.k === 'best')
  const easy = m.days.filter((d) => d.k === 'easy')
  const best = m.best ? m.days.find((d) => d.d === m.best) : undefined
  const act = best && sharedAct(best)
  const highlights: string[] = []
  // 공유 글도 화면과 같은 풀이(plainGloss — EN 만, KO 는 그대로).
  if (best) highlights.push(clip(shareWords.best(best.iso, dayLine(best, L), L), 160))
  if (good.length) highlights.push(clip(gloss(shareWords.goodDays(dayList(m, good, L), L), L), 160))
  if (easy.length) highlights.push(clip(gloss(shareWords.easyDays(dayList(m, easy, L), L), L), 160))
  return {
    isKo: L === 'ko',
    periodLabel: clip(shareWords.period(m, L), 60),
    headline: clip(gloss(shareWords.monthHeadline(m, L), L), 280),
    highlights,
    marks: encodeMarks(m.days.map((d) => d.k)),
    firstDow: m.firstDow,
    ...(act ? { best: act } : {}),
  }
}

/** Its kind and its name, never the reason: the reason names birth signs. */
function sharedAct({ acts: a }: PlainDay): SharedAct | undefined {
  if (!a?.kind || !a.side || !a.title) return undefined
  const other = a.young && (a.kind === 'date' || a.kind === 'work')
  return {
    kind: a.kind,
    side: a.side,
    title: clip(a.title, 80),
    ...(other ? { young: true as const } : {}),
  }
}

/** 'Share this day' 본문. */
export function dayShareBody(day: PlainDay, L: AppLocale): DayShareBody {
  const items = day.good.slice(0, 3).map((g) => g.t)
  const rows = actRows(day)
  const act = sharedAct(day)
  const line = dayLine(day, L)
  const subline = rows.length
    ? rows.find((r) => r.text !== line)?.text
    : items.length
      ? gloss(shareWords.goodFor(items, L), L)
      : undefined
  return {
    isKo: L === 'ko',
    dateLabel: clip(shareWords.dateLabel(day.iso, L), 40),
    score: Math.max(0, Math.min(100, Math.round(day.score))),
    tone: TONE_OF_MARK[day.k],
    mark: day.k,
    headline: clip(line, 160),
    subline: subline ? clip(subline, 160) : undefined,
    ...(act ? { act } : {}),
  }
}

/**
 * What stands next to the link when a month is sent: what the best day is for, and the question back. Two
 * friends can have the same best day, and then 'When is yours?' has a dull answer. Once the best day is over
 * the text names the next good one: nobody sends a friend a day of three weeks ago. When none is left, or the
 * month has no best day, the headline goes along.
 */
export function monthShareText(m: PlainMonth, todayIso: string, L: AppLocale): string {
  const best = m.best ? isoOf(m, m.best) : null
  if (!best) return shareWords.monthHeadline(m, L)
  if (best < todayIso) {
    const next = m.days.find((d) => d.k === 'good' && d.iso >= todayIso)
    if (!next) return shareWords.monthHeadline(m, L)
    if (next.iso === todayIso)
      return L === 'ko'
        ? '오늘이 나한테 좋은 날이야. 너는 언제야?'
        : 'Today is a good day for me. When is yours?'
    return L === 'ko'
      ? `${longDate(next.iso, L)}이 내 다음 좋은 날이야. 너는 언제야?`
      : `${longDate(next.iso, L)} is my next good day. When is yours?`
  }
  const date = longDate(best, L)
  // The name of the day as its window has it: 'Best day for a date' · '데이트하기 가장 좋은 날'.
  const title = m.days.find((d) => d.iso === best)?.acts?.title
  if (!title)
    return L === 'ko'
      ? `${date}이 내 최고의 날이야. 너는 언제야?`
      : `${date} is my best day. When is yours?`
  return L === 'ko'
    ? `${date}은 나한테 ${title}이야. 너는 뭐 하기 좋은 날이야?`
    : `${date} is my ${title[0].toLowerCase()}${title.slice(1)}. What’s yours for?`
}

/** The same for one day: 'My calendar for Sat, Jan 30: “…” What does yours say?' */
export function dayShareText(day: PlainDay, L: AppLocale): string {
  const line = dayLine(day, L)
  return L === 'ko'
    ? `내 달력의 ${longDate(day.iso, L)}: “${line}” 네 달력은 뭐래?`
    : `My calendar for ${shortDate(day.iso, L)}: “${line}” What does yours say?`
}
