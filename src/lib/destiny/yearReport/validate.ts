/**
 * 신년 리포트 v3 — 글쓴이(모델) 필드 검사 + 필드별 결정론 대체. 순수, 시계·네트워크 없음.
 *
 * 엔진 달력(calendarModel)이 날짜 · 결 · 영역 · 정점을 갖고, 모델은 ref 마다 말만 쓴다. 필드마다:
 *  - 길이: 필드 상한(영어 낱말 / 한국어 공백 뺀 글자)의 1.25배를 넘으면 문제, 상한만 넘으면 경고.
 *  - 쉬운 말: why 가 아닌 필드에 전문 용어(일간 · 기둥 이름 · 트라인 · 하우스 · 역행 …)와 원소 개수 금지.
 *  - 날짜: 글에 적힌 날짜는 모두 그 ref 의 엔진 날짜(calendarModel 의 dates)여야 한다. 달 필드는
 *    그 달에 걸친 ref 의 날짜, 전체 필드(머리 · 세 문장 · 맺음)는 엔진 날짜 전체. 시각은 입춘 ·
 *    다음 입춘(한국 시각 포함)만, 솔라 리턴 시각은 생일 카드에서만. 공유 한 줄에는 날짜 · 숫자 없음.
 *  - 결: 'agree · same way · clear' 같은 말은 clear 인 ref 에서만(부정문은 괜찮다). your call 은
 *    쉼 · 좋음 · 나쁨이 아니다. 머리 한 줄은 영역 낱말 하나만 *강조* 하고, 'agree' 는 그 영역의
 *    구간이 모두 clear 일 때만.
 *  - 'do' · 'try' 는 행동으로 시작한다.
 *  - 모든 필드: 한자 금지(한자는 엔진 태그만), 영어 글에 한글 금지, 겁주기 · 보장 · 돈/건강/법 조언 ·
 *    내부 표지(cv1 · kd04 · ISO 날짜 …) 금지.
 *  - ref 정체성(글이 다른 ref 에 붙지 않았나): 입춘 · 음력설 · 생일 · 식 · 해 끝 카드는 제목/한 줄에
 *    제 이름이 있어야 하고 다른 날의 이름이 없어야 한다. whySky 는 그 ref 의 하늘 접촉(천체와 닿는
 *    점)을, whySaju 는 그 ref 의 사주 달 동물을 말해야 한다. 걸리면 그 ref 의 필드 전부가 'mismatch'
 *    다 — 한 필드만 템플릿으로 바꾸면 남의 글 제목 · 한 줄이 엔진 날짜 · 태그 밑에 남는다.
 *  - 가져갈 칩: 이름이 겹치면 안 된다.
 * 걸린 필드는 calendarTemplates 의 같은 경로 템플릿으로 바꾼다(applyYearCalendarFallbacks).
 * 로그에는 경로 · 종류만 남긴다(글 자체는 생일 근처 날짜일 수 있다).
 */
import type { Area } from './areas'
import {
  AREA_EMPHASIS,
  type CalDay,
  type CalLang,
  type CalPillar,
  type CalSkyPoint,
  type YearCalendar,
} from './calendarModel'
import { templateYearCalendarText, textSize } from './calendarTemplates'
import { YEAR_REPORT_LENGTH } from './config'
import type { YearCalendarDraft, YearCalendarText } from './reportSchema'

export type FieldProblemKind =
  | 'missing'
  | 'length'
  | 'jargon'
  | 'date'
  | 'clock'
  | 'hanja'
  | 'hangul'
  | 'fear'
  | 'advice'
  | 'marker'
  | 'markup'
  | 'agree'
  | 'rest'
  | 'emphasis'
  | 'action'
  | 'birth'
  | 'chips'
  | 'unknownRef'
  | 'mismatch'

export interface FieldProblem {
  path: string
  kind: FieldProblemKind
}

export interface YearCalendarTextCheck {
  problems: FieldProblem[]
  /** 상한만 조금 넘김 · 모르는 ref 등 — 로그만. */
  warnings: FieldProblem[]
  /** 대체할 필드 경로(중복 없음). */
  failedPaths: string[]
}

// ── 상한 ──

