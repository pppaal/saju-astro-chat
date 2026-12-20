/**
 * 신년 리포트 v3 화면 모델의 모양 + 클라이언트가 "지금"으로 다시 고르는 작은 순수 함수들.
 *
 * 화면 모델은 서버(calendarView.ts)가 엔진 달력 + 글(또는 템플릿)에서 한 번 만든다 — 날짜 · 결 ·
 * 이름표 · 파일 일정이 다 들어 있어 컴포넌트는 그리기만 한다. 이 파일은 무거운 엔진 모듈을
 * import 하지 않는다(클라이언트 번들에 들어간다).
 */
import type { IcsEvent } from './ics'

export type ViewLang = 'ko' | 'en'
export type ViewTone = 'clear' | 'mixed' | 'call'
/** 미리보기에서 잠긴 구간의 칸(회색). */
export type CellTone = ViewTone | 'lockd'

export interface ViewTile {
  m: string
  d: number
  w: string
}

export interface ViewDay {
  ref: string
  date: string
  kind: 'new' | 'lunarNewYear' | 'birthday' | 'peak' | 'eclipse' | 'exact' | 'end'
  tile: ViewTile
  /** 'Saturday, February 13' / '2월 13일 토요일'. */
  dateLong: string
  /** 'Feb 13'. */
  dateShort: string
  /** 입춘 · 해 끝만 — '7:46 PM CT'. */
  timeLabel: string | null
  around: boolean
  title: string
  line: string
  whySaju: string
  whySky: string
  tagsSaju: string[]
  tagsSky: string[]
  /** 그 날이 든 구간(입춘 · 해 끝은 없음). */
  ctx: { tone: ViewTone; label: string; anchor: string } | null
  note: string | null
  /** 파일 일정 — 생일은 null(파일에 출생 정보를 싣지 않는다). */
  ics: IcsEvent | null
  top3: boolean
}

export interface ViewStretch {
  ref: string
  /** 화면의 카드 앵커 id. */
  anchor: string
  tone: 'clear' | 'mixed'
  /** 'Clear stretch' / 'Mixed stretch · go gently'. */
  pill: string
  /** 'Clear stretch' / 'Mixed stretch'. */
  pillShort: string
  areaLabel: string
  from: string
  to: string
  fromLabel: string
  toLabel: string
  /** 'Feb 3 – Mar 4'. */
  rangeLabel: string
  /** '29 days' / '29 days, into 2028'. */
  lengthLabel: string
  title: string
  line: string
  do: string
  whySaju: string
  whySky: string
  tagsSaju: string[]
  tagsSky: string[]
  whyToneLabel: string
  whyTone: string
  /**
   * 출생 시각 없이 대강인 달(Moon)에 걸린 몇 주(엔진 isMoonGuess) — 미리보기는 이때 whyTone 을 '아마도'
   * 문장으로 바꾸고, 무료 'My 2027' 카드도 같은 값으로 단정하지 않는 한 줄을 쓴다(한 출처).
   */
  moonGuess: boolean
  peak: { ref: string; tile: ViewTile; label: string; title: string } | null
  ics: IcsEvent
}

export interface ViewCallSpan {
  ref: string
  from: string
  to: string
  rangeLabel: string
  /** 이 구간의 두 당김(사주는 X, 별은 Y) — 쉬운 말 한 줄. */
  pulls: string
  ics: IcsEvent
}

export interface ViewYourCall {
  title: string
  line: string
  do: string
  whySaju: string
  whySky: string
  tagsSaju: string[]
  tagsSky: string[]
  countLabel: string
  spans: ViewCallSpan[]
}

export interface ViewCell {
  date: string
  day: number
  tone: CellTone | null
  /** 띠의 왼쪽 · 오른쪽 끝(둥글게). */
  rs: boolean
  re: boolean
  mark: 'new' | 'end' | 'key' | null
  /** 표시한 날이면 그 ref(누르면 날 시트). */
  ref: string | null
  out: boolean
  /** 누를 수 있는 칸의 읽기 이름 — 'Saturday, February 13: How you come across'. */
  label: string | null
}

export type ViewMonthItem =
  | {
      kind: 'stretch'
      key: string
      anchor: string
      tone: 'clear' | 'mixed'
      pill: string
      title: string
      fromLabel: string
      toLabel: string
    }
  | {
      kind: 'call'
      key: string
      anchor: string
      pill: string
      title: string
      fromLabel: string
      toLabel: string
    }
  | { kind: 'day'; key: string; ref: string; tile: ViewTile; title: string; line: string }

