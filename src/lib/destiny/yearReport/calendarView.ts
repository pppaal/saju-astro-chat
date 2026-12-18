/**
 * 신년 리포트 v3 "Your 2027 Calendar" — 화면 모델 빌더(서버). 순수 함수, 시계 없음.
 *
 * 엔진 달력(calendarModel) + 저장된 글(reportSchema v3 · 빠진 ref 는 결정론 템플릿)을 그리기 좋은
 * 모양(calendarViewTypes)으로 한 번 바꾼다: 날짜 이름표 · 결 알약 · 띠의 끝 · Why 태그(보는 언어) ·
 * 파일 일정(.ics) · 공유 카드 데이터. 컴포넌트는 이 모델만 읽는다.
 *
 * 미리보기(buildYearPreviewView)는 첫 구간 하나만 글(템플릿)과 날짜를 싣고, 나머지 구간은 칸의
 * 회색만 싣는다 — 잠긴 내용이 페이지 데이터로 새지 않게.
 *
 * 쓰는 말: 본문은 쉬운 말. 한글 · 한자는 엔진이 만든 작은 태그(사주 달 이름표 · Why 태그 ·
 * 인장)에만.
 */
import type { Area } from './areas'
import {
  AREA_EMPHASIS,
  AREA_LABEL,
  AREA_PLAIN,
  calClock,
  calDate,
  calDateLong,
  isMoonGuess,
  skySpreadOf,
  type CalCall,
  type CalDay,
  type CalLang,
  type CalMonth,
  type CalStretch,
  type YearCalendar,
} from './calendarModel'
import { josa, signatureLabel, templateDay, templateYearCalendarText } from './calendarTemplates'
import { icsDate, icsUtc, type IcsEvent } from './ics'
import { icsBacklinkLine, icsBacklinkUrl } from '@/lib/share/icsBacklink'
import type { YearCalendarText } from './reportSchema'
import { yearCalendarMainSize } from './validate'
import { keepTogether } from './newYearClock'
import type {
  CellTone,
  ShareCardData,
  ViewCell,
  ViewChrome,
  ViewDay,
  ViewMonth,
  ViewMonthItem,
  ViewSpan,
  ViewStretch,
  ViewTile,
  ViewTone,
  ViewYourCall,
  Year2027CardData,
  YearCalendarView,
  YearPreviewView,
} from './calendarViewTypes'

type L = CalLang
const pick = (lang: L, ko: string, en: string) => (lang === 'ko' ? ko : en)

// ── 날짜 이름표 ──

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DOW_EN_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토']

const parts = (ymd: string) => ymd.split('-').map(Number) as [number, number, number]
const weekday = (ymd: string) => {
  const [y, m, d] = parts(ymd)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}
const addDays = (ymd: string, n: number) => {
  const [y, m, d] = parts(ymd)
  return new Date(Date.UTC(y, m - 1, d) + n * 86_400_000).toISOString().slice(0, 10)
}

export function viewTile(ymd: string, lang: L): ViewTile {
  const [, m, d] = parts(ymd)
  const w = weekday(ymd)
  return lang === 'ko' ? { m: `${m}월`, d, w: DOW_KO[w] } : { m: MON_EN[m - 1], d, w: DOW_EN[w] }
}

/** 'Saturday, February 13' / '2월 13일 토요일' (기준 해와 다르면 해를 붙인다). */
export function viewDateLong(ymd: string, lang: L, baseYear: number): string {
  const [y, m, d] = parts(ymd)
  const w = weekday(ymd)
  if (lang === 'ko') return `${y !== baseYear ? `${y}년 ` : ''}${m}월 ${d}일 ${DOW_KO[w]}요일`
  return `${DOW_EN_FULL[w]}, ${MONTH_EN[m - 1]} ${d}${y !== baseYear ? `, ${y}` : ''}`
}

/** 'Saturday, Jul 24' / '7월 24일 토요일'. */
function dowShort(ymd: string, lang: L, baseYear: number): string {
  const w = weekday(ymd)
  return lang === 'ko'
    ? `${calDate(ymd, 'ko', baseYear)} ${DOW_KO[w]}요일`
    : `${DOW_EN_FULL[w]}, ${calDate(ymd, 'en', baseYear)}`
}

/** 'Feb 3 – Mar 4' / 'Dec 7 – Jan 4, 2028'. */
function rangeLabel(from: string, to: string, lang: L, baseYear: number): string {
  return `${calDate(from, lang, baseYear)} – ${calDate(to, lang, baseYear)}`
}

// ── 결 이름표 ──

const PILL = {
  clear: { ko: '또렷한 구간', en: 'Clear stretch' },
  mixed: { ko: '섞인 구간', en: 'Mixed stretch' },
  call: { ko: '내가 정하는 때', en: 'Your call' },
} as const
const PILL_LONG = {
  clear: PILL.clear,
  mixed: { ko: '섞인 구간 · 천천히', en: 'Mixed stretch · go gently' },
} as const
const CALL_SPAN_TITLE = { ko: '내가 정하는 구간', en: 'Your-call stretch' } as const
/**
 * 무료 미리보기의 낱말(성장 계획 #6) — 영어 'stretch' 대신 'weeks'. 산 리포트는 그대로(위 표). 미리보기의
 * 첫 몇 주 카드 · 그 정점 날 · 파일 일정만 이 표를 쓴다(IcsCtx.weeks).
 */
const PILL_WEEKS = {
  clear: { ko: '또렷한 몇 주', en: 'Clear weeks' },
  mixed: { ko: '섞인 몇 주', en: 'Mixed weeks' },
} as const
const PILL_LONG_WEEKS = {
  clear: PILL_WEEKS.clear,
  mixed: { ko: '섞인 몇 주 · 천천히', en: 'Mixed weeks · go gently' },
} as const
/** 출생 시각 없이 달에 걸린 몇 주의 "Why mixed" — 엔진 문장(TONE_WHY.moonGuess)과 같은 뜻, 미리보기 낱말. */
const MOON_GUESS_WEEKS = {
  ko: '출생 시각 없이는 달의 자리를 대강만 알아서, 이 몇 주는 "아마도"예요. 날짜가 몇 주에서 몇 달까지 움직일 수 있어요.',
  en: 'Without a birth time we only know your Moon roughly, so these weeks are only a maybe. Their dates could move by weeks or months.',
} as const
/**
 * 무료 'My 2027' 카드의 첫 몇 주 한 줄 — 페이지가 '아마도'(MOON_GUESS_WEEKS)를 쓰는 바로 그때(ViewStretch
 * .moonGuess) 카드도 단정하지 않는다. 카드 상자는 두 줄 자리라 짧게(스토리 · 게시물 둘 다 두 줄).
 */