/** [경로 패턴, 프롬프트 이름, 영어 낱말, 한국어 글자(공백 제외)] — 프롬프트가 같은 표를 읽는다. */
export const YEAR_CALENDAR_CAPS: ReadonlyArray<readonly [RegExp, string, number, number]> = [
  [/^headline$/, 'headline', 12, 30],
  [/^sentences\.\d$/, 'sentences[i]', 30, 75],
  [/^signature\.label$/, 'signature.label', 4, 12],
  [/^signature\.line$/, 'signature.line', 25, 65],
  [/^signature\.why$/, 'signature.why', 70, 180],
  [/^signature\.extra$/, 'signature.extra', 25, 65],
  [/^stretches\.[^.]+\.title$/, 'stretches[].title', 6, 16],
  [/^stretches\.[^.]+\.line$/, 'stretches[].line', 22, 55],
  [/^stretches\.[^.]+\.do$/, 'stretches[].do', 16, 40],
  [/^stretches\.[^.]+\.why(Saju|Sky)$/, 'stretches[].whySaju / whySky', 35, 90],
  [/^yourCall\.title$/, 'yourCall.title', 6, 16],
  [/^yourCall\.line$/, 'yourCall.line', 45, 110],
  [/^yourCall\.do$/, 'yourCall.do', 14, 35],
  [/^yourCall\.why(Saju|Sky)$/, 'yourCall.whySaju / whySky', 45, 120],
  [/^carry\.line$/, 'carry.line', 8, 20],
  [/^carry\.chips$/, 'carry.chips[].label', 2, 6],
  [/^days\.[^.]+\.title$/, 'days[].title', 6, 16],
  [/^days\.[^.]+\.line$/, 'days[].line', 20, 50],
  [/^days\.[^.]+\.why(Saju|Sky)$/, 'days[].whySaju / whySky', 35, 90],
  [/^months\.[^.]+\.line$/, 'months{}.line', 22, 55],
  [/^months\.[^.]+\.try$/, 'months{}.try', 20, 50],
  [/^closing$/, 'closing', 30, 75],
  [/^shareLine$/, 'shareLine', 10, 25],
]

/** 본문 길(머리 · 세 문장 · 서명 · 구간 · your call · 가져갈 말 · 동그라미 칠 날 · 맺음)의 상한. */
export const YEAR_CALENDAR_MAIN_CAP: Readonly<Record<CalLang, number>> = {
  en: YEAR_REPORT_LENGTH.en.max,
  ko: YEAR_REPORT_LENGTH.ko.max,
}
const OVER = 1.25

function capOf(path: string, lang: CalLang): number | null {
  const row = YEAR_CALENDAR_CAPS.find(([re]) => re.test(path))
  return row ? (lang === 'ko' ? row[3] : row[2]) : null
}

// ── 낱말 규칙 ──

const HANJA_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/
const HANGUL_RE = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/
const MARKER_RE =
  /\b(cv\d+|dv\d+|kd\d+|tr:|ecl:|sametexture|convergenceid|skyquiet|sajucalm)\b|\[top\]|\b\d{4}-\d{2}-\d{2}\b/i
const INTERNAL_EN = /\b(engine|fact sheet|year_facts|json|calendar section)\b/i
const INTERNAL_KO = /(엔진|사실표)/
const FEAR_EN =
  /\b(danger(ous)?|disaster\w*|catastroph\w*|curse[sd]?|doom\w*|beware|misfortune|bad luck|unlucky|guarantee[sd]?|definitely|for sure|best year ever|worst)\b|100%/i
const FEAR_KO = /(불행|위험|재앙|저주|액운|경고|반드시|확실히|100%|최고의 해)/
const ADVICE_EN =
  /\b(invest\w*|stocks?|crypto\w*|loans?|mortgages?|debts?|diagnos\w*|symptoms?|medications?|medicines?|supplements?|lawsuits?|lawyers?|attorneys?)\b/i
const ADVICE_KO = /(투자|주식|코인|대출|빚|진단|증상|복용|영양제|소송|변호사)/
const JARGON_EN = new RegExp(
  [
    'day masters?',
    'pillars?',
    'trines?',
    'sextiles?',
    'squares?',
    'oppositions?',
    'conjunctions?',
    'MC',
    'ascendant',
    'rising sign',
    '(\\d+(st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) houses?',
    'profections?',
    'orbs?',
    'convergences?',
    'divergences?',
    'retrograde',
    'solar return',
    'transits?',
    'natal',
    'yongsin',
    'day (stem|branch)',
    'heavenly stems?',
    'earthly branch(es)?',
    'ten gods?',
    'rob wealth',
    'eating god',
    'hurting officer',
    '(direct|indirect) (wealth|officer|resource)',
    'seven killings',
    'punishment',
    'half[- ]trine',
    'void branch',
    'penumbral',
    'annular',
    '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten) (of your \\d+ )?(wood|fire|earth|metal|water|air)',
  ]
    .map((w) => `\\b${w}\\b`)
    .join('|'),
  'i'
)
const JARGON_KO = new RegExp(
  [
    '일간',
    '일주',
    '월주',
    '연주',
    '년주',
    '시주',
    '삼분',
    '육분',
    '사각',
    '대립각',
    '어센던트',
    '상승궁',
    '상승점',
    '하우스',
    '프로펙션',
    '오브',
    '수렴',
    '분기',
    '역행',
    '솔라 ?리턴',
    '트랜짓',
    '용신',
    '천간',
    '지지',
    '비견',
    '겁재',
    '식신',
    '편재',
    '정재',
    '편관',
    '정관',
    '편인',
    '정인',
    '원진',
    '공망',
    '반영',
    '금환',
    '(나무|불|흙|쇠|물|공기)\\s*\\d+',
    '\\d+\\s*개의?\\s*(나무|불|흙|쇠|물|공기)',
  ].join('|')
)
const AGREE_EN =
  /\b(agree(s|d|ing|ment)?|same (way|direction)|points? the same|both point|in sync|clear(ly)?)\b/i
