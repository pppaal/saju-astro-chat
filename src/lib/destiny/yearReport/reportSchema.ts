/**
 * 신년 리포트 v2 — 글쓴이(모델) 출력 JSON 의 모양, 결정론 검사, 저장 봉투.
 *
 * 구조는 엔진(CrossTimeline)이 갖고, 모델은 글만 채운다: 표지 한 줄 · 서명 · 문턱 · 해의 틀 ·
 * 계절 네 장(사주 / 하늘 / 만나는 곳 / 해 볼 것) · 주요 날짜(엔진 후보 id 로) · 다섯 영역 · 맺음 ·
 * 공유 한 줄. 날짜 칩·계절 범위·정렬은 화면이 엔진 값으로 그린다.
 *
 * 순수 — 시계·네트워크 없음. 로그에는 종류별 개수만(문제 문자열은 생일 근처 날짜일 수 있다).
 *
 * 검사(validateYearReportOutput):
 *  problems(라우트가 한 번 다시 쓰게 하고, 그래도 걸리면 기존 실패·환불 길):
 *   - 장 네 개가 봄→겨울 순서가 아님 · meetRef 가 그 계절 id 가 아님 · 수렴이 있는 계절에 'none'
 *   - keyDates ref 가 후보에 없음 · 겹침 · 개수(최소 min(6, 후보 수), 최대 9)
 *   - 본문 날짜·시각·한자·한글(validate.ts 와 같은 규칙, 글 필드를 이어 붙여 본다)
 *   - 겁주기·보장 말, 앞선 샘플의 상투 문장·제목, 제목에 연도나 'Fire Goat'
 *   - sameTexture 가 yes 가 아닌 수렴을 "같은 방향"이라 부름
 *   - 화면에 새면 깨져 보이는 표지(cv1 · kd04 · [top] · sameTexture …)
 *   - 공유 한 줄의 날짜·시각·연도 숫자
 *  warnings(로그만): 필드 상한 넘김, 십성·관계 원어, will, 분량, 내부 용어, 세운 한자 위치,
 *   사주 잔잔 달을 쉬는 창처럼 부름.
 */
import { z } from 'zod'
import type { YearReportLang } from '@/lib/prompts/yearReportPrompt'
import { AREAS, AREA_TABLE, type Area } from './areas'
import type { CrossTimeline, Season } from './crossTimeline'
import { teaserDate } from './teaser'
import { summarizeYearReportCheck, validateYearReport, type YearReportCheckInput } from './validate'

export const REPORT_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const

/** 필드별 목표 상한(글자) — 프롬프트가 같은 숫자를 읽는다. 넘으면 경고, 1.6배를 넘으면 모양 위반. */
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

/** 모델 출력 JSON. 장 수·날짜 수는 느슨하게 받고 정확한 규칙은 검사가 본다(다시 쓰기 사유). */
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

// ── 파싱 ──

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

export type ParsedYearReportOutput =
  | { ok: true; data: YearReportOutput }
  | { ok: false; reason: 'not_json' | 'schema'; issues: string[] }

/** 모델 원문 → 모양이 맞는 JSON. issues 는 경로·코드만(본문 글 없음 — 로그·재요청에 안전). */
export function parseYearReportOutput(raw: string): ParsedYearReportOutput {
  const body = extractJsonObject(raw)
  if (!body) return { ok: false, reason: 'not_json', issues: [] }
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    return { ok: false, reason: 'not_json', issues: [] }
  }
  const r = yearReportOutputSchema.safeParse(value)
  if (!r.success)
    return {
      ok: false,
      reason: 'schema',
      issues: r.error.issues.slice(0, 8).map((i) => `${i.path.join('.') || '(root)'}: ${i.code}`),
    }
  return { ok: true, data: r.data }
}

// ── 검사 ──

export type YearReportOutputProblemKind =
  | 'chapters'
  | 'meet_ref'
  | 'key_dates'
  | 'date'
  | 'clock'
  | 'cjk'
  | 'hangul'
  | 'fear'
  | 'stock'
  | 'title'
  | 'same_direction'
  | 'marker'
  | 'share_line'

