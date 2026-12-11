/**
 * 쉬운 달력 화면 말(크롬) — ko/en 쌍. 클라이언트와 서버가 같이 쓴다(서버 전용 임포트 없음).
 *
 * 한 상태엔 한 이름: Good · Uneven · Ordinary · Take it easy · Best. 'Mixed' 는 쉬운 말 검사에서
 * 'Ordinary' 와 구분되지 않았고(cal3 clarity G2), 'Up and down' 은 세 단어라 띠 칸에서 줄이 갈리고
 * 철자가 셋으로 갈렸다(review M8) — 한 단어 'Uneven'. 'Go easy on' 은 잘못 읽혀(D8) 'Try not to'.
 * 해 · 구름 표시는 날씨가 아니라는 말을 그리드 위에 한 번만 둔다(G1 · review M9).
 *
 * 로케일은 호출부가 enabledLocale() 로 정한 값을 넘긴다(plainFor 참고) — 이 모듈은 고르지 않는다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { ActivityGroup, DayKind } from './plainTypes'

type Pair = { ko: string; en: string }

export const KIND_WORDS: Readonly<Record<DayKind, { word: Pair; title: Pair }>> = {
  best: { word: { en: 'Best', ko: '최고' }, title: { en: 'Best day', ko: '최고의 날' } },
  good: { word: { en: 'Good', ko: '좋음' }, title: { en: 'Good day', ko: '좋은 날' } },
  mixed: {
    word: { en: 'Uneven', ko: '들쭉날쭉' },
    title: { en: 'Uneven day', ko: '들쭉날쭉한 날' },
  },
  ordinary: { word: { en: 'Ordinary', ko: '보통' }, title: { en: 'Ordinary day', ko: '보통 날' } },
  easy: {
    word: { en: 'Take it easy', ko: '쉬어 가기' },
    title: { en: 'Take-it-easy day', ko: '쉬어 가는 날' },
  },
}

export const GROUP_WORDS: Readonly<Record<ActivityGroup, Pair>> = {
  work: { en: 'Getting things done', ko: '일 처리' },
  people: { en: 'People', ko: '사람' },
  learn: { en: 'Learning', ko: '배움' },
  make: { en: 'Making things', ko: '만들기' },
}

const MONTHS_EN = [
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
const DOWS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DOWS_KO = ['일', '월', '화', '수', '목', '금', '토']

/** 화면 크롬 — 키 하나에 ko/en. 문장이 숫자 · 날짜를 받으면 함수. */
const UI = {
  brandSub: { en: 'Fortune calendar', ko: '운흐름 달력' },
  prevMonth: { en: 'Previous month', ko: '이전 달' },
  nextMonth: { en: 'Next month', ko: '다음 달' },
  today: { en: 'Today', ko: '오늘' },
  month: { en: 'Month', ko: '달' },
  loadingMonth: { en: 'Reading that month…', ko: '그 달을 읽고 있어요…' },
  monthFailed: {
    en: "Couldn't load that month. Try again.",
    ko: '그 달을 불러오지 못했어요. 다시 시도해 주세요.',
  },
  outOfRange: {
    en: 'The calendar goes up to 12 months from today.',
    ko: '달력은 오늘부터 12달 앞뒤까지 볼 수 있어요.',
  },
  keyLine: { en: 'For you, not the weather.', ko: '날씨가 아니라 나에게 어떤 날인지예요.' },
  keyGood: { en: 'Good days', ko: '좋은 날' },
  keyEasy: { en: 'Take-it-easy days', ko: '쉬어 갈 날' },
  newMoon: { en: 'New moon', ko: '삭(새달)' },
  fullMoon: { en: 'Full moon', ko: '보름달' },
  seasonLegend: { en: 'Season shift', ko: '절기: 사주 달이 바뀌는 날' },
  seasonMark: { en: 'Season shift', ko: '절기' },
  dayOpenTitle: { en: 'Day reading', ko: '하루 읽기' },
  close: { en: 'Close', ko: '닫기' },
  prevDay: { en: 'Previous day', ko: '전날' },
  nextDay: { en: 'Next day', ko: '다음 날' },
  todayBadge: { en: 'TODAY', ko: '오늘' },
  readToday: { en: 'Read today in full', ko: '오늘 자세히 보기' },
  goodFor: { en: 'Good for', ko: '하기 좋은 일' },
  tryNot: { en: 'Try not to', ko: '덜 하면 좋은 일' },
  nextGood: { en: 'Next good', ko: '다음 좋은 날' },
  next7: { en: 'Next 7 days', ko: '앞으로 7일' },
  tapADay: { en: 'Tap a day', ko: '날짜를 눌러 보세요' },
  daysAfter: { en: 'The days after', ko: '그다음 날들' },
  tip: { en: 'Tip:', ko: '한 끗:' },
  smootherHours: { en: 'Smoother hours', ko: '수월한 시간' },
  hoursHidden: { en: 'Hidden: needs a birth time', ko: '출생 시각이 있어야 보여요' },
  onCalendar: { en: 'On the calendar', ko: '달력 메모' },
  nextGoodDay: { en: 'Next good day', ko: '다음 좋은 날' },
  nextGoodFromToday: { en: 'Next good day from today', ko: '오늘부터 다음 좋은 날' },
  addToCalendar: { en: 'Add to calendar', ko: '내 캘린더에 넣기' },
  askAbout: { en: 'Ask about this day', ko: '이날 물어보기' },
  googleCal: { en: 'Google Calendar', ko: 'Google 캘린더' },
  appleOutlook: { en: 'Apple or Outlook', ko: 'Apple · Outlook' },
  addNote: {
    en: "Adds an all-day note with this day's reading. No birth details go into it.",
    ko: '이날 읽기를 종일 메모로 넣어요. 출생 정보는 들어가지 않아요.',
  },
  icsSaved: {
    en: 'Calendar file saved. Open it to add the note.',
    ko: '캘린더 파일을 저장했어요. 열면 메모가 들어가요.',
  },
  whyTitle: { en: 'Why this day?', ko: '왜 이런 날일까요?' },
  whyCross: { en: 'Saju and astrology today', ko: '오늘의 사주와 점성' },
  whyCrossSaju: { en: 'Your saju today', ko: '오늘의 내 사주' },
  whyGrade: { en: 'How this day was graded', ko: '이날 등급을 매긴 방식' },
  whyTheme: { en: 'Your saju (Korean birth chart) today', ko: '오늘의 내 사주' },
  whyBackground: { en: 'In the background', ko: '배경' },
  whyNotes: { en: 'Calendar notes', ko: '달력 메모' },
  howMarks: { en: 'How the marks work', ko: '표시를 읽는 법' },
  howMarksText: {
    en: 'Each day is read by a fixed set of rules: the same birth details always give the same calendar. A mark shows how a day leans; it does not predict events.',
    ko: '하루는 정해진 규칙으로 읽어요. 같은 출생 정보면 늘 같은 달력이 나와요. 표시는 그날이 어느 쪽으로 기우는지일 뿐, 일어날 일을 말하지 않아요.',
  },
  hoursNote: {
    en: 'Smoother hours follow the saju hour cycle, which repeats every 5 days.',
    ko: '수월한 시간은 사주의 시간 주기를 따라서, 5일마다 되풀이돼요.',
  },
  zoneDiffers: {
    en: 'Your device is on a different time zone, so a date here can be up to a day ahead of or behind yours.',
    ko: '기기의 시간대가 달라서, 여기 날짜가 내 날짜보다 하루 빠르거나 늦을 수 있어요.',
  },
  pastSr: { en: 'passed', ko: '지난 날' },
  busy: { en: 'Loading', ko: '불러오는 중' },
  chartDetails: { en: 'Chart details', ko: '차트 자세히' },
  promise: {
    en: 'A reading is a tendency, not a promise.',
    ko: '읽기는 경향이지 약속이 아니에요.',
  },
  leanBright: { en: 'Leans to the brighter side.', ko: '밝은 쪽으로 조금 기울어요.' },
  leanSlow: { en: 'Leans to the slower side.', ko: '느린 쪽으로 조금 기울어요.' },
  bestDaysSub: { en: 'good days', ko: '좋은 날' },
  findGoodDay: { en: 'Find a good day for…', ko: '이런 일에 좋은 날 찾기…' },
  findNote: {
    en: 'Picked from each good day’s own “Good for” list. Upcoming days only.',
    ko: '좋은 날마다의 ‘하기 좋은 일’에서 골랐어요. 다가오는 날만요.',
  },
  monthAbout: { en: 'What the month is about', ko: '이달의 주제' },
  easyDays: { en: 'Take-it-easy days', ko: '쉬어 갈 날' },
  easyNote: {
    en: 'Days to keep plans light and pace yourself. Nothing on them is set in stone.',
    ko: '계획을 가볍게 두고 속도를 조절할 날이에요. 정해진 건 아무것도 없어요.',
  },
  noneThisMonth: { en: 'None this month.', ko: '이달엔 없어요.' },
  publicDates: {
    en: 'Moon times and holidays are public calendar dates, not readings.',
    ko: '달 시각과 공휴일은 공개된 달력 날짜이지 읽기가 아니에요.',
  },
  backgroundNote: {
    en: "These stay the same for weeks at a time or longer, so they don't make one day better than another.",
    ko: '이 줄들은 몇 주 이상 그대로라서, 어느 하루를 더 좋게 만들지는 않아요.',
  },
  biggerPicture: { en: 'Your bigger picture', ko: '내 인생 흐름 보기' },
  timeUnknownTitle: { en: 'No birth time.', ko: '출생 시각이 없어요.' },
  timeUnknownText: {
    en: 'The calendar still reads every day from the birth date and place. It leaves out what needs the time: the smoother hours of each day, the rising sign and houses on the astrology side, and the hour pillar on the saju side. Days can read a little less sharply.',
    ko: '달력은 출생 날짜와 장소로 매일을 읽어요. 시각이 필요한 것은 빼요: 하루의 수월한 시간, 점성의 상승궁과 하우스, 사주의 시주. 하루 읽기가 조금 덜 또렷할 수 있어요.',
  },
  howItWorks: {
    en: 'How this works: DestinyPal reads your saju (Korean four pillars) and your astrology chart for each day with a fixed set of rules, then compares every day with your other days in the same month. So every month has good days and take-it-easy days. A reading is a tendency, not a promise.',
    ko: '읽는 방식: DestinyPal 은 정해진 규칙으로 매일의 사주(네 기둥)와 점성 차트를 읽고, 같은 달의 다른 날과 비교해요. 그래서 어느 달이든 좋은 날과 쉬어 갈 날이 있어요. 읽기는 경향이지 약속이 아니에요.',
  },
  sampleNote: {
    en: 'This is a made-up person, so you can see how the calendar works.',
    ko: '달력이 어떻게 보이는지 보여 주려고 만든 예시 인물이에요.',
  },
  seeMine: { en: 'See my calendar', ko: '내 달력 보기' },
  whoLabel: { en: 'Whose calendar', ko: '누구의 달력' },
} as const satisfies Record<string, Pair>