export interface ViewMonth {
  key: string
  /** 칩 이름 — 'Feb', 'Feb ’28'. */
  chip: string
  /** 'February'. */
  name: string
  year: number
  /** 작은 달력 머리 — 'Feb' (+ 해). */
  miniTitle: string
  miniYear: string | null
  /** 일요일 시작 주의 앞 빈칸 수. */
  lead: number
  cells: ViewCell[]
  line: string
  try: string
  saju: Array<{ hanja: string; text: string }>
  items: ViewMonthItem[]
  prev: string | null
  next: string | null
}

/** "지금" 고르기 — 구간과 your call 을 날짜 순으로. */
export interface ViewSpan {
  kind: 'stretch' | 'call'
  ref: string
  anchor: string
  tone: ViewTone
  from: string
  to: string
  pill: string
  title: string
  /** 이 구간에 할 한 가지(구간 카드 · your call 카드의 do 와 같은 글) — "지금" 카드에 바로 보인다. */
  do: string
  /** your call 구간의 두 당김("사주는 X, 별은 Y") — 구간은 null. */
  note: string | null
  fromLabel: string
  toLabel: string
}

export interface ViewChrome {
  lang: ViewLang
  year: number
  /** 세운 간지 두 글자(인장). */
  seal: [string, string]
  /** 'Fire Goat'. */
  yearName: string
  /** '정미년' — 작은 태그로만. */
  yearKo: string
  tzName: string
  tzAbbr: string
}

export interface YearCalendarView extends ViewChrome {
  yearRangeLabel: string
  headline: Array<{ text: string; em: boolean }>
  sentences: string[]
  counts: {
    stretches: number
    calls: number
    days: number
    top3: number
    daysInFiles: number
    stretchesInFiles: number
  }
  readMinutes: number
  stretches: ViewStretch[]
  yourCall: ViewYourCall | null
  carry: { line: string; chips: Array<{ label: string; range: string; tone: 'clear' | 'mixed' }> }
  /** 동그라미 칠 날 셋(날 ref, 날짜 순) — 각 날의 구간 결과 함께. */
  top3: Array<{ ref: string; tone: 'clear' | 'mixed' }>
  days: Record<string, ViewDay>
  /** 표시한 날 ref(날짜 순). */
  order: string[]
  spans: ViewSpan[]
  months: ViewMonth[]
  unknown: { title: string; items: Array<{ text: string; tags: string[] }>; tail: string } | null
  signature: { label: string; line: string; extra: string | null; why: string; tags: string[] }
  share: ShareCardData
  closing: string
  files: {
    all: IcsEvent[]
    name: string
    stamp: string
    birthdayLeftOut: boolean
  }
}

export interface ShareCardData {
  header: string
  seal: [string, string]
  label: string
  sub: string
  count: string
  line: string
  bars: Array<{ a: number; b: number; tone: 'clear' | 'mixed' }>
  ticks: Array<{ label: string; x: number }>
  legend: { clear: string; mixed: string }
  footer: string
  icon: { saju: string | null; chart: string | null }
}

/**
 * 무료 'My 2027' 카드(성장 계획 #5 · 주인 결정: 무료 미리보기에서 무료) — 1080×1920 스토리 · 1080×1350 피드.
 * 미리보기에 이미 보이는 것만 싣는다: 내 시간의 사주 새해(입춘) · 그 주 · 첫 중요한 몇 주(날짜 · 삶의 쪽) ·
 * 해 막대(구간 자리만 — 잠긴 구간의 결 · 날짜 · 글은 없다) · 템플릿 공유 한 줄. 모델 호출 없음.
 * 이름 · 생년월일 · 출생 시각 · 출생지 · 가격 · 만나는 횟수는 없다.
 */
export interface Year2027CardData {
  /** 'MY 2027 · FIRE GOAT YEAR'. */
  header: string
  /** 'KOREAN SAJU + MY WESTERN BIRTH CHART'. */
  sub: string
  /** 'My Korean new year'. */
  kicker: string
  /** 'Wed Feb 3,'. */
  date: string
  /** '8:46 PM ET' — 보는 사람의 존 약칭. */
  time: string
  /** 입춘을 한 번, 쉬운 말로. */
  ipchun: string
  /** 입춘이 든 한 주(일요일부터 7칸). */
  week: Array<{ dow: string; day: number; kind: 'ny' | 'lny' | null; note: string | null }>
  /** 첫 중요한 몇 주(무료) — 구간이 없으면 null. */
  first: { kicker: string; range: string; area: string; line: string } | null
  /** 해 막대 — 입춘에서 다음 입춘까지의 자리(0..1). lit = 첫 구간(무료). */
  bars: Array<{ a: number; b: number; lit: boolean }>
  ticks: Array<{ label: string; x: number }>
  /** 막대 밑 한 줄. */
  caption: string
  /** 템플릿 공유 한 줄(calendarTemplates templateShareLine). */
  line: string
  footer: { left: string; right: string }
  /** 'my-2027-card'. */
  fileBase: string
}