const NEGATION_EN =
  /(n't\b|\b(not|never|no|none|neither|nor|rather than|instead of|unlike|different)\b)/i
const AGREE_KO = /(같은 쪽|같은 방향|같은 말|한목소리|한 방향|또렷)/
const NEGATION_KO = /(않|아니|다른|엇갈|없)/
const REST_EN = /\b(rest(ful|ing)?|breaks?|good|bad|recharge|downtime)\b(?!\s+of\b)/i
const REST_KO = /(휴식|쉬어|쉬는|쉼|좋은|좋아|나쁜|나빠)/
const NOT_ACTION_EN = new Set([
  'the',
  'this',
  'that',
  'these',
  'those',
  'it',
  'its',
  "it's",
  'there',
  'your',
  'you',
  'expect',
  'both',
  'saju',
  'astrology',
  'my',
  'we',
  'they',
  'nothing',
  'everything',
])
const ACTION_KO = /(요|기|자)[.!]?\s*$/

// ── 날짜 · 시각 ──

const EN_MONTHS =
  'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?'
const EN_DATE_RE = new RegExp(
  `\\b(${EN_MONTHS})\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`,
  'gi'
)
const KO_DATE_RE = /(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/g
const EN_CLOCK_RE = /\b(1[0-2]|0?[1-9]):([0-5]\d)\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi
const KO_CLOCK_RE = /(오전|오후)\s*(\d{1,2})시(?:\s*(\d{1,2})분)?/g
const MON3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const pad2 = (n: number) => String(n).padStart(2, '0')

/** 글 속 날짜 → 가능한 'YYYY-MM-DD' 후보들(해가 없으면 대상 해와 그다음 해). */
function datesIn(text: string, year: number): string[][] {
  const out: string[][] = []
  const push = (y: string | undefined, m: number, d: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return
    const md = `${pad2(m)}-${pad2(d)}`
    out.push(y ? [`${y}-${md}`] : [`${year}-${md}`, `${year + 1}-${md}`])
  }
  for (const m of text.matchAll(KO_DATE_RE)) push(m[1], Number(m[2]), Number(m[3]))
  for (const m of text.matchAll(EN_DATE_RE))
    push(m[3], MON3.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, Number(m[2]))
  return out
}

function clocksIn(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(EN_CLOCK_RE)) {
    const h = Number(m[1]) % 12
    out.push(`${pad2(h + (/^p/i.test(m[3]) ? 12 : 0))}:${m[2]}`)
  }
  for (const m of text.matchAll(KO_CLOCK_RE)) {
    const h = Number(m[2]) % 12
    out.push(`${pad2(h + (m[1] === '오후' ? 12 : 0))}:${pad2(Number(m[3] ?? 0))}`)
  }
  return out
}

// ── 경로 → 맥락 ──

interface FieldCtx {
  why: boolean
  action: boolean
  dates: Set<string>
  clocks: Set<string>
  /** 'agree · clear' 말을 써도 되는가. */
  clearOk: boolean
  call: boolean
}

function contexts(cal: YearCalendar): (path: string) => FieldCtx {
  const k = cal.clocks
  const yearClocks = [
    k.ipchun.time,
    k.ipchun.korea.time,
    k.nextIpchun.time,
    k.nextIpchun.korea.time,
  ]
  const yearDates = [
    k.ipchun.date,
    k.ipchun.korea.date,
    k.nextIpchun.date,
    k.nextIpchun.korea.date,
    cal.yearRange.from,
    cal.yearRange.to,
  ]
  const all = new Set<string>(yearDates)
  for (const s of cal.stretches) s.dates.forEach((d) => all.add(d))
  for (const s of cal.calls) s.dates.forEach((d) => all.add(d))
  for (const d of cal.days) d.dates.forEach((x) => all.add(x))
  for (const m of cal.months)
    for (const p of m.saju) {
      if (p.from) all.add(p.from)
      if (p.to) all.add(p.to)
    }
  const stretch = new Map(cal.stretches.map((s) => [s.ref, s]))
  const call = new Map(cal.calls.map((s) => [s.ref, s]))
  const day = new Map(cal.days.map((d) => [d.ref, d]))
  const month = new Map(cal.months.map((m) => [m.key, m]))
  const callDates = new Set<string>(cal.calls.flatMap((c) => c.dates))

  return (path: string): FieldCtx => {
    const [head, key] = path.split('.')
    const leaf = path.split('.').pop() ?? ''
    const why = leaf === 'whySaju' || leaf === 'whySky' || path === 'signature.why'
    const action = leaf === 'do' || leaf === 'try'
    const base = { why, action, clocks: new Set(yearClocks), call: false }
    if (head === 'stretches') {
      const s = stretch.get(key)
      return { ...base, dates: new Set(s?.dates ?? []), clearOk: s?.tone === 'clear' }
    }
    if (head === 'yourCall')
      return { ...base, dates: callDates, clocks: new Set(), clearOk: false, call: true }
    if (head === 'days') {
      const d = day.get(key)
      if (d?.kind === 'birthday' && k.solarReturn) base.clocks.add(k.solarReturn.time)
      return { ...base, dates: new Set(d?.dates ?? []), clearOk: d?.tone === 'clear' }
    }
    if (head === 'months') {
      const m = month.get(key)
      const dates = new Set<string>(yearDates)
      let clearOk = false
      if (m) {
        for (const r of m.stretchRefs) {
          const s = stretch.get(r)
          if (s?.tone === 'clear') clearOk = true
          for (const x of s?.dates ?? call.get(r)?.dates ?? []) dates.add(x)
        }
        for (const r of m.dayRefs) for (const x of day.get(r)?.dates ?? []) dates.add(x)
        for (const p of m.saju) {
          if (p.from) dates.add(p.from)
          if (p.to) dates.add(p.to)
        }
      }
      return { ...base, dates, clearOk }
    }
    return { ...base, dates: all, clearOk: cal.counts.clear > 0 }
  }
}

/** 그 경로의 글이 쓸 수 있는 날짜(정렬) · 시각 — 글쓴이 브리프(calendarFormat)가 같은 값을 적어 준다. */
export function yearCalendarAllowed(
  cal: YearCalendar,
  path: string
): { dates: string[]; clocks: string[] } {
  const c = contexts(cal)(path)
  return { dates: [...c.dates].sort(), clocks: [...c.clocks].sort() }
}

// ── 평탄화 ──

type Flat = Map<string, string | undefined>

const STRETCH_FIELDS = ['title', 'line', 'do', 'whySaju', 'whySky'] as const
const CALL_FIELDS = ['title', 'line', 'do', 'whySaju', 'whySky'] as const
const DAY_FIELDS = ['title', 'line', 'whySaju', 'whySky'] as const

const clean = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = v.replace(/\s+/g, ' ').trim()
  return t ? t : undefined
}

