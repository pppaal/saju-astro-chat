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
import { josa } from '@/lib/utils/josa'
import { ordinalEn } from '../ordinal'
import type { DayKind, PlainEvidence, ReasonTag, SignTie } from './plainTypes'

// 화면 풀이(압축 달력) — 그리는 곳이 plainWords 하나만 가져오게 다시 내보낸다.
import { zoneLabel } from './plainGloss'

export { gloss, glossEn, glossKo, tagGlossEn, GLOSS_RULES } from './plainGloss'
export { zoneLabel }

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
  prevMonth: { en: 'Previous month', ko: '이전 달' },
  nextMonth: { en: 'Next month', ko: '다음 달' },
  today: { en: 'Today', ko: '오늘' },
  month: { en: 'Month', ko: '달' },
  loadingCalendar: { en: 'Loading…', ko: '불러오는 중…' },
  loadingMonth: { en: 'Reading that month…', ko: '그 달을 읽고 있어요…' },
  monthFailed: {
    en: "Couldn't load that month. Try again.",
    ko: '그 달을 불러오지 못했어요. 다시 시도해 주세요.',
  },
  outOfRange: {
    en: 'The calendar goes up to 12 months from today.',
    ko: '달력은 오늘부터 12달 앞뒤까지 볼 수 있어요.',
  },
  newMoon: { en: 'New moon', ko: '삭(새달)' },
  fullMoon: { en: 'Full moon', ko: '보름달' },
  seasonMark: { en: 'Season shift', ko: '절기' },
  dayOpenTitle: { en: 'Day reading', ko: '하루 읽기' },
  close: { en: 'Close', ko: '닫기' },
  prevDay: { en: 'Previous day', ko: '전날' },
  nextDay: { en: 'Next day', ko: '다음 날' },
  goodFor: { en: 'Good for', ko: '하기 좋은 일' },
  tryNot: { en: 'Try not to', ko: '덜 하면 좋은 일' },
  tip: { en: 'Tip:', ko: '한 끗:' },
  // 출생시각 미상 + 도움 되는 오행이 시각에 따라 바뀐다 — 시간을 '숨긴' 게 아니라 정할 수 없다.
  hoursDepends: {
    en: 'The best hours depend on your birth hour.',
    ko: '좋은 시간은 출생 시각에 따라 달라요.',
  },
  addIt: { en: 'Add it', ko: '추가하기' },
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
  // ── 공유(성장 계획 #5) — /r/{token} 링크. 표시 · 한 줄만, 이름 · 출생 정보 · 주소창의 출생 쿼리는 없다 ──
  shareMonth: { en: 'Share my month', ko: '이달 공유하기' },
  shareDay: { en: 'Share this day', ko: '이날 공유하기' },
  shareMaking: { en: 'Making a link…', ko: '링크를 만드는 중…' },
  shareCopied: { en: 'Link copied.', ko: '링크를 복사했어요.' },
  shareFailed: {
    en: "Couldn't make a link. Try again.",
    ko: '링크를 만들지 못했어요. 다시 시도해 주세요.',
  },
  // 링크는 만들었는데 공유 시트 · 복사가 막혔을 때(iOS Safari 는 기다린 뒤의 공유를 막는다) — 링크를 보여 주고
  // 새로 누르면 복사한다.
  shareLinkReady: { en: 'Your link is ready:', ko: '링크가 준비됐어요:' },
  shareCopyLink: { en: 'Copy link', ko: '링크 복사' },
  // ── 한 줄 아래: 'Why:' 한 문장(근거 카드는 'More about this day' 접힘 안 'Reasons in detail') ──
  whyLine: { en: 'Why:', ko: '이유:' },
  // A day without a mark has a name of its own ('A day to speak up'), and this sentence is not the reason of it.
  whyNoMark: { en: 'Why no mark:', ko: '표시가 없는 이유:' },
  // 오늘에도 다른 날에도 맞게 — 'that day' 를 붙이지 않는다(오늘 패널에서 'that day' 로 읽혔다, 리뷰 P13b).
  evNoAstro: {
    en: 'Nothing from Western astrology counted',
    ko: '점성은 점수에 들지 않았어요',
  },
  evNotInMark: { en: 'Not in the mark', ko: '표시에 안 들어감' },
  evNoAstroSmall: {
    en: 'Its contacts with your birth chart were too small to move the mark.',
    ko: '내 차트와의 접촉이 너무 작아 표시를 움직이지 못했어요.',
  },
  evNoAstroNone: {
    en: 'No planet touched your birth chart closely enough.',
    ko: '내 차트에 충분히 가까이 닿은 행성이 없었어요.',
  },
  howDecides: { en: 'How the calendar decides', ko: '달력이 정하는 방식' },
  zoneDiffers: {
    en: 'Your device is on a different time zone, so a date here can be up to a day ahead of or behind yours.',
    ko: '기기의 시간대가 달라서, 여기 날짜가 내 날짜보다 하루 빠르거나 늦을 수 있어요.',
  },
  clockChange: { en: 'Change', ko: '바꾸기' },
  clockChangeLabel: {
    en: 'Change which clock the calendar uses',
    ko: '달력이 쓰는 시계 바꾸기',
  },
  clockTitle: {
    en: 'Which clock should your calendar use?',
    ko: '달력은 어느 곳의 시계를 쓸까요?',
  },
  clockDone: { en: 'Done', ko: '완료' },
  clockCancel: { en: 'Cancel', ko: '취소' },
  clockUpdating: { en: 'Updating your calendar…', ko: '달력을 새로 맞추는 중…' },
  clockFailed: {
    en: "Couldn't change the clock. Cookies may be turned off in this browser.",
    ko: '시계를 바꾸지 못했어요. 이 브라우저에서 쿠키가 꺼져 있을 수 있어요.',
  },
  pastSr: { en: 'passed', ko: '지난 날' },
  busy: { en: 'Loading', ko: '불러오는 중' },
  /** 기술 접힘 — 만세력 · 천문력과 맞춰 볼 수 있는 줄(EN 은 쉬운 말만, 한자 · 로마자 · 점수 없이). */
  chartDetails: { en: 'For checking against an almanac', ko: '만세력과 맞춰 보기' },
  promise: {
    en: 'A reading is a tendency, not a promise.',
    ko: '읽기는 경향이지 약속이 아니에요.',
  },
  // 출생시각 미상 — 페이지에 차분한 메모 하나(시트마다 상자를 달지 않는다, cal4 plan §5).
  // 시각이 없다고 날이 나빠지지 않는다 — 덜 정확할 뿐이라고만 말한다.
  tuNoteTitle: {
    en: 'No birth time? Your calendar still works.',
    ko: '출생 시각이 없어도 달력은 그대로 쓸 수 있어요.',
  },
  tuNoteText: {
    en: "We read each day from your birth date and place: the signs of your birth year, month and day, and where the planets were on your birthday. What needs the exact clock is left out: your rising sign, houses, the Moon's exact spot and the sign of your birth hour. A few days could move one step (say, from Good to no mark) once you add your time.",
    ko: '출생 날짜와 장소로 매일을 읽어요: 사주 네 기둥 중 셋, 그리고 태어난 날의 행성 자리. 정확한 시각이 필요한 것은 빼요: 상승궁, 하우스, 달의 정확한 자리, 사주의 시주. 시각을 넣으면 며칠은 한 단계(예: 좋음에서 표시 없음으로) 바뀔 수 있어요.',
  },
  tuNoteUnstable: {
    en: "Your chart's balance depends on your birth hour, so treat the marks as a rough guide until you add your time.",
    ko: '내 차트의 균형이 출생 시각에 따라 달라서, 시각을 넣기 전까지는 표시를 대략적인 안내로 봐 주세요.',
  },
  addBirthTime: { en: 'Add your birth time', ko: '출생 시각 추가하기' },
  howItWorks: {
    en: 'How this works: DestinyPal reads your saju (Korean four pillars) and your astrology chart for each day with a fixed set of rules, then compares every day with your other days in the same month. So every month has good days and take-it-easy days. A reading is a tendency, not a promise.',
    ko: '읽는 방식: DestinyPal 은 정해진 규칙으로 매일의 사주(네 기둥)와 점성 차트를 읽고, 같은 달의 다른 날과 비교해요. 그래서 어느 달이든 좋은 날과 쉬어 갈 날이 있어요. 읽기는 경향이지 약속이 아니에요.',
  },
  // 성장 계획 #2 — 달력 → 무료 2027 미리보기(달력 아래 · 하루 시트). 판매 플래그가 켜졌을 때만.
  yearLink: {
    en: 'See your 2027. The first part is free.',
    ko: '나의 2027년 보기. 앞부분은 무료예요.',
  },
  // ── 압축 달력(K1r2r3) ──
  // 표시 없는 두 종류(mixed · ordinary)의 이름 — 엔진 등급 'an in-between day for you in {M}' 이
  // 둘 다에 같은 말이다. mixed 는 시트가 'The day can swing.' 을 덧붙인다(엔진 판정 swing 의 꼬리).
  inBetween: { en: 'In-between day', ko: '중간인 날' },
  keyAria: { en: 'Key', ko: '표시 설명' },
  keyNone: { en: 'No mark: in-between', ko: '표시 없음: 중간' },
  tapWhy: { en: 'Tap a day to see why.', ko: '날짜를 누르면 이유가 보여요.' },
  /** 지난 날을 열었을 때 등급 줄의 첫 말. */
  pastDay: { en: 'Past day', ko: '지난 날' },
  /** 할 일 · 그만둘 일 줄의 아이콘 이름(화면 읽기용). */
  rowDo: { en: 'Do', ko: '할 일' },
  rowLeave: { en: 'Careful', ko: '조심할 일' },
  /** 네 자리(YourSigns) — 한 줄 이유가 부르는 'work sign' 이 무엇인지 한 번 설명한다. */
  signsWhat: {
    en: 'In Korean astrology every year, month, day and hour has an animal. The ones you were born under stand for parts of your life.',
    ko: '사주에서는 해, 달, 날, 시마다 동물이 하나씩 있어요. 내가 태어난 때의 동물들이 내 삶의 부분을 하나씩 맡아요.',
  },
  signsHow: {
    en: 'Each day has an animal too. Good match or bad match, that part of your life comes up.',
    ko: '하루하루에도 동물이 있어요. 내 동물 하나와 잘 맞거나 안 맞으면, 그 부분 얘기가 나와요.',
  },
  everyReason: { en: 'Reasons in detail', ko: '이유 자세히' },
  moreAbout: { en: 'More about this day', ko: '이 날 더 보기' },
  alsoGood: { en: 'Also good for', ko: '이것도 하기 좋아요' },
  alsoNot: { en: 'Also try not to', ko: '이것도 덜 하면 좋아요' },
  markSet: { en: 'How the mark was set:', ko: '표시를 매긴 방식:' },
  /** A day whose hours are all alike for this birthday. */
  /** The reader's own row in the table of the fold: 'You · Wood · held back by Metal'. */
  you: { en: 'You', ko: '나' },
  hoursNone: {
    en: 'No hours stand out on this day.',
    ko: '이날은 특별히 좋은 시간이 따로 없어요.',
  },
  hoursDates: { en: 'Hours and dates', ko: '시간과 날짜' },
  groupSaju: { en: 'Korean astrology (saju)', ko: '사주' },
  groupAstro: { en: 'Western astrology', ko: '서양 점성' },
  addDay: { en: 'Add this day to my calendar', ko: '이날을 내 캘린더에 넣기' },
  backToday: { en: 'Back to today', ko: '오늘로 돌아가기' },
  howCalendar: { en: 'How this calendar works', ko: '이 달력이 읽는 방식' },
  // 예시 화면 머리 — 보는 사람의 차트가 아니라 샘플이라는 것을 바로 말한다(owner T5).
  sampleTag: { en: 'Example: a sample birthday', ko: '예시: 샘플 생일' },
  makeYours: { en: 'Make yours', ko: '내 것 만들기' },
  makeYoursFree: { en: 'Make yours, free', ko: '내 것 만들기, 무료' },
  yourChart: { en: 'Your chart', ko: '내 차트' },
  changeBirth: { en: 'Change your birth details', ko: '내 출생 정보 바꾸기' },
  tipHead: { en: 'Tip', ko: '한 끗' },
  // 출생시각 미상 — 달 카드 아래 한 줄 + 접힘(문구는 tuNoteText · tuNoteUnstable 그대로).
  tuMore: { en: 'What it leaves out', ko: '빠지는 것' },
  lede: {
    en: 'Your good days, read from your birth date and hour by Korean and Western astrology.',
    ko: '생년월일과 태어난 시각으로 사주와 서양 점성이 읽은 나의 좋은 날이에요.',
  },
  ledeNoTime: {
    en: 'Your good days, read from your birth date by Korean and Western astrology.',
    ko: '생년월일로 사주와 서양 점성이 읽은 나의 좋은 날이에요.',
  },
  howCalendarText: {
    en: 'DestinyPal reads your Korean astrology (saju, from your birth date and hour) and your Western astrology chart for each day with a fixed set of rules, then compares every day with your other days in the same month, not with other people. So every month has good days and take-it-easy days. A reading is a tendency, not a promise.',
    ko: 'DestinyPal 은 정해진 규칙으로 매일의 사주(생년월일과 태어난 시각으로 읽어요)와 서양 점성 차트를 읽고, 다른 사람이 아니라 같은 달의 내 다른 날과 비교해요. 그래서 어느 달이든 좋은 날과 쉬어 갈 날이 있어요. 읽기는 경향이지 약속이 아니에요.',
  },
  howCalendarTextNoTime: {
    en: 'DestinyPal reads your Korean astrology (saju, from your birth date) and your Western astrology chart for each day with a fixed set of rules, then compares every day with your other days in the same month, not with other people. So every month has good days and take-it-easy days. A reading is a tendency, not a promise.',
    ko: 'DestinyPal 은 정해진 규칙으로 매일의 사주(생년월일로 읽어요)와 서양 점성 차트를 읽고, 다른 사람이 아니라 같은 달의 내 다른 날과 비교해요. 그래서 어느 달이든 좋은 날과 쉬어 갈 날이 있어요. 읽기는 경향이지 약속이 아니에요.',
  },
} as const satisfies Record<string, Pair>