export type UiKey = keyof typeof UI

export function ui(key: UiKey, locale: AppLocale): string {
  return UI[key][locale]
}

// ── 날짜 ─────────────────────────────────────────────────────────────
const parts = (iso: string): [number, number, number] =>
  iso.split('-').map(Number) as [number, number, number]

export function dowOf(iso: string): number {
  const [y, m, d] = parts(iso)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = parts(iso)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = parts(a)
  const [y2, m2, d2] = parts(b)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5)
}

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

export function monthName(m: number, locale: AppLocale): string {
  return locale === 'ko' ? `${m}월` : MONTHS_EN[m - 1]
}

export function monthShort(m: number, locale: AppLocale): string {
  return locale === 'ko' ? `${m}월` : MONTHS_EN[m - 1].slice(0, 3)
}

/** 요일 머리줄 — 일요일부터. */
export function dowHeads(locale: AppLocale): string[] {
  return locale === 'ko' ? DOWS_KO : DOWS_EN.map((d) => d.slice(0, 3))
}

export function dow3(iso: string, locale: AppLocale): string {
  return dowHeads(locale)[dowOf(iso)]
}

/** 'Fri, Dec 11' · '12월 11일 (금)'. */
export function shortDate(iso: string, locale: AppLocale): string {
  const [, m, d] = parts(iso)
  return locale === 'ko'
    ? `${m}월 ${d}일 (${DOWS_KO[dowOf(iso)]})`
    : `${DOWS_EN[dowOf(iso)].slice(0, 3)}, ${MONTHS_EN[m - 1].slice(0, 3)} ${d}`
}

