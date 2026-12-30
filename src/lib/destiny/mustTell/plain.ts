/**
 * 긴 메모(long.ts)의 쉬운 말 — 때의 표지가 생활에서 무슨 뜻인지 코드가 짝지어 적고, 차트의 이름은 뒤의 괄호에 남긴다:
 * '집이나 가게 자리에서 돈 문제로 막힘(화기 무곡 전택궁)'. 이름만 주면 답이 그 이름을 뜻인 듯 되풀이한다('걸리는 표시가
 * 있어요', 'a snag'). 별과 행성이 '무엇', 궁과 기둥이 '어디'다. 낱말만 있고 셈도 시계도 없다.
 */
import { L } from '@/lib/destiny/rawTables/words'
import type { SheetLang, SheetPillar } from '@/lib/destiny/sheetWords'

type Pair = Readonly<Record<SheetLang, string>>
const p = (en: string, ko: string): Pair => ({ en, ko })
const pick = (table: Readonly<Record<string, Pair>>, key: string, lang: SheetLang): string =>
  Object.hasOwn(table, key) ? table[key][lang] : ''

/** 뜻이 있으면 '뜻(이름)', 없으면 이름만. */
export const meant = (plain: string, chart: string, lang: SheetLang): string =>
  plain ? `${plain}${L(lang, ' ', '')}(${chart})` : chart

// ─── 자미두수의 화록과 화기 ────────────────────────────────────────────────────────────────

/** 궁마다 생활의 어디인가. */
const PLACE: Readonly<Record<string, Pair>> = {
  life: p('in what they do on their own', '혼자 정하고 하는 일에서'),
  siblings: p('with siblings or close colleagues', '형제나 가까운 동료 사이에서'),
  spouse: p('with their partner', '배우자나 연인 사이에서'),
  children: p('with children or younger people', '아이나 아랫사람 사이에서'),
  wealth: p('in what they earn', '버는 돈에서'),
  health: p('in daily routine and sleep', '하루 생활과 잠에서'),
  travel: p('away from home or with strangers', '밖에 나가거나 낯선 사람을 만날 때'),
  friends: p('with friends or people they work with', '친구나 같이 일하는 사람 사이에서'),
  career: p('at work', '맡은 일에서'),
  property: p('around home or business premises', '집이나 가게 자리에서'),
  fortune: p('in rest and peace of mind', '쉬는 시간과 마음 편한 데에서'),
  parents: p('with parents or a boss', '부모나 윗사람 사이에서'),
}
/** 짝으로 읽지 않는 사이의 부부궁. */
const ONE_TO_ONE = p('one to one with someone', '한 사람과 마주하는 일에서')

/** 별마다 무엇이 잘되고 무엇이 막히나. */
const GAIN: Readonly<Record<string, Pair>> = {
  lianzhen: p('they get a chance to take the lead', '본인이 직접 나서서 맡을 기회가 생김'),
  tianji: p('a plan works out', '생각해 둔 계획이 풀림'),
  tiantong: p('things get easier', '일이 편하게 풀림'),
  taiyin: p('good things build up slowly', '좋은 것이 조금씩 쌓임'),
  tanlang: p('new people and chances turn up', '새 사람과 기회가 생김'),
  wuqu: p('effort turns into money', '애쓴 만큼 돈이 됨'),
  taiyang: p('good work gets noticed', '한 일을 인정받음'),
  jumen: p('talking it through helps', '말로 풀면 얻는 것이 있음'),
  tianliang: p('someone older or more experienced helps', '윗사람이나 경험 많은 사람이 도움'),
  pojun: p('a change they make pays off', '바꾼 것이 잘됨'),
}
const SNAG: Readonly<Record<string, Pair>> = {
  taiyang: p('hard work goes unnoticed', '애쓴 만큼 인정받지 못함'),
  taiyin: p('worries stay unspoken and pile up', '걱정을 말 못 하고 쌓아 둠'),
  lianzhen: p('rules or hurt pride cause trouble', '규칙이나 자존심 문제로 부딪힘'),
  jumen: p('words get taken the wrong way', '말이 잘못 전해짐'),
  tianji: p('plans keep changing', '계획이 자꾸 바뀜'),
  wenqu: p('promises made only by word of mouth slip', '말로만 한 약속이 어긋남'),
  tiantong: p('small worries get in the way', '자잘한 걱정이 끼어듦'),
  wenchang: p('papers have gaps or mistakes', '서류에 빠진 것이나 실수가 생김'),
  wuqu: p('money gets stuck', '돈 문제로 막힘'),
  tanlang: p('wanting too much at once costs them', '한꺼번에 욕심내다 손해 봄'),
}

/** 화기 하나가 무엇에 걸리나 — 두 사람에게 같은 달이면 자리 없이 한 번만 적는다. */
export const snagPlain = (star: string, lang: SheetLang): string => pick(SNAG, star, lang)

/** '집이나 가게 자리에서 돈 문제로 막힘' / 'money gets stuck around home or business premises'. */
export function changePlain(
  { id, star, palace }: { id: 'lu' | 'ji'; star: string; palace: string },
  lang: SheetLang,
  love: boolean
): string {
  const what = pick(id === 'lu' ? GAIN : SNAG, star, lang)
  const where = palace === 'spouse' && !love ? ONE_TO_ONE[lang] : pick(PLACE, palace, lang)
  return what && where ? L(lang, `${what} ${where}`, `${where} ${what}`) : ''
}