export type YearReportOutputWarningKind =
  | 'field_length'
  | 'iso_date'
  | 'jargon'
  | 'will'
  | 'length'
  | 'internal'
  | 'pillar_place'
  | 'rest_window'

export interface YearReportOutputCheck {
  ok: boolean
  problems: Array<{ kind: YearReportOutputProblemKind; detail: string }>
  warnings: Array<{ kind: YearReportOutputWarningKind; detail: string }>
}

export interface YearReportOutputContext extends YearReportCheckInput {
  cross: CrossTimeline
  /** 'YYYY-MM-DD' — 공유 한 줄에 출생 연도가 새지 않게. */
  birthDate?: string
}

/** 앞선 샘플들이 함께 쓴 상투 문장·제목(소문자, 구두점 무시하고 포함 여부로 본다). */
export const STOCK_PHRASES = [
  'three threads run through your year',
  'this month repeats the year pillar',
  'these are tendencies to reflect on, not certainties',
  'the choices inside each window are still yours',
  'may the year meet you with steady warmth',
  'no month is quiet in both systems this year',
  'treat these as timing themes',
  '세 갈래 흐름이 있어요',
  '따뜻한 한 해가 되길',
] as const

/** 앞선 샘플의 제목들 — 리포트·장 제목이 이것과 같으면 안 된다. */
export const STOCK_TITLES = [
  'your 2027 fire goat year',
  'a year for building in plain sight',
  'work, twice over',
  'fire goat, open studio',
  'speaking up, steady income',
  'making and opportunities',
  'opportunities within structure',
  "the goat's own month",
] as const

const FEAR_EN =
  /\b(doom(?:ed)?|danger(?:ous)?|disaster(?:s|ous)?|catastroph\w*|curse[sd]?|bad luck|misfortune|ominous|beware|warning|guarantee[sd]?|definitely|best year ever|100%)/i
const FEAR_KO = /(불행|위험|재앙|저주|액운|경고|반드시|확실히|100%|최고의 해)/
/** 화면에 그대로 나오면 깨져 보이는 표지. */
const MARKER_RE =
  /\[(?:cv|dv|kd)\d+\]|\b(?:cv|dv|kd)\d{1,2}\b|\btr:|\becl:|\[top\]|sametexture|pulls-together|pullstogether|cross-timeline/i
const SAME_EN =
  /\b(same direction|same way|both point|point the same|say the same thing|saying the same thing|in agreement|agree with each other|both agree|in sync)\b/i
const NEGATION_EN = /\b(not|n't|never|no longer|rather than|instead of|unlike)\b/i
const SAME_KO = /(같은 방향|같은 말|한목소리|한 방향)/
const NEGATION_KO = /(않|아니|다른|엇갈)/
const REST_EN =
  /\b(rest window|time to rest|recovery window|lie low|recharge|breather|a quiet month)\b/i
const REST_KO = /(쉬어 가는|쉬는 창|재충전|숨 고르)/

/** 비교용 — 소문자, 따옴표는 지우고(goat's → goats) 나머지 구두점은 공백으로. */
const normText = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’‘]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const refOf = (s: string) =>
  s
    .trim()
    .replace(/^\[|\]$/g, '')
    .toLowerCase()