/** 'Friday, December 11' · '12월 11일 금요일'. */
export function longDate(iso: string, locale: AppLocale): string {
  const [, m, d] = parts(iso)
  return locale === 'ko'
    ? `${m}월 ${d}일 ${DOWS_KO[dowOf(iso)]}요일`
    : `${DOWS_EN[dowOf(iso)]}, ${MONTHS_EN[m - 1]} ${d}`
}

/** 'Dec 11' · '12월 11일'. */
export function monthDay(iso: string, locale: AppLocale): string {
  const [, m, d] = parts(iso)
  return locale === 'ko' ? `${m}월 ${d}일` : `${MONTHS_EN[m - 1].slice(0, 3)} ${d}`
}

/** 오늘과의 거리 — 'today' · 'tomorrow' · 'in 4 days' · '2 days ago'. */
export function relDay(todayIso: string, iso: string, locale: AppLocale): string {
  const n = diffDays(todayIso, iso)
  if (locale === 'ko') {
    if (n === 0) return '오늘'
    if (n === 1) return '내일'
    if (n === -1) return '어제'
    return n > 0 ? `${n}일 뒤` : `${-n}일 전`
  }
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

/** 그날에서 다음 좋은 날까지 — 'the next day' · '3 days later'. */
export function laterWord(n: number, locale: AppLocale): string {
  if (locale === 'ko') return n === 1 ? '다음 날' : `${n}일 뒤`
  return n === 1 ? 'the next day' : `${n} days later`
}

/** 지난 날 — 바로 옆에 날짜가 있으니 'was Dec 10' 처럼 날짜를 되풀이하지 않는다. */
export function pastWord(locale: AppLocale): string {
  return locale === 'ko' ? '지난 날' : 'already passed'
}

// ── 문장 조각(숫자 · 이름을 받는 크롬) ───────────────────────────────
export const say = {
  monthTitleYear: (y: number) => String(y),
  goodDaysCount: (n: number, locale: AppLocale) =>
    locale === 'ko' ? `좋은 날 ${n}일` : `${n} good day${n === 1 ? '' : 's'}`,
  bestDayIs: (iso: string, locale: AppLocale) =>
    locale === 'ko' ? `최고의 날 ${shortDate(iso, locale)}` : `best day ${shortDate(iso, locale)}`,
  zoneTime: (zone: string, locale: AppLocale) =>
    locale === 'ko' ? `${zone} 시간` : `${zone} time`,
  legendNote: (month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `하루하루를 다른 사람이 아니라 ${month}의 내 다른 날과 비교해요. 줄(—)은 보통 날, 두드러지는 게 없는 날이에요.`
      : `Each day is compared with your other days in ${month}, not with other people. A dash is an ordinary day: nothing stands out.`,
  heroSub: (k: DayKind, month: string, locale: AppLocale) =>
    locale === 'ko'
      ? k === 'best'
        ? `${month}의 내 다른 날과 비교해 가장 높은 날이에요.`
        : `${month}의 내 다른 날과 비교했어요.`
      : k === 'best'
        ? `Your top day, compared with your other days in ${month}.`
        : `Compared with your other days in ${month}.`,
  todayEyebrow: (iso: string, locale: AppLocale) =>
    locale === 'ko' ? `오늘 · ${shortDate(iso, locale)}` : `Today · ${shortDate(iso, locale)}`,
  bestDaysTitle: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month}의 좋은 날` : `Your best days in ${month}`,
  bestDaysSub: (top: number, all: number, locale: AppLocale) =>
    locale === 'ko' ? `좋은 날 ${all}일 중 ${top}일` : `${top} of ${all} good days`,
  groupTitle: (group: string, locale: AppLocale) =>
    locale === 'ko' ? `${group}에 좋은 날` : `Good days for ${group.toLowerCase()}`,
  groupSub: (n: number, month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month}에 ${n}일` : `${n} in ${month}`,
  groupEmpty: (month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${month}의 남은 좋은 날 중엔 이 일이 없어요. 다른 걸 고르거나 다음 달을 보세요.`
      : `No good day left in ${month} lists this. Try another, or the next month.`,
  bestDayTag: (locale: AppLocale) => (locale === 'ko' ? '최고의 날' : 'best day'),
  reportEyebrow: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month} 리포트` : `${month} report`,
  reportTitle: (n: number, month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${month}의 좋은 날 ${n}일`
      : `${n} good day${n === 1 ? '' : 's'} in ${month}`,
  reportLead: (
    c: { good: number; mixed: number; ordinary: number; easy: number },
    best: string | null,
    locale: AppLocale
  ) =>
    locale === 'ko'
      ? `좋은 날 ${c.good}일, 들쭉날쭉한 날 ${c.mixed}일, 보통 날 ${c.ordinary}일, 쉬어 갈 날 ${c.easy}일이에요.${best ? ` 최고의 날은 ${best}이에요.` : ''}`
      : `${c.good} good, ${c.mixed} uneven, ${c.ordinary} ordinary and ${c.easy} take-it-easy days.${best ? ` Best day: ${best}.` : ''}`,
  addMonth: (month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${month}의 좋은 날을 내 캘린더에`
      : `Add ${month}'s good days to my calendar`,
  addMonthNote: (n: number, fromToday: boolean, month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${fromToday ? '오늘부터 ' : ''}좋은 날 ${n}일을 종일 메모로 넣어요. Google · Apple · Outlook 캘린더에서 열려요. 출생 정보는 파일에 들어가지 않아요.`
      : `${n} good day${n === 1 ? '' : 's'} ${fromToday ? 'from today on' : `in ${month}`}, as all-day notes. Works with Google, Apple and Outlook calendars. No birth details go into the file.`,
  monthSaved: (n: number, locale: AppLocale) =>
    locale === 'ko'
      ? `좋은 날 ${n}일을 캘린더 파일로 저장했어요.`
      : `Saved ${n} good day${n === 1 ? '' : 's'} as a calendar file.`,
  monthWhy: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month}은 왜 이렇게 읽힐까요?` : `Why does ${month} read this way?`,
  zoneFooter: (zone: string, locale: AppLocale) =>
    locale === 'ko'
      ? `날짜와 시각은 태어난 곳인 ${zone} 시간을 따라요.`
      : `Dates and hours follow ${zone} time, where you were born.`,
  hoursValue: (hours: string, zone: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${hours} 무렵 (태어난 곳 ${zone} 시간)`
      : `around ${hours} (${zone} time, where you were born)`,
  askCaption: (credits: number, locale: AppLocale) =>
    locale === 'ko'
      ? `상담 채팅이 이 질문을 채운 채 열려요. 보내기 전에 고칠 수 있어요. 질문 하나에 ${credits}크레딧을 써요.`
      : `Opens the counselor chat with this question filled in. You can edit it before sending. Each question uses ${credits} credit${credits === 1 ? '' : 's'}.`,
}