// ─── 사주의 만남 ─────────────────────────────────────────────────────────────────────────

/** 기둥마다 생활의 어디인가. */
const PILLAR: Readonly<Record<SheetPillar, Pair>> = {
  day: p('with whoever is closest to them', '가장 가까운 사람 사이에서'),
  month: p('at work', '일터에서'),
  year: p('with elders or old ties', '집안 어른이나 오래된 인연 사이에서'),
  time: p('with children or later plans', '아이나 나중 계획에서'),
}
const JOINED = p('easy agreement', '뜻이 맞고 일이 정해짐')
const MEETING: Readonly<Record<string, Pair>> = {
  합: JOINED,
  충: p('sudden changes and arguments', '갑자기 바뀌거나 부딪힘'),
  형: p('pressure and short tempers', '서로 조이고 예민해짐'),
  해: p('small hurts piling up', '서운함이 쌓임'),
  원진: p('irritation for no clear reason', '까닭 없이 거슬림'),
  파: p('plans falling apart after they were agreed', '정한 것이 어긋남'),
}
/** 관계의 이름(엔진의 한국어 열쇠)을 뜻의 갈래로 — '지지육합'도 '반합'도 합이다. */
const kindOf = (kind: string): string =>
  /합$/.test(kind) ? '합' : kind.replace(/^(?:천간|지지)(?=[충형해파])/, '')
/** '일터에서 갑자기 바뀌거나 부딪힘' / 'sudden changes and arguments at work'. */
export function meetingPlain(kind: string, pillar: SheetPillar, lang: SheetLang): string {
  const what = pick(MEETING, kindOf(kind), lang)
  return what && L(lang, `${what} ${PILLAR[pillar].en}`, `${PILLAR[pillar].ko} ${what}`)
}
/** 월운 줄의 만남을 읽는 법 한 줄 — 표의 줄은 이름만 있다. */
export const meetingLegend = (lang: SheetLang): string =>
  L(
    lang,
    `In the saju months, combine, union and trine mean ${JOINED.en}; clash, ${MEETING.충.en}; punishment, ${MEETING.형.en}; harm, ${MEETING.해.en}; resentment, ${MEETING.원진.en}; break, ${MEETING.파.en}. The day letter is about whoever is closest to them, the month letter about work, the year letter about elders, the hour letter about children and later plans`,
    `월운의 합은 ${JOINED.ko}, 충은 ${MEETING.충.ko}, 형은 ${MEETING.형.ko}, 해는 ${MEETING.해.ko}, 원진은 ${MEETING.원진.ko}, 파는 ${MEETING.파.ko}. 일은 나와 가장 가까운 사람, 월은 일터, 연은 집안 어른, 시는 아이와 나중 계획`
  )

// ─── 지나는 행성의 각 ──────────────────────────────────────────────────────────────────────

/** 닿는 자리마다 생활의 무엇인가 — 한국어는 토씨까지. */
const TARGET: Readonly<Record<string, Pair>> = {
  Sun: p('plans and confidence', '하려는 일과 자신감이'),
  Moon: p('feelings and home life', '마음과 집안일이'),
  Mercury: p('talks and paperwork', '말과 서류가'),
  Venus: p('affection and spending', '좋아하는 사람과 돈 쓰는 일이'),
  Mars: p('drive and pace', '밀고 나가는 힘이'),
  Jupiter: p('growth and new chances', '키우려는 일이'),
  Saturn: p('duties and limits', '책임진 일이'),
  Ascendant: p('stamina and first impressions', '체력과 첫인상이'),
  MC: p('job and reputation', '직업과 평판이'),
}
/** 연애로 읽지 않는 사이와 만 18세 미만의 금성. */
const COMPANY = p('time with people and spending', '사람들과 어울리는 일과 돈 쓰는 일이')
/** 지나는 행성마다 도움 되는 각과 힘든 각의 뜻. */
const PASSING: Readonly<Record<string, readonly [easy: Pair, hard: Pair]>> = {
  Jupiter: [
    p('grow and get help', '커지고 도움을 받음'),
    p('get bigger than they can handle', '감당하기 어렵게 커짐'),
  ],
  Saturn: [
    p('settle into something steady', '차분히 자리를 잡음'),
    p('get slower and heavier', '늦어지고 부담이 됨'),
  ],
  Uranus: [
    p('do well with something new', '새로운 방식으로 잘됨'),
    p('change without warning', '예고 없이 바뀜'),
  ],
  Neptune: [
    p('improve with imagination and kindness', '상상과 배려로 나아짐'),
    p('get unclear and easy to misread', '분명하지 않아 잘못 보게 됨'),
  ],
  Pluto: [
    p('change deeply for the better', '깊은 데서부터 나아짐'),
    p('turn into a struggle over control', '누가 정하느냐로 다투게 됨'),
  ],
}
/** '말과 서류가 늦어지고 부담이 됨' / 'talks and paperwork get slower and heavier'. */
export function contactPlain(
  { body, target, easy }: { body: string; target: string; easy: boolean },
  lang: SheetLang,
  love = true
): string {
  const what = target === 'Venus' && !love ? COMPANY[lang] : pick(TARGET, target, lang)
  const how = Object.hasOwn(PASSING, body) ? PASSING[body][easy ? 0 : 1][lang] : ''
  return what && how ? `${what} ${how}` : ''
}