/** 글 → (경로 → 글). 구간 · 날은 ref 로 키를 잡는다(순서가 바뀌어도 같은 경로). */
export function flattenYearCalendarText(t: YearCalendarDraft | YearCalendarText): Flat {
  const f: Flat = new Map()
  f.set('headline', clean(t.headline))
  for (let i = 0; i < 3; i++) f.set(`sentences.${i}`, clean(t.sentences?.[i]))
  f.set('signature.label', clean(t.signature?.label))
  f.set('signature.line', clean(t.signature?.line))
  f.set('signature.why', clean(t.signature?.why))
  f.set('signature.extra', clean(t.signature?.extra))
  for (const s of t.stretches ?? []) {
    const ref = clean(s?.ref)
    if (!ref || f.has(`stretches.${ref}.title`)) continue
    for (const k of STRETCH_FIELDS) f.set(`stretches.${ref}.${k}`, clean(s?.[k]))
  }
  if (t.yourCall) for (const k of CALL_FIELDS) f.set(`yourCall.${k}`, clean(t.yourCall[k]))
  f.set('carry.line', clean(t.carry?.line))
  for (const d of t.days ?? []) {
    const ref = clean(d?.ref)
    if (!ref || f.has(`days.${ref}.title`)) continue
    for (const k of DAY_FIELDS) f.set(`days.${ref}.${k}`, clean(d?.[k]))
  }
  for (const [key, m] of Object.entries(t.months ?? {})) {
    f.set(`months.${key}.line`, clean(m?.line))
    f.set(`months.${key}.try`, clean(m?.try))
  }
  f.set('closing', clean(t.closing))
  f.set('shareLine', clean(t.shareLine))
  return f
}

