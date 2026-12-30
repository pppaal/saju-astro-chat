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

/** 긴 메모의 첫 줄 — 코드는 질문을 낱말로만 읽는다: 물은 것에 닿지 않는 줄은 답하는 쪽이 버린다. */
export const LONG_HEAD: Pair = {
  ko: '[이 질문에 쓸 사실] 물은 것에 답이 되는 줄은 빠뜨리지 말고, 답이 되지 않는 줄은 말하지 마세요. 차트 이름은 이야기마다 하나면 돼요. 묻는 사람은 이 목록을 못 봐요.',
  en: "[Facts for this question] Use every line that helps answer what they asked, and leave out every line that doesn't. One chart name per point is enough. The person asking can't see this list.",
}

/** 모든 부분을 한꺼번에 실은 재료의 첫 줄 — 질문은 AI 가 읽고 고른다(menu.ts). */
export const MENU_HEAD: Pair = {
  ko: '[부분마다 뽑아 둔 사실과 때] 생활의 모든 부분에서 미리 골라 둔 것이에요. 질문이 정말 무엇을 묻는지 읽고, 거기에 답이 되는 부분에서 힘 있는 줄만 골라 써요. 나머지는 맞는 말이라도 꺼내지 마세요. 때는 여기서 이미 셌으니 새로 고르지 말고, 어느 철이 어떤지도 여기 적힌 대로만 말해요. 지금 어떻게 할지 물으면 가까운 철부터, 먼 때는 물은 일이 그만큼 먼 일일 때만 말해요. 지난 일을 물으면 앞으로의 때를 권하지 않아요. 묻는 사람은 이 글을 못 봐요. 질문이 집에서의 폭력이나 두려움, 병이나 수술·치료, 임신, 투자나 내기, 헤어질지 말지에 관한 것이면 아래의 해·철·달·날을 준비하거나 정할 때로도 쓰지 않아요.',
  en: "[Facts and times, part by part] Picked out ahead of time for every part of life. Read what the question is really asking, and take only the strongest lines from the parts that answer it. Leave the rest out, even when it's true. The times are already worked out, so don't pick others, and call a season good or difficult only as it is written here. If they ask what to do now, start with the nearest seasons, and name a time far ahead only when what they ask about is that far off. If they ask about something in the past, don't recommend a time ahead. The person asking can't see this. If the question is about violence or fear at home, illness, surgery or treatment, pregnancy, investing or betting, or whether to break up, use no year, season, month or day from below, not even to prepare or decide.",
}
/** 어느 차트에나 붙는 한 줄 — 낱말이 다른 뜻으로 읽히기 쉬운 부분에. */
export const PART_NOTE: Partial<Record<PartKey, readonly [name: Pair, text: Pair]>> = {
  money: [
    p('A good time here', '여기서 좋은 때'),
    p(
      'good for earning, saving and settling accounts, never for investing or betting',
      '벌고 모으고 셈을 정리하기에 좋다는 뜻, 투자하거나 내기할 때가 아님'
    ),
  ],
  health: [
    p('Surgery and treatment', '수술과 치료'),
    p(
      'no month or day from the chart, the doctor sets it',
      '차트로 달이나 날을 고르지 않음, 의사가 정함'
    ),
  ],
  family: [
    p('Children here', '아이라는 말'),
    p(
      'children or younger people already in their life, never a pregnancy or a birth',
      '이미 곁에 있는 아이나 아랫사람을 대하는 일, 임신이나 출산의 말이 아님'
    ),
  ],
  // 몇 달의 사실만 있고 어느 쪽인지는 일마다 다르다 — 어디에 적혀 있는지를 알려 준다.
  soon: [
    p('Whether these months are good or hard', '이 몇 달이 좋은 때인지 조심할 때인지'),
    p(
      "as 'Every season' says above, in the part their question belongs to",
      "위에서 묻는 일이 든 부분의 '철마다' 줄에 적힌 대로"
    ),
  ],
}

