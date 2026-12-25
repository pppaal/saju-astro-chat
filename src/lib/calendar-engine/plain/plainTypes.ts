/**
 * 쉬운 달력(Fortune calendar v2) 모델 — 서버가 만들고(buildPlainMonth) 클라이언트가 그린다.
 *
 * 문장은 서버가 해석한 로케일(enabledLocale)로 *이미 렌더된* 문자열이다. 오늘과의 거리('in 2
 * days', 'was Dec 10')처럼 오늘에 따라 달라지는 말만 클라이언트가 todayIso(서버가 출생지 존으로
 * 정한 날짜)로 붙인다 — 그래서 서버 렌더와 첫 하이드레이션이 같은 글을 낸다.
 *
 * 순수 타입 파일 — 서버 전용 임포트가 없다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'

/** 하루 한 표시 — 톤(+결)에서만 정한다(밴드 마크가 아니라). */
export type DayKind = 'best' | 'good' | 'mixed' | 'ordinary' | 'easy'

/** 'Find a good day for' 묶음 — 엔진 행동 풀의 자기 말에서. 돈·건강 묶음은 없다. */
export type ActivityGroup = 'work' | 'people' | 'learn' | 'make'

export interface PlainGood {
  /** 시트에 보이는 말(Good for). */
  t: string
  /** 묶음 — 없으면 null(쉬기·속도 같은 항목). */
  g: ActivityGroup | null
  /** 그날 등급에서 온 줄(lead) — 목록의 '하루 한 활동'을 고를 때는 테마 줄을 먼저 쓴다. */
  band: boolean
}

/** `day`: a date everybody knows that is no day off ('Christmas Eve'). Never called a public holiday. */
export type PlainEventKind = 'new' | 'full' | 'season' | 'holiday' | 'day'

export interface PlainEvent {
  /** 그 달 날짜 1..31. */
  d: number
  kind: PlainEventKind
  /** 짧은 이름 — 'New moon' · 'Christmas'. 칸·범례에 쓴다. */
  label: string
  /** 한 문장 — 'New moon at 9:52 am (Seoul time)' · 'Christmas Day · US public holiday'. */
  text: string
}

export interface PlainRow {
  label: string
  text: string
}

/** 크기 띠(고정 — Big ≥ 4 · Medium ≥ 2.5 · Small) + 방향. 섞인 묶음(push-pull)은 size null. */
export type ReasonTag = { size: 'big' | 'medium' | 'small' | null; dir: 'lift' | 'pull' | 'mix' }

/**
 * 그날 점수 상위 8 신호를 같은 뜻끼리 묶은 이유 하나(cal4 plan §3 · rules.mjs).
 * 쉬운 말만 — 한자 · 한글 용어는 싣지 않는다.
 */
export interface PlainReason {
  /** 안정 키 — 화면이 같은 이유를 두 번 그리지 않게. */
  key: string
  system: 'saju' | 'astrology'
  /** 카드 글(첫 줄 · 점성 줄은 짧은 이름, 둘째 줄은 이름 + 영역). */
  text: string
  /** 접힘(What set the mark) 글. */
  long: string
  /** 'around 1:20 pm' · 'late morning' · 'all day'. */
  when?: string
  /** 누구에게나 같은 하늘의 일(밝은 별 · 빈 달 · 택일 하늘) — 내 차트와의 접촉이 아니다. */
  everyone?: true
  /** 한 줄 뜻 — 카드 첫 사주 줄 · 점성 줄에만. */
  mean?: string
  /** 'Counted 5 ways: …' — 둘 이상 묶였을 때만(접힘). */
  ways?: string
  tag: ReasonTag
  /** 접힘 막대 길이(같은 고정 척도) — 숫자로 쓰지 않는다. */
  lift: number
  pull: number
}

