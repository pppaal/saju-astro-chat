/**
 * 신년 리포트 — 글쓴이(모델) 출력 JSON 의 모양, 판정, 저장 봉투.
 *
 * v3 "Your 2027 Calendar"(schemaVersion 'year-calendar-v3'): 구조 · 날짜 · 결 · 정점은 엔진 달력
 * (calendarModel.buildYearCalendar)이 갖고, 모델은 엔진 ref(cv · kd · 달 키)마다 말만 쓴다 — 머리
 * 한 줄 · 세 문장 · 서명 · 구간마다(제목 · 한 줄 · 할 일 · 왜) · your call · 가져갈 말 · 표시한 날마다 ·
 * 14달 · 맺음 · 공유 한 줄. 검사(validate.ts)에 걸린 필드는 그 필드만 결정론 템플릿
 * (calendarTemplates.ts)으로 바꾼다.
 *
 * 판정(judgeYearReportDraft):
 *  - 첫 초안: JSON 이 아니거나, 걸린 것이 RETRY_FAILED_FIELDS 개 이상이거나(다른 ref 의 글로 걸린
 *    카드 하나 · 가져갈 말은 하나로 센다), 본문 길이 상한의 1.1배를 넘으면 한 번 다시 쓰게 한다
 *    (무엇이 걸렸는지 경로 · 종류, 카드가 걸렸으면 그 이유까지 짚어서).
 *  - 그 밖(또는 다시 쓴 초안): 걸린 필드만 템플릿으로 바꿔 v3 봉투로 저장한다. 다시 쓴 초안도
 *    JSON 이 아니면 리포트 전체를 템플릿으로 저장한다(엔진 달력은 그대로 — 산 사람이 빈손이 되지
 *    않게). 모델 호출 자체의 실패(빈 응답 · 잘림 · 다시 쓰기 오류)는 라우트의 환불 길이다.
 *  - JSON 객체지만 남는 모델 글이 하나도 없으면(빈 객체 · 다른 키로 감싼 JSON · {"error": …}) JSON 이
 *    아닌 것과 똑같이 다룬다 — 첫 초안이면 다시 쓰기, 마지막이면 format 'template'(글 전체가 템플릿).
 *
 * 저장 봉투 v3: {v:3, schemaVersion, lang, cross, calendar, text, fallbacks}. 예전 v2 봉투
 * ({v:2, cross, text})와 v1 마크다운 · 원문도 계속 읽는다(parseYearReportContent). 새 리포트의 봉투
 * v4({v:4, answer, report})와 v5(v4 + ai, 인공지능이 쓴 글)는 twoReports/stored.ts 가 쓰고 읽는다 —
 * 여기선 알아보기만 한다. v5 도 kind 는 'v4' 이고 ai 가 붙는다(글이 상했으면 ai 없이 표 리포트).
 *
 * 순수 — 시계·네트워크 없음. 로그에는 종류별 개수만(문제 문자열은 생일 근처 날짜일 수 있다).
 */
import { z } from 'zod'
import type { YearReportLang } from '@/lib/prompts/yearReportPrompt'
import { readYearly, type StoredYearly } from '../twoReports/stored'
import { AREAS, AREA_TABLE, type Area } from './areas'
import { calDate, calRange, type YearCalendar } from './calendarModel'
import { templateYearCalendarText } from './calendarTemplates'
import type { CrossTimeline, Season } from './crossTimeline'
import { teaserDate } from './teaser'
import {
  applyYearCalendarFallbacks,
  checkYearCalendarText,
  summarizeYearCalendarCheck,
  yearCalendarMainSize,
  YEAR_CALENDAR_MAIN_CAP,
  type YearCalendarTextCheck,
} from './validate'

// ── v3 글쓴이 스키마 ──

export const YEAR_CALENDAR_SCHEMA_VERSION = 'year-calendar-v3' as const

const str = z.string().trim().min(1).max(2000)
const ref = z.string().trim().min(1).max(24)
const callTextSchema = z.object({ title: str, line: str, do: str, whySaju: str, whySky: str })