/** 글 필드를 (경로, 글) 목록으로 — 검사·분량·필드 위치 확인에 쓴다. id 필드는 뺀다. */
export function outputTextFields(o: YearReportOutput): Array<[string, string]> {
  const out: Array<[string, string]> = [
    ['title', o.title],
    ['oneLine', o.oneLine],
    ['signature', o.signature],
    ['threshold', o.threshold],
    ['yearFrame.saju', o.yearFrame.saju],
    ['yearFrame.sky', o.yearFrame.sky],
    ['yearFrame.meet', o.yearFrame.meet],
  ]
  o.chapters.forEach((c, i) => {
    out.push(
      [`chapters.${i}.title`, c.title],
      [`chapters.${i}.saju`, c.saju],
      [`chapters.${i}.sky`, c.sky],
      [`chapters.${i}.meet`, c.meet],
      [`chapters.${i}.try`, c.try]
    )
  })
  o.keyDates.forEach((k, i) => {
    out.push([`keyDates.${i}.title`, k.title], [`keyDates.${i}.note`, k.note])
  })
  for (const a of AREAS) out.push([`areas.${a}`, o.areas[a]])
  out.push(['closing', o.closing], ['shareLine', o.shareLine])
  return out
}

function limitOf(path: string): number {
  const [head, , leaf] = path.split('.')
  if (head === 'yearFrame')
    return REPORT_LIMITS.yearFrame[path.split('.')[1] as keyof typeof REPORT_LIMITS.yearFrame]
  if (head === 'chapters') return REPORT_LIMITS.chapter[leaf as keyof typeof REPORT_LIMITS.chapter]
  if (head === 'keyDates') return REPORT_LIMITS.keyDate[leaf as keyof typeof REPORT_LIMITS.keyDate]
  if (head === 'areas') return REPORT_LIMITS.area
  return REPORT_LIMITS[
    head as 'title' | 'oneLine' | 'signature' | 'threshold' | 'closing' | 'shareLine'
  ]
}

const sentences = (s: string) => s.split(/(?<=[.!?。])\s+|\n+/).filter(Boolean)