export type UiKey = keyof typeof UI

// ── 그려지는 표시(압축 달력) — 엔진 종류(PlainDay.k)에서만 ─────────────────
/**
 * 칸에 그리는 표시 — good · best · easy 는 그대로, mixed · ordinary 는 표시 없음('none'). 엔진 종류는
 * 바꾸지 않는다(data-k 는 k, data-mark 는 이것).
 */
export type DrawnMark = 'good' | 'best' | 'easy' | 'none'
export function drawnState(k: DayKind): DrawnMark {
  return k === 'good' || k === 'best' || k === 'easy' ? k : 'none'
}
/**
 * 그려지는 이름 — 'Good day' · 'Best day' · 'Take it easy'(열쇠 줄과 같은 말, K1) · 'In-between day'
 * (mixed · ordinary 의 엔진 등급이 같은 말이라서).
 */
export function drawnTitle(k: DayKind, locale: AppLocale): string {
  if (k === 'easy') return KIND_WORDS.easy.word[locale]
  if (k === 'mixed' || k === 'ordinary') return UI.inBetween[locale]
  return KIND_WORDS[k].title[locale]
}

// ── 'Why this mark' 카드 ─────────────────────────────────────────────
/** 카드 막대 — 표본 달에서 한쪽 합이 가장 큰 날이 24.5 쯤이라 26 으로 고정(날마다 같은 척도). */
export const BAL_SCALE = 26
/** 막대 폭(%, 2–100 정수) — 카드와 접힘이 그리는 폭 그대로. 판정이 '같아 보이는 막대'를 알아본다. */
export const barWidth = (x: number, scale: number): number =>
  Math.max(2, Math.min(100, Math.round((x / scale) * 100)))