/** 저장되는 v3 글(대체까지 끝난 것) — 모든 엔진 ref 에 한 벌씩. */
export const yearCalendarTextSchema = z.object({
  headline: str,
  sentences: z.array(str).length(3),
  signature: z.object({ label: str, line: str, why: str, extra: str.optional() }),
  stretches: z.array(callTextSchema.extend({ ref })),
  yourCall: callTextSchema.nullable(),
  carry: z.object({
    line: str,
    chips: z.array(z.object({ label: str, refs: z.array(ref).min(1) })).max(3),
  }),
  days: z.array(z.object({ ref, title: str, line: str, whySaju: str, whySky: str })),
  months: z.record(z.string(), z.object({ line: str, try: str })),
  closing: str,
  shareLine: str,
})

export type YearCalendarText = z.infer<typeof yearCalendarTextSchema>

/** 모델이 보낸 그대로의 초안 — 모양만 안전하게(배열은 배열, 객체는 객체). 글 값은 검사가 본다. */
export interface YearCalendarDraft {
  headline?: unknown
  sentences?: unknown[]
  signature?: { label?: unknown; line?: unknown; why?: unknown; extra?: unknown }
  stretches?: Array<{
    ref?: unknown
    title?: unknown
    line?: unknown
    do?: unknown
    whySaju?: unknown
    whySky?: unknown
  }>
  yourCall?: {
    title?: unknown
    line?: unknown
    do?: unknown
    whySaju?: unknown
    whySky?: unknown
  } | null
  carry?: { line?: unknown; chips?: Array<{ label?: unknown; refs?: unknown[] }> }
  days?: Array<{
    ref?: unknown
    title?: unknown
    line?: unknown
    whySaju?: unknown
    whySky?: unknown
  }>
  months?: Record<string, { line?: unknown; try?: unknown } | undefined>
  closing?: unknown
  shareLine?: unknown
}

/** 코드 울타리·앞뒤 말을 걷어 낸 첫 '{' ~ 마지막 '}'. 없으면 null. */
export function extractJsonObject(raw: string): string | null {
  const s = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  return a >= 0 && b > a ? s.slice(a, b + 1) : null
}

const asObj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const asArr = (v: unknown): unknown[] | undefined => (Array.isArray(v) ? v : undefined)
const objs = (v: unknown): Array<Record<string, unknown>> | undefined =>
  asArr(v)?.flatMap((x) => {
    const o = asObj(x)
    return o ? [o] : []
  })

/** 모델 원문 → 초안. JSON 객체가 아니면 null. */
export function readYearCalendarDraft(raw: string): YearCalendarDraft | null {
  const body = extractJsonObject(raw)
  if (!body) return null
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    return null
  }
  const o = asObj(value)
  if (!o) return null
  const carry = asObj(o.carry)
  const months = asObj(o.months)
  return {
    headline: o.headline,
    sentences: asArr(o.sentences),
    signature: asObj(o.signature),
    stretches: objs(o.stretches),
    yourCall: asObj(o.yourCall) ?? null,
    carry: carry
      ? {
          line: carry.line,
          chips: objs(carry.chips)?.map((c) => ({ label: c.label, refs: asArr(c.refs) })),
        }
      : undefined,
    days: objs(o.days),
    months: months
      ? Object.fromEntries(Object.entries(months).map(([k, m]) => [k, asObj(m)]))
      : undefined,
    closing: o.closing,
    shareLine: o.shareLine,
  }
}

// ── 판정(라우트가 쓰는 한 곳) ──

/**
 * 첫 초안에서 이만큼 걸리면 템플릿으로 메우기보다 한 번 다시 쓰게 한다 — 필드 하나, 또는 다른 ref 의
 * 글로 걸린 카드 하나(필드 4–5개), 또는 가져갈 말(칩 + 한 줄)을 하나로 센다(check.failedUnits).
 */