/** 엔진 구조 × 모델 JSON 결정론 검사. */
export function validateYearReportOutput(
  o: YearReportOutput,
  ctx: YearReportOutputContext
): YearReportOutputCheck {
  const problems: YearReportOutputCheck['problems'] = []
  const warnings: YearReportOutputCheck['warnings'] = []
  const ko = ctx.lang === 'ko'
  const c = ctx.cross
  const fields = outputTextFields(o)

  // ── 장: 네 개, 봄 → 겨울 ──
  const seasons = o.chapters.map((x) => x.season)
  if (seasons.join() !== REPORT_SEASONS.join())
    problems.push({ kind: 'chapters', detail: seasons.join(',') || 'none' })

  // ── meetRef ──
  const convBySeason = new Map<Season, Set<string>>()
  for (const cv of c.meetings.convergences) {
    const set = convBySeason.get(cv.season) ?? new Set<string>()
    set.add(cv.id)
    convBySeason.set(cv.season, set)
  }
  const convById = new Map(c.meetings.convergences.map((x) => [x.id, x]))
  for (const ch of o.chapters) {
    const ref = refOf(ch.meetRef)
    const season = c.seasons.find((s) => s.key === ch.season)
    const allowed = new Set(season?.meetingIds ?? [])
    if (ref === 'none') {
      if (convBySeason.get(ch.season)?.size)
        problems.push({ kind: 'meet_ref', detail: `${ch.season}:none` })
    } else if (!allowed.has(ref)) {
      problems.push({ kind: 'meet_ref', detail: `${ch.season}:${ref}` })
    }
    // "같은 방향"은 sameTexture 가 yes 인 수렴에서만
    const cv = convById.get(ref)
    if (!cv || cv.sameTexture !== true) {
      const claims = sentences(ch.meet).filter((x) =>
        ko ? SAME_KO.test(x) && !NEGATION_KO.test(x) : SAME_EN.test(x) && !NEGATION_EN.test(x)
      )
      if (claims.length) problems.push({ kind: 'same_direction', detail: ch.season })
    }
    // 사주 잔잔 달(sajuCalm)은 쉬는 창이 아니다
    const calm = c.meetings.divergences.some((d) => d.kind === 'sajuCalm' && d.season === ch.season)
    if (calm && [ch.saju, ch.sky, ch.meet, ch.try].some((x) => (ko ? REST_KO : REST_EN).test(x)))
      warnings.push({ kind: 'rest_window', detail: ch.season })
  }

  // ── 주요 날짜 ──
  const candidates = new Set(c.keyDates.map((k) => k.id))
  const seenRefs = new Set<string>()
  for (const k of o.keyDates) {
    const ref = refOf(k.ref)
    if (!candidates.has(ref)) problems.push({ kind: 'key_dates', detail: `unknown:${ref}` })
    else if (seenRefs.has(ref)) problems.push({ kind: 'key_dates', detail: `duplicate:${ref}` })
    seenRefs.add(ref)
  }
  const minDates = Math.min(6, c.keyDates.length)
  if (o.keyDates.length < minDates || o.keyDates.length > 9)
    problems.push({ kind: 'key_dates', detail: `count:${o.keyDates.length}` })

  // ── 본문: 날짜·시각·한자·한글 + 원어·will·분량 경고(validate.ts 와 같은 규칙) ──
  const body = fields.map(([, t]) => t).join('\n\n')
  const g = validateYearReport(body, ctx)
  for (const p of g.problems)
    if (p.kind === 'date' || p.kind === 'clock' || p.kind === 'cjk' || p.kind === 'hangul')
      problems.push({ kind: p.kind, detail: p.detail })
  for (const w of g.warnings)
    if (
      w.kind === 'iso_date' ||
      w.kind === 'jargon' ||
      w.kind === 'will' ||
      w.kind === 'length' ||
      w.kind === 'internal'
    )
      warnings.push({ kind: w.kind, detail: w.detail })
  for (const [path, t] of fields) {
    if (t.length > limitOf(path)) warnings.push({ kind: 'field_length', detail: path })
    if (path !== 'threshold' && t.includes(ctx.yearPillar))
      warnings.push({ kind: 'pillar_place', detail: path })
  }

  // ── 겁주기·보장 ──
  for (const [path, t] of fields) {
    const m = t.match(ko ? FEAR_KO : FEAR_EN)
    if (m) problems.push({ kind: 'fear', detail: `${path}:${m[0].toLowerCase()}` })
  }

  // ── 상투 문장·제목 ──
  const flat = normText(body)
  for (const s of STOCK_PHRASES)
    if (flat.includes(normText(s))) problems.push({ kind: 'stock', detail: s })
  const titles = [
    ['title', o.title],
    ...o.chapters.map((x, i) => [`chapters.${i}.title`, x.title]),
  ] as const
  const stockTitles = new Set(STOCK_TITLES.map(normText))
  const seenTitles = new Set<string>()
  for (const [path, t] of titles) {
    const n = normText(t)
    if (stockTitles.has(n)) problems.push({ kind: 'title', detail: `${path}:stock` })
    else if (seenTitles.has(n)) problems.push({ kind: 'title', detail: `${path}:duplicate` })
    seenTitles.add(n)
  }
  if (o.title.includes(String(ctx.targetYear)) || /fire goat|불의 양/i.test(o.title))
    problems.push({ kind: 'title', detail: 'title:year-name' })

  // ── 표지 ──
  for (const [path, t] of fields)
    if (MARKER_RE.test(t)) problems.push({ kind: 'marker', detail: path })

  // ── 공유 한 줄: 날짜·시각·연도 숫자 없음 ──
  const share = o.shareLine
  const shareGrounding = validateYearReport(share, { ...ctx, factsText: '' })
  const birthYear = ctx.birthDate?.slice(0, 4)
  if (
    shareGrounding.problems.some((p) => p.kind === 'date' || p.kind === 'clock') ||
    /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\b/.test(share) ||
    (birthYear && share.includes(birthYear)) ||
    /\b(19|20)\d{2}\b/.test(share.replaceAll(String(ctx.targetYear), '')) ||
    /@|https?:/i.test(share)
  )
    problems.push({ kind: 'share_line', detail: 'date-or-number' })

  return { ok: problems.length === 0, problems, warnings }
}

