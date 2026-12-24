/** Titles, the fold "Where this comes from", and every text that is sent. */
import type { CoupleForm, WeekTopic } from '../types'
import type { Row } from './fill'

/* ----------------------------------------------------------------- titles -- */

/** Clocks have their own titles, by the hours: see HOURS_TITLE. */
export const WEEK_TITLE: Readonly<Record<Exclude<WeekTopic, 'clocks'>, Row>> = {
  decides: ['Who decides', '누가 정하나'],
  texting: ['Your phones', '연락'],
  start: ['Who goes first', '누가 먼저 나서나'],
  money: ['Your money', '돈'],
  family: ['Your families', '가족'],
}

export const ARGUMENT_TITLE = {
  dating: ['When you two argue', '두 분이 다툴 때'],
  married: ['The argument you keep having', '늘 하는 그 말다툼'],
  friends: ['How you two argue', '두 분이 다투는 방식'],
} as const satisfies Record<string, Row>

export const TELLS_TITLE: Row = [
  'How you can tell something is wrong',
  '뭔가 있을 때 이렇게 알아채요',
]

/** Two people with one trigger each, and one trigger they share. {a} and {b} are the scenes. */
export const STARTS = {
  two: ['It starts when {a}, or when {b}.', '{a}, {b} 시작돼요.'],
  /** The same in two breaths, for two long halves. */
  twoLong: ['It starts when {a}. Or when {b}.', '{a}, {b} 시작돼요.'],
  same: ['It starts when {b}.', '{b} 시작돼요.'],
} as const satisfies Record<string, Row>

/** Right after a reason. It belongs to that one fact, never to the two people. */
export const ODDS = {
  counted: ['About 1 in {n} pairs of birthdays.', '생일 약 {n}쌍에 1쌍이에요.'],
  exact: ['1 in {n} pairs of birthdays.', '생일 {n}쌍에 1쌍이에요.'],
} as const satisfies Record<string, Row>

/* --------------------------------------------------- where this comes from -- */

export const METHOD: Row = [
  'Two old ways of reading a birthday. Korean saju turns the birth date and hour into eight letters. Western astrology looks at where the planets stood. We compare yours letter by letter and planet by planet.',
  '생일을 읽는 오래된 방법 두 가지를 썼어요. 사주는 태어난 날짜와 시간을 여덟 글자로 바꾸고, 서양 점성술은 그때 별이 어디 있었는지 봐요. 두 분 것을 글자 하나, 별 하나씩 견줬어요.',
]

export const METHOD_NO_HOUR = {
  both: [
    'Without the hour we read six of the eight letters for each of you.',
    '태어난 시간이 없어서 두 분 다 여덟 글자 가운데 여섯 글자만 읽었어요.',
  ],
  one: [
    'Without the hour we read six of the eight letters for {N}.',
    '태어난 시간이 없어서 {N}은 여덟 글자 가운데 여섯 글자만 읽었어요.',
  ],
} as const satisfies Record<string, Row>

export const LEFT_OUT = {
  time: [
    'Without {N}’s birth time we leave out money habits and everything that needs the exact place of the Moon.',
    '{N}의 태어난 시간을 몰라서, 돈 습관과 달의 정확한 자리가 필요한 것은 뺐어요.',
  ],
  /** For a crush: the report has no money part. */
  timeCrush: [
    'Without {N}’s birth time we leave out everything that changes during that day.',
    '{N}의 태어난 시간을 몰라서, 그날 하루 동안 바뀌는 것은 뺐어요.',
  ],
  city: [
    'Without {N}’s birth city we allow three hours either way and leave out whatever changes in that time.',
    '{N}의 태어난 도시를 몰라서, 앞뒤로 세 시간을 열어 두고 그사이에 바뀌는 것은 뺐어요.',
  ],
  mars: [
    'Mars changed signs that day, so there is nothing here about how you two argue.',
    '그날 화성이 별자리를 옮겨서, 두 분이 다투는 모습은 여기 없어요.',
  ],
  mercury: [
    'Mercury changed signs that day, so there is nothing here about your phones.',
    '그날 수성이 별자리를 옮겨서, 두 분의 연락 이야기는 여기 없어요.',
  ],
  venus: [
    'Venus changed signs that day, so there is no text to send to {N}.',
    '그날 금성이 별자리를 옮겨서, {N}에게 보낼 한 통은 여기 없어요.',
  ],
} as const satisfies Record<string, Row>