export const RETRY_FAILED_FIELDS = 4

export interface YearReportOutputContext {
  lang: YearReportLang
  cross: CrossTimeline
  calendar: YearCalendar
}

export type YearReportDraftVerdict =
  | {
      kind: 'store'
      /** markCompleted 에 넣을 값 — v3 봉투. */
      content: string
      /** 'template' = 모델 JSON 을 쓸 수 없어(JSON 이 아니거나 남는 글이 없어) 글 전체가 템플릿. */
      format: 'v3' | 'template'
      /** 템플릿으로 바꾼 필드 경로('*' = 전부). */
      fallbacks: string[]
      summary: Record<string, number>
    }
  | { kind: 'retry'; instruction: string; summary: Record<string, number> }

function retryInstruction(
  check: YearCalendarTextCheck | null,
  lang: YearReportLang,
  mainSize: number | null
): string {
  const ko = lang === 'ko'
  const lines: string[] = []
  if (!check)
    lines.push(
      ko ? '- 출력이 JSON 객체 하나가 아니었어요.' : '- The output was not one JSON object.'
    )
  else {
    // 다른 ref 의 글로 걸린 카드는 카드마다 한 줄(이유 포함) — 'mismatch' 만으로는 무엇을 고칠지 모른다.
    const byKey = new Map<string, { kinds: Set<string>; notes: Set<string>; card: boolean }>()
    for (const p of check.problems) {
      const card = p.kind === 'mismatch'
      const key = card
        ? p.path
            .split('.')
            .slice(0, p.path.startsWith('yourCall') ? 1 : 2)
            .join('.')
        : p.path
      const e = byKey.get(key) ?? { kinds: new Set<string>(), notes: new Set<string>(), card }
      e.kinds.add(p.kind)
      if (p.note) e.notes.add(p.note)
      byKey.set(key, e)
    }
    for (const [key, e] of [...byKey].slice(0, 24)) {
      const why = e.notes.size ? ` — ${[...e.notes].join('; ')}` : ''
      const fix = e.card
        ? ko
          ? ' — 이 카드 전체를 이 ref 의 것으로 다시 쓰세요'
          : ' — rewrite this whole card for its own ref'
        : ''
      lines.push(`- ${key}: ${[...e.kinds].join(', ')}${why}${fix}`)
    }
    if (byKey.size > 24)
      lines.push(ko ? `- 외 ${byKey.size - 24}개` : `- and ${byKey.size - 24} more`)
  }
  if (mainSize !== null)
    lines.push(
      ko
        ? `- 본문 길이 ${mainSize}자로 너무 길어요(약 ${YEAR_CALENDAR_MAIN_CAP.ko}자).`
        : `- The main path is ${mainSize} words; keep it near ${YEAR_CALENDAR_MAIN_CAP.en}.`
    )
  return ko
    ? `방금 JSON 에 다음 문제가 있었어요(경로: 종류):\n${lines.join('\n')}\n같은 규칙으로 JSON 객체 전체를 처음부터 다시 써 주세요. 날짜는 <calendar> 에서 그 ref 에 적힌 것만, 그대로. 고친 점을 설명하지 말고 JSON 객체 하나만 출력하세요.`
    : `Your JSON had these problems (path: kind):\n${lines.join('\n')}\nRewrite the whole JSON object from the start under the same rules. Use only the dates printed for that ref in <calendar>, exactly as printed. Do not explain the changes. Output only the one JSON object.`
}

/**
 * 모델 원문 → 저장하거나 한 번 다시 쓰게 하거나. final(다시 쓴 초안)이면 언제나 저장한다.
 */