const CARD_FIRST_LINE = {
  firm: {
    ko: '이 몇 주 동안 사주와 내 출생 차트가 내 삶의 같은 쪽을 가리켜요.',
    en: 'In these weeks, Korean saju and my birth chart point at the same part of my life.',
  },
  maybe: {
    ko: '"아마도"예요. 출생 시각이 없어 달의 자리가 대강이라 날짜가 움직일 수 있어요.',
    en: 'Only a maybe: without my birth time, my Moon is rough, so these dates could move.',
  },
} as const
const pillOf = (tone: 'clear' | 'mixed', lang: L, weeks?: boolean) =>
  (weeks ? PILL_WEEKS : PILL)[tone][lang]

/** your call 한 구간의 두 당김 — "사주는 X, 별은 Y" 를 쉬운 말로(엔진 kind · 영역에서). */
export function callPulls(c: Pick<CalCall, 'kind' | 'sajuArea' | 'skyArea'>, lang: L): string {
  const a = (x: CalCall['sajuArea']) => (x ? AREA_PLAIN[x][lang] : null)
  const saju = a(c.sajuArea)
  const sky = a(c.skyArea)
  if (c.kind === 'skyQuiet')
    return lang === 'ko'
      ? `사주는 ${saju ? `${saju} 쪽으로 ` : ''}바쁘고, 별은 조용해요.`
      : `Saju is busy${saju ? ` with ${saju}` : ''}, and your stars are quiet.`
  if (c.kind === 'sajuCalm')
    return lang === 'ko'
      ? `별은 ${sky ? `${sky} 쪽으로 ` : ''}바쁘고, 사주는 잔잔해요.`
      : `Your stars are busy${sky ? ` with ${sky}` : ''}, and saju is calm.`
  return lang === 'ko'
    ? `사주는 ${saju ?? '한쪽'}, 별은 ${sky ?? '다른 쪽'}을 가리켜요.`
    : `Saju points at ${saju ?? 'one part of life'}, your stars at ${sky ?? 'another'}.`
}
const WHY_TONE_LABEL = {
  clear: { ko: '왜 "또렷"인가요', en: 'Why “clear”' },
  mixed: { ko: '왜 "섞임"인가요', en: 'Why “mixed”' },
} as const

const DISCLAIMER = {
  ko: '읽기는 흐름이지 약속이 아니에요.',
  en: 'A reading is a tendency, not a promise.',
} as const

// ── 간지 한글 읽기(작은 태그용) ──

const HANGUL_READING: Record<string, string> = {
  甲: '갑',
  乙: '을',
  丙: '병',
  丁: '정',
  戊: '무',
  己: '기',
  庚: '경',
  辛: '신',
  壬: '임',
  癸: '계',
  子: '자',
  丑: '축',
  寅: '인',
  卯: '묘',
  辰: '진',
  巳: '사',
  午: '오',
  未: '미',
  申: '신',
  酉: '유',
  戌: '술',
  亥: '해',
}

function chromeOf(cal: YearCalendar, lang: L): ViewChrome {
  const hanja = cal.year.pillar.hanja
  const [a = '', b = ''] = [...hanja]
  return {
    lang,
    year: cal.targetYear,
    seal: [a, b],
    yearName: cal.year.pillar.name[lang],
    yearKo: `${HANGUL_READING[a] ?? ''}${HANGUL_READING[b] ?? ''}년`,
    tzName: cal.tzLabel.name[lang],
    tzAbbr: cal.tzLabel.abbr,
  }
}

const tagsOf = (xs: Array<{ ko: string; en: string }>, lang: L) => xs.map((x) => x[lang])

// ── 파일 일정 ──

interface IcsCtx {
  uidBase: string
  year: number
  lang: L
  /**
   * 되돌아오는 링크(성장 계획 #2) — 무료 /2027 미리보기 파일만 켠다: 설명 끝 "Your full month: …" 한 줄
   * + URL: 속성(맨 /calendar, 출생 정보 없음). 산 리포트의 파일 · 공유 화면은 그대로.
   */
  backlink?: boolean
  /**
   * 미리보기 낱말(성장 계획 #6) — 결 알약 · 파일 제목 · 파일 이름 · 정점 날 한 줄에 'stretch' 대신 'weeks'.
   * 무료 /2027 미리보기만 켠다. 산 리포트는 그대로.
   */
  weeks?: boolean
}

/** 설명 줄들 끝에 되돌아오는 링크를 붙이고(켜졌을 때) URL 을 고른다. */
function withBacklink(lines: string[], c: IcsCtx): { desc: string; url?: string } {
  if (!c.backlink) return { desc: lines.join('\n') }
  return {
    desc: [...lines, '', icsBacklinkLine(c.lang)].join('\n'),
    url: icsBacklinkUrl('y27_file'),
  }
}

const uidOf = (c: IcsCtx, ref: string) => `${c.uidBase}-${ref}-${c.year}@destinypal.com`
const fileDay = (ymd: string, prefix: string, c: IcsCtx) => {
  const [, m, d] = parts(ymd)
  return `destinypal-${c.year}-${prefix}${MON_EN[m - 1].toLowerCase()}-${d}.ics`
}

function dayIcs(
  cal: YearCalendar,
  d: CalDay,
  t: { title: string; line: string; whySaju: string; whySky: string },
  c: IcsCtx
): IcsEvent | null {
  if (!d.inFiles) return null
  const utc =
    d.kind === 'new' ? cal.clocks.ipchun.utc : d.kind === 'end' ? cal.clocks.nextIpchun.utc : null
  const lang = c.lang
  return {
    uid: uidOf(c, d.ref),
    title: `${t.title} (DestinyPal ${c.year})`,
    ...withBacklink(
      [
        t.line,
        '',
        `${pick(lang, '사주', 'Saju')}: ${t.whySaju}`,
        `${pick(lang, '하늘', 'Sky')}: ${t.whySky}`,
        '',
        DISCLAIMER[lang],
      ],
      c
    ),
    allDay: !utc,
    start: utc ? icsUtc(utc) : icsDate(d.date),
    end: utc ? icsUtc(utc, 60) : icsDate(addDays(d.date, 1)),
    file: fileDay(d.date, '', c),
  }
}

function stretchIcs(
  s: CalStretch,
  t: { title: string; line: string; do: string; whySaju: string; whySky: string },
  c: IcsCtx
): IcsEvent {
  const lang = c.lang
  return {
    uid: uidOf(c, s.ref),
    title: `${pillOf(s.tone, lang, c.weeks)}: ${t.title} (DestinyPal ${c.year})`,
    ...withBacklink(
      [
        t.line,
        t.do,
        '',
        `${pick(lang, '사주', 'Saju')}: ${t.whySaju}`,
        `${pick(lang, '하늘', 'Sky')}: ${t.whySky}`,
        '',
        DISCLAIMER[lang],
      ],
      c
    ),
    allDay: true,
    start: icsDate(s.from),
    end: icsDate(addDays(s.to, 1)),
    file: fileDay(s.from, c.weeks ? 'key-weeks-' : 'stretch-', c),
  }
}