export interface PlainEvidence {
  /**
   * 표시(mark)에서 — 위 8 신호의 부호 합과도, 표시와도 맞아야 한다(verdictOk — 테스트가 본다).
   * 좋은 날인데 합이 거의 같거나 내림이 크면(표시는 그달 곡선이라) 'even'+curveHigh · 'pullsHigh',
   * 쉬어 가는 날인데 올림이 크면 'even'+curveLow · 'liftsLow' — 카드가 스스로와 어긋나지 않게.
   */
  verdict:
    | 'lifts'
    | 'pulls'
    | 'even'
    | 'swing'
    | 'swingSmall'
    | 'liftsMid'
    | 'pullsMid'
    | 'liftsLow'
    | 'pullsHigh'
  verdictSub?: 'pullsBigger' | 'liftsBigger' | 'curveHigh' | 'curveLow'
  /** 위 8 의 + 합 · − 합(절댓값) — 카드 막대(고정 척도 26). */
  balance: { lift: number; pull: number }
  /**
   * 카드 '내 사주에서' — 많아야 셋(판정이 양쪽을 말하는 날, 빠진 쪽이 셋째 줄로). 첫 줄은 그날
   * 문장의 사주 사실.
   */
  saju: PlainReason[]
  /** 카드 '점성에서' — 위 8 안의 가장 높은 점성 항목. 없으면 null. */
  astro: PlainReason | null
  /** astro 가 null 일 때 — 그날 접촉이 작아서인지(small), 접촉이 아예 없어서인지(none). */
  astroNone?: 'small' | 'none'
  /**
   * 사주 몫(1–10, 점성이 셌으면 1–9)과 그 문장 'About 9 of 10 parts saju, 1 part astrology.'.
   * 화면 위쪽은 sajuParts 로 10점 막대('What set today: Korean saju ●●●●●●●●●○ planets')를 그리고,
   * 문장(방향 덧말 포함)은 접힘 'How the mark was set' 에만 둔다.
   */
  share: { sajuParts: number; text: string }
  /**
   * 하루 한 문장 'Why:' — 이 카드가 이미 고른 사주 줄 하나(saju = this.saju 의 자리, 사주 줄이
   * 없으면 -1)와 점성 줄(astro = this.astro 를 썼나)을 말 표(dayEvidenceWords becauseWords)로
   * 옮긴 것(22 낱말 이하). 새 판단이 아니다 — 고른 줄의 크기 · 방향 띠(tag)를 그대로 말한다.
   * 두 체계가 '맞는다'고 하지 않는다.
   */
  because: {
    text: string
    saju: number
    astro: boolean
    /**
     * 압축 달력의 'Why:' 한 문장 — text 와 같은 줄(saju · astro)에서 더 큰 쪽 절 하나만(같은 크기에
     * 올림 · 내림이면 둘 다), 점성이 셀 만큼 크지 않다는 꼬리는 뺀다. 새 판단이 아니다. 없으면
     * 화면이 text 를 쓴다(옛 캐시 행).
     */
    short?: string
  }
  /** 위 8 의 모든 묶음 — 사주(큰 것부터) 다음 점성(순위대로). */
  groups: PlainReason[]
  /** 'Where each one lands' — 4-in-10 기준율은 여기에만. */
  agree: string[]
  /** 'Also in the planets (not counted)' — 점수에 들지 않은 그날 정확한 접촉. */
  also: string[]
}

export interface PlainWhy {
  /** 등급 — '이달 다른 날과 비교'(곡선). 사주 · 점성 몫은 ev.share 한 문자열에서. */
  grade: string[]
  /** 'Good for / Try not to 는 대부분 그날 사주 주제에서' 한 줄. */
  theme: string[]
  /** 배경(10년 · 올해 · 이달) — 날마다 같은 줄. */
  background: PlainRow[]
  /** 달 · 절기 · 식(蝕) 메모. */
  notes: string[]
  /**
   * Always empty. The page before the thirteen kinds reads its length on every day, and a tab that was open
   * during the release asks this server for months. It can go once no such tab is left.
   */
  details: []
}

/**
 * What a day is about: one of thirteen kinds, the same for everybody (dayKindRules.ts). Not DayKind, that is
 * the mark of a day (best, good, easy …).
 */
export type KindId =
  | 'date'
  | 'family'
  | 'friends'
  | 'work'
  | 'project'
  | 'favor'
  | 'talk'
  | 'chores'
  | 'paper'
  | 'study'
  | 'sport'
  | 'travel'
  | 'rest'
/**
 * What Western astrology says about one kind on one date.
 * help, against: an angle that counts. mixed: a good and a hard one, nothing counts. place: the Moon is in the
 * house, without an angle that counts. short: it is there for less than half of the day. touch: an angle that
 * is named and not counted. night: only before 6 am. unknown: it depends on the unknown birth time or place.
 * none: nothing at all.
 */
export type SkyWord =
  | 'help'
  | 'against'
  | 'mixed'
  | 'place'
  | 'short'
  | 'touch'
  | 'night'
  | 'unknown'
  | 'none'