export function judgeYearReportDraft(
  raw: string,
  ctx: YearReportOutputContext,
  opts: { final?: boolean } = {}
): YearReportDraftVerdict {
  const { lang, calendar: cal } = ctx
  const template = templateYearCalendarText(cal, lang)
  const envelope = (text: YearCalendarText, fallbacks: string[]) =>
    serializeYearReportContent({ lang, cross: ctx.cross, calendar: cal, text, fallbacks })
  /** 모델 글을 하나도 쓸 수 없다 — 글 전체가 템플릿인 봉투(JSON 이 아닌 것과 같은 저장 모양). */
  const wholeTemplate = (summary: Record<string, number>): YearReportDraftVerdict => ({
    kind: 'store',
    content: envelope(template, ['*']),
    format: 'template',
    fallbacks: ['*'],
    summary,
  })
  const draft = readYearCalendarDraft(raw)
  if (!draft) {
    const summary = { not_json: 1 }
    if (!opts.final)
      return { kind: 'retry', instruction: retryInstruction(null, lang, null), summary }
    return wholeTemplate(summary)
  }
  const check = checkYearCalendarText(draft, cal, lang, template)
  const { text, fallbacks, modelFields } = applyYearCalendarFallbacks(
    draft,
    cal,
    lang,
    template,
    check
  )
  const main = yearCalendarMainSize(text, cal, lang)
  const over = main > Math.ceil(YEAR_CALENDAR_MAIN_CAP[lang] * 1.1)
  const summary = {
    ...summarizeYearCalendarCheck(check),
    ...(over ? { mainOver: 1 } : {}),
    ...(modelFields ? {} : { noModelText: 1 }),
  }
  if (!opts.final && (check.failedUnits >= RETRY_FAILED_FIELDS || over || !modelFields))
    return {
      kind: 'retry',
      instruction: retryInstruction(check, lang, over ? main : null),
      summary,
    }
  // JSON 객체지만 남는 모델 글이 없다(빈 객체 · 다른 키로 감싼 JSON 등) — JSON 이 아닌 것과 같다.
  if (!modelFields) return wholeTemplate(summary)
  return { kind: 'store', content: envelope(text, fallbacks), format: 'v3', fallbacks, summary }
}

// ── 저장 봉투 ──

export const YEAR_REPORT_CONTENT_VERSION = 3 as const

export interface YearReportContentV3 {
  v: typeof YEAR_REPORT_CONTENT_VERSION
  schemaVersion: typeof YEAR_CALENDAR_SCHEMA_VERSION
  /** 글을 쓴 언어. */
  lang: YearReportLang
  cross: CrossTimeline
  calendar: YearCalendar
  text: YearCalendarText
  fallbacks: string[]
}

/** YearReport.content 에 넣는 v3 봉투(마이그레이션 없음 — TEXT 칸에 JSON). */
export function serializeYearReportContent(
  env: Omit<YearReportContentV3, 'v' | 'schemaVersion'>
): string {
  const out: YearReportContentV3 = {
    v: YEAR_REPORT_CONTENT_VERSION,
    schemaVersion: YEAR_CALENDAR_SCHEMA_VERSION,
    lang: env.lang,
    cross: env.cross,
    calendar: env.calendar,
    text: env.text,
    fallbacks: env.fallbacks,
  }
  return JSON.stringify(out)
}

// ── v2(읽기 전용) ──

export const REPORT_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const

/** v2 필드별 목표 상한(글자) — 저장된 v2 리포트를 읽을 때의 모양 검사에만 쓴다. */
export const REPORT_LIMITS = {
  title: 48,
  oneLine: 160,
  signature: 420,
  threshold: 520,
  yearFrame: { saju: 460, sky: 460, meet: 420 },
  chapter: { title: 52, saju: 460, sky: 460, meet: 420, try: 160 },
  keyDate: { title: 44, note: 220 },
  area: 240,
  closing: 520,
  shareLine: 90,
} as const

/** 모양 위반으로 볼 상한 — 목표보다 넉넉하다(조금 넘친 글을 깨진 JSON 처럼 다루지 않게). */
const hardCap = (n: number) => Math.ceil(n * 1.6)
const text = (max: number) => z.string().trim().min(1).max(hardCap(max))
const id = z.string().trim().min(1).max(24)