const TAG_SIZE: Readonly<Record<'big' | 'medium' | 'small', Pair>> = {
  big: { en: 'Big', ko: '큰' },
  medium: { en: 'Medium', ko: '중간' },
  small: { en: 'Small', ko: '작은' },
}
/** 'Big lift' · 'Small pull' · 'Lift and pull' — 크기 띠는 고정(매일 같은 기준). */
export function tagWords(t: ReasonTag, locale: AppLocale): string {
  if (t.dir === 'mix' || !t.size) return locale === 'ko' ? '올림과 내림' : 'Lift and pull'
  const dir =
    t.dir === 'lift' ? (locale === 'ko' ? '올림' : 'lift') : locale === 'ko' ? '내림' : 'pull'
  return `${TAG_SIZE[t.size][locale]} ${dir}`
}

const VERDICT: Readonly<Record<PlainEvidence['verdict'], Pair>> = {
  lifts: {
    en: 'More lifted the day than pulled it down.',
    ko: '끌어내린 것보다 끌어올린 게 많았어요.',
  },
  pulls: {
    en: 'More pulled the day down than lifted it.',
    ko: '끌어올린 것보다 끌어내린 게 많았어요.',
  },
  even: { en: 'Lifts and pulls came out about even.', ko: '올림과 내림이 거의 비슷했어요.' },
  swing: {
    en: 'Big lifts and big pulls both showed up, so the day can swing.',
    ko: '큰 올림과 큰 내림이 함께 있어서, 하루가 오르내릴 수 있어요.',
  },
  swingSmall: {
    en: 'Lifts and pulls both showed up, so the day can swing.',
    ko: '올림과 내림이 함께 있어서, 하루가 오르내릴 수 있어요.',
  },
  liftsMid: {
    en: 'More lifted the day than pulled it down, but not enough to stand out this month.',
    ko: '끌어내린 것보다 끌어올린 게 많았지만, 이달에 두드러질 만큼은 아니었어요.',
  },
  pullsMid: {
    en: 'More pulled the day down than lifted it, but not enough to stand out this month.',
    ko: '끌어올린 것보다 끌어내린 게 많았지만, 이달에 두드러질 만큼은 아니었어요.',
  },
  // 표시는 그달 곡선이라, 쉬어 가는 날에도 올림이 더 클 수 있다(그달 다른 날이 더 높았다).
  liftsLow: {
    en: 'More lifted the day than pulled it down, but less than on most of your days this month.',
    ko: '끌어내린 것보다 끌어올린 게 많았지만, 이달 대부분의 날보다는 적었어요.',
  },
  pullsHigh: {
    en: 'More pulled the day down than lifted it, but less than on most of your days this month.',
    ko: '끌어올린 것보다 끌어내린 게 많았지만, 이달 대부분의 날보다는 덜했어요.',
  },
}
const VERDICT_SUB: Readonly<Record<NonNullable<PlainEvidence['verdictSub']>, Pair>> = {
  pullsBigger: { en: 'The pulls were a bit bigger.', ko: '내림이 조금 더 컸어요.' },
  liftsBigger: { en: 'The lifts were a bit bigger.', ko: '올림이 조금 더 컸어요.' },
  curveHigh: {
    en: "That's still better than most of your days this month.",
    ko: '그래도 이달 대부분의 날보다는 나았어요.',
  },
  curveLow: {
    en: 'Most of your other days this month came out better.',
    ko: '이달 다른 날들은 대부분 이보다 나았어요.',
  },
}
export function verdictWords(ev: Pick<PlainEvidence, 'verdict' | 'verdictSub'>, locale: AppLocale) {
  return {
    text: VERDICT[ev.verdict][locale],
    sub: ev.verdictSub ? VERDICT_SUB[ev.verdictSub][locale] : null,
  }
}

