/**
 * 상담 메모(mustTell)의 낱말 — 주제, 십신 묶음, 용신의 역할, 계절을 한국어와 영어로 나란히 둔다. 순수: 계산도 시계도
 * 없다. 간지, 십신, 신살, 별자리의 이름은 표가 쓰는 것 그대로다(rawTables/words).
 */
import { L } from '@/lib/destiny/rawTables/words'
import type { SheetLang } from '@/lib/destiny/sheetWords'

type Pair = Readonly<Record<SheetLang, string>>
const p = (en: string, ko: string): Pair => ({ en, ko })

/** 메모의 첫 줄 — 이 메모를 어떻게 쓰는지. 시험에서 고른 글 그대로 둔다. */
const HEAD: Pair = {
  ko: '[상담 전에 적어 둔 메모] 이 질문에서 빠지면 안 되는 이야기예요. 묻는 사람은 이 메모를 못 봐요. 항목 이름을 제목으로 쓰거나 순서대로 읽지 말고, 서너 덩어리의 이야기로 엮어서 다 나오게 해요.',
  en: "[Notes I made before the session] These are the things this answer must not leave out. The person asking can't see the notes. Don't use the labels as headings or go through them in order. Weave them into three or four parts of one story so that all of them come up.",
}

/** 긴 메모의 첫 줄 — 긴 풀이는 제목과 표로 나뉘므로 묶는 법은 맡긴다. */
export const LONG_HEAD: Pair = {
  ko: '[빠지면 안 되는 것] 아래 이야기는 답에 다 나와야 해요. 차례와 묶음은 자유예요. 묻는 사람은 이 목록을 못 봐요.',
  en: "[Must not be left out] Everything below has to come up in the answer. Order and grouping are up to you. The person asking can't see this list.",
}

const TOPIC = {
  nature: p('Core nature', '타고난 나'),
  inner: p('Inner self', '속마음'),
  talent: p('Work and talent', '일과 재능'),
  money: p('Money', '돈'),
  love: p('Love and partner', '사랑과 배우자 자리'),
  friends: p('Friends', '친구'),
  home: p('Family and home', '가족과 집'),
  habits: p('Daily habits and rest', '하루 습관과 쉼'),
  stars: p('Small stars', '작은 별'),
  cycles: p('These ten years and the next ten', '지금 10년과 다음 10년'),
  cycle: p('The ten years they are in now', '지금 지나는 10년'),
  mind: p('Thinking and talking', '생각하고 말하는 방식'),
  atWork: p('At work', '일할 때의 나'),
  people: p('With other people', '사람들 사이에서의 나'),
  pull: p('Two sides that pull against each other', '내 안에서 서로 당기는 두 면'),
  earning: p('How they make money', '돈을 버는 방식'),
  duty: p('Responsibility and skill', '맡은 일과 솜씨'),
  inLove: p('What they are like in love', '연애할 때의 나'),
  resting: p('Where they rest', '혼자 쉬는 자리'),
  place: p('Home and where to live', '집과 사는 곳'),
  far: p('Far away', '먼 곳'),
  giving: p('Give and take in the family', '가족과 주고받는 마음'),
  learning: p('How they learn', '배우고 익히는 방식'),
  studyHelp: p('What helps with studying', '공부를 돕는 자리'),
  marriageSeat: p('Marriage', '결혼 자리'),
  partnerYears: p('Years that point to a partner', '짝과 이어지는 해'),
  both: p('What each of them is like', '두 사람의 타고난 모습'),
  meaning: p('Inner feelings and what they are to each other', '속마음과 서로에게 어떤 사람인지'),
  drawn: p('What draws them together', '끌리는 점'),
  quarrel: p('Talking and arguing', '말과 다툼'),
  clash: p('Where the arguments start', '다툼이 생기는 자리'),
  lasting: p('What lasts', '오래 함께하는 점'),
  fills: p('What they give each other', '서로 채워 주는 점'),
  shared: p('Home and money together', '함께 사는 집과 돈'),
  // 긴 메모에만 있는 주제 — 자미두수의 부부궁, 화록과 화기.
  partnerSeat: p('How each of them treats a partner', '짝을 대하는 방식'),
  changes: p('What comes easily and where it gets stuck', '잘 풀리는 곳과 걸리는 곳'),
} satisfies Record<string, Pair>
/** 주제 — 해마다의 주제는 그 해('2027')다. 사람의 이름은 주제가 되지 않는다: 적어 넣은 말이 항목 이름으로 보인다. */
export type TopicKey = keyof typeof TOPIC | `${number}`