const chapterSchema = z.object({
  season: z.enum(REPORT_SEASONS),
  title: text(REPORT_LIMITS.chapter.title),
  saju: text(REPORT_LIMITS.chapter.saju),
  sky: text(REPORT_LIMITS.chapter.sky),
  meet: text(REPORT_LIMITS.chapter.meet),
  meetRef: id,
  try: text(REPORT_LIMITS.chapter.try),
})

/** v2 모델 출력 JSON(2026-12 이전 저장본). */
export const yearReportOutputSchema = z.object({
  title: text(REPORT_LIMITS.title),
  oneLine: text(REPORT_LIMITS.oneLine),
  signature: text(REPORT_LIMITS.signature),
  threshold: text(REPORT_LIMITS.threshold),
  yearFrame: z.object({
    saju: text(REPORT_LIMITS.yearFrame.saju),
    sky: text(REPORT_LIMITS.yearFrame.sky),
    meet: text(REPORT_LIMITS.yearFrame.meet),
  }),
  chapters: z.array(chapterSchema).min(1).max(6),
  keyDates: z
    .array(
      z.object({
        ref: id,
        title: text(REPORT_LIMITS.keyDate.title),
        note: text(REPORT_LIMITS.keyDate.note),
      })
    )
    .min(1)
    .max(12),
  areas: z.object({
    you: text(REPORT_LIMITS.area),
    people: text(REPORT_LIMITS.area),
    work: text(REPORT_LIMITS.area),
    home: text(REPORT_LIMITS.area),
    making: text(REPORT_LIMITS.area),
  }),
  closing: text(REPORT_LIMITS.closing),
  shareLine: text(REPORT_LIMITS.shareLine),
})

export type YearReportOutput = z.infer<typeof yearReportOutputSchema>
export type YearReportChapter = YearReportOutput['chapters'][number]

// ── 저장본 읽기 ──

export type ParsedYearReportContent =
  | (StoredYearly & { kind: 'v4' })
  | (Omit<YearReportContentV3, 'v'> & { kind: 'v3' })
  | { kind: 'v2'; cross: CrossTimeline; text: YearReportOutput }
  | { kind: 'raw'; text: string }

/** 저장본 → v4 · v5(kind 는 둘 다 'v4') · v3 · v2 봉투 · 원문(v1 마크다운 · JSON 이 깨진 글 그대로). */
export function parseYearReportContent(content: string): ParsedYearReportContent {
  const s = content.trim()
  if (s.startsWith('{"v":')) {
    try {
      const env = JSON.parse(s) as Record<string, unknown>
      if (
        env.v === YEAR_REPORT_CONTENT_VERSION &&
        env.schemaVersion === YEAR_CALENDAR_SCHEMA_VERSION &&
        env.cross &&
        env.calendar
      ) {
        const t = yearCalendarTextSchema.safeParse(env.text)
        if (t.success)
          return {
            kind: 'v3',
            schemaVersion: YEAR_CALENDAR_SCHEMA_VERSION,
            lang: env.lang === 'ko' ? 'ko' : 'en',
            cross: env.cross as CrossTimeline,
            calendar: env.calendar as YearCalendar,
            text: t.data,
            fallbacks: Array.isArray(env.fallbacks)
              ? env.fallbacks.filter((x): x is string => typeof x === 'string')
              : [],
          }
      }
      if (env.v === 2 && env.cross) {
        const t = yearReportOutputSchema.safeParse(env.text)
        if (t.success) return { kind: 'v2', cross: env.cross as CrossTimeline, text: t.data }
      }
      const yearly = readYearly(env)
      if (yearly) return { kind: 'v4', ...yearly }
    } catch {
      /* 아래에서 원문으로 */
    }
  }
  return { kind: 'raw', text: content }
}

// ── 마크다운 다리(새 화면 전까지 기존 ReportMarkdown 으로 보여 준다) ──

const refOf = (s: string) =>
  s
    .trim()
    .replace(/^\[|\]$/g, '')
    .toLowerCase()