/**
 * 'How the calendar decides' — 접힘의 링크가 여는 정적 페이지(/calendar/how)의 글. 문단은 굵게 쓸
 * 앞부분(lead)과 나머지(text). 시간 기준은 지금 출생지(기준 전환은 cal4 plan §4 에서 이 글도 바꾼다).
 */
export interface HowSection {
  title: Pair
  items?: ReadonlyArray<{ lead: Pair; text: Pair }>
  paras: readonly Pair[]
}
export const HOW_DECIDES: {
  title: Pair
  intro: Pair
  back: Pair
  sections: readonly HowSection[]
} = {
  title: { en: 'How the calendar decides', ko: '달력이 정하는 방식' },
  intro: {
    en: 'A fixed set of rules reads each day. The same birth details always give the same calendar. The writing on the sheet never changes the mark.',
    ko: '정해진 규칙이 하루하루를 읽어요. 같은 출생 정보면 늘 같은 달력이 나와요. 시트의 글이 표시를 바꾸는 일은 없어요.',
  },
  back: { en: 'Back to the calendar', ko: '달력으로 돌아가기' },
  sections: [
    {
      title: { en: 'What the marks mean', ko: '표시의 뜻' },
      items: [
        {
          lead: { en: 'Good (sun):', ko: '좋음(해):' },
          text: {
            en: "the day came out better than most of your days that month; usually more lifted it than pulled it down. Best is the month's top day.",
            ko: '그달 대부분의 날보다 나았어요. 보통은 끌어내린 것보다 끌어올린 게 많아요. 최고는 그달의 가장 높은 날이에요.',
          },
        },
        {
          lead: { en: 'Take it easy (cloud):', ko: '쉬어 가기(구름):' },
          text: {
            en: 'the day came out lower than most of your days that month; usually more pulled it down than lifted it.',
            ko: '그달 대부분의 날보다 낮았어요. 보통은 끌어올린 것보다 끌어내린 게 많아요.',
          },
        },
        {
          // 칸에 그리지 않는 두 종류(drawnState 'none') — 열쇠 줄(keyNone)과 같은 말.
          lead: { en: 'No mark (in-between):', ko: '표시 없음(중간):' },
          text: {
            en: 'what lifted the day and what slowed it came out about even, or one side was bigger but not enough to stand out.',
            ko: '끌어올린 것과 끌어내린 것이 거의 비슷했거나, 한쪽이 컸지만 두드러질 만큼은 아니었어요.',
          },
        },
      ],
      paras: [
        {
          en: 'Every mark is compared with your other days in the same month, not with other people. Every month has better and slower days.',
          ko: '표시는 다른 사람이 아니라 같은 달의 내 다른 날과 비교해요. 어느 달이든 좋은 날과 느린 날이 있어요.',
        },
      ],
    },
    {
      title: { en: 'Where the small suggestions come from', ko: '작은 제안은 어디서 오나요' },
      paras: [
        {
          en: 'The mark comes from the rules. The chart also tells which part of life the day touches: family, work, close people or your own projects. The small suggestion is an example we wrote for that part of life.',
          ko: '표시는 규칙에서 나와요. 사주는 그날이 삶의 어느 부분에 닿는지도 알려 줘요. 가족, 일, 가까운 사람, 내가 벌이는 일이에요. 작은 제안은 그 부분에 맞춰 우리가 써 둔 예예요.',
        },
      ],
    },
    {
      title: { en: 'What counts', ko: '무엇을 세나요' },
      paras: [
        {
          en: 'Each day, the 8 strongest signals set the mark. Some lift the day, some slow it. A signal counts more when it is rare that month. Of the old named days (a helper day, for one: its animal is one of your two helper animals), one at most counts per day.',
          ko: '하루마다 가장 강한 신호 8개가 표시를 정해요. 어떤 것은 그날을 끌어올리고, 어떤 것은 끌어내려요. 그달에 드문 신호일수록 더 크게 쳐요. 옛사람들이 이름 붙인 날(예: 도움 받는 날, 나를 돕는 동물 둘 가운데 하나의 날)은 하루에 하나까지만 세요.',
        },
        {
          en: 'The words “a lot,” “somewhat” and “a little” under “Reasons in detail” stand for fixed sizes, the same every day.',
          ko: '‘이유 자세히’에 적힌 큰 · 중간 · 작은이라는 말은 매일 같은 크기를 뜻해요.',
        },
      ],
    },
    {
      title: { en: 'Saju and astrology', ko: '사주와 점성' },
      paras: [
        {
          en: "About 9 of 10 parts of a typical mark come from saju; astrology adds the rest. Under “Reasons in detail” each day says its own share. Saju and astrology land on the same part of life on about 4 in 10 days, about as often as chance, so when they land together it describes the day; it isn't proof.",
          ko: '보통 표시의 열에 아홉쯤은 사주에서 오고, 나머지를 점성이 더해요. ‘이유 자세히’ 아래에 그날의 실제 몫이 적혀 있어요. 사주와 점성이 삶의 같은 부분에 닿는 날은 열흘에 네 번쯤으로, 우연과 비슷해요. 그래서 같은 쪽에 닿아도 그날을 설명할 뿐, 증거는 아니에요.',
        },
      ],
    },
    {
      title: { en: 'Time', ko: '시간' },
      paras: [
        {
          en: "Days and hours follow one clock, and the line under your calendar names it: where you are now, or where you were born. You can switch between the two. Your birth chart always uses where and when you were born. Without a birth time we read 3 of your 4 saju pillars and leave out your rising sign, houses and the Moon's exact spot.",
          ko: '날짜와 시각은 시계 하나를 따르고, 어느 시계인지 달력 아래 줄에 적혀 있어요. 지금 있는 곳이나 태어난 곳이에요. 둘 사이를 바꿀 수 있어요. 출생 차트는 늘 태어난 곳 · 태어난 때를 써요. 출생 시각이 없으면 사주 네 기둥 중 셋을 읽고, 상승궁 · 하우스 · 달의 정확한 자리는 빼요.',
        },
      ],
    },
    {
      title: { en: 'What it never does', ko: '하지 않는 일' },
      paras: [
        {
          en: "It doesn't make calls about money, health, legal matters or safety. A mark is a tendency, not a prediction.",
          ko: '돈 · 건강 · 법 · 안전에 대해서는 판단하지 않아요. 표시는 경향이지 예언이 아니에요.',
        },
      ],
    },
  ],
}