/** One line of a day with its own because (dayActs.ts). */
export interface DayAct {
  /** 'Ask for the favor …' — an order, never a forecast. */
  text: string
  /**
   * What it means and why, the day's name in it: 'Family needs more patience: it’s a Rat day, …'. A small
   * thing has no reason of its own and takes the one of the mark. '': there is none with a name.
   */
  why: string
  /**
   * The same because for the day window, where `mark` stands above the rows and has named the day. null:
   * `mark` says it already, so the row stands alone. Missing: the window shows `why`.
   */
  short?: string | null
  /** The kind of thing the line belongs to. Links and rows stored before the thirteen kinds have none. */
  kind?: KindId | 'any'
}
/** What to do and what to leave. The row on the side of the mark leads. */
export interface DayActs {
  lead: 'do' | 'leave'
  do: DayAct | null
  leave: DayAct | null
  /**
   * Why the day has its mark, or on a day without one what evens out. null: a day without a mark about which
   * nothing sure can be said (birth time unknown).
   */
  mark: string | null
  /**
   * PlainEvidence.groups[].key of the reasons named above, so that the fold shows the same ones first and
   * never seems to know nothing about them.
   */
  keys?: string[]
  /**
   * What the day is called, by its kind: 'Good day for family' · 'Best day for a date' · 'Family plans:
   * another day'. Rows stored before the thirteen kinds have none on a day to take it easy.
   */
  title?: string
  /** Under the title of a day to take it easy that is called 'Good day for rest': 'Big plans: another day'. */
  under?: string
  /**
   * The one kind of the day (dayKindPick.ts). `any`: a sun day on which no kind has a reason. Everything from
   * here to `words` is missing in rows and links stored before the thirteen kinds: then the page shows the day
   * without a picture and never guesses a kind.
   */
  kind?: KindId | 'any'
  /**
   * The side of the kind: `leave` crosses the picture out. Rest is never crossed out: on a day to take it easy
   * it stays `do`, while `lead` is `leave`.
   */
  side?: 'do' | 'leave'
  /** Under 19: `date` is a close friend and `work` is school, with other pictures. */
  young?: true
  /** Why this kind, from Korean astrology, or that there is nothing on it. */
  sajuWhy?: string
  /** The same from Western astrology. It names the planet and the minute the picker used. */
  skyWhy?: string
  skyState?: SkyWord
  /** Another kind Western astrology speaks about that day, when it has no reason for this one. */
  skyExtra?: string
  /** Which of the two has a reason for the kind: 'Based on: Korean astrology · Western astrology'. */
  basis?: 'both' | 'saju' | 'sky' | 'none'
  /** One small line under the two reasons: a rule of our own, or that neither one names a thing. */
  note?: string
  /** Three things that belong to the kind: 'golf' · 'the gym' · 'a hike'. */
  words?: string[]
  /**
   * The best day only: the day to take when it can't be this one ('Can’t make it that day? Take Sunday the
   * 24th.'). The page shows it only while both days are still to come.
   */
  next?: { iso: string; text: string }
}
/** One of 'Your four signs': 'Work' · 'Rabbit' · 'birth month'. */
export interface SignRow {
  part: string
  animal: string
  from: string
  /** Name of the drawing ('rabbit'), the same in both languages. */
  art: string
}
/** Who the reader is: the same in every month, but for the age. */
export interface MonthKey {
  /** The line under the birthday. null: the birth element depends on the unknown hour. */
  who: { text: string } | null
  signs: SignRow[]
  /** The name of the element that is best for the reader ('Water'). Missing when the unknown hour decides it. */
  best?: string
  /** Birth time unknown: when the saju day turns on the birth date, and what to do about it. */
  turn?: string
  /** Born near the start of a year: why the animal of the birth year is not the one the reader may know. */
  year?: string
  /** The two helper animals; empty when the unknown hour could change them. */
  helpers: string[]
  /** 'Sun in Taurus, Moon in Aquarius and Cancer rising'. Without a birth time only what is sure. */
  west?: string
}

/**
 * The kind of a day that was sent to somebody (shareCalendar.ts, kept in the link). The picture is chosen by
 * `kind`, `side` and `young`, `title` is its name in the language of the sender.
 */
export interface SharedAct {
  /** 'any': a sun without one kind. */
  kind: KindId | 'any'
  /** 'leave': the day is a better one to leave this out. */
  side: 'do' | 'leave'
  /** 'Good day for a date' */
  title: string
  /** Only where people under 19 have another picture and name: a close friend, school. */
  young?: true
}