function callIcs(s: CalCall, yc: { line: string; do: string } | null, c: IcsCtx): IcsEvent {
  const lang = c.lang
  return {
    uid: uidOf(c, s.ref),
    title: `${CALL_SPAN_TITLE[lang]} (DestinyPal ${c.year})`,
    ...withBacklink([...(yc ? [yc.line, yc.do, ''] : []), DISCLAIMER[lang]], c),
    allDay: true,
    start: icsDate(s.from),
    end: icsDate(addDays(s.to, 1)),
    file: fileDay(s.from, 'yourcall-', c),
  }
}

// ── 달 ──

const MINI_YEAR_SHOWN = (cal: YearCalendar, m: CalMonth, i: number) =>
  m.year !== cal.targetYear || i === 0 ? String(m.year) : null

function cellsOf(
  cal: YearCalendar,
  m: CalMonth,
  lang: L,
  toneOf: (date: string, tone: ViewTone | null) => CellTone | null,
  opts: { marks: 'all' | 'turns'; refs: boolean; titleOf: (ref: string) => string | null }
): ViewCell[] {
  const tones = m.days.map((d) => toneOf(d.date, d.tone))
  return m.days.map((d, i) => {
    const tone = tones[i]
    const w = weekday(d.date)
    const mark = d.mark === 'key' && opts.marks === 'turns' ? null : d.mark
    const ref = opts.refs ? d.ref : null
    const title = ref ? opts.titleOf(ref) : null
    return {
      date: d.date,
      day: parts(d.date)[2],
      tone,
      rs: !!tone && (i === 0 || tones[i - 1] !== tone || w === 0),
      re: !!tone && (i === m.days.length - 1 || tones[i + 1] !== tone || w === 6),
      mark,
      ref,
      out: d.out,
      label: ref
        ? `${viewDateLong(d.date, lang, cal.targetYear)}${title ? `: ${title}` : ''}`
        : null,
    }
  })
}

function sajuLine(cal: YearCalendar, m: CalMonth, lang: L): ViewMonth['saju'] {
  const Y = cal.targetYear
  return m.saju.map((s) => {
    const name = s.name[lang]
    if (s.kind === 'prevYear')
      return {
        hanja: s.hanja,
        text: pick(lang, `${name} 해가 아직 이어져요`, `${name} year still runs`),
      }
    if (s.kind === 'nextYear')
      return {
        hanja: s.hanja,
        text: pick(
          lang,
          `${calDate(s.from ?? m.days[0].date, 'ko', Y)}부터 ${name} 해`,
          `${name} year from ${calDate(s.from ?? m.days[0].date, 'en', Y)}`
        ),
      }
    const when =
      s.from && s.to
        ? pick(
            lang,
            `, ${rangeLabel(s.from, s.to, 'ko', Y)}`,
            `, ${rangeLabel(s.from, s.to, 'en', Y)}`
          )
        : s.from
          ? pick(lang, `, ${calDate(s.from, 'ko', Y)}부터`, `, from ${calDate(s.from, 'en', Y)}`)
          : s.to
            ? pick(lang, `, ${calDate(s.to, 'ko', Y)}까지`, `, until ${calDate(s.to, 'en', Y)}`)
            : ''
    return { hanja: s.hanja, text: pick(lang, `${name} 달${when}`, `${name} month${when}`) }
  })
}

function monthShell(
  cal: YearCalendar,
  m: CalMonth,
  i: number,
  lang: L,
  cells: ViewCell[]
): Omit<ViewMonth, 'line' | 'try' | 'items' | 'saju'> {
  const Y = cal.targetYear
  const short = lang === 'ko' ? `${m.month}월` : MON_EN[m.month - 1]
  return {
    key: m.key,
    chip:
      m.year !== Y
        ? lang === 'ko'
          ? `${m.year % 100}년 ${short}`
          : `${short} ’${m.year % 100}`
        : short,
    name: lang === 'ko' ? `${m.month}월` : MONTH_EN[m.month - 1],
    year: m.year,
    miniTitle: short,
    miniYear: MINI_YEAR_SHOWN(cal, m, i),
    lead: weekday(m.days[0].date),
    cells,
    prev: i > 0 ? cal.months[i - 1].key : null,
    next: i + 1 < cal.months.length ? cal.months[i + 1].key : null,
  }
}

// ── 전체 리포트 ──

/** 글에서 ref 의 항목 — 없으면 템플릿(저장본이 일부 빠져도 화면이 비지 않게). */
function byRef<T extends { ref: string }>(xs: T[], ref: string, fallback: () => T): T {
  return xs.find((x) => x.ref === ref) ?? fallback()
}

function splitHeadline(s: string): YearCalendarView['headline'] {
  const out: YearCalendarView['headline'] = []
  const re = /\*([^*]+)\*/g
  let last = 0
  for (const m of s.matchAll(re)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index), em: false })
    out.push({ text: m[1], em: true })
    last = m.index! + m[0].length
  }
  if (last < s.length) out.push({ text: s.slice(last).replace(/\*/g, ''), em: false })
  return out
}

function stretchView(
  cal: YearCalendar,
  s: CalStretch,
  t: YearCalendarText['stretches'][number],
  days: Map<string, { title: string }>,
  lang: L,
  ics: IcsCtx
): ViewStretch {
  const Y = cal.targetYear
  const toYear = parts(s.to)[0]
  const peakDay = s.peakRef ? cal.days.find((d) => d.ref === s.peakRef) : undefined
  const peakTitle = s.peakRef ? days.get(s.peakRef)?.title : undefined
  const moonGuess = isMoonGuess(s.sky)
  return {
    ref: s.ref,
    anchor: `yr-${s.ref}`,
    tone: s.tone,
    pill: (ics.weeks ? PILL_LONG_WEEKS : PILL_LONG)[s.tone][lang],
    pillShort: pillOf(s.tone, lang, ics.weeks),
    areaLabel: AREA_LABEL[s.area as Area][lang],
    from: s.from,
    to: s.to,
    fromLabel: calDate(s.from, lang, parts(s.from)[0]),
    toLabel: calDate(s.to, lang, parts(s.to)[0]),
    rangeLabel: rangeLabel(s.from, s.to, lang, Y),
    lengthLabel:
      lang === 'ko'
        ? `${s.days}일${toYear !== Y ? `, ${toYear}년까지` : ''}`
        : `${s.days} days${toYear !== Y ? `, into ${toYear}` : ''}`,
    title: t.title,
    line: t.line,
    do: t.do,
    whySaju: t.whySaju,
    whySky: t.whySky,
    tagsSaju: tagsOf(s.tags.saju, lang),
    tagsSky: tagsOf(s.tags.sky, lang),
    whyToneLabel: WHY_TONE_LABEL[s.tone][lang],
    whyTone: ics.weeks && moonGuess ? MOON_GUESS_WEEKS[lang] : s.whyTone[lang],
    moonGuess,
    peak:
      peakDay && peakTitle
        ? {
            ref: peakDay.ref,
            tile: viewTile(peakDay.date, lang),
            label: `${pick(lang, '정점', 'Peak')}${peakDay.around ? pick(lang, '(무렵)', ' (around)') : ''}: ${dowShort(peakDay.date, lang, Y)}`,
            title: peakTitle,
          }
        : null,
    ics: stretchIcs(s, t, ics),
  }
}