export function ui(key: UiKey, locale: AppLocale): string {
  return UI[key][locale]
}
/** 화면 말 표의 모든 키 — 낱말 검사 테스트(EN 에 한글 · 한자 · 로마자 없음)가 다 훑는다. */
export const UI_KEYS = Object.keys(UI) as UiKey[]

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

// ── 문장 조각(숫자 · 이름을 받는 크롬) ───────────────────────────────
/** What the day's animal does with one of the reader's (DayActs.ties). */
export const SIGN_TIES: Readonly<Record<SignTie, Pair>> = {
  pair: { en: 'a classic match', ko: '오래된 짝이에요' },
  team: { en: 'a good match', ko: '한편이에요' },
  costly: { en: 'a match, but not a helpful one', ko: '짝이지만 도움은 안 돼요' },
  opposite: { en: 'opposites', ko: '정반대예요' },
  bad: { en: 'don’t get along', ko: '사이가 나빠요' },
  awkward: { en: 'an awkward match', ko: '잘 안 맞아요' },
  both: { en: 'good and awkward at once', ko: '맞기도 하고 안 맞기도 해요' },
  same: { en: 'the same animal', ko: '같은 동물이에요' },
  none: { en: 'nothing special', ko: '별일 없어요' },
}
const lowerFirst = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)
/** 받침으로 끝나나 — '닭이에요' · '돼지예요'. */
const endsInConsonant = (word: string) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0