/** What somebody can need a day for (dayPurpose.ts). `friend` and `school`: under 19. */
export type PurposeId =
  | 'date'
  | 'friend'
  | 'talk'
  | 'ask'
  | 'interview'
  | 'school'
  | 'family'
  | 'start'
  | 'sport'
  | 'travel'
/** One date of the list, with its reason. */
export interface PurposeDay {
  d: number
  /** 'It’s the day of the Rat, a close match for your birth-day Ox (love).' */
  why: string
  /**
   * The start of a short sentence for a date whose reason stands in the list already ('Also a Rat day'). The
   * page adds what is different about this one (calendarView.purposeAnswer).
   */
  again?: string
  /** A second reason, from the other system: 'In Western astrology: …'. */
  more?: string
  /** The calendar itself calls the day by this thing ('Good day for family'). */
  own?: true
}
/** 'A first date': the days that suit it, the best first, and the days that speak against it. */
export interface DayPurpose {
  id: PurposeId
  /** Which of the thirteen pictures it has. */
  kind: KindId
  /** 'Exercise' */
  label: string
  /** 'golf · gym · hiking': more words for the same thing, under the label. */
  hint?: string
  /** Said when no date of the month is left and more about the birth would help: 'Add your birth time …'. */
  empty?: string
  days: PurposeDay[]
  not: PurposeDay[]
}

export interface PlainDay {
  d: number
  iso: string
  k: DayKind
  /** 0..100 월 안 상대 점수 — 목록 정렬용(화면엔 숫자를 쓰지 않는다). */
  score: number
  /** 시트 한 줄(day cross v2). */
  line: string
  /**
   * line 을 영역(area)과 나머지 글(rest)로 나눈 것 — 압축 달력의 Today 카드 · 시트가 rest 만 쓴다.
   * line 의 틀('Your saju brings up … today:')을 버린 같은 글이다. 틀이 없는 줄(조용한 날 ·
   * 테마 대체 줄)은 없다. 없으면 화면이 line 을 정규식으로 자른다(옛 캐시 행).
   */
  lineParts?: { area: string; rest: string }
  /**
   * 할 일 하나 · 그만둘 일 하나, 저마다의 이유(dayActs.ts) — 화면 · 공유 · 달력 메모가 이것을 먼저 쓴다
   * (dayAnswer). 없으면(옛 캐시 행, 근거가 없는 날, 출생시각 미상이라 확실한 이유가 없는 날) 화면이
   * lineParts · ev.because 로 되돌아간다.
   */
  acts?: DayActs
  /** 'Why this mark' 카드 — 한 줄 바로 아래(캡션을 대신한다). 셀에 근거가 없으면 null. */
  ev: PlainEvidence | null
  good: PlainGood[]
  /** 'Try not to …' 뒤에 붙는 동사구. */
  tryNot: string[]
  tip: string | null
  /**
   * 'around 7:30 am – 11:30 am' — 2칸 미만이면 null. 출생시각 미상이면 도움 되는 오행이 모든 출생
   * 시각에서 같을 때만(natalBalanceStability) 보이고, 아니면 null(화면이 'Depends on your birth
   * hour' 를 쓴다).
   */
  hours: string | null
  /** The elements of each stretch in `hours`, in the same order: [['Water', 'Wood']]. */
  hoursOf?: string[][]
  why: PlainWhy
  /** 달력에 넣을 종일 메모(.ics · Google) — 출생 정보는 들어가지 않는다. */
  note: { title: string; lines: string[] }
  /** 상담사 입력창에 미리 채울 질문(자동 전송하지 않는다). */
  ask: string
}

export interface PlainSegment {
  from: number
  to: number
  /** 'Dec 1–6' · 'From Dec 7' · 'All of Dec'. */
  label: string
  /** 'Learning and alone time'. */
  theme: string
}