function dayView(
  cal: YearCalendar,
  d: CalDay,
  t: YearCalendarText['days'][number],
  stretchTitle: (ref: string) => string | null,
  lang: L,
  ics: IcsCtx
): ViewDay {
  const Y = cal.targetYear
  const inStretch = d.stretchRef ? cal.stretches.find((s) => s.ref === d.stretchRef) : undefined
  const ctx: ViewDay['ctx'] =
    d.kind === 'new' || d.kind === 'end' || !d.stretchRef || !d.tone
      ? null
      : inStretch
        ? {
            tone: inStretch.tone,
            label:
              `${pillOf(inStretch.tone, lang, ics.weeks)} · ${stretchTitle(inStretch.ref) ?? ''}`.replace(
                / · $/,
                ''
              ),
            anchor: `yr-${inStretch.ref}`,
          }
        : { tone: 'call', label: CALL_SPAN_TITLE[lang], anchor: 'yr-yourcall' }
  return {
    ref: d.ref,
    date: d.date,
    kind: d.kind,
    tile: viewTile(d.date, lang),
    dateLong: viewDateLong(d.date, lang, Y),
    dateShort: calDate(d.date, lang, Y),
    timeLabel: d.time ? `${calClock(d.time, lang)} ${cal.tzLabel.abbr}` : null,
    around: d.around,
    title: t.title,
    line: t.line,
    whySaju: t.whySaju,
    whySky: t.whySky,
    tagsSaju: tagsOf(d.tags.saju, lang),
    tagsSky: tagsOf(d.tags.sky, lang),
    ctx,
    note: d.note ? d.note[lang] : null,
    ics: dayIcs(cal, d, t, ics),
    top3: d.top3,
  }
}

function shareOf(
  cal: YearCalendar,
  text: YearCalendarText,
  lang: L,
  seal: [string, string]
): ShareCardData {
  return {
    header: pick(lang, `DESTINYPAL · 나의 ${cal.targetYear}`, `DESTINYPAL · MY ${cal.targetYear}`),
    seal,
    label: signatureLabel(cal, lang),
    sub: cal.share.sub[lang],
    count: cal.share.count[lang],
    line: text.shareLine,
    bars: cal.share.bars,
    ticks: cal.share.ticks.map((t) => ({ label: t.label[lang], x: t.x })),
    legend: { clear: pick(lang, '또렷', 'clear'), mixed: pick(lang, '섞임', 'mixed') },
    footer: pick(
      lang,
      `이 카드엔 생년월일이 없어요 · destinypal.com/${cal.targetYear}`,
      `No birth date on this card · destinypal.com/${cal.targetYear}`
    ),
    icon: { saju: cal.share.icon.saju, chart: cal.share.icon.chart },
  }
}

export interface YearCalendarViewInput {
  calendar: YearCalendar
  /** 저장된 글. null(다른 언어로 쓰였거나 없음)이면 전부 결정론 템플릿. */
  text: YearCalendarText | null
  lang: L
  /** 파일 일정 UID 의 앞부분 — 리포트 id(출생 값이 아닌 불투명 id). */
  uidBase: string
}

