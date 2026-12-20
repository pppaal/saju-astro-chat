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
import type { ActivityGroup, DayKind, PlainEvidence, ReasonTag } from './plainTypes'

// 화면 풀이(압축 달력) — 그리는 곳이 plainWords 하나만 가져오게 다시 내보낸다.
export { gloss, glossEn, glossKo, tagGlossEn, zoneLabel, GLOSS_RULES } from './plainGloss'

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
  // 출생시각 미상 + 도움 되는 오행이 시각에 따라 바뀐다 — 시간을 '숨긴' 게 아니라 정할 수 없다.
  hoursDepends: { en: 'Depends on your birth hour', ko: '출생 시각에 따라 달라요' },
  addIt: { en: 'Add it', ko: '추가하기' },
  hoursStableNote: {
    en: 'Your helpful element comes out the same at every birth hour, so these hours hold without your birth time.',
    ko: '도움 되는 오행이 어느 출생 시각이든 같아서, 출생 시각 없이도 이 시간은 그대로예요.',
  },
  onCalendar: { en: 'On the calendar', ko: '달력 메모' },
  nextGoodDay: { en: 'Next good day', ko: '다음 좋은 날' },
  // 이번 달 머리줄 — 지난 날은 부르지 않는다(audit F6).
  bestLeft: { en: 'Best day left:', ko: '남은 최고의 날:' },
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
  // ── 공유(성장 계획 #5) — /r/{token} 링크. 표시 · 한 줄만, 이름 · 출생 정보 · 주소창의 출생 쿼리는 없다 ──
  shareMonth: { en: 'Share my month', ko: '이달 공유하기' },
  shareDay: { en: 'Share this day', ko: '이날 공유하기' },
  shareMaking: { en: 'Making a link…', ko: '링크를 만드는 중…' },
  shareNote: {
    en: 'The link shows the marks and short lines only. No name or birth details.',
    ko: '링크에는 표시와 짧은 글만 있어요. 이름 · 출생 정보는 없어요.',
  },
  shareCopied: { en: 'Link copied.', ko: '링크를 복사했어요.' },
  shareFailed: {
    en: "Couldn't make a link. Try again.",
    ko: '링크를 만들지 못했어요. 다시 시도해 주세요.',
  },
  // 링크는 만들었는데 공유 시트 · 복사가 막혔을 때(iOS Safari 는 기다린 뒤의 공유를 막는다) — 링크를 보여 주고
  // 새로 누르면 복사한다.
  shareLinkReady: { en: 'Your link is ready:', ko: '링크가 준비됐어요:' },
  shareCopyLink: { en: 'Copy link', ko: '링크 복사' },
  // ── 한 줄 아래: 'Why:' 한 문장 + 'What set today' 10점 막대, 근거 카드는 'See every reason' 접힘 ──
  whyLine: { en: 'Why:', ko: '이유:' },
  whatSetToday: { en: 'What set today', ko: '오늘을 정한 것' },
  whatSetDay: { en: 'What set this day', ko: '이날을 정한 것' },
  dotSaju: { en: 'Korean saju', ko: '사주' },
  dotPlanets: { en: 'planets', ko: '행성' },
  seeEvery: { en: 'See every reason', ko: '이유 모두 보기' },
  evKick: { en: 'Why this mark', ko: '이 표시의 이유' },
  evLifts: { en: 'Lifts', ko: '올림' },
  evPulls: { en: 'Pulls', ko: '내림' },
  evFromSaju: { en: 'From your saju', ko: '내 사주에서' },
  evFromAstro: { en: 'From astrology (the planets)', ko: '점성에서(행성)' },
  // 오늘에도 다른 날에도 맞게 — 'that day' 를 붙이지 않는다(오늘 패널에서 'that day' 로 읽혔다, 리뷰 P13b).
  evNoAstro: {
    en: 'Nothing from astrology counted',
    ko: '점성은 점수에 들지 않았어요',
  },
  evNotInMark: { en: 'Not in the mark', ko: '표시에 안 들어감' },
  evNoAstroSmall: {
    en: 'Its contacts with your chart were too small to move the mark.',
    ko: '내 차트와의 접촉이 너무 작아 표시를 움직이지 못했어요.',
  },
  evNoAstroNone: {
    en: 'No planet touched your chart closely enough.',
    ko: '내 차트에 충분히 가까이 닿은 행성이 없었어요.',
  },
  evShowDetails: { en: 'Show where this comes from', ko: '근거 자세히 보기' },
  // ── 'Why this day?' 접힘 — 날마다 같은 순서 ──
  whyTitle: { en: 'Why this day?', ko: '왜 이런 날일까요?' },
  whyYou: { en: 'Your chart in plain words', ko: '쉬운 말로 본 내 차트' },
  tuFoldLine: {
    en: "No birth time: we read 3 of your 4 saju pillars, and this day leaves out your rising sign, houses and the Moon's exact spot.",
    ko: '출생 시각이 없어요: 사주 네 기둥 중 셋을 읽고, 이날 읽기에서 상승궁 · 하우스 · 달의 정확한 자리는 빠져요.',
  },
  whySetMark: { en: 'What set the mark', ko: '표시를 정한 것' },
  whySetMarkNote: {
    en: 'The 8 strongest signals of the day, grouped when they say the same thing. Lifts push the mark up, pulls push it down. The bars use the same scale every day.',
    ko: '그날 가장 강한 신호 8개를, 같은 말을 하면 묶었어요. 올림은 표시를 올리고, 내림은 내려요. 막대는 매일 같은 기준이에요.',
  },
  scalePulls: { en: '← pulls', ko: '← 내림' },
  scaleLifts: { en: 'lifts →', ko: '올림 →' },
  whyNoAstroTop8: {
    en: 'Nothing from astrology made the top 8.',
    ko: '점성은 상위 8 안에 들지 않았어요.',
  },
  whyAlso: { en: 'Also in the planets (not counted)', ko: '행성에서 더(점수엔 안 듦)' },
  whyAlsoNote: {
    en: 'Exact contacts that day that were too small to change the mark.',
    ko: '그날 정확히 맞았지만 표시를 바꾸기엔 작았던 접촉이에요.',
  },
  // 'agree' 배지 · 물음 없음 — 두 체계가 '맞는다'고 하지 않고, 각각 어디에 닿는지만.
  whyAgree: { en: 'Where each one lands', ko: '각각 어디에 닿나요' },
  whyGrade: { en: 'How the mark was set', ko: '표시를 매긴 방식' },
  shareLabel: { en: 'Saju and astrology:', ko: '사주와 점성:' },
  howDecides: { en: 'How the calendar decides', ko: '달력이 정하는 방식' },
  whyBackground: { en: 'In the background', ko: '배경' },
  whyNotes: { en: 'Calendar notes', ko: '달력 메모' },
  howMarks: { en: 'How the marks work', ko: '표시를 읽는 법' },
  howMarksText: {
    en: 'Each day is read by a fixed set of rules: the same birth details always give the same calendar. A mark shows how a day leans; it does not predict events.',
    ko: '하루는 정해진 규칙으로 읽어요. 같은 출생 정보면 늘 같은 달력이 나와요. 표시는 그날이 어느 쪽으로 기우는지일 뿐, 일어날 일을 말하지 않아요.',
  },
  hoursNote: {
    en: 'Smoother hours follow the saju two-hour cycle, which repeats every 5 days.',
    ko: '수월한 시간은 사주의 두 시간 주기를 따라서, 5일마다 되풀이돼요.',
  },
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
    en: "These stay the same for weeks or longer, so they don't make one day better than another.",
    ko: '이 줄들은 몇 주 이상 그대로라서, 어느 하루를 더 좋게 만들지는 않아요.',
  },
  biggerPicture: { en: 'Your bigger picture', ko: '내 인생 흐름 보기' },
  // 출생시각 미상 — 페이지에 차분한 메모 하나(시트마다 상자를 달지 않는다, cal4 plan §5).
  // 시각이 없다고 날이 나빠지지 않는다 — 덜 정확할 뿐이라고만 말한다.
  tuNoteTitle: {
    en: 'No birth time? Your calendar still works.',
    ko: '출생 시각이 없어도 달력은 그대로 쓸 수 있어요.',
  },
  tuNoteText: {
    en: "We read each day from your birth date and place: 3 of your 4 saju pillars, and where the planets were on your birthday. What needs the exact clock is left out: your rising sign, houses, the Moon's exact spot and your saju hour pillar. A few days could move one step (say, Good to Uneven) once you add your time.",
    ko: '출생 날짜와 장소로 매일을 읽어요: 사주 네 기둥 중 셋, 그리고 태어난 날의 행성 자리. 정확한 시각이 필요한 것은 빼요: 상승궁, 하우스, 달의 정확한 자리, 사주의 시주. 시각을 넣으면 며칠은 한 단계(예: 좋음에서 들쭉날쭉으로) 바뀔 수 있어요.',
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
  sampleNote: {
    en: 'This is a made-up person, so you can see how the calendar works.',
    ko: '달력이 어떻게 보이는지 보여 주려고 만든 예시 인물이에요.',
  },
  seeMine: { en: 'See my calendar', ko: '내 달력 보기' },
  whoLabel: { en: 'Whose calendar', ko: '누구의 달력' },
  // 성장 계획 #2 — 달력 → 무료 2027 미리보기(달력 아래 · 하루 시트). 판매 플래그가 켜졌을 때만.
  yearLink: { en: 'When does your 2027 start? Free', ko: '나의 2027은 언제 시작할까? 무료' },
  // ── 압축 달력(K1r2r3) ──
  // 표시 없는 두 종류(mixed · ordinary)의 이름 — 엔진 등급 'an in-between day for you in {M}' 이
  // 둘 다에 같은 말이다. mixed 는 시트가 'The day can swing.' 을 덧붙인다(엔진 판정 swing 의 꼬리).
  inBetween: { en: 'In-between day', ko: '중간인 날' },
  keyAria: { en: 'Key', ko: '표시 설명' },
  keyNone: { en: 'No mark: in-between', ko: '표시 없음: 중간' },
  tapWhy: { en: 'Tap a day to see why.', ko: '날짜를 누르면 이유가 보여요.' },
  canSwing: { en: 'The day can swing.', ko: '하루가 오르내릴 수 있어요.' },
  everyReason: { en: 'Every reason', ko: '모든 이유' },
  moreAbout: { en: 'More about this day', ko: '이 날 더 보기' },
  alsoGood: { en: 'Also good for', ko: '이것도 하기 좋아요' },
  alsoNot: { en: 'Also try not to', ko: '이것도 덜 하면 좋아요' },
  markSet: { en: 'How the mark was set:', ko: '표시를 매긴 방식:' },
  hoursDates: { en: 'Hours and dates', ko: '시간과 날짜' },
  smootherHoursDay: { en: 'Smoother hours of the day', ko: '하루 중 수월한 시간' },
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
          lead: { en: 'Uneven (sun and cloud):', ko: '들쭉날쭉(해와 구름):' },
          text: {
            en: 'lifts and pulls both showed up, so the day can swing.',
            ko: '올림과 내림이 함께 있어서, 하루가 오르내릴 수 있어요.',
          },
        },
        {
          lead: { en: 'Ordinary (dash):', ko: '보통(줄):' },
          text: {
            en: 'lifts and pulls came out about even, or one side was bigger but not enough to stand out.',
            ko: '올림과 내림이 거의 비슷했거나, 한쪽이 컸지만 두드러질 만큼은 아니었어요.',
          },
        },
        {
          lead: { en: 'Take it easy (cloud):', ko: '쉬어 가기(구름):' },
          text: {
            en: 'the day came out lower than most of your days that month; usually more pulled it down than lifted it.',
            ko: '그달 대부분의 날보다 낮았어요. 보통은 끌어올린 것보다 끌어내린 게 많아요.',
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
      title: { en: 'What counts', ko: '무엇을 세나요' },
      paras: [
        {
          en: 'Each day, the 8 strongest signals set the mark. Lifts push it up, pulls push it down. A signal counts more when it is rare that month. Signals that say the same thing are shown together ("counted 4 ways"). At most one saju marker (such as a Helper day) counts per day.',
          ko: '하루마다 가장 강한 신호 8개가 표시를 정해요. 올림은 표시를 올리고, 내림은 내려요. 그달에 드문 신호일수록 더 크게 쳐요. 같은 말을 하는 신호는 함께 보여요("4가지로 셌어요"). 사주 표시(예: 도움받는 날)는 하루에 하나까지만 세요.',
        },
        {
          en: 'Size words on the sheet (Big, Medium and Small) come from fixed size bands, the same every day.',
          ko: '시트의 크기 말(큰 · 중간 · 작은)은 매일 같은 고정 띠에서 나와요.',
        },
      ],
    },
    {
      title: { en: 'Saju and astrology', ko: '사주와 점성' },
      paras: [
        {
          en: "About 9 of 10 parts of a typical mark come from saju; astrology adds the rest. Each day's “What set” dots show that day's real share. Saju and astrology land on the same part of life on about 4 in 10 days, about as often as chance, so when they land together it describes the day; it isn't proof.",
          ko: '보통 표시의 열에 아홉쯤은 사주에서 오고, 나머지를 점성이 더해요. 날마다 ‘정한 것’ 점 열 개가 그날의 실제 몫을 보여 줘요. 사주와 점성이 삶의 같은 부분에 닿는 날은 열흘에 네 번쯤으로, 우연과 비슷해요. 그래서 같은 쪽에 닿아도 그날을 설명할 뿐, 증거는 아니에요.',
        },
      ],
    },
    {
      title: { en: 'Time', ko: '시간' },
      paras: [
        {
          en: "Days and hours follow the clock where you are now, so 'today' and the smoother hours match your phone. You can switch to the clock where you were born. Your birth chart always uses where and when you were born. Without a birth time we read 3 of your 4 saju pillars and leave out your rising sign, houses and the Moon's exact spot.",
          ko: "날짜와 시각은 지금 있는 곳의 시계를 따라서, '오늘'과 수월한 시간이 휴대폰과 맞아요. 태어난 곳의 시계로 바꿀 수도 있어요. 출생 차트는 늘 태어난 곳 · 태어난 때를 써요. 출생 시각이 없으면 사주 네 기둥 중 셋을 읽고, 상승궁 · 하우스 · 달의 정확한 자리는 빼요.",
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
  /** 남은 최고의 날 — 오늘이면 'today, Fri, Dec 18'. */
  bestLeftDate: (iso: string, todayIso: string, locale: AppLocale) =>
    iso === todayIso
      ? locale === 'ko'
        ? `오늘, ${shortDate(iso, locale)}`
        : `today, ${shortDate(iso, locale)}`
      : shortDate(iso, locale),
  noGoodLeft: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month}엔 남은 좋은 날이 없어요.` : `No good days left in ${month}.`,
  seeMonth: (month: string, locale: AppLocale) =>
    locale === 'ko' ? `${month} 보기` : `See ${month}`,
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
    locale: AppLocale,
    /** 이번 달 — 지난 날은 부르지 않고 남은 최고의 날을 부른다(audit F6). */
    left = false
  ) =>
    locale === 'ko'
      ? `좋은 날 ${c.good}일, 들쭉날쭉한 날 ${c.mixed}일, 보통 날 ${c.ordinary}일, 쉬어 갈 날 ${c.easy}일이에요.${best ? ` ${left ? '남은 ' : ''}최고의 날은 ${best}이에요.` : ''}`
      : `${c.good} good, ${c.mixed} uneven, ${c.ordinary} ordinary and ${c.easy} take-it-easy days.${best ? ` ${left ? 'Best day left' : 'Best day'}: ${best}.` : ''}`,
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
  /**
   * 꼬리 기준 문장(date basis). role 'here' = 하루를 지금 있는 곳의 시계로 센다(태어난 곳과 다르다),
   * 'born' = 태어난 곳의 시계(같은 곳이거나 태어난 곳을 골랐다).
   */
  zoneFooter: (zone: string, role: 'here' | 'born', birthCity: string, locale: AppLocale) =>
    role === 'here'
      ? locale === 'ko'
        ? `날짜와 시각은 지금 있는 곳인 ${zone} 시간을 따라요. 출생 차트는 태어난 곳(${birthCity}) 기준이에요.`
        : `Days and hours follow ${zone} time, where you are now. Your birth chart uses ${birthCity}, where you were born.`
      : locale === 'ko'
        ? `날짜와 시각은 태어난 곳인 ${zone} 시간을 따라요.`
        : `Dates and hours follow ${zone} time, where you were born.`,
  /** 시트 날짜 아래 기준 줄 — 하루를 세는 곳(지금 있는 곳 / 태어난 곳). */
  basisLine: (zone: string, role: 'here' | 'born', locale: AppLocale) =>
    role === 'here'
      ? locale === 'ko'
        ? `${zone} 시간 · 지금 있는 곳`
        : `${zone} time · where you are now`
      : locale === 'ko'
        ? `${zone} 시간 · 태어난 곳`
        : `${zone} time · where you were born`,
  clockOptHere: (city: string, locale: AppLocale) =>
    locale === 'ko' ? `지금 있는 곳 (${city})` : `Where I am now (${city})`,
  clockOptBirth: (city: string, locale: AppLocale) =>
    locale === 'ko' ? `태어난 곳 (${city})` : `Where I was born (${city})`,
  /** 시계 고르기 아래 한 줄 — 무엇이 바뀌고 무엇이 그대로인지. */
  clockNote: (birthCity: string, locale: AppLocale) =>
    locale === 'ko'
      ? `시계는 '오늘', 날짜, 수월한 시간, 달의 날짜를 바꿔요. 그곳 날짜로 하루를 읽기 때문에 표시도 바뀔 수 있어요. 출생 차트는 늘 태어난 곳(${birthCity}) 기준이에요. 옮기거나 여행하면 날짜와 시각은 새 곳을 따르고, 출생 차트는 그대로예요.`
      : `The clock sets 'today', the dates, the smoother hours and the Moon dates. The marks can change too, because each day is read for that place's date. Your birth chart always uses ${birthCity}, where you were born. If you move or travel, days and hours follow your new place; your birth chart stays the same.`,
  /**
   * 'What set today' 10점 막대의 읽기 이름 — 몫 문장과 같은 수(sajuParts). 10 은 점성이 점수에
   * 하나도 들지 않은 날(반올림이 아니다).
   */
  whatSetAria: (label: string, sajuParts: number, locale: AppLocale) => {
    const rest = 10 - sajuParts
    if (locale === 'ko')
      return sajuParts >= 10
        ? `${label}: 모두 사주, 행성은 없음`
        : `${label}: 열에 ${sajuParts}쯤 사주, ${rest}쯤 행성`
    return sajuParts >= 10
      ? `${label}: all Korean saju, none from the planets`
      : `${label}: about ${sajuParts} of 10 parts Korean saju, ${rest} from the planets`
  },
  /**
   * 카드 막대의 읽기(스크린 리더) — 엔진 숫자 없이 막대 길이를 말로. 화면 막대와 같은 폭
   * (barWidth · BAL_SCALE)에서 길이 띠를 고른다.
   */
  evBalance: (lift: number, pull: number, locale: AppLocale) => {
    const band = (x: number) => {
      const w = barWidth(x, BAL_SCALE)
      return w >= 60 ? 2 : w >= 30 ? 1 : 0
    }
    const en = ['short', 'medium', 'long'] as const
    const ko = ['짧음', '중간', '김'] as const
    return locale === 'ko'
      ? `올림 막대 ${ko[band(lift)]}, 내림 막대 ${ko[band(pull)]} — 매일 같은 기준`
      : `Lift bar ${en[band(lift)]}, pull bar ${en[band(pull)]}, on the same scale every day`
  },
  hoursValue: (hours: string, zone: string, role: 'here' | 'born', locale: AppLocale) =>
    role === 'here'
      ? locale === 'ko'
        ? `${hours} 무렵 (지금 있는 곳 ${zone} 시간)`
        : `around ${hours} (${zone} time, where you are now)`
      : locale === 'ko'
        ? `${hours} 무렵 (태어난 곳 ${zone} 시간)`
        : `around ${hours} (${zone} time, where you were born)`,
  /** Today 카드의 읽기 이름 — 'Today, Friday December 18: In-between day. Open the full reading'. */
  todayAria: (iso: string, title: string, locale: AppLocale) =>
    locale === 'ko'
      ? `오늘, ${longDate(iso, locale)}: ${title}. 자세히 열기`
      : `Today, ${longDate(iso, locale).replace(',', '')}: ${title}. Open the full reading`,
  /** 'Next good day: Sun, Dec 20' — 굵은 날짜는 화면이 따로 그린다. */
  nextGoodLead: (locale: AppLocale) => (locale === 'ko' ? '다음 좋은 날:' : 'Next good day:'),
  /** 표시 없는 날의 등급 줄(G1) — 엔진 'an in-between day for you in {M}' 를 양 끝 이름으로. */
  gradeBetween: (month: string, locale: AppLocale) =>
    locale === 'ko'
      ? `${month}의 좋은 날과 쉬어 갈 날 사이예요.`
      : `Between your good and take-it-easy days in ${month}.`,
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
  /** 꼬리의 하루 기준 한 줄(압축 달력) — 예시 · 태어난 곳 · 지금 있는 곳. */
  zoneLine: (
    zone: string,
    role: 'here' | 'born',
    birthCity: string,
    sample: boolean,
    locale: AppLocale
  ) =>
    sample
      ? locale === 'ko'
        ? `날짜는 지금 있는 곳인 ${zone} 시간을 따라요. 예시의 출생 차트는 태어난 곳(${birthCity}) 기준이에요.`
        : `Days follow ${zone} time, where you are now. The example's birth chart uses ${birthCity}, its birth city.`
      : role === 'here'
        ? locale === 'ko'
          ? `날짜는 지금 있는 곳인 ${zone} 시간을 따라요. 출생 차트는 태어난 곳(${birthCity}) 기준이에요.`
          : `Days follow ${zone} time, where you are now. Your birth chart uses ${birthCity}, where you were born.`
        : locale === 'ko'
          ? `날짜는 태어난 곳인 ${zone} 시간을 따라요.`
          : `Days follow ${zone} time, where you were born.`,
  /** 'around 7:30 am – 11:30 am (US Central time)'. */
  hoursAround: (hours: string, zone: string, locale: AppLocale) =>
    locale === 'ko' ? `${hours} 무렵 (${zone} 시간)` : `around ${hours} (${zone} time)`,
  askCaption: (credits: number, locale: AppLocale) =>
    locale === 'ko'
      ? `상담 채팅이 이 질문을 채운 채 열려요. 보내기 전에 고칠 수 있어요. 질문 하나에 ${credits}크레딧을 써요.`
      : `Opens the counselor chat with this question filled in. You can edit it before sending. Each question uses ${credits} credit${credits === 1 ? '' : 's'}.`,
}