export const say = {
  zoneTime: (zone: string, locale: AppLocale) =>
    locale === 'ko' ? `${zoneLabel(zone, locale)} 시간` : `${zoneLabel(zone, locale)} time`,
  monthYear: (y: number, m: number, locale: AppLocale) =>
    locale === 'ko' ? `${y}년 ${m}월` : `${monthName(m, locale)} ${y}`,
  addMonth: (month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${month}의 좋은 날을 내 캘린더에`
      : `Add ${month}'s good days to my calendar`,
  /** The same button when one or two are left: it names them ('Add December 28 to my calendar'). */
  addDays: ([a, b]: string[], locale: AppLocale) => {
    const day = (iso: string) => String(Number(iso.slice(8)))
    if (locale === 'ko') return `${monthDay(a, locale)}${b ? `, ${day(b)}일` : ''}을 내 캘린더에`
    const month = monthName(Number(a.slice(5, 7)), locale)
    return `Add ${month} ${day(a)}${b ? ` and ${day(b)}` : ''} to my calendar`
  },
  /** Under the share button: what goes out, word for word. */
  shareNote: (words: string, locale: AppLocale) =>
    locale === 'ko'
      ? `이달의 표시와 이 말이 나가요: “${words}” 이름과 생일은 나가지 않아요.`
      : `It sends your marks and these words: “${words}” Not your name or birthday.`,
  /** The month in one sentence, from its marks: 'Save the big thing for Monday the 4th. Take it easy …' */
  monthPlan: (best: string | null, rest: [string, string] | null, locale: AppLocale) => {
    const day = (iso: string) =>
      locale === 'ko' ? `${Number(iso.slice(8))}일` : `the ${ordinalEn(Number(iso.slice(8)))}`
    const two = !!rest && diffDays(rest[0], rest[1]) === 1
    if (locale === 'ko') {
      const save = best && `큰일은 ${day(best)} ${DOWS_KO[dowOf(best)]}요일에`
      const slow =
        rest &&
        `${day(rest[0])}${two ? '과 ' : '부터 '}${day(rest[1])}${two ? '에는' : '까지는'} 쉬엄쉬엄`
      if (save && slow) return `${save} 하고, ${slow} 가세요.`
      return save ? `${save} 하세요.` : slow ? `${slow} 가세요.` : ''
    }
    const save = best && `Save the big thing for ${DOWS_EN[dowOf(best)]} ${day(best)}`
    const slow =
      rest &&
      `ake it easy ${two ? 'on' : 'from'} ${day(rest[0])} ${two ? 'and' : 'to'} ${day(rest[1])}`
    if (save && slow) return `${save}, and t${slow}.`
    return save ? `${save}.` : slow ? `T${slow}.` : ''
  },
  /** The same button when there is nothing left to add: a grey button says why it is grey. */
  noGoodLeft: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month}에는 남은 좋은 날이 없어요` : `No good days left in ${month}`,
  monthSaved: (n: number, locale: AppLocale) =>
    locale === 'ko'
      ? `좋은 날 ${n}일을 캘린더 파일로 저장했어요.`
      : `Saved ${n} good day${n === 1 ? '' : 's'} as a calendar file.`,
  clockOptHere: (zone: string, locale: AppLocale) =>
    locale === 'ko' ? `지금 있는 곳 (${zone} 시간)` : `Where I am now (${zone} time)`,
  clockOptBirth: (zone: string, locale: AppLocale) =>
    locale === 'ko' ? `태어난 곳 (${zone} 시간)` : `Where I was born (${zone} time)`,
  /** 시계 고르기 아래 한 줄 — 무엇이 바뀌고 무엇이 그대로인지. */
  clockNote: (birthZone: string, locale: AppLocale) =>
    locale === 'ko'
      ? `시계는 '오늘', 날짜, 수월한 시간, 달의 날짜를 바꿔요. 그곳 날짜로 하루를 읽기 때문에 표시도 바뀔 수 있어요. 출생 차트는 늘 태어난 곳의 시계(${birthZone} 시간) 기준이에요. 옮기거나 여행하면 날짜와 시각은 새 곳을 따르고, 출생 차트는 그대로예요.`
      : `The clock sets 'today', the dates, the smoother hours and the Moon dates. The marks can change too, because each day is read for that place's date. Your birth chart always uses the clock where you were born (${birthZone} time). If you move or travel, days and hours follow your new place; your birth chart stays the same.`,
  /** Today 카드의 읽기 이름 — 'Today, Friday December 18: In-between day. Open the full reading'. */
  todayAria: (iso: string, title: string, locale: AppLocale) =>
    locale === 'ko'
      ? `오늘, ${longDate(iso, locale)}: ${title}. 자세히 열기`
      : `Today, ${longDate(iso, locale).replace(',', '')}: ${title}. Open the full reading`,
  /** 'Next good day: Sun, Dec 20' — 굵은 날짜는 화면이 따로 그린다. */
  nextGoodLead: (locale: AppLocale) => (locale === 'ko' ? '다음 좋은 날:' : 'Next good day:'),
  /** 'One of 4 good days in January' · 'One of 6 slower days in January'. The best day says it by its name. */
  placeInMonth: (kind: 'good' | 'easy', n: number, month: string, locale: AppLocale) => {
    const what = kind === 'good' ? 'good' : 'slower'
    const of = kind === 'good' ? '좋은' : '쉬어 갈'
    if (locale === 'ko')
      return n > 1 ? `${month}의 ${of} 날 ${n}일 중 하나` : `${month}의 하나뿐인 ${of} 날`
    return n > 1 ? `One of ${n} ${what} days in ${month}` : `The one ${what} day in ${month}`
  },
  /** 'Your four signs' — 출생시각을 모르거나 경계에 태어나면 아는 만큼만. */
  signsTitle: (n: number, locale: AppLocale) =>
    locale === 'ko'
      ? `내 ${['', '한', '두', '세', '네'][n] ?? ''} 자리`
      : n === 1
        ? 'Your sign'
        : `Your ${['', '', 'two', 'three', 'four'][n] ?? ''} signs`,
  /** 'Your helper animals are the Pig and the Rooster. They come from your birth day.' */
  helperAnimals: ([a, b]: string[], locale: AppLocale) =>
    locale === 'ko'
      ? `나를 돕는 동물 둘은 ${a} · ${b}${endsInConsonant(b) ? '이에요' : '예요'}. 태어난 날에서 나와요.`
      : `Your two helper animals are the ${a} and the ${b}. They come from your birth day.`,
  /** 'Your Western signs count a little too: Sun in Taurus, Moon in Aquarius and Cancer rising.' */
  westSigns: (west: string, locale: AppLocale) =>
    locale === 'ko'
      ? `서양 별자리도 조금 들어가요: ${west}.`
      : `Your Western signs count a little too: ${west}.`,
  /** Birth time unknown. A saju day turns near midnight, so one end of the date is another birth day. */
  dayTurn: (time: string, before: boolean, locale: AppLocale) =>
    locale === 'ko'
      ? `${time} ${before ? '전' : '이후'}에 태어났다면 사주에서는 ${before ? '하루 전날' : '다음 날'}에 태어난 거라서, 시각을 넣으면 달력이 달라져요.`
      : `Born ${before ? 'before' : 'after'} ${time}? Add your birth time: in Korean astrology you were born ${before ? 'the day before' : 'the next day'}.`,
  /** Born between January 1 and the turn of the saju year, or between that and the Lunar New Year. */
  yearAnimal: (own: string, other: string, locale: AppLocale) =>
    locale === 'ko'
      ? `사주에서는 2월 초에 해가 바뀌어서, 태어난 해의 동물은 ${josa(other, '이/가')} 아니라 ${own}${endsInConsonant(own) ? '이에요' : '예요'}.`
      : `In Korean astrology a year starts in early February, so your birth-year animal is the ${own}, not the ${other}.`,
  /** 'Earth Rooster day and your four signs' */
  daySigns: (name: string, n: number, locale: AppLocale) =>
    locale === 'ko'
      ? `${josa(name, '과/와')} ${say.signsTitle(n, locale)}`
      : `${name} and ${lowerFirst(say.signsTitle(n, locale))}`,
  /**
   * 'best 9 am–3 pm (Water hours)' · 'easiest 3–11 pm'. The element is the reason: two people with the same
   * helping element have the same hours. Missing on months saved before.
   */
  bestHours: (
    hours: string,
    of: readonly string[] | undefined,
    good: boolean,
    locale: AppLocale
  ) => {
    if (locale === 'ko') {
      const why = of ? `(${of.join(' · ')}의 시간)` : ''
      const last = hours.endsWith('시') && !why ? '가' : '이'
      return `${hours}${why}${last} ${good ? '가장 좋아요' : '편해요'}`
    }
    // The bracket stays in one piece when the line breaks.
    const why = of ? ` (${of.join(' and ')} hours)`.replace(/(?<=\S) /g, '\u00a0') : ''
    return `${good ? 'best' : 'easiest'} ${hours}${why}`
  },
  /** 머리 오른쪽 — 'Born Austin · Mar 14, 1992 · 8:30 AM'. */
  bornLine: (city: string, date: string, time: string | null, locale: AppLocale) =>
    locale === 'ko'
      ? `${city} 출생 · ${date}${time ? ` · ${time}` : ''}`
      : `Born ${city} · ${date}${time ? ` · ${time}` : ''}`,
  /** 접힘 속 예시 안내 — 'Make yours, free' 링크는 화면이 붙인다. */
  sampleBorn: (date: string, time: string, city: string, locale: AppLocale) =>
    locale === 'ko'
      ? `이 예시는 ${date} ${time}, ${city}에서 태어난 가상의 인물이에요.`
      : `This example is a made-up person born ${date}, ${time} in ${city}.`,
  /**
   * 꼬리의 하루 기준 한 줄(압축 달력) — 예시 · 태어난 곳 · 지금 있는 곳. A place is named by its time zone
   * only: that is all we keep of it, and 'New York' would be a wrong birthplace for somebody from Atlanta.
   */
  zoneLine: (
    zone: string,
    role: 'here' | 'born',
    birthZone: string,
    sample: boolean,
    locale: AppLocale
  ) => {
    const ko = locale === 'ko'
    const whose = sample ? (ko ? '예시의 ' : 'The example’s') : ko ? '' : 'Your'
    if (role === 'here')
      return ko
        ? `날짜는 지금 있는 곳인 ${zone} 시간을 따라요. ${whose}출생 차트는 태어난 곳의 시계(${birthZone} 시간) 기준이에요.`
        : `Days follow ${zone} time, where you are now. ${whose} birth chart uses the clock at the birthplace (${birthZone} time).`
    // 하루를 태어난 곳 시계로 센다 — 보는 사람이 거기 있는지는 모른다(그곳 시계를 골랐을 수 있다).
    const who = sample ? (ko ? '예시가' : 'the example person was') : ko ? '내가' : 'you were'
    return ko
      ? `날짜는 ${who} 태어난 곳인 ${zone} 시간을 따라요.`
      : `Days follow ${zone} time, where ${who} born.`
  },
  /** 'Best hours: 7:30 pm – 11:30 pm (US Central time).' */
  hoursAround: (hours: string, zone: string, good: boolean, locale: AppLocale) =>
    locale === 'ko'
      ? `${good ? '가장 좋은' : '편한'} 시간: ${hours} (${zone} 시간).`
      : `${good ? 'Best' : 'Easiest'} hours: ${hours} (${zone} time).`,
  /** Why these hours. `of`: the elements of the hours above. */
  hoursWhy: (names: readonly string[], locale: AppLocale) => {
    const of = names.join(locale === 'ko' ? ' · ' : ' and ')
    return locale === 'ko'
      ? `날처럼 두 시간마다 오행이 있어요. 이때는 ${of}의 시간이라 나에게 잘 맞아요. ${josa(of, '이/가')} 맞는 사람에게는 같은 시간이 나와요.`
      : `Every two hours have an element, like the days. These are ${of} hours, and ${of} ${names.length > 1 ? 'suit' : 'suits'} you. Somebody else with the same ${names.length > 1 ? 'elements' : 'element'} gets the same hours.`
  },
  askCaption: (credits: number, locale: AppLocale) =>
    locale === 'ko'
      ? `상담 채팅이 이 질문을 채운 채 열려요. 보내기 전에 고칠 수 있어요. 질문 하나에 ${credits}크레딧을 써요.`
      : `Opens the counselor chat with this question filled in. You can edit it before sending. Each question uses ${credits} credit${credits === 1 ? '' : 's'}.`,
}