/** 카드 공유 링크 — 맨 /2027 + 공유 꼬리표(출생 정보 없음). */
export const Y27_CARD_PATH = '/2027?utm_source=share&utm_medium=y27_card'

/** /2027 무료 미리보기 — 엔진 + 템플릿 글. 잠긴 구간의 글·날짜는 싣지 않는다(칸의 회색만). */
export interface YearPreviewView extends ViewChrome {
  count: number
  strip: { blocks: Array<{ left: number; width: number; free: boolean }>; ticks: string[] }
  signature: { label: string; line: string; extra: string | null }
  newYear: {
    /** 'Wednesday, Feb 3'. */
    dateLong: string
    /** 'Wed, Feb 3' — 첫 화면 큰 글. */
    dateShort: string
    time: string
    koreaDate: string | null
    lunarNewYear: string | null
    seollal: string | null
    /**
     * '2월, 내 달력에서' 카드의 한 줄 — 그 순간 한국 날짜 · 음력설(한국의 설날)은 다른 명절. 첫 화면의 입춘
     * 문장은 한 문장만 남기고 이 사실들은 여기로(리뷰 F2).
     */
    febNote: string | null
  }
  /**
   * 첫 화면(성장 계획 #6) — 내 시간의 사주 새해(입춘) → 첫 중요한 몇 주. 막대 밑 작은 글은 막대의 뜻만.
   * 모두 엔진 값에서 만든 글이고, 잠긴 구간의 날짜 · 영역 · 글은 없다.
   */
  lead: {
    kicker: string
    /** 'Wed, Feb 3'(보는 사람 시간대). */
    date: string
    /** '8:46 PM'. */
    time: string
    /** 'your time'. */
    timeNote: string
    /** 입춘을 한 번, 쉬운 말로. */
    ipchun: string
    /** 'Your first key weeks: Apr 6 – May 4, work' — 구간이 없으면 null. */
    firstWeeks: string | null
    /** 해 막대 밑 작은 글 — 막대의 뜻(개수는 쓰지 않는다). */
    stripNote: string
  }
  /**
   * 무료 첫 몇 주의 열린 세 줄 — 'Korean saju → work' · 'Your birth chart → work' ·
   * 'Same part of life: Work, Apr 6 – May 4'. 구간이 없으면 null.
   */
  cross: {
    kicker: string
    /** 칩 — 'Work'. */
    area: string
    rows: Array<{ side: 'saju' | 'sky'; who: string; area: string }>
    same: string
    /** 이유 접기 제목 — 'Why each side says work'. */
    why: string
  } | null
  feb: ViewMonth | null
  first: ViewStretch | null
  /** 첫 구간의 정점 날(시트로 연다). */
  days: Record<string, ViewDay>
  locked: ViewMonth[]
  /** 사기 전에 보이는 정직한 한계 한 줄(출생 시각 미상 등) — 없으면 null. */
  unknown: { title: string; line: string } | null
  counts: { more: number; calls: number; days: number }
  stamp: string
  /** 무료 'My 2027' 카드(성장 계획 #5). */
  card: Year2027CardData
}

// ── 달력 파일 링크 ──

/** 보관된 리포트의 .ics 링크(GET /api/year-report/[id]/ics) — ref 'all' 이면 파일 하나에 전부. */
export function yearReportIcsHref(reportId: string, ref: string): string {
  return `/api/year-report/${encodeURIComponent(reportId)}/ics?ref=${encodeURIComponent(ref)}`
}

// ── 지금 ──

export type NextUpRow =
  | {
      kind: 'span'
      anchor: string
      tone: ViewTone
      pill: string
      title: string
      sub: string
      /** your call 의 두 당김 — "어느 쪽"이 무엇인지 첫 화면에서 보이게. */
      note: string | null
      /** 지금 할 한 가지 — 5초 안에 "무슨 구간이고 뭘 하면 되나"가 보이게. 이유는 카드의 Why 에. */
      do: string
    }
  | {
      kind: 'day'
      ref: string
      label: string
      /**
       * 오늘이 아닌 날 — 그 날까지 얼마나 남았는지('In 3 weeks'), 해 밖의 날짜면 연도까지. 그 날의 한 줄
       * ('오늘 밤 …')은 그날 읽는 글이라 미리 보이는 줄에는 쓰지 않는다. 오늘이면 null(한 줄을 쓴다).
       */
      when: string | null
    }