const TONE_WORD = {
  clear: { ko: '두 읽기가 같은 쪽', en: 'clear' },
  mixed: { ko: '섞임', en: 'mixed' },
} as const
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function v3ToMarkdown(c: YearCalendar, t: YearCalendarText, lang: YearReportLang): string {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const Y = c.targetYear
  const range = (a: string, b: string) => calRange(a, b, lang, Y)
  const out: string[] = [`# ${t.headline}`, '']
  for (const s of t.sentences) out.push(s, '')
  out.push(`*${c.yearRange.label[lang]}*`, '')
  out.push(`## ${t.signature.label}`, '', t.signature.line, '')
  if (t.signature.extra) out.push(t.signature.extra, '')
  if (t.stretches.length)
    out.push(`## ${L('두 읽기가 만나는 때', 'When the two readings meet')}`, '')
  for (const s of t.stretches) {
    const e = c.stretches.find((x) => x.ref === s.ref)
    if (!e) continue
    out.push(
      `### ${s.title}`,
      '',
      `*${range(e.from, e.to)} · ${TONE_WORD[e.tone][lang]}*`,
      '',
      s.line,
      '',
      `**${L('해 볼 것', 'Do')}.** ${s.do}`,
      ''
    )
  }
  if (t.yourCall && c.calls.length)
    out.push(
      `## ${t.yourCall.title}`,
      '',
      `*${c.calls.map((x) => range(x.from, x.to)).join(' · ')}*`,
      '',
      t.yourCall.line,
      '',
      `**${L('해 볼 것', 'Do')}.** ${t.yourCall.do}`,
      ''
    )
  out.push(`**${t.carry.line}**`, '')
  out.push(`## ${L('표시한 날', 'Marked days')}`, '')
  for (const d of t.days) {
    const e = c.days.find((x) => x.ref === d.ref)
    if (e) out.push(`- **${calDate(e.date, lang, Y)}** — ${d.title}. ${d.line}`)
  }
  out.push('', `## ${L('달마다', 'Month by month')}`, '')
  for (const m of c.months) {
    const x = t.months[m.key]
    if (!x) continue
    const label =
      lang === 'ko'
        ? `${m.year !== Y ? `${m.year}년 ` : ''}${m.month}월`
        : `${MON_EN[m.month - 1]}${m.year !== Y ? ` ${m.year}` : ''}`
    out.push(`- **${label}** — ${x.line} ${L('해 볼 것', 'Try')}: ${x.try}`)
  }
  out.push('', `## ${L('왜 이렇게 읽었나', 'Why')}`, '', t.signature.why, '')
  for (const s of t.stretches) out.push(`- **${s.title}** — ${s.whySaju} ${s.whySky}`)
  if (t.yourCall) out.push(`- **${t.yourCall.title}** — ${t.yourCall.whySaju} ${t.yourCall.whySky}`)
  out.push('', t.closing, '')
  return out.join('\n')
}

const SEASON_WORD: Record<Season, { ko: string; en: string }> = {
  spring: { ko: '봄', en: 'Spring' },
  summer: { ko: '여름', en: 'Summer' },
  autumn: { ko: '가을', en: 'Autumn' },
  winter: { ko: '겨울', en: 'Winter' },
}