// ── 필드 하나 ──

function checkField(
  path: string,
  text: string,
  ctx: FieldCtx,
  cal: YearCalendar,
  lang: CalLang
): { problems: FieldProblemKind[]; warnings: FieldProblemKind[] } {
  const problems: FieldProblemKind[] = []
  const warnings: FieldProblemKind[] = []
  const ko = lang === 'ko'
  const cap = capOf(path, lang)
  if (cap !== null) {
    const n = textSize(text, lang)
    if (n > Math.ceil(cap * OVER)) problems.push('length')
    else if (n > cap) warnings.push('length')
  }
  if (HANJA_RE.test(text)) problems.push('hanja')
  if (!ko && HANGUL_RE.test(text)) problems.push('hangul')
  if (path !== 'headline' && text.includes('*')) problems.push('markup')
  if (MARKER_RE.test(text) || (ko ? INTERNAL_KO : INTERNAL_EN).test(text)) problems.push('marker')
  if ((ko ? FEAR_KO : FEAR_EN).test(text)) problems.push('fear')
  if ((ko ? ADVICE_KO : ADVICE_EN).test(text)) problems.push('advice')
  if (!ctx.why && (ko ? JARGON_KO : JARGON_EN).test(text)) problems.push('jargon')

  if (path === 'shareLine') {
    const numbers = (text.match(/\d+/g) ?? []).filter((d) => d !== String(cal.targetYear))
    if (datesIn(text, cal.targetYear).length || clocksIn(text).length || numbers.length)
      problems.push('birth')
  } else {
    if (datesIn(text, cal.targetYear).some((cands) => !cands.some((c) => ctx.dates.has(c))))
      problems.push('date')
    if (clocksIn(text).some((c) => !ctx.clocks.has(c))) problems.push('clock')
  }

  const agree = ko ? AGREE_KO : AGREE_EN
  const neg = ko ? NEGATION_KO : NEGATION_EN
  const sentences = text.split(/(?<=[.!?。])\s+/)
  if (path !== 'headline' && !ctx.clearOk && sentences.some((s) => agree.test(s) && !neg.test(s)))
    problems.push('agree')
  if (ctx.call && (ko ? REST_KO : REST_EN).test(text)) problems.push('rest')

  if (ctx.action) {
    if (ko) {
      if (!ACTION_KO.test(text)) problems.push('action')
    } else {
      const first = (text.match(/[A-Za-z']+/)?.[0] ?? '').toLowerCase()
      if (!first || NOT_ACTION_EN.has(first)) problems.push('action')
    }
  }

  if (path === 'headline') {
    const marks = [...text.matchAll(/\*([^*\n]+)\*/g)].map((m) => m[1].trim().toLowerCase())
    const stray = text.replace(/\*([^*\n]+)\*/g, '').includes('*')
    if (cal.areas.length) {
      const w = marks.length === 1 ? marks[0] : null
      const a: Area | null =
        cal.areas.find((x) => AREA_EMPHASIS[x.area][lang].toLowerCase() === w)?.area ?? null
      if (!a || stray) problems.push('emphasis')
      else if (
        !cal.areas.find((x) => x.area === a)?.allClear &&
        sentences.some((s) => agree.test(s) && !neg.test(s))
      )
        problems.push('agree')
    } else if (marks.length > 1 || stray) problems.push('emphasis')
  }
  return { problems, warnings }
}

type DraftChips = NonNullable<YearCalendarDraft['carry']>['chips']

function chipsOk(chips: DraftChips, cal: YearCalendar, lang: CalLang): boolean {
  if (!Array.isArray(chips)) return false
  if (!cal.stretches.length) return chips.length === 0
  if (chips.length < 1 || chips.length > 3) return false
  const refs = new Set(cal.stretches.map((s) => s.ref))
  const cap = capOf('carry.chips', lang) ?? 2
  // 같은 이름의 칩 둘은 화면에서 구별이 안 된다(React key 도 겹친다).
  const labels = chips.map((c) => (clean(c?.label) ?? '').toLowerCase())
  if (new Set(labels).size !== labels.length) return false
  return chips.every((c) => {
    const label = clean(c?.label)
    if (!label || textSize(label, lang) > Math.ceil(cap * OVER)) return false
    if (HANJA_RE.test(label) || (lang === 'en' && HANGUL_RE.test(label))) return false
    if (MARKER_RE.test(label) || label.includes('*')) return false
    if ((lang === 'ko' ? JARGON_KO : JARGON_EN).test(label)) return false
    const rs = Array.isArray(c?.refs) ? c.refs : []
    return rs.length > 0 && rs.every((r) => typeof r === 'string' && refs.has(r))
  })
}

// ── ref 정체성 ──

type FixedKind = 'new' | 'lunarNewYear' | 'birthday' | 'eclipse' | 'end'
const FIXED_KINDS: ReadonlySet<CalDay['kind']> = new Set<CalDay['kind']>([
  'new',
  'lunarNewYear',
  'birthday',
  'eclipse',
  'end',
])
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 그 날 종류의 이름표(제목 · 한 줄에서 찾는다). 해 이름이 들어가 해마다 다르다. */
function kindMarks(cal: YearCalendar, lang: CalLang): Record<FixedKind, RegExp> {
  const Y = cal.year.pillar.name[lang]
  const N = cal.year.next.name[lang]
  if (lang === 'ko')
    return {
      new: /(입춘|사주의 새해|사주 새해)/,
      lunarNewYear: /(음력설|음력 설|설날)/,
      birthday: /(생일|솔라 ?리턴)/,
      eclipse: /(일식|월식)/,
      end: new RegExp(`(${esc(Y)}의? 해가 끝|다음 사주의? 해|다시, 새해|${esc(N)}의? 해가 시작)`),
    }
  return {
    new: /\b(korean new year|saju new year|ipchun)\b/i,
    lunarNewYear: /\b(lunar new year|seollal)\b/i,
    birthday: /\b(birthday|solar return)\b/i,
    eclipse: /\beclipses?\b/i,
    end: new RegExp(
      `\\b(${esc(Y)}( year)? (ends|closes)|year turns again|turns again|next saju year|end of (the|your) saju year)\\b`,
      'i'
    ),
  }
}

/** 제목 · 한 줄에 제 이름이 있나(고정 종류). 입춘은 그 해 이름, 해 끝은 다음 해 이름도 된다. */
function ownMark(d: CalDay, cal: YearCalendar, lang: CalLang, marks: Record<FixedKind, RegExp>) {
  const k = d.kind as FixedKind
  const name = (p: CalPillar) => new RegExp(esc(p.name[lang]), 'i')
  if (k === 'new') return [marks.new, name(cal.year.pillar), lang === 'ko' ? /새해/ : /new year/i]
  if (k === 'end') return [marks.end, name(cal.year.next)]
  return [marks[k]]
}

const TARGET_WORDS: Record<string, { en: RegExp; ko: RegExp }> = {
  Ascendant: { en: /\b(ascendant|rising)\b/i, ko: /(상승|어센던트|첫인상)/ },
  MC: { en: /(\bMC\b|midheaven|top of your chart|career point)/i, ko: /(꼭대기|천정|MC)/ },
  IC: { en: /(\bIC\b|bottom of your chart)/i, ko: /(바닥|천저|IC)/ },
  Descendant: { en: /\bdescendant\b/i, ko: /(하강|디센던트)/ },
  'True Node': { en: /\bnode\b/i, ko: /노드/ },
}
const BODY_KO: Record<string, string> = {
  Sun: '태양',
  Moon: '달',
  Mercury: '수성',
  Venus: '금성',
  Mars: '화성',
  Jupiter: '목성',
  Saturn: '토성',
  Uranus: '천왕성',
  Neptune: '해왕성',
  Pluto: '명왕성',
}

function pointWord(name: string, lang: CalLang): RegExp | null {
  const t = TARGET_WORDS[name]
  if (t) return t[lang]
  if (lang === 'ko') return BODY_KO[name] ? new RegExp(esc(BODY_KO[name])) : null
  return /^[A-Za-z ]+$/.test(name) ? new RegExp(`\\b${esc(name)}\\b`, 'i') : null
}

/** whySky 가 그 하늘 접촉(천체 · 식, 그리고 닿는 점)을 말하나. 모르는 이름은 묻지 않는다. */
function namesSkyPoint(text: string, p: CalSkyPoint, lang: CalLang): boolean {
  const body =
    p.kind === 'eclipse' || p.body === 'eclipse'
      ? lang === 'ko'
        ? /식/
        : /\beclipses?\b/i
      : pointWord(p.body, lang)
  const target = pointWord(p.target, lang)
  return (!body || body.test(text)) && (!target || target.test(text))
}

/** whySaju 가 그 사주 달의 동물을 말하나('Water Tiger' → Tiger, '물의 호랑이' → 호랑이). */
function namesMonth(text: string, m: CalPillar, lang: CalLang): boolean {
  const animal = lang === 'ko' ? m.name.ko.split(/\s|의/).pop() : m.name.en.split(/\s+/).pop()
  return !animal || new RegExp(esc(animal), 'i').test(text)
}

/**
 * ref 마다 글이 그 ref 의 것인가 — 아니면 그 ref 의 경로 전부. 템플릿은 언제나 통과한다(테스트).
 */
function identityProblems(
  got: Flat,
  cal: YearCalendar,
  lang: CalLang
): Array<{ ref: string; paths: string[] }> {
  const out: Array<{ ref: string; paths: string[] }> = []
  const marks = kindMarks(cal, lang)
  const has = (path: string) => !!got.get(path)
  for (const d of cal.days) {
    const base = `days.${d.ref}`
    if (!has(`${base}.title`)) continue
    const head = `${got.get(`${base}.title`) ?? ''} ${got.get(`${base}.line`) ?? ''}`
    const whySky = got.get(`${base}.whySky`) ?? ''
    const whySaju = got.get(`${base}.whySaju`) ?? ''
    let bad = false
    // 다른 날의 이름이 제목 · 한 줄에.
    for (const k of Object.keys(marks) as FixedKind[]) {
      if (k === d.kind) continue
      if (k === 'new' && d.kind === 'end') continue // 해 끝 = 입춘이 돌아온다
      if (k === 'eclipse' && d.eclipse) continue // 식과 겹친 날(음력설 일식 등)
      if (k === 'lunarNewYear' && cal.clocks.lunarNewYear === d.date) continue
      if (marks[k].test(head)) bad = true
    }
    // 고정 종류는 제 이름이 있어야.
    if (FIXED_KINDS.has(d.kind) && !ownMark(d, cal, lang, marks).some((re) => re.test(head)))
      bad = true
    // 정점 · 정확한 날 · 식: why 가 그 날의 하늘 · 사주 달을 말해야.
    if (d.kind === 'peak' || d.kind === 'exact' || d.kind === 'eclipse') {
      if (d.sky.length && whySky && !d.sky.some((p) => namesSkyPoint(whySky, p, lang))) bad = true
      if (d.sajuMonth && whySaju && !namesMonth(whySaju, d.sajuMonth, lang)) bad = true
    }
    if (bad)
      out.push({
        ref: d.ref,
        paths: (['title', 'line', 'whySaju', 'whySky'] as const).map((f) => `${base}.${f}`),
      })
  }
  for (const s of cal.stretches) {
    const base = `stretches.${s.ref}`
    if (!has(`${base}.title`)) continue
    const whySky = got.get(`${base}.whySky`) ?? ''
    const whySaju = got.get(`${base}.whySaju`) ?? ''
    let bad = false
    if (s.sky && whySky && !namesSkyPoint(whySky, s.sky, lang)) bad = true
    if (whySaju && !namesMonth(whySaju, s.sajuMonth, lang)) bad = true
    if (bad)
      out.push({
        ref: s.ref,
        paths: (['title', 'line', 'do', 'whySaju', 'whySky'] as const).map((f) => `${base}.${f}`),
      })
  }
  if (cal.calls.length && has('yourCall.whySaju')) {
    const w = got.get('yourCall.whySaju') ?? ''
    if (!cal.calls.some((c) => namesMonth(w, c.sajuMonth, lang)))
      out.push({ ref: 'yourCall', paths: ['yourCall.whySaju'] })
  }
  return out
}

// ── 전체 ──

/** 템플릿이 만드는 경로가 곧 기대하는 경로다(엔진 ref 마다 한 벌). */
export function checkYearCalendarText(
  draft: YearCalendarDraft,
  cal: YearCalendar,
  lang: CalLang,
  template: YearCalendarText = templateYearCalendarText(cal, lang)
): YearCalendarTextCheck {
  const want = flattenYearCalendarText(template)
  const got = flattenYearCalendarText(draft)
  const ctxOf = contexts(cal)
  const problems: FieldProblem[] = []
  const warnings: FieldProblem[] = []
  for (const [path, expected] of want) {
    if (!expected) continue // 템플릿에도 없는 선택 필드(서명 extra 등)
    const text = got.get(path)
    if (!text) {
      problems.push({ path, kind: 'missing' })
      continue
    }
    const r = checkField(path, text, ctxOf(path), cal, lang)
    for (const kind of r.problems) problems.push({ path, kind })
    for (const kind of r.warnings) warnings.push({ path, kind })
  }
  for (const [path, text] of got)
    if (text && !want.get(path)) warnings.push({ path, kind: 'unknownRef' })
  for (const m of identityProblems(got, cal, lang))
    for (const path of m.paths) if (want.get(path)) problems.push({ path, kind: 'mismatch' })
  if (!chipsOk(draft.carry?.chips, cal, lang)) problems.push({ path: 'carry.chips', kind: 'chips' })
  return { problems, warnings, failedPaths: [...new Set(problems.map((p) => p.path))] }
}

/** 걸린 필드만 템플릿으로 바꾼 최종 글 + 바꾼 경로. */
export function applyYearCalendarFallbacks(
  draft: YearCalendarDraft,
  cal: YearCalendar,
  lang: CalLang,
  template: YearCalendarText = templateYearCalendarText(cal, lang),
  check: YearCalendarTextCheck = checkYearCalendarText(draft, cal, lang, template)
): { text: YearCalendarText; fallbacks: string[] } {
  const failed = new Set(check.failedPaths)
  const got = flattenYearCalendarText(draft)
  const take = (path: string, fallback: string): string =>
    failed.has(path) ? fallback : (got.get(path) ?? fallback)
  const t = template
  const text: YearCalendarText = {
    headline: take('headline', t.headline),
    sentences: t.sentences.map((s, i) => take(`sentences.${i}`, s)),
    signature: {
      // 서명 이름은 엔진 것 — 미리보기 · 리포트 · 공유 카드가 같은 그림 이름을 쓴다(글쓴이 것은 버린다).
      label: t.signature.label,
      line: take('signature.line', t.signature.line),
      why: take('signature.why', t.signature.why),
      ...(t.signature.extra ? { extra: take('signature.extra', t.signature.extra) } : {}),
    },
    stretches: t.stretches.map((s) => ({
      ref: s.ref,
      title: take(`stretches.${s.ref}.title`, s.title),
      line: take(`stretches.${s.ref}.line`, s.line),
      do: take(`stretches.${s.ref}.do`, s.do),
      whySaju: take(`stretches.${s.ref}.whySaju`, s.whySaju),
      whySky: take(`stretches.${s.ref}.whySky`, s.whySky),
    })),
    yourCall: t.yourCall
      ? {
          title: take('yourCall.title', t.yourCall.title),
          line: take('yourCall.line', t.yourCall.line),
          do: take('yourCall.do', t.yourCall.do),
          whySaju: take('yourCall.whySaju', t.yourCall.whySaju),
          whySky: take('yourCall.whySky', t.yourCall.whySky),
        }
      : null,
    carry: {
      line: take('carry.line', t.carry.line),
      chips: failed.has('carry.chips')
        ? t.carry.chips
        : (draft.carry?.chips ?? []).map((ch) => ({
            label: clean(ch?.label) ?? '',
            refs: (ch?.refs ?? []).filter((r): r is string => typeof r === 'string'),
          })),
    },
    days: t.days.map((d) => ({
      ref: d.ref,
      title: take(`days.${d.ref}.title`, d.title),
      line: take(`days.${d.ref}.line`, d.line),
      whySaju: take(`days.${d.ref}.whySaju`, d.whySaju),
      whySky: take(`days.${d.ref}.whySky`, d.whySky),
    })),
    months: Object.fromEntries(
      Object.entries(t.months).map(([k, m]) => [
        k,
        { line: take(`months.${k}.line`, m.line), try: take(`months.${k}.try`, m.try) },
      ])
    ),
    closing: take('closing', t.closing),
    shareLine: take('shareLine', t.shareLine),
  }
  return { text, fallbacks: check.failedPaths }
}

/**
 * 본문 길의 크기(영어 낱말 / 한국어 글자) — 머리 · 세 문장 · 서명 이름과 한 줄 · 구간 제목/한 줄/할
 * 일 · your call 제목/한 줄/할 일 · 가져갈 말과 칩 · 동그라미 칠 날의 제목과 한 줄 · 맺음.
 */
export function yearCalendarMainSize(
  t: YearCalendarText,
  cal: YearCalendar,
  lang: CalLang
): number {
  const top = new Set(cal.days.filter((d) => d.top3).map((d) => d.ref))
  const parts = [
    t.headline,
    ...t.sentences,
    t.signature.label,
    t.signature.line,
    ...t.stretches.flatMap((s) => [s.title, s.line, s.do]),
    ...(t.yourCall ? [t.yourCall.title, t.yourCall.line, t.yourCall.do] : []),
    t.carry.line,
    ...t.carry.chips.map((c) => c.label),
    ...t.days.filter((d) => top.has(d.ref)).flatMap((d) => [d.title, d.line]),
    t.closing,
  ]
  return parts.reduce((n, s) => n + textSize(s, lang), 0)
}

/** 로그용 — 종류별 개수만. */
export function summarizeYearCalendarCheck(c: YearCalendarTextCheck): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of c.problems) out[p.kind] = (out[p.kind] ?? 0) + 1
  for (const w of c.warnings) out[`warn_${w.kind}`] = (out[`warn_${w.kind}`] ?? 0) + 1
  if (c.failedPaths.length) out.failedFields = c.failedPaths.length
  return out
}