/** 로그용 — 종류별 개수만. */
export function summarizeYearReportOutputCheck(
  c: Pick<YearReportOutputCheck, 'problems' | 'warnings'>
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of c.problems) out[p.kind] = (out[p.kind] ?? 0) + 1
  for (const w of c.warnings) out[`warn_${w.kind}`] = (out[`warn_${w.kind}`] ?? 0) + 1
  return out
}

/** 다시 쓰기 요청 — 무엇이 어긋났는지 짚고 JSON 전체를 다시 청한다(사용자 입력 없음). */
export function yearReportOutputRetryInstruction(
  c: Pick<YearReportOutputCheck, 'problems'>,
  lang: YearReportLang,
  schemaIssues: string[] = []
): string {
  const by = (k: YearReportOutputProblemKind) =>
    c.problems.filter((p) => p.kind === k).map((p) => p.detail)
  const ko = lang === 'ko'
  const lines: string[] = []
  const add = (kind: YearReportOutputProblemKind, koLabel: string, enLabel: string) => {
    const xs = by(kind)
    if (xs.length) lines.push(`- ${ko ? koLabel : enLabel}: ${xs.join(', ')}`)
  }
  if (schemaIssues.length)
    lines.push(
      `- ${ko ? 'JSON 모양이 틀린 곳' : 'JSON shape problems'}: ${schemaIssues.join('; ')}`
    )
  add(
    'chapters',
    '장은 봄·여름·가을·겨울 순서로 정확히 넷',
    'chapters must be exactly spring, summer, autumn, winter in that order; got'
  )
  add(
    'meet_ref',
    '그 계절에 없는 meetRef(수렴이 있는 계절엔 none 불가)',
    "meetRef not in that season's ids (none is not allowed when the season has a convergence)"
  )
  add(
    'key_dates',
    '주요 날짜 ref 문제(후보 id 만, 겹치지 않게, 6~9개)',
    'keyDates ref problems (candidate ids only, no repeats, 6–9 items)'
  )
  add('date', '사실에 없는 날짜', 'dates not in the facts')
  add('clock', '사실에 없는 시각', 'clock times not in the facts')
  add('cjk', '허용되지 않은 한자', 'characters that are not allowed')
  add('hangul', '영어 글 안의 한글', 'Korean text in the English report')
  add('fear', '겁주거나 보장하는 말', 'fear or guarantee words')
  add('stock', '쓰면 안 되는 상투 문장', 'stock sentences you must not use')
  add(
    'title',
    '쓸 수 없는 제목(연도·Fire Goat·이전 제목·겹침)',
    'titles that are not allowed (year number, "Fire Goat", a stock title or a repeat)'
  )
  add(
    'same_direction',
    '결이 같지 않은 수렴을 같은 방향이라 함',
    'called a meeting "the same direction" when its textures are not the same'
  )
  add(
    'marker',
    '글에 나온 내부 표지(cv1·kd04·[top] 등)',
    'internal markers in the prose (cv1, kd04, [top] …)'
  )
  add('share_line', '공유 한 줄의 날짜·숫자', 'dates or numbers in shareLine')
  return ko
    ? `방금 JSON 에 다음 문제가 있었어요:\n${lines.join('\n')}\n같은 규칙으로 JSON 객체 전체를 처음부터 다시 써 주세요. 날짜·시각은 <year_facts> 에 있는 것만. 고친 점을 설명하지 말고 JSON 객체 하나만 출력하세요.`
    : `Your JSON had these problems:\n${lines.join('\n')}\nRewrite the whole JSON object from the start under the same rules. Use only dates and clock times that appear in <year_facts>. Do not explain the changes — output only the one JSON object.`
}

// ── 초안 판정(라우트가 쓰는 한 곳) ──

export type YearReportDraftVerdict =
  | {
      kind: 'store'
      /** markCompleted 에 넣을 값 — v2 봉투 또는(안전 대체) 모델 원문. */
      content: string
      format: 'v2' | 'raw'
      summary: Record<string, number>
    }
  | { kind: 'retry'; instruction: string; summary: Record<string, number> }

