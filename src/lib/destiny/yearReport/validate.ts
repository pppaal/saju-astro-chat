/**
 * 신년 리포트 — 생성 뒤 결정론 검사(모델 출력 × 사실표). 순수 함수, 시계 없음.
 *
 * 막는 것(problems — 하나라도 있으면 라우트가 한 번 다시 쓰게 하고, 그래도 걸리면 환불):
 *  - 사실표에 없는 날짜("Mar 13", "2028년 1월 5일") — 본문 날짜는 사실표 날짜(같은 tz)만.
 *  - 사실표에 없는 시각("3:15 PM") — 입춘·솔라 리턴·기둥 경계 등 사실표 시각만.
 *  - 한자: 세운 간지 한 번 외에는 없음. EN 본문엔 한글 없음.
 *  - 정해진 ## 섹션 제목이 빠짐.
 * 알리기만 하는 것(warnings — 로그 집계용, 재생성 사유 아님): YYYY-MM-DD 그대로, 관계·십성
 * 원어(punishment · Seven Killings …), "will", 분량 밖, 내부 용어("fact sheet" 등).
 *
 * 로그에 남길 땐 종류별 개수만 — 문제 문자열(날짜)은 생일 근처일 수 있어 남기지 않는다.
 */
import { yearReportSections, type YearReportLang } from '@/lib/prompts/yearReportPrompt'
import { YEAR_REPORT_LENGTH } from './config'

export type YearReportProblemKind =
  | 'date'
  | 'clock'
  | 'cjk'
  | 'hangul'
  | 'heading'
  | 'iso_date'
  | 'jargon'
  | 'will'
  | 'length'
  | 'internal'

export interface YearReportProblem {
  kind: YearReportProblemKind
  detail: string
}

export interface YearReportCheck {
  ok: boolean
  problems: YearReportProblem[]
  warnings: YearReportProblem[]
}

export interface YearReportCheckInput {
  /** formatYearReportFacts 결과 — 허용 날짜·시각의 출처. */
  factsText: string
  lang: YearReportLang
  /** 세운 간지(丁未) — 본문에 한 번 허용되는 유일한 한자. */
  yearPillar: string
  targetYear: number
}