/** 저장된 v3 리포트 → 화면 모델. */
export function buildYearCalendarView({
  calendar: cal,
  text: written,
  lang,
  uidBase,
}: YearCalendarViewInput): YearCalendarView {
  const Y = cal.targetYear
  const chrome = chromeOf(cal, lang)
  let tpl: YearCalendarText | null = null
  const template = () => (tpl ??= templateYearCalendarText(cal, lang))
  const text = written ?? template()
  const ics: IcsCtx = { uidBase, year: Y, lang }

  const stretchText = new Map(
    cal.stretches.map((s) => [
      s.ref,
      byRef(text.stretches, s.ref, () =>
        byRef(template().stretches, s.ref, () => template().stretches[0])
      ),
    ])
  )
  const dayText = new Map(
    cal.days.map((d) => [d.ref, byRef(text.days, d.ref, () => templateDay(cal, d, lang))])
  )
  const stretches = cal.stretches.map((s) =>
    stretchView(cal, s, stretchText.get(s.ref)!, dayText, lang, ics)
  )
  const titleOfStretch = (ref: string) => stretchText.get(ref)?.title ?? null
  const days: Record<string, ViewDay> = {}
  for (const d of cal.days)
    days[d.ref] = dayView(cal, d, dayText.get(d.ref)!, titleOfStretch, lang, ics)
  const order = cal.days.map((d) => d.ref)

  const yc = text.yourCall ?? (cal.calls.length ? template().yourCall : null)
  const yourCall: ViewYourCall | null =
    cal.calls.length && yc
      ? {
          title: yc.title,
          line: yc.line,
          do: yc.do,
          whySaju: yc.whySaju,
          whySky: yc.whySky,
          tagsSaju: cal.calls.map((c) => c.tags.saju[0]?.[lang]).filter((x): x is string => !!x),
          tagsSky: cal.calls.flatMap((c) => tagsOf(c.tags.sky, lang)),
          countLabel:
            lang === 'ko'
              ? `${cal.calls.length}구간`
              : `${cal.calls.length} ${cal.calls.length === 1 ? 'stretch' : 'stretches'}`,
          spans: cal.calls.map((c) => ({
            ref: c.ref,
            from: c.from,
            to: c.to,
            rangeLabel: rangeLabel(c.from, c.to, lang, Y),
            pulls: callPulls(c, lang),
            ics: callIcs(c, yc, ics),
          })),
        }
      : null

  const spans: ViewSpan[] = [
    ...stretches.map((s) => ({
      kind: 'stretch' as const,
      ref: s.ref,
      anchor: s.anchor,
      tone: s.tone as ViewTone,
      from: s.from,
      to: s.to,
      pill: s.pillShort,
      title: s.title,
      do: s.do,
      note: null,
      fromLabel: calDate(s.from, lang, Y),
      toLabel: calDate(s.to, lang, Y),
    })),
    ...cal.calls.map((c) => ({
      kind: 'call' as const,
      ref: c.ref,
      anchor: 'yr-yourcall',
      tone: 'call' as const,
      from: c.from,
      to: c.to,
      pill: PILL.call[lang],
      title: CALL_SPAN_TITLE[lang],
      do: yourCall?.do ?? '',
      note: callPulls(c, lang),
      fromLabel: calDate(c.from, lang, Y),
      toLabel: calDate(c.to, lang, Y),
    })),
  ].sort((a, b) => a.from.localeCompare(b.from))

  const months: ViewMonth[] = cal.months.map((m, i) => {
    const cells = cellsOf(cal, m, lang, (_d, tone) => tone, {
      marks: 'all',
      refs: true,
      titleOf: (ref) => days[ref]?.title ?? null,
    })
    const first = m.days[0].date
    const last = m.days[m.days.length - 1].date
    const items: Array<[string, ViewMonthItem]> = []
    for (const s of stretches)
      if (s.from <= last && s.to >= first)
        items.push([
          s.from,
          {
            kind: 'stretch',
            key: s.ref,
            anchor: s.anchor,
            tone: s.tone,
            pill: s.pillShort,
            title: s.title,
            fromLabel: calDate(s.from, lang, Y),
            toLabel: calDate(s.to, lang, Y),
          },
        ])
    for (const c of cal.calls)
      if (c.from <= last && c.to >= first)
        items.push([
          c.from,
          {
            kind: 'call',
            key: c.ref,
            anchor: 'yr-yourcall',
            pill: PILL.call[lang],
            title: CALL_SPAN_TITLE[lang],
            fromLabel: calDate(c.from, lang, Y),
            toLabel: calDate(c.to, lang, Y),
          },
        ])
    for (const ref of m.dayRefs) {
      const d = days[ref]
      if (d)
        items.push([
          d.date,
          { kind: 'day', key: ref, ref, tile: d.tile, title: d.title, line: d.line },
        ])
    }
    items.sort((a, b) => a[0].localeCompare(b[0]))
    const mt = text.months[m.key] ?? template().months[m.key] ?? { line: '', try: '' }
    return {
      ...monthShell(cal, m, i, lang, cells),
      line: mt.line,
      try: mt.try,
      saju: sajuLine(cal, m, lang),
      items: items.map((x) => x[1]),
    }
  })

  const carryChips = text.carry.chips.flatMap((ch) => {
    const ss = cal.stretches
      .filter((s) => ch.refs.includes(s.ref))
      .sort((a, b) => a.from.localeCompare(b.from))
    if (!ss.length) return []
    return [
      {
        label: ch.label,
        range: rangeLabel(ss[0].from, ss[ss.length - 1].to, lang, Y),
        tone: ss.every((s) => s.tone === 'clear') ? ('clear' as const) : ('mixed' as const),
      },
    ]
  })

  const top3 = cal.top3.flatMap((ref) => {
    const s = cal.stretches.find((x) => x.ref === ref)
    return s?.peakRef && days[s.peakRef] ? [{ ref: s.peakRef, tone: s.tone }] : []
  })

  const main = yearCalendarMainSize(
    { ...text, stretches: [...stretchText.values()] } as YearCalendarText,
    cal,
    lang
  )
  const allFiles = [
    ...order.map((r) => days[r].ics).filter((x): x is IcsEvent => !!x),
    ...stretches.map((s) => s.ics),
    ...(yourCall?.spans.map((s) => s.ics) ?? []),
  ]

  return {
    ...chrome,
    yearRangeLabel: cal.yearRange.label[lang],
    headline: splitHeadline(text.headline),
    sentences: text.sentences,
    counts: {
      stretches: cal.counts.stretches,
      calls: cal.counts.calls,
      days: cal.counts.days,
      top3: top3.length,
      daysInFiles: cal.counts.daysInFiles,
      stretchesInFiles: cal.counts.stretchesInFiles,
    },
    readMinutes: Math.max(1, Math.round(main / (lang === 'ko' ? 500 : 200))),
    stretches,
    yourCall,
    carry: { line: text.carry.line, chips: carryChips },
    top3,
    days,
    order,
    spans,
    months,
    unknown: cal.unknown
      ? {
          title: cal.unknown.title[lang],
          items: cal.unknown.items.map((x) => ({ text: x.text[lang], tags: x.tags })),
          tail: cal.unknown.tail[lang],
        }
      : null,
    signature: {
      label: signatureLabel(cal, lang),
      line: text.signature.line,
      extra: text.signature.extra ?? null,
      why: text.signature.why,
      tags: tagsOf(cal.signature.tags, lang),
    },
    share: shareOf(cal, text, lang, chrome.seal),
    closing: text.closing,
    files: {
      all: allFiles,
      name: `destinypal-${Y}.ics`,
      stamp: `${cal.asOf.replace(/-/g, '')}T000000Z`,
      birthdayLeftOut: cal.days.some((d) => !d.inFiles),
    },
  }
}

// ── 달력 파일 고르기(GET /api/year-report/[id]/ics) ──

/**
 * 화면 모델에서 파일 하나에 넣을 일정을 고른다. ref 'all' → 전부(생일 뺀 표시한 날 + 구간 +
 * your call 구간 — AddAll 과 같은 목록). 그 밖 → 그 날 · 구간 · your call 구간 하나.
 * 파일에 없는 ref(생일 — ics 가 null — 이나 모르는 ref)는 null. 일정은 화면 모델이 이미 만든
 * 그대로라 화면의 버튼과 파일이 같은 UID · 날짜 · 글을 갖는다.
 */
export function pickYearCalendarIcs(
  view: Pick<YearCalendarView, 'days' | 'stretches' | 'yourCall' | 'files'>,
  ref: string
): { events: IcsEvent[]; name: string } | null {
  if (ref === 'all')
    return view.files.all.length ? { events: view.files.all, name: view.files.name } : null
  const day = Object.prototype.hasOwnProperty.call(view.days, ref) ? view.days[ref] : undefined
  const ev =
    day?.ics ??
    view.stretches.find((s) => s.ref === ref)?.ics ??
    view.yourCall?.spans.find((s) => s.ref === ref)?.ics ??
    null
  return ev ? { events: [ev], name: ev.file } : null
}

// ── 미리보기 ──