/**
 * 모델 원문 → 저장하거나 한 번 다시 쓰게 하거나.
 *  - JSON 이 맞고 검사도 통과 → v2 봉투로 저장.
 *  - JSON 이 맞는데 검사에 걸림 → 다시 쓰기(무엇이 틀렸는지 짚어서).
 *  - JSON 이 아니거나 모양이 다름 → 안전 대체: 원문을 그대로 저장한다(산 사람이 빈손이 되지
 *    않게; 화면은 yearReportContentToMarkdown 이 읽을 수 있게 편다). 단 사실 밖 날짜·시각·문자는
 *    원문에서도 막는다 — 그건 다시 쓰기.
 */
export function judgeYearReportDraft(
  raw: string,
  ctx: YearReportOutputContext
): YearReportDraftVerdict {
  const parsed = parseYearReportOutput(raw)
  if (parsed.ok) {
    const check = validateYearReportOutput(parsed.data, ctx)
    const summary = summarizeYearReportOutputCheck(check)
    return check.ok
      ? {
          kind: 'store',
          content: serializeYearReportContent(ctx.cross, parsed.data),
          format: 'v2',
          summary,
        }
      : { kind: 'retry', instruction: yearReportOutputRetryInstruction(check, ctx.lang), summary }
  }
  const g = validateYearReport(raw, ctx)
  const summary = { [`raw_${parsed.reason}`]: 1, ...summarizeYearReportCheck(g) }
  if (g.ok) return { kind: 'store', content: raw, format: 'raw', summary }
  const problems = g.problems.flatMap((p) =>
    p.kind === 'date' || p.kind === 'clock' || p.kind === 'cjk' || p.kind === 'hangul'
      ? [{ kind: p.kind, detail: p.detail }]
      : []
  )
  return {
    kind: 'retry',
    instruction: yearReportOutputRetryInstruction({ problems }, ctx.lang, parsed.issues),
    summary,
  }
}

// ── 저장 봉투 ──

export const YEAR_REPORT_CONTENT_VERSION = 2 as const

export interface YearReportContentV2 {
  v: typeof YEAR_REPORT_CONTENT_VERSION
  cross: CrossTimeline
  text: YearReportOutput
}

/** YearReport.content 에 넣는 v2 봉투(마이그레이션 없음 — TEXT 칸에 JSON). */
export function serializeYearReportContent(cross: CrossTimeline, text: YearReportOutput): string {
  const env: YearReportContentV2 = { v: YEAR_REPORT_CONTENT_VERSION, cross, text }
  return JSON.stringify(env)
}

export type ParsedYearReportContent =
  | { kind: 'v2'; cross: CrossTimeline; text: YearReportOutput }
  | { kind: 'raw'; text: string }

/** 저장본 → v2 봉투 또는 원문(v1 마크다운 · JSON 이 깨져 그대로 저장한 글). */
export function parseYearReportContent(content: string): ParsedYearReportContent {
  const s = content.trim()
  if (s.startsWith('{"v":')) {
    try {
      const env = JSON.parse(s) as Partial<YearReportContentV2>
      const t = yearReportOutputSchema.safeParse(env.text)
      if (env.v === YEAR_REPORT_CONTENT_VERSION && env.cross && t.success)
        return { kind: 'v2', cross: env.cross, text: t.data }
    } catch {
      /* 아래에서 원문으로 */
    }
  }
  return { kind: 'raw', text: content }
}

// ── 마크다운 다리(새 화면 전까지 기존 ReportMarkdown 으로 보여 준다) ──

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
const NON_PROSE_KEYS = new Set(['v', 'season', 'meetRef', 'ref'])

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

/** 저장본 → 화면의 마크다운. v2 봉투 · 깨진/다른 모양의 JSON · v1 마크다운 모두. */
export function yearReportContentToMarkdown(content: string, lang: YearReportLang): string {
  const parsed = parseYearReportContent(content)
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