const NOW_WORDS = {
  en: {
    today: 'Today',
    next: 'Next up',
    after: 'After that',
    until: (d: string) => `Now, until ${d}`,
    starts: (d: string) => `Next stretch, starts ${d}`,
    tomorrow: 'Tomorrow',
    inDays: (n: number) => `In ${n} days`,
    inWeeks: (n: number) => (n === 1 ? 'In 1 week' : `In ${n} weeks`),
    inMonths: (n: number) => (n === 1 ? 'In 1 month' : `In ${n} months`),
    year: (short: string, y: number) => `${short}, ${y}`,
  },
  ko: {
    today: '오늘',
    next: '다음',
    after: '그다음',
    until: (d: string) => `지금, ${d}까지`,
    starts: (d: string) => `다음 구간, ${d} 시작`,
    tomorrow: '내일',
    inDays: (n: number) => `${n}일 뒤`,
    inWeeks: (n: number) => `${n}주 뒤`,
    inMonths: (n: number) => `${n}달 뒤`,
    year: (short: string, y: number) => `${y}년 ${short}`,
  },
} as const

const dayNum = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / 86_400_000

/** 오늘 → 그 날까지 남은 때(쉬운 말). 해 밖의 날짜면 '…, 2028' 을 붙인다. */
function whenFrom(
  w: (typeof NOW_WORDS)[ViewLang],
  today: string,
  d: Pick<ViewDay, 'date' | 'dateShort'>,
  year: number | undefined
): string {
  const n = Math.round(dayNum(d.date) - dayNum(today))
  const rel =
    n <= 1
      ? w.tomorrow
      : n < 14
        ? w.inDays(n)
        : n < 56
          ? w.inWeeks(Math.round(n / 7))
          : w.inMonths(Math.round(n / 30.4))
  const y = Number(d.date.slice(0, 4))
  return year !== undefined && y !== year ? `${rel} · ${w.year(d.dateShort, y)}` : rel
}

/**
 * 보는 사람의 오늘 → 구간 한 줄 + 다가오는 날. 구간 안이면 "지금, X까지", 구간 사이(또는 해 시작
 * 전)면 다음 구간 "X 시작" — 어느 쪽이든 그 구간의 할 일이 첫 화면에 보인다. 날은 구간 줄이 있으면
 * 1개, 없으면(남은 구간이 없으면) 2개.
 */
export function nextUpRows(
  v: Pick<YearCalendarView, 'lang' | 'spans' | 'order' | 'days'> &
    Partial<Pick<YearCalendarView, 'year'>>,
  today: string
): NextUpRow[] {
  const w = NOW_WORDS[v.lang]
  const rows: NextUpRow[] = []
  const cur = v.spans.find((s) => s.from <= today && today <= s.to)
  const span = cur ?? v.spans.find((s) => s.from > today)
  if (span)
    rows.push({
      kind: 'span',
      anchor: span.anchor,
      tone: span.tone,
      pill: span.pill,
      title: span.title,
      sub: cur ? w.until(span.toLabel) : w.starts(span.fromLabel),
      note: span.note ?? null,
      do: span.do,
    })
  const up = v.order.filter((r) => v.days[r] && v.days[r].date >= today).slice(0, span ? 1 : 2)
  up.forEach((ref, i) => {
    const d = v.days[ref]
    const isToday = d.date === today
    rows.push({
      kind: 'day',
      ref,
      label: isToday ? w.today : i === 0 && !cur ? w.next : w.after,
      when: isToday ? null : whenFrom(w, today, d, v.year),
    })
  })
  return rows
}

/** 달마다 칸에서 처음 열 달 — 오늘의 달, 아니면 다가오는 첫 날의 달, 아니면 첫 달. */
export function defaultMonthKey(
  v: Pick<YearCalendarView, 'months' | 'order' | 'days'>,
  today: string
): string {
  const keys = new Set(v.months.map((m) => m.key))
  const cur = today.slice(0, 7)
  if (keys.has(cur)) return cur
  const up = v.order.map((r) => v.days[r]).find((d) => d && d.date >= today)
  if (up && keys.has(up.date.slice(0, 7))) return up.date.slice(0, 7)
  return v.months[0]?.key ?? cur
}

/** 기기의 지금 → tz 의 오늘('YYYY-MM-DD'). 알 수 없는 tz 면 UTC. */
export function todayInTz(now: Date, tz: string): string {
  try {
    const p = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now)
    const get = (t: string) => p.find((x) => x.type === t)?.value ?? ''
    return `${get('year')}-${get('month')}-${get('day')}`
  } catch {
    return now.toISOString().slice(0, 10)
  }
}