/** 미리보기의 '볼 수 없는 것' 한 줄에 쓰는 짧은 이름(엔진 목록 키 → 쉬운 말). */
const UNKNOWN_SHORT: Record<string, { ko: string; en: string }> = {
  hourPillar: { ko: '태어난 시의 기둥', en: 'your hour column' },
  ascendant: { ko: '상승궁', en: 'your rising sign' },
  mc: { ko: '차트 꼭대기', en: 'the top of your chart' },
  houses: { ko: '12 하우스', en: 'the 12 houses' },
  profection: { ko: '"올해의 주제"', en: "astrology's year theme" },
  solarReturnMoment: { ko: '생일의 정확한 순간', en: 'your exact birthday minute' },
  moonExact: { ko: '달의 정확한 위치', en: "your Moon's exact spot" },
  dayPillarCertain: { ko: '일주가 바뀌는지', en: 'whether your day column shifts' },
  luckCycle: { ko: '10년 단위 대운', en: 'your 10-year luck cycle' },
  sky: { ko: '출생 차트', en: 'your birth chart' },
}

/** 구간이 걸친 달 — "Sep–Oct" · "9–10월"(한 달이면 하나). */
function monthSpan(from: string, to: string, lang: L): string {
  const a = parts(from)[1]
  const b = parts(to)[1]
  if (lang === 'ko') return a === b ? `${a}월` : `${a}–${b}월`
  return a === b ? MON_EN[a - 1] : `${MON_EN[a - 1]}–${MON_EN[b - 1]}`
}

/**
 * 사기 전에 보이는 정직한 한계 한 줄 — 리포트의 '볼 수 없는 것'과 같은 엔진 목록. 출생 시각을 모르면
 * 전문 용어 목록 대신 이 사람에게 무엇이 흔들리는지를 쉬운 말로(엔진 데이터에서): 동그라미 칠 날 중
 * 대강인 것, 달에 걸린 '아마' 구간, 사주가 못 읽는 쪽, 시각을 넣으면 바뀔 수 있는 것. 날짜가 움직이는
 * 폭은 리포트와 같은 말(빠른 점은 한 주 이상, 달은 몇 주에서 몇 달).
 */
function previewUnknown(cal: YearCalendar, lang: L): YearPreviewView['unknown'] {
  const u = cal.unknown
  if (!u) return null
  const ko = lang === 'ko'
  const timeless = u.items.some((x) => x.key === 'hourPillar')
  if (!timeless) {
    const names = u.items.map((x) => UNKNOWN_SHORT[x.key]?.[lang]).filter((x): x is string => !!x)
    if (!names.length) return null
    const list = ko
      ? names.join(', ')
      : names.length === 1
        ? names[0]
        : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    return { title: u.title[lang], line: `${list}.` }
  }
  const lines: string[] = []
  const top = cal.top3
    .map((r) => cal.stretches.find((s) => s.ref === r))
    .filter((s): s is CalStretch => !!s)
  // 출생 시각을 몰라 대강인 점(빠른 점)에 걸린 날 — 번지는 느린 트랜짓의 '무렵'은 여기 들지 않는다.
  const rough = top.filter((s) => skySpreadOf(s.sky) === 'weeks').length
  if (rough)
    lines.push(
      ko
        ? `동그라미 칠 날 ${top.length}개 중 ${rough}개는 대강이라 한 주 이상 움직일 수 있어요.`
        : `${rough === top.length ? (rough === 1 ? 'Your' : `All ${rough} of your`) : `${rough} of your ${top.length}`} circled date${rough === 1 ? ' is' : 's are'} rough and can move a week or more.`
    )
  const maybes = cal.stretches.filter((s) => isMoonGuess(s.sky)).slice(0, 2)
  for (const s of maybes)
    lines.push(
      ko
        ? `${monthSpan(s.from, s.to, lang)} ${AREA_PLAIN[s.area].ko} 구간은 달에 걸려 있어 '아마'일 뿐이에요. 몇 주에서 몇 달까지 움직일 수 있어요.`
        : `The ${monthSpan(s.from, s.to, lang)} key weeks for ${AREA_PLAIN[s.area].en} hang on your Moon, so they are only a maybe; they can move by weeks or months.`
    )
  lines.push(
    ko
      ? '사주는 생각과 만드는 일 쪽을 읽지 못해요(태어난 시에 있어요).'
      : "Saju can't read your ideas side (it sits in the hour you were born)."
  )
  // 이 안내는 첫 몇 주 카드 밑에 놓인다 — 해 막대는 위, '한 장의 그림으로 보는 나'는 아래(구매 상자 뒤).
  // 무엇이 바뀔 수 있는지를 화면에 있는 이름으로 가리킨다('나의 그림' · '만나는 횟수' 같은 말 없이).
  lines.push(
    ko
      ? "태어난 시각을 넣으면 위의 막대와 아래의 '한 장의 그림으로 보는 나'가 바뀔 수 있어요."
      : 'Adding your birth time may change the bars above and “You, in one picture” further down.'
  )
  return {
    title: ko ? '태어난 시각이 없으면' : 'Without your birth time',
    line: lines.join(' '),
  }
}

/** 삶의 쪽 짧은 이름 — 칩 · 같은 삶의 쪽 줄('Work') · 화살표 줄('work'). 엔진 영역 그대로. */
function areaShort(area: Area, lang: L): { name: string; word: string } {
  const w = AREA_EMPHASIS[area][lang]
  return lang === 'ko' ? { name: w, word: w } : { name: w[0].toUpperCase() + w.slice(1), word: w }
}

/**
 * 미리보기 첫 화면(성장 계획 #6) — 개인적이고 확인할 수 있는 것부터: 내 시간의 사주 새해(입춘, 한 번만
 * 쉬운 말로 설명) → 첫 중요한 몇 주(날짜 · 삶의 쪽). 해 막대 밑 작은 글은 막대의 뜻만(개수 없이).
 * 모두 엔진 값(입춘 순간 · 첫 구간 · 개수)이다. 잠긴 구간의 날짜 · 영역 · 글은 싣지 않는다.
 */