export const topicName = (key: TopicKey, lang: SheetLang): string =>
  Object.hasOwn(TOPIC, key)
    ? TOPIC[key as keyof typeof TOPIC][lang]
    : L(lang, `The year ${key}`, `${key}년`)

/** 십신 묶음 — 비겁, 식상, 재성, 관성, 인성. */
export const GROUPS = {
  companion: ['비견', '겁재'],
  output: ['식신', '상관'],
  wealth: ['정재', '편재'],
  officer: ['정관', '편관'],
  resource: ['정인', '편인'],
} as const
export type Group = keyof typeof GROUPS
const GROUP: Readonly<Record<Group, Pair>> = {
  companion: p('Companion star', '비겁'),
  output: p('Output star', '식상'),
  wealth: p('Wealth star', '재성'),
  officer: p('Officer star', '관성'),
  resource: p('Resource star', '인성'),
}
export const groupName = (g: Group, lang: SheetLang) => GROUP[g][lang]

/** 용신 줄의 이름 그대로 — ElementRole 가운데 셈에 드는 넷. */
const ROLE: Readonly<Record<string, Pair>> = {
  balancing: p('helpful element', '용신'),
  helper: p('second helpful', '희신'),
  burdening: p('unhelpful', '기신'),
  rival: p('feeds the unhelpful', '구신'),
}
export const roleName = (role: string, lang: SheetLang) => ROLE[role]?.[lang] ?? ''

/** 'and' 는 영어 낱말로, 한국어는 가운뎃점으로 — 쉼표는 사실과 사실 사이에만 쓴다. */
export const both = (xs: readonly string[], lang: SheetLang) => xs.join(L(lang, ' and ', '·'))

// ─── 때 ──────────────────────────────────────────────────────────────────────────────

const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
/** 'August 2029' / '2029년 8월'. */
export function monthText(ymd: string, lang: SheetLang): string {
  const [y, m] = ymd.split('-').map(Number)
  return L(lang, `${MONTHS[m - 1]} ${y}`, `${y}년 ${m}월`)
}
const SEASON: Readonly<Record<number, string>> = { 3: '봄', 6: '여름', 9: '가을', 12: '겨울' }

export interface Season {
  /** 시작하는 해와 달(3, 6, 9, 12). */
  year: number
  month: number
  from: string
  through: string
}
/** 'March to May 2027' / '2027년 봄(3월~5월)' · 지금 지나는 계절은 끝나는 달까지. */
export function seasonText({ year, month, from, through }: Season, today: string, lang: SheetLang) {
  const end = monthText(through, lang)
  if (from <= today)
    return L(lang, `now to ${end}`, `${year}년 ${SEASON[month]}(지금부터 ${end}까지)`)
  if (month === 12)
    return L(
      lang,
      `${monthText(from, lang)} to ${end}`,
      `${year}년 겨울(${monthText(from, lang)}~${end})`
    )
  return L(
    lang,
    `${MONTHS[month - 1]} to ${end}`,
    `${year}년 ${SEASON[month]}(${month}월~${month + 2}월)`
  )
}

// ─── 줄 ──────────────────────────────────────────────────────────────────────────────

/** '사주 …, … / 점성 …, …' — 사실이 없는 쪽은 빠진다. */
export const halves = (
  saju: readonly string[],
  sky: readonly string[],
  lang: SheetLang,
  ziwei: readonly string[] = []
): string =>
  [
    saju.length ? `${L(lang, 'Saju', '사주')} ${saju.join(', ')}` : '',
    ziwei.length ? `${L(lang, 'Zi Wei', '자미두수')} ${ziwei.join(', ')}` : '',
    sky.length ? `${L(lang, 'Astrology', '점성')} ${sky.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' / ')

/** 좋은 때 둘과 조심할 때 하나 — 판단하는 말은 이것뿐이다. */
export const timeLabel = (n: 1 | 2 | 'care', lang: SheetLang) =>
  n === 'care'
    ? L(lang, 'Time to be careful', '조심할 때')
    : L(lang, `Good time ${n}`, `좋은 때 ${n}`)

export const listText = (
  lines: ReadonlyArray<readonly [string, string]>,
  lang: SheetLang,
  head: Pair = HEAD
) =>
  lines.length ? [head[lang], ...lines.map(([name, text]) => `- ${name}: ${text}`)].join('\n') : ''