export const OUR_RULES = {
  planets: [
    'Planets: that Mercury stands for messages, Mars for temper and Venus for affection is old. The scenes and the sentences are ours.',
    '별: 수성은 연락, 화성은 욱하는 마음, 금성은 애정을 본다는 건 오래된 이야기예요. 장면과 문장은 저희가 썼어요.',
  ],
  hours: [
    'Best hours: the two hours that belong to the animal of your birth day.',
    '기운 나는 시간: 태어난 날의 동물에게 주어진 두 시간이에요.',
  ],
  start: [
    'Who goes first: Mars in a quick sign (fire or air), and a big picture (tree, sun, mountain, steel or river).',
    '누가 먼저 나서나: 화성이 빠른 별자리(불이나 공기)에 있는지, 그림이 큰지(큰 나무, 해, 산, 쇠, 강) 봐요.',
  ],
  money: [
    'Money: steady money and quick money are old stars of saju. The habits we read from them are ours.',
    '돈: 꾸준한 돈과 빠른 돈은 사주의 오래된 별이에요. 거기서 읽은 습관은 저희 풀이예요.',
  ],
  days: [
    'Days: we take only days our own calendar marks good or ordinary for both of you.',
    '날: 저희 달력이 두 분 모두에게 좋은 날이나 보통 날로 표시한 날만 골라요.',
  ],
  months: [
    'Months: for both of you we add up what the letters of a month help and what they press on.',
    '달: 그달의 글자가 두 분을 돕는지 누르는지 더해서 골라요.',
  ],
  numbers: [
    'Numbers: counted on pairs of made-up birthdays. Each number counts one fact, not the two of you.',
    '숫자: 지어낸 생일 여러 쌍으로 직접 세었어요. 숫자는 사실 하나를 센 것이지, 두 분을 센 게 아니에요.',
  ],
  /** When every number in the report follows from the calendar alone. */
  numbersExact: [
    'Numbers: worked out from the calendar of saju. Each number counts one fact, not the two of you.',
    '숫자: 사주 달력에서 계산했어요. 숫자는 사실 하나를 센 것이지, 두 분을 센 게 아니에요.',
  ],
} as const satisfies Record<string, Row>

export const PROMISE: Row = [
  'This report describes what two old traditions read in a chart. It doesn’t promise that anything will happen, and it is not medical, legal or financial advice.',
  '이 글은 오래된 두 전통이 차트에서 읽는 것을 풀어 쓴 거예요. 어떤 일이 일어난다고 약속하지 않고, 의료·법률·금융 조언도 아니에요.',
]

/** {a} is a list of "{N} was born after 10:44 pm". */
export const DAY_NOTE = {
  frame: [
    'Born near midnight? If {a}, the picture of that day changes. A birth time settles it.',
    '자정 무렵에 태어나셨나요? {a}, 그날의 그림이 바뀌어요. 태어난 시간을 넣으면 확실해져요.',
  ],
  /** No city either, so the minute is not known. */
  frameLoose: [
    'Born near midnight? If {a}, the picture of that day can change. Time and city settle it.',
    '자정 무렵에 태어나셨나요? {a}, 그날의 그림이 바뀔 수 있어요. 시간과 도시를 넣으면 확실해져요.',
  ],
  late: ['{N} was born close to midnight', '{N}이 자정 가까이에 태어났'],
  after: ['{N} was born after {H}', '{N}이 {H} 뒤에 태어났'],
  before: ['{N} was born before {H}', '{N}이 {H} 전에 태어났'],
  /** Between two of the three above, and after the last one. */
  or: [', or ', '거나, '],
  if: ['', '다면'],
  /** A time close to the line, but no city. */
  city: [
    '{N} was born close to midnight. Add the city, and the picture of that day is certain.',
    '{N}은 자정 무렵에 태어났어요. 태어난 도시를 넣으면 그날의 그림이 확실해져요.',
  ],
} as const satisfies Record<string, Row>

/* --------------------------------------------------------- what gets sent -- */

/** {O} gets it. {you} is a row of the tables in the second person. True whatever somebody typed. */
export const SEND = {
  button: ['Send this to {O}', '{O}에게 보내기'],
  message: [
    'This has never met us and says you {you}. True?',
    '우리를 만난 적도 없는데, 네가 {you}. 맞아?',
  ],
  /** Mercury changed signs on that birthday, so there is no line about the phone. */
  messageArgument: [
    'This has never met us and says when I say, “{s}” you hear, “{h}” True?',
    '우리를 만난 적도 없는데, 내가 “{s}” 하면 너한테는 “{h}”로 들린대. 맞아?',
  ],
  /** Mars did, too. */
  messagePicture: [
    'This has never met us and says you’re {you}. True?',
    '우리를 만난 적도 없는데, 너는 {you}. 맞아?',
  ],
  ticks: ['I ticked {n} of {m}.', '{m}개 중에 {n}개가 맞더라.'],
  argument: [
    'It says when I say, “{s}” you hear, “{h}” Is that what happens?',
    '내가 “{s}” 하면 너한테는 “{h}”로 들린대. 진짜 그래?',
  ],
  reply: ['I read ours. {n} of {m} are true.', '우리 거 읽었어. {m}개 중에 {n}개가 맞아.'],
  linkTop: ['{N} made this from your two birthdays.', '{N}이 두 분의 생일로 만들었어요.'],
  linkTopUnnamed: [
    'Somebody you know made this from your two birthdays.',
    '아는 사람이 두 분의 생일로 만들었어요.',
  ],
  linkText: ['{L} Read all of it, no sign-up.', '{L} 가입 없이 끝까지 읽어 보세요.'],
} as const satisfies Record<string, Row>

/** For the box of the counselor. The visitor can change it, and nothing is sent without a tap. */
export const ASK: Readonly<Record<Exclude<CoupleForm, 'crush'> | 'plain', Row>> = {
  couple: [
    'When I say, “{s}” {O} hears, “{h}” What can I say instead?',
    '내가 “{s}” 하면 {O}에게는 “{h}”로 들린대요. 대신 뭐라고 말하면 좋을까요?',
  ],
  friends: [
    'When I say, “{s}” {O} hears, “{h}” How do we get past that?',
    '내가 “{s}” 하면 {O}에게는 “{h}”로 들린대요. 어떻게 넘기면 좋을까요?',
  ],
  /** Without an argument part. */
  plain: [
    'What do {O} and I do well together, and where do we trip?',
    '{O}과 저는 뭐가 잘 맞고, 어디서 자주 걸려 넘어질까요?',
  ],
}