function previewLead(
  ny: YearPreviewView['newYear'],
  first: ViewStretch | null,
  firstStretch: CalStretch | null,
  n: number,
  Y: number,
  lang: L
): YearPreviewView['lead'] {
  const ko = lang === 'ko'
  const area = firstStretch ? areaShort(firstStretch.area, lang).word : null
  // 입춘 설명은 한 문장만 — 한국 날짜 · 음력설 · 설날은 아래 '2월, 내 달력에서' 카드(febNote)로(폰 첫 화면에
  // 첫 몇 주의 세 줄이 다 보이게, 그리고 '사주 새해' 옆에 또 다른 '한국의 새해'를 두지 않게).
  return {
    kicker: ko ? '나의 사주 새해가 시작되는 때' : 'Your Korean new year starts',
    date: ny.dateShort,
    time: ny.time,
    timeNote: ko ? '내 시간' : 'your time',
    ipchun: ko
      ? '1월 1일이 아니에요. 한국 사주는 봄이 시작되는 날, 입춘에 해를 바꿔요.'
      : 'Not Jan 1. Korean saju turns the year at Ipchun, the first day of spring.',
    firstWeeks:
      first && area
        ? ko
          ? `나의 첫 중요한 몇 주: ${first.rangeLabel}, ${area}`
          : `Your first key weeks: ${first.rangeLabel}, ${area}`
        : null,
    // 막대 설명에는 개수를 쓰지 않는다 — 겹치는 몇 주는 막대 하나로 보여 셀 수 없고, 개수는 우연 수준이다
    // (연간 우연 시험). 잠긴 벽의 'N more sets of key weeks' 는 그대로.
    stripNote: n
      ? ko
        ? '막대: 한국 사주와 내 출생 차트가 삶의 같은 쪽을 가리키는 몇 주.'
        : `${n === 1 ? 'Bar: the weeks' : 'Bars: weeks'} when Korean saju and your birth chart point at the same part of your life.`
      : ko
        ? `${Y}년에는 한국 사주와 내 출생 차트가 같은 몇 주에 삶의 같은 쪽을 가리키는 때가 없어요.`
        : `In ${Y}, Korean saju and your birth chart never point at the same part of your life in the same weeks.`,
  }
}

/**
 * '2월, 내 달력에서' 카드의 한 줄 — 그 순간 한국 날짜, 그리고 음력설(한국에선 설날)은 입춘과 다른 명절이라는
 * 것. 모두 엔진 값(입춘의 한국 날짜 · 미국 음력설 · 한국 설날). 첫 화면의 입춘 문장에서 옮겨 왔다.
 */
function febNoteOf(
  koreaDate: string | null,
  lny: string | null,
  seollal: string | null,
  lang: L
): string | null {
  const ko = lang === 'ko'
  const korea = koreaDate
    ? ko
      ? `내 사주 해가 바뀌는 순간, 한국은 이미 ${koreaDate}이에요.`
      : `When your saju year turns, it’s already ${koreaDate} in Korea.`
    : ''
  const holiday =
    lny && seollal && lny !== seollal
      ? ko
        ? `음력설은 따로 있는 명절이에요: ${lny}, 한국의 설날은 ${seollal}.`
        : `Lunar New Year is a different holiday: ${lny}, or ${seollal} in Korea, where it’s called Seollal.`
      : lny
        ? ko
          ? `음력설(한국의 설날)은 따로 있는 명절이에요: ${lny}.`
          : `Lunar New Year (Seollal in Korea) is a different holiday: ${lny}.`
        : ''
  const out = [korea, holiday].filter(Boolean).join(' ')
  return out || null
}

/**
 * 무료 첫 몇 주의 세 줄(열린 채로) — 사주 → 영역 · 출생 차트 → 영역 · 같은 삶의 쪽: 영역, 날짜. 엔진의
 * 수렴은 두 체계가 같은 영역을 같은 주에 가리키는 창이라 두 줄의 영역은 언제나 같다(crossTimeline).
 * "agree" 라고 하지 않는다 — 같은 삶의 쪽을 가리킨다고만.
 */
function previewCross(s: ViewStretch, area: Area, lang: L): NonNullable<YearPreviewView['cross']> {
  const ko = lang === 'ko'
  const a = areaShort(area, lang)
  return {
    kicker: ko ? '나의 첫 중요한 몇 주 · 무료' : 'Your first key weeks · free',
    area: a.name,
    rows: [
      { side: 'saju', who: ko ? '한국 사주' : 'Korean saju', area: a.word },
      { side: 'sky', who: ko ? '내 출생 차트' : 'Your birth chart', area: a.word },
    ],
    same: ko
      ? `같은 삶의 쪽: ${a.name}, ${s.rangeLabel}`
      : `Same part of life: ${a.name}, ${s.rangeLabel}`,
    why: ko
      ? `두 쪽이 왜 ${a.word}${josa(a.word, '을', '를')} 가리키나요`
      : `Why each side says ${a.word}`,
  }
}

/**
 * 무료 'My 2027' 카드(성장 계획 #5) — 미리보기 첫 화면과 같은 엔진 값만: 입춘 순간(보는 사람 존) · 그 주 ·
 * 첫 구간(날짜 · 삶의 쪽) · 해 막대 자리(cal.share — 결 없이, 첫 구간만 밝게) · 템플릿 공유 한 줄.
 * 만나는 횟수 · 잠긴 구간의 날짜 · 영역 · 글 · 이름 · 출생 정보 · 가격은 싣지 않는다.
 */
function previewCard(
  cal: YearCalendar,
  chrome: ViewChrome,
  ny: YearPreviewView['newYear'],
  first: ViewStretch | null,
  firstStretch: CalStretch | null,
  shareLine: string,
  lang: L
): Year2027CardData {
  const ko = lang === 'ko'
  const Y = cal.targetYear
  const ip = cal.clocks.ipchun.date
  const lny = cal.clocks.lunarNewYear
  const sun = addDays(ip, -weekday(ip))
  const week: Year2027CardData['week'] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(sun, i)
    const kind = d === ip ? 'ny' : lny && d === lny ? 'lny' : null
    return {
      dow: ko ? DOW_KO[i] : DOW_EN[i].slice(0, 1),
      day: parts(d)[2],
      kind,
      note:
        kind === 'ny'
          ? ko
            ? `새해 ${ny.time}`
            : `new year ${ny.time}`
          : kind === 'lny'
            ? ko
              ? '음력설'
              : 'Lunar New Year'
            : null,
    }
  })
  const area = firstStretch ? areaShort(firstStretch.area, lang) : null
  return {
    header: ko
      ? `나의 ${Y} · ${chrome.yearName}의 해`
      : `MY ${Y} · ${chrome.yearName.toUpperCase()} YEAR`,
    sub: ko ? '사주 + 나의 서양 출생 차트' : 'KOREAN SAJU + MY WESTERN BIRTH CHART',
    kicker: ko ? '나의 사주 새해' : 'My Korean new year',
    date: ko ? `${ny.dateShort},` : `${ny.dateShort.replace(', ', ' ')},`,
    time: `${ny.time} ${chrome.tzAbbr}`,
    // 'Not Jan 1.' 은 한 덩어리 — 게시물 카드에서 'Not' / 'Jan 1.' 로 갈리지 않게.
    ipchun: ko
      ? `사주는 봄이 시작되는 입춘에 해를 바꿔요. ${keepTogether('1월 1일이 아니에요.')}`
      : `Korean saju starts the year at Ipchun, the first day of spring. ${keepTogether('Not Jan 1.')}`,
    week,
    first:
      first && area
        ? {
            kicker: ko ? '나의 첫 중요한 몇 주' : 'MY FIRST KEY WEEKS',
            range: first.rangeLabel,
            area: area.name,
            // 영역은 칩(area)이 말한다 — 줄은 영역 단어를 다시 넣지 않는다('…here: you.' 처럼 어색해지지 않게).
            // 출생 시각 없이 달에 걸린 첫 몇 주면 페이지(whyTone)와 같은 값으로 '아마도'라고 쓴다.
            line: CARD_FIRST_LINE[first.moonGuess ? 'maybe' : 'firm'][lang],
          }
        : null,
    bars: cal.share.bars.map((b, i) => ({ a: b.a, b: b.b, lit: !!firstStretch && i === 0 })),
    ticks: cal.share.ticks.map((t) => ({ label: t.label[lang], x: t.x })),
    caption: ko
      ? '막대 하나: 두 쪽이 내 삶의 같은 쪽을 가리키는 몇 주.'
      : 'Each bar: weeks when the two point at the same part of my life.',
    line: shareLine,
    footer: { left: ko ? '내 것도 무료로' : 'Find yours free', right: `destinypal.com/${Y}` },
    fileBase: `my-${Y}-card`,
  }
}