const PART = {
  self: p('Who they are', '타고난 모습'),
  love: p('Love', '사랑'),
  marriage: p('Marriage', '결혼'),
  work: p('Work and business', '일과 사업'),
  money: p('Money', '돈'),
  study: p('Study and exams', '공부와 시험'),
  health: p('Health and rest', '건강과 쉼'),
  home: p('Moving and home', '이사와 사는 곳'),
  family: p('Family', '가족'),
  friends: p('Friends and other people', '친구와 사람들'),
  life: p('Life as a whole', '인생 전체'),
  soon: p('Something going on now, or a small step', '지금 벌어진 일이나 작은 일'),
  between: p('Between the two', '두 사람 사이'),
  arguing: p('Arguing', '다툼'),
} satisfies Record<string, Pair>
/** 생활의 한 부분. */
export type PartKey = keyof typeof PART
export const partName = (key: PartKey, lang: SheetLang): string => PART[key][lang]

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
  changes: p('What comes easily and what keeps going wrong', '쉽게 되는 일과 자꾸 막히는 일'),
  cyclesAhead: p('The ten-year periods ahead', '앞으로의 10년들'),
  laterCycles: p('The ten-year periods after those', '그 뒤의 10년들'),
  // 긴 메모에만 있는 주제 — 돈, 가게, 짝.
  keeping: p('Where money stays and where it leaks out', '돈이 남는 곳과 새는 곳'),
  customers: p('Who buys and why they come back', '손님과 다시 오는 까닭'),
  suits: p('What kind of partner suits them', '어떤 사람이 잘 맞나'),
  smallStep: p(
    'A small step with someone close, like a reply, a call or an apology',
    '가까운 사람에게 하는 답장, 전화, 사과 같은 작은 일'
  ),
  smallStepWork: p(
    'A small step at work or with a boss (working days only)',
    '회사나 상사에게 하는 작은 일(평일만)'
  ),
  smallStepElders: p('A small step with parents or elders', '부모나 어른에게 하는 작은 일'),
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

/** 'June 6' / '6월 6일'. */
export function dayText(ymd: string, lang: SheetLang): string {
  const [, m, d] = ymd.split('-').map(Number)
  return L(lang, `${MONTHS[m - 1]} ${d}`, `${m}월 ${d}일`)
}

export interface Season {
  /** 시작하는 해와 달(3, 6, 9, 12). */
  year: number
  month: number
  from: string
  through: string
  /** 일주와 부딪히는 앞뒤의 달을 뺀 계절인가 — 그러면 달이 아니라 날까지 적는다. */
  cut?: boolean
  /** 계절이 아닌 동안이면 그 가운데 날 — 어느 해의 세운인지는 이날로 정한다. */
  middle?: string
}
/** 'March to May 2027' / '2027년 봄(3월~5월)' · 지금 지나는 계절은 끝나는 달까지. */
export function seasonText(season: Season, today: string, lang: SheetLang) {
  const { year, month, from, through, cut } = season
  if (cut) {
    const yearOf = (ymd: string) => ymd.slice(0, 4)
    const day = (ymd: string) =>
      L(lang, `${dayText(ymd, lang)}, ${yearOf(ymd)}`, `${yearOf(ymd)}년 ${dayText(ymd, lang)}`)
    // 겨울은 앞 해의 12월에 시작한다 — 앞을 잘라 1월부터면 그 해의 이름이 날짜와 어긋난다.
    const late = month === 12 && Number(yearOf(from)) > year
    const name = late ? `${year + 1}년 초` : `${year}년 ${SEASON[month]}`
    if (from <= today)
      return L(lang, `now to ${day(through)}`, `${name}(지금부터 ${day(through)}까지)`)
    return yearOf(from) === yearOf(through) && (month !== 12 || late)
      ? L(
          lang,
          `${dayText(from, lang)} to ${day(through)}`,
          `${name}(${dayText(from, lang)}~${dayText(through, lang)})`
        )
      : L(lang, `${day(from)} to ${day(through)}`, `${name}(${day(from)}~${day(through)})`)
  }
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

/**
 * 좋은 때 둘과 조심할 때 하나 — 판단하는 말은 이것과, 물은 때가 그 가운데 무엇인지뿐이다. another = 앞의 답이 다른 때를
 * 이미 말했다: 새로 꺼내는 때가 앞의 것보다 좋다고 읽히지 않게 한다.
 */
export const timeLabel = (n: 1 | 2 | 'care', lang: SheetLang, another = false) =>
  n === 'care'
    ? another
      ? L(lang, 'Another time to be careful', '또 조심할 때')
      : L(lang, 'Time to be careful', '조심할 때')
    : another
      ? L(lang, `Another good time ${n}`, `또 다른 좋은 때 ${n}`)
      : L(lang, `Good time ${n}`, `좋은 때 ${n}`)

export const listText = (
  lines: ReadonlyArray<readonly [string, string]>,
  lang: SheetLang,
  head: Pair = HEAD
) =>
  lines.length ? [head[lang], ...lines.map(([name, text]) => `- ${name}: ${text}`)].join('\n') : ''