export interface PlainMonth {
  ym: string
  y: number
  m: number
  /** 그 달 날 수. */
  len: number
  /** 1일의 요일(0 = 일). */
  firstDow: number
  /** 'December'. */
  name: string
  counts: { good: number; mixed: number; ordinary: number; easy: number }
  /** 최고의 날(좋은 톤인 날만). 없으면 null. */
  best: number | null
  segs: PlainSegment[]
  /** 절기로 사주 달이 바뀌는 날 — 리포트 줄. */
  shift: { d: number; text: string } | null
  events: PlainEvent[]
  days: PlainDay[]
  /** 리포트 '왜' — 배경 줄(10년 · 올해 · 이달). */
  background: PlainRow[]
  /**
   * 'Your chart in plain words' — 본명이라 날마다 같다(그래서 하루가 아니라 달에 한 번).
   * 본명 입력이 없으면 null.
   */
  chart: { rows: PlainRow[]; note: string } | null
  /** 나는 누구고 이 달의 좋은 날은 무엇이 같은가(dayActs.monthKey). 본명 입력이 없으면 없다. */
  key?: MonthKey
  /**
   * 'What do you need a day for?' — 이 달의 날짜 가운데 그 일에 맞는 날(dayPurpose.ts). 오늘과 무관하게 다
   * 담고, 화면이 지난 날을 빼고 앞에서 셋까지 고른다. 본명 입력이 없으면 없다.
   */
  purposes?: DayPurpose[]
}

/**
 * 하루 기준(date basis) — 화면 문구와 시계 고르기('Change')가 읽는다. 판단은 서버(resolveDayZone).
 *  - 'born': 하루를 세는 존 = 태어난 곳(지금 있는 곳도 같거나, 보는 사람이 태어난 곳을 골랐다).
 *  - 'here': 하루를 세는 존 = 지금 있는 곳(태어난 곳과 다르다).
 */
export interface PlainDayBasis {
  /** 보는 사람이 고른 기준(쿠키). */
  basis: 'here' | 'birth'
  /** 하루를 세는 존이 어느 쪽인가 — 문구('where you are now' / 'where you were born')를 고른다. */
  role: 'here' | 'born'
  /** 태어난 곳 IANA · 도시('Seoul'). 출생 차트는 늘 여기. */
  birthZone: string
  birthCity: string
  /** 지금 있는 곳(가장 나은 추정) IANA · 도시. 모르면 태어난 곳. */
  hereZone: string
  hereCity: string
  /** 서버가 '지금 있는 곳'을 정한 날것 값(쿠키 · 헤더) — 브라우저가 자기 Intl 값과 비교한다. */
  hereInput: string | null
  /** hereZone 의 옛 이름(tzdata 링크) — 브라우저가 옛 이름을 내도 같은 곳으로 본다. */
  hereAliases?: string[]
  /** 지금 있는 곳이 태어난 곳과 다른가 — 'Change' 를 보인다. */
  canSwitch: boolean
}

export interface PlainCalendarModel {
  locale: AppLocale
  /** 하루를 세는 존 기준 오늘 'YYYY-MM-DD' — 서버가 정한다(하이드레이션 일치). */
  todayIso: string
  /**
   * 하루를 세는 IANA 존(기본 지금 있는 곳, 고르면 태어난 곳) — 탭을 자정 넘어 열어 두면 화면이 이
   * 존으로 오늘을 다시 본다. 다른 달 fetch 는 이 존을 `vtz` 로 실어 같은 기준으로 받는다.
   */
  timeZone: string
  /** 'Seoul' — '(Seoul time)' 에 쓰는 존 도시. */
  zone: string
  /** 하루 기준 — 문구 · 시계 고르기. */
  dayBasis: PlainDayBasis
  timeUnknown: boolean
  /**
   * 출생시각 미상일 때 도움 되는 오행이 모든 출생 시각에서 같은가(natalBalanceStability) —
   * 같으면 수월한 시간을 보이고, 다르면 페이지 메모가 '대략적인 안내'라고 덧붙인다.
   * 시각을 알면 true.
   */
  balanceStable: boolean
  /** 예시 화면(/calendar/preview) — 만든 사람이라는 안내를 붙인다. */
  sample: boolean
  /** 상단 오른쪽 한 줄 — 'Sample · Feb 9, 1995 · 6:40 AM'. */
  who: string
  /**
   * 설(음력 1월 1일) 기준 띠(EN 이름) — 화면 풀이(plainGloss)가 엔진의 'your birth-year Pig' 를
   * 이 띠와 같을 때만 'your zodiac animal (Pig)' 로, 다르면(입춘과 설 사이 출생) 'your birth-year
   * animal (Pig)' 로 쓴다. 판정과 무관하다. 모르면 없다(그러면 늘 'birth-year animal').
   */
  lunarYearAnimal?: string
  months: PlainMonth[]
  /** 이동 가능한 달 범위(오늘 ±12달) 'YYYY-MM'. */
  minYm: string
  maxYm: string
}