/** /2027 무료 미리보기 — 엔진 달력 + 템플릿 글(모델 호출 없음). */
export function buildYearPreviewView(cal: YearCalendar, lang: L): YearPreviewView {
  const Y = cal.targetYear
  const chrome = chromeOf(cal, lang)
  const tpl = templateYearCalendarText(cal, lang)
  const ics: IcsCtx = { uidBase: 'preview', year: Y, lang, backlink: true, weeks: true }
  const first = cal.stretches[0] ?? null
  const ip = cal.clocks.ipchun
  const nx = cal.clocks.nextIpchun
  const span = Math.max(
    1,
    (Date.parse(`${nx.date}T00:00:00Z`) - Date.parse(`${ip.date}T00:00:00Z`)) / 86_400_000
  )
  const pos = (d: string) =>
    ((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${ip.date}T00:00:00Z`)) / 86_400_000 / span) * 100
  const round2 = (n: number) => Math.round(n * 100) / 100
  const blocks = cal.stretches.map((s) => ({
    left: round2(pos(s.from)),
    width: round2(Math.max(1.2, pos(addDays(s.to, 1)) - pos(s.from))),
    free: !!first && s.ref === first.ref,
  }))
  const ticks: string[] = []
  for (let i = 0; i <= 12; i += 2) {
    const mo = ((parts(ip.date)[1] - 1 + i) % 12) + 1
    ticks.push(lang === 'ko' ? `${mo}월` : MON_EN[mo - 1])
  }

  /**
   * 첫 구간(무료)은 제 결로, 나머지는 회색('lockd'). 잠긴 벽(showFree false)에서는 첫 구간을 칠하지
   * 않는다 — 벽의 회색이 "열면 볼 수 있는 구간"만 뜻하게(첫 구간은 위 카드 · 2월 달력에 있다).
   */
  const toneFor =
    (showFree: boolean) =>
    (date: string, tone: ViewTone | null): CellTone | null => {
      if (!tone || tone === 'call') return null
      const s = cal.stretches.find((x) => x.from <= date && date <= x.to)
      if (!s) return null
      if (first && s.ref === first.ref) return showFree ? s.tone : null
      return 'lockd'
    }
  const lockedMonth = (m: CalMonth, i: number, showFree = true): ViewMonth => ({
    ...monthShell(
      cal,
      m,
      i,
      lang,
      cellsOf(cal, m, lang, toneFor(showFree), {
        marks: 'turns',
        refs: false,
        titleOf: () => null,
      })
    ),
    line: '',
    try: '',
    saju: [],
    items: [],
  })
  const febIdx = cal.months.findIndex((m) => m.key === ip.date.slice(0, 7))

  const days: Record<string, ViewDay> = {}
  let firstView: ViewStretch | null = null
  if (first) {
    const t = tpl.stretches.find((x) => x.ref === first.ref)!
    const peak = first.peakRef ? cal.days.find((d) => d.ref === first.peakRef) : undefined
    const titles = new Map<string, { title: string }>()
    if (peak) {
      const pt = templateDay(cal, peak, lang, { weeks: true })
      titles.set(peak.ref, pt)
      days[peak.ref] = dayView(cal, peak, pt, () => t.title, lang, ics)
    }
    firstView = stretchView(cal, first, t, titles, lang, ics)
  }
  const sig = tpl.signature
  const koreaDate = ip.korea.date !== ip.date ? calDate(ip.korea.date, lang, Y) : null
  const lunarNewYear = cal.clocks.lunarNewYear ? calDate(cal.clocks.lunarNewYear, lang, Y) : null
  const seollal = cal.clocks.seollal ? calDate(cal.clocks.seollal, lang, Y) : null
  const newYear: YearPreviewView['newYear'] = {
    dateLong: dowShort(ip.date, lang, Y),
    dateShort: calDateLong(ip.date, lang, Y),
    // newYearClockIn 과 같은 글 — 시각은 한 덩어리('7:46 PM' 이 줄에서 갈리지 않게).
    time: keepTogether(calClock(ip.time, lang)),
    koreaDate,
    lunarNewYear,
    seollal,
    febNote: febNoteOf(koreaDate, lunarNewYear, seollal, lang),
  }

  return {
    ...chrome,
    count: cal.counts.stretches,
    strip: { blocks, ticks },
    signature: { label: sig.label, line: sig.line, extra: sig.extra ?? null },
    newYear,
    lead: previewLead(newYear, firstView, first, cal.counts.stretches, Y, lang),
    cross: firstView && first ? previewCross(firstView, first.area, lang) : null,
    feb: febIdx >= 0 ? lockedMonth(cal.months[febIdx], febIdx) : null,
    first: firstView,
    days,
    // 사주 해 열두 달 전부(2월 ~ 다음 1월) — 잠긴 구간이 어느 달에 있든 회색 칠이 보인다.
    // 마지막 구간이 다음 2월(입춘 전)까지 가면 그 달도 넣는다.
    locked: cal.months
      .map((m, i) => ({ m, i }))
      .filter(
        ({ m, i }) =>
          i >= Math.max(1, febIdx) &&
          (i < Math.max(1, febIdx) + 12 || cal.stretches.some((s) => s.to >= `${m.key}-01`))
      )
      .map(({ m, i }) => lockedMonth(m, i, false)),
    unknown: previewUnknown(cal, lang),
    counts: {
      more: Math.max(0, cal.counts.stretches - 1),
      calls: cal.counts.calls,
      days: cal.counts.days,
    },
    stamp: `${cal.asOf.replace(/-/g, '')}T000000Z`,
    card: previewCard(cal, chrome, newYear, firstView, first, tpl.shareLine, lang),
  }
}