const MONTH_NAMES: Array<[string, number]> = [
  ['january', 1],
  ['february', 2],
  ['march', 3],
  ['april', 4],
  ['may', 5],
  ['june', 6],
  ['july', 7],
  ['august', 8],
  ['september', 9],
  ['october', 10],
  ['november', 11],
  ['december', 12],
  ['sept', 9],
  ['jan', 1],
  ['feb', 2],
  ['mar', 3],
  ['apr', 4],
  ['jun', 6],
  ['jul', 7],
  ['aug', 8],
  ['sep', 9],
  ['oct', 10],
  ['nov', 11],
  ['dec', 12],
]
const MONTH_OF = new Map(MONTH_NAMES)
const EN_DATE_RE = new RegExp(
  `\\b(${MONTH_NAMES.map(([n]) => n).join('|')})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4})\\b)?`,
  'gi'
)
const KO_DATE_RE = /(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/g
const EN_CLOCK_RE = /\b(1[0-2]|0?[1-9]):([0-5]\d)\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi
const KO_CLOCK_RE = /(오전|오후)\s*(\d{1,2})시(?:\s*(\d{1,2})분)?/g
const HANJA_RUN_RE = /[㐀-䶿一-鿿豈-﫿]+/g
const HANGUL_RE = /[가-힣ᄀ-ᇿ㄰-㆏]/
const ISO_RE = /\b\d{4}-\d{2}-\d{2}\b/g

/** 원어 그대로 쓰면 안 되는 말(뜻으로만) — EN. */
const EN_JARGON = [
  'punishment',
  'resentment',
  'half-trine',
  'void branch',
  'seven killings',
  'rob wealth',
  'eating god',
  'hurting officer',
  'indirect wealth',
  'direct wealth',
  'direct officer',
  'indirect resource',
  'direct resource',
  'officer-killings',
]
const KO_JARGON = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인']
const INTERNAL = ['fact sheet', 'engine', 'year_facts', '사실표', '엔진']

const pad2 = (n: number) => String(n).padStart(2, '0')

function allowedDates(factsText: string): { full: Set<string>; monthDay: Set<string> } {
  const full = new Set<string>()
  const monthDay = new Set<string>()
  for (const m of factsText.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    full.add(`${m[1]}-${m[2]}-${m[3]}`)
    monthDay.add(`${m[2]}-${m[3]}`)
  }
  return { full, monthDay }
}

function allowedClocks(factsText: string): Set<string> {
  const out = new Set<string>()
  for (const m of factsText.matchAll(/\b([01]\d|2[0-3]):([0-5]\d)\b/g)) out.add(`${m[1]}:${m[2]}`)
  return out
}

function to24(h12: number, min: number, pm: boolean): string {
  const h = (h12 % 12) + (pm ? 12 : 0)
  return `${pad2(h)}:${pad2(min)}`
}

const norm = (s: string) =>
  s
    .replace(/[*_`#]/g, '')
    .trim()
    .toLowerCase()

export function validateYearReport(text: string, input: YearReportCheckInput): YearReportCheck {
  const problems: YearReportProblem[] = []
  const warnings: YearReportProblem[] = []
  const { full, monthDay } = allowedDates(input.factsText)
  const clocks = allowedClocks(input.factsText)
  const ko = input.lang === 'ko'

  // ── 날짜 ──
  const seen = new Set<string>()
  const checkDate = (raw: string, y: number | null, mo: number, d: number) => {
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return
    const md = `${pad2(mo)}-${pad2(d)}`
    const ok = y !== null ? full.has(`${y}-${md}`) : monthDay.has(md)
    if (!ok && !seen.has(raw)) {
      seen.add(raw)
      problems.push({ kind: 'date', detail: raw })
    }
  }
  if (ko) {
    for (const m of text.matchAll(KO_DATE_RE))
      checkDate(m[0], m[1] ? Number(m[1]) : null, Number(m[2]), Number(m[3]))
  } else {
    for (const m of text.matchAll(EN_DATE_RE)) {
      const mo = MONTH_OF.get(m[1].toLowerCase())
      if (!mo) continue
      checkDate(m[0], m[3] ? Number(m[3]) : null, mo, Number(m[2]))
    }
  }

  // ── 시각 ──
  const clockSeen = new Set<string>()
  const checkClock = (raw: string, hhmm: string) => {
    if (!clocks.has(hhmm) && !clockSeen.has(raw)) {
      clockSeen.add(raw)
      problems.push({ kind: 'clock', detail: raw })
    }
  }
  if (ko) {
    for (const m of text.matchAll(KO_CLOCK_RE))
      checkClock(m[0], to24(Number(m[2]), m[3] ? Number(m[3]) : 0, m[1] === '오후'))
  } else {
    for (const m of text.matchAll(EN_CLOCK_RE))
      checkClock(m[0], to24(Number(m[1]), Number(m[2]), /^p/i.test(m[3])))
  }

  // ── 문자 ──
  const runs = text.match(HANJA_RUN_RE) ?? []
  const extra = runs.filter((r) => r !== input.yearPillar)
  if (extra.length) problems.push({ kind: 'cjk', detail: extra.slice(0, 5).join(' ') })
  if (runs.length - extra.length > 1)
    problems.push({ kind: 'cjk', detail: `${input.yearPillar} ×${runs.length - extra.length}` })
  if (!ko && HANGUL_RE.test(text)) problems.push({ kind: 'hangul', detail: 'hangul in EN text' })

  // ── 섹션 ──
  const headings = text
    .split(/\r?\n/)
    .filter((l) => /^##\s+/.test(l))
    .map((l) => norm(l.replace(/^##\s+/, '')))
  let at = 0
  for (const s of yearReportSections()) {
    const want = norm(ko ? s.ko : s.en)
    const idx = headings.indexOf(want, at)
    if (idx < 0) problems.push({ kind: 'heading', detail: ko ? s.ko : s.en })
    else at = idx + 1
  }

  // ── 알림만 ──
  const iso = text.match(ISO_RE) ?? []
  if (iso.length) warnings.push({ kind: 'iso_date', detail: `${iso.length}` })
  const lower = text.toLowerCase()
  const jargon = (ko ? KO_JARGON : EN_JARGON).filter((w) => lower.includes(w))
  if (jargon.length) warnings.push({ kind: 'jargon', detail: jargon.join(', ') })
  if (!ko) {
    const wills = text.match(/\bwill\b/gi)?.length ?? 0
    if (wills) warnings.push({ kind: 'will', detail: `${wills}` })
  }
  const internal = INTERNAL.filter((w) => lower.includes(w))
  if (internal.length) warnings.push({ kind: 'internal', detail: internal.join(', ') })
  const L = YEAR_REPORT_LENGTH[input.lang]
  const size = ko ? text.replace(/\s/g, '').length : text.split(/\s+/).filter(Boolean).length
  // 분량은 넉넉한 띠로만 본다(제목·목록 기호 포함 셈).
  if (size < L.min * 0.8 || size > L.max * 1.25)
    warnings.push({ kind: 'length', detail: `${size}` })

  return { ok: problems.length === 0, problems, warnings }
}

/** 로그용 — 종류별 개수만(날짜 문자열은 싣지 않는다). */
export function summarizeYearReportCheck(c: YearReportCheck): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of c.problems) out[p.kind] = (out[p.kind] ?? 0) + 1
  for (const w of c.warnings) out[`warn_${w.kind}`] = (out[`warn_${w.kind}`] ?? 0) + 1
  return out
}

/** 다시 쓰기 요청 — 무엇이 사실표와 안 맞았는지 모델에게 알린다(사용자 입력 없음). */
export function yearReportRetryInstruction(c: YearReportCheck, lang: YearReportLang): string {
  const by = (k: YearReportProblemKind) =>
    c.problems.filter((p) => p.kind === k).map((p) => p.detail)
  const lines: string[] = []
  const dates = by('date')
  const clocks = by('clock')
  const cjk = [...by('cjk'), ...by('hangul')]
  const heads = by('heading')
  if (lang === 'ko') {
    if (dates.length) lines.push(`- 사실표에 없는 날짜: ${dates.join(', ')}`)
    if (clocks.length) lines.push(`- 사실표에 없는 시각: ${clocks.join(', ')}`)
    if (cjk.length) lines.push(`- 허용되지 않은 한자: ${cjk.join(', ')}`)
    if (heads.length) lines.push(`- 빠진 섹션 제목: ${heads.join(', ')}`)
    return `방금 글에 다음 문제가 있었어요:\n${lines.join('\n')}\n같은 규칙으로 리포트 전체를 처음부터 다시 써 주세요. 날짜·시각은 <year_facts> 에 있는 것만 쓰고, 고친 점을 설명하지 말고 리포트만 쓰세요.`
  }
  if (dates.length) lines.push(`- dates not in the facts: ${dates.join(', ')}`)
  if (clocks.length) lines.push(`- clock times not in the facts: ${clocks.join(', ')}`)
  if (cjk.length) lines.push(`- characters that are not allowed: ${cjk.join(', ')}`)
  if (heads.length) lines.push(`- missing section headings: ${heads.join(', ')}`)
  return `Your draft had these problems:\n${lines.join('\n')}\nRewrite the whole report from the start under the same rules. Use only dates and clock times that appear in <year_facts>. Do not explain the changes — output only the report.`
}