function v2ToMarkdown(cross: CrossTimeline, o: YearReportOutput, lang: YearReportLang): string {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  const day = (ymd: string) => teaserDate(ymd, lang, cross.targetYear)
  const out: string[] = [`# ${o.title}`, '', `*${o.oneLine}*`, '']
  out.push(`## ${L('해가 바뀌는 순간', 'Where the year turns')}`, '', o.threshold, '')
  out.push(`## ${L('나의 서명', 'Your signature')}`, '', o.signature, '')
  out.push(
    `## ${L('한 해의 틀', 'The shape of the year')}`,
    '',
    `**${L('사주', 'Saju')}.** ${o.yearFrame.saju}`,
    '',
    `**${L('하늘', 'The sky')}.** ${o.yearFrame.sky}`,
    '',
    `**${L('두 시계가 만나는 곳', 'Where the two clocks meet')}.** ${o.yearFrame.meet}`,
    ''
  )
  for (const ch of o.chapters) {
    const s = cross.seasons.find((x) => x.key === ch.season)
    out.push(`## ${SEASON_WORD[ch.season][lang]} · ${ch.title}`, '')
    if (s) out.push(`*${day(s.from)} – ${day(s.to)}*`, '')
    out.push(
      `**${L('사주', 'Saju')}.** ${ch.saju}`,
      '',
      `**${L('하늘', 'The sky')}.** ${ch.sky}`,
      '',
      `**${L('만나는 곳', 'Where they meet')}.** ${ch.meet}`,
      '',
      `**${L('해 볼 것', 'Try')}.** ${ch.try}`,
      ''
    )
  }
  const dateOf = new Map(cross.keyDates.map((k) => [k.id, k.date]))
  const dated = o.keyDates
    .map((k) => ({ k, date: dateOf.get(refOf(k.ref)) }))
    .filter((x): x is { k: (typeof o.keyDates)[number]; date: string } => !!x.date)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (dated.length) {
    out.push(`## ${L('주요 날짜', 'Key dates')}`, '')
    for (const { k, date } of dated) out.push(`- **${day(date)}** — ${k.title}. ${k.note}`)
    out.push('')
  }
  out.push(`## ${L('다섯 영역', 'Five areas')}`, '')
  for (const a of AREAS as readonly Area[]) out.push(`- **${AREA_TABLE[a][lang]}** — ${o.areas[a]}`)
  out.push('', `## ${L('맺으며', 'A closing note')}`, '', o.closing, '')
  return out.join('\n')
}

/** id·열거 값이 드는 키 — 글이 아니라 화면에 싣지 않는다. */
const NON_PROSE_KEYS = new Set(['v', 'season', 'meetRef', 'ref', 'refs', 'schemaVersion'])

/** 모양이 다른 JSON(검사 전 원문)도 읽을 수 있게 — 글 값을 순서대로 단락으로. */
function looseJsonToMarkdown(value: unknown): string | null {
  const parts: string[] = []
  const walk = (v: unknown, key: string | null, depth: number) => {
    if (depth > 4 || parts.length > 200 || (key !== null && NON_PROSE_KEYS.has(key))) return
    if (typeof v === 'string') {
      const t = v.trim()
      if (t) parts.push(t)
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, null, depth + 1))
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1)
  }
  walk(value, null, 0)
  return parts.length ? parts.join('\n\n') : null
}

/** 저장본 → 화면의 마크다운. v3 · v2 봉투 · 깨진/다른 모양의 JSON · v1 마크다운 모두. */
export function yearReportContentToMarkdown(content: string, lang: YearReportLang): string {
  const parsed = parseYearReportContent(content)
  if (parsed.kind === 'v3') return v3ToMarkdown(parsed.calendar, parsed.text, lang)
  if (parsed.kind === 'v2') return v2ToMarkdown(parsed.cross, parsed.text, lang)
  if (!content.trim().startsWith('{')) return content
  const body = extractJsonObject(content)
  if (body) {
    try {
      const loose = looseJsonToMarkdown(JSON.parse(body))
      if (loose) return loose
    } catch {
      /* 깨진 JSON — 아래에서 문자열 값만 건진다 */
    }
  }
  // 잘리거나 깨진 JSON: "키": "값" 의 값만 순서대로
  const values: string[] = []
  for (const m of content.matchAll(/"([A-Za-z]+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
    if (NON_PROSE_KEYS.has(m[1])) continue
    try {
      const v = (JSON.parse(`"${m[2]}"`) as string).trim()
      if (v) values.push(v)
    } catch {
      /* 이 값만 건너뛴다 */
    }
  }
  return values.length ? values.join('\n\n') : content
}
