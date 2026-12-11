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

export type PlainEventKind = 'new' | 'full' | 'season' | 'holiday'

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

export interface PlainWhy {
  /** 사주 × 점성 — 그날 사실 문장들(renderDayCross.why, 등급 줄 제외). */
  cross: string[]
  /** 점성 쪽 접촉 문장이 있나 — 없으면 머리를 'Your saju today' 로. */
  crossSky: boolean
  /** 등급 — '이달 다른 날과 비교' + '대부분 사주에서'(+ 결 · 기울기). */
  grade: string[]
  /** 그날 사주 테마 한 줄 + 'Good for / Try not to 는 대부분 이 테마에서'. */
  theme: string[]
  /** 배경(10년 · 올해 · 이달) — 날마다 같은 줄. */
  background: PlainRow[]
  /** 달 · 절기 · 식(蝕) 메모. */
  notes: string[]
  /** 'Chart details' — 한자 · 용어 · 기호(사주를 아는 독자용). */
  details: PlainRow[]
}

export interface PlainDay {
  d: number
  iso: string
  k: DayKind
  /** 들쭉날쭉한 날만 — 점수 밴드가 어느 쪽으로 기우는지. */
  lean: 'bright' | 'slow' | null
  /** 0..100 월 안 상대 점수 — 목록 정렬용(화면엔 숫자를 쓰지 않는다). */
  score: number
  /** 시트 한 줄(day cross v2). */
  line: string
  /** 그 아래 작은 출처 표시(쉬운 이름). 없으면 ''. */
  caption: string
  good: PlainGood[]
  /** 'Try not to …' 뒤에 붙는 동사구. */
  tryNot: string[]
  tip: string | null
  /** 'around 7:30 am – 11:30 am' — 2칸 미만 · 출생시각 미상이면 null. */
  hours: string | null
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
  /** 리포트 'Chart details'. */
  details: PlainRow[]
}

export interface PlainCalendarModel {
  locale: AppLocale
  /** 출생지 존 기준 오늘 'YYYY-MM-DD' — 서버가 정한다(하이드레이션 일치). */
  todayIso: string
  /** 출생지 IANA 존 — 탭을 자정 넘어 열어 두면 화면이 이 존으로 오늘을 다시 본다. */
  timeZone: string
  /** 'Seoul' — '(Seoul time)' 에 쓰는 존 도시. */
  zone: string
  timeUnknown: boolean
  /** 예시 화면(/calendar/preview) — 만든 사람이라는 안내를 붙인다. */
  sample: boolean
  /** 상단 오른쪽 한 줄 — 'Sample · Feb 9, 1995 · 6:40 AM'. */
  who: string
  months: PlainMonth[]
  /** 이동 가능한 달 범위(오늘 ±12달) 'YYYY-MM'. */
  minYm: string
  maxYm: string
}
