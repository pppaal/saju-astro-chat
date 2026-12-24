/**
 * 'Why this mark' 카드 · 'Why this day?' 접힘의 말 — ko/en 쌍(cal4 plan §3, rules.mjs 의 표).
 *
 * 원칙(dayCrossWords 와 같다):
 *  - 쉬운 말만. 사주 신살은 쉬운 이름('Helper day')으로 — 엔진 영어 이름(건강 · 사고 · 계약 같은
 *    말이 섞인다)은 쓰지 않는다. 원래 이름 · 한자는 KO 접힘('만세력과 맞춰 보기')에만 — EN 접힘도 쉬운 말.
 *  - 12운성은 죽음 · 병 · 무덤 같은 글자 그대로의 이름을 쓰지 않는다('winding down').
 *  - 돈 · 건강 · 법 · 안전 · 여행을 말하지 않는다.
 *  - 4-in-10 기준율(BASE)은 'Where each one lands' 에만.
 *
 * 로케일은 호출부가 enabledLocale() 로 정한 값을 넘긴다 — 이 모듈은 고르지 않는다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { Area } from '@/lib/destiny/yearReport/areas'
import { josa } from './dayCrossWords'
import type { ReasonTag } from './plainTypes'
import { tagWords } from './plainWords'

type Pair = { ko: string; en: string }
const p = (en: string, ko: string): Pair => ({ en, ko })

// ── 사주 표시(신살) → 쉬운 하루 이름 ─────────────────────────────────────
export interface MarkerWords {
  label: Pair
  /** 괄호 안 짧은 뜻 — 'a saju marker for help from others'. */
  gloss: Pair
  /** 'In saju, a marker that …' 뒤에 오는 경향. */
  tend: Pair
  hanja: string
  roman: string
}
const mk = (label: Pair, gloss: Pair, tend: Pair, hanja: string, roman: string): MarkerWords => ({
  label,
  gloss,
  tend,
  hanja,
  roman,
})

export const MARKER: Readonly<Record<string, MarkerWords>> = {
  천을귀인: mk(
    p('Helper day', '도움 받는 날'),
    p('a saju marker for help from others', '남의 도움을 뜻하는 사주 표시'),
    p('help from others tends to show up when you ask', '청하면 도움이 오는 편이에요'),
    '天乙貴人',
    'cheoneul gwiin'
  ),
  암록: mk(
    p('Quiet-support day', '조용한 뒷받침의 날'),
    p('a saju marker for backing behind the scenes', '드러나지 않는 뒷받침을 뜻하는 사주 표시'),
    p('someone may back you up without saying much', '누군가 말없이 뒤를 받쳐 줄 수 있어요'),
    '暗祿',
    'amnok'
  ),
  월덕귀인: mk(
    p('Smooth-over day', '매끄러워지는 날'),
    p('a saju marker for snags that ease', '걸림이 풀리는 것을 뜻하는 사주 표시'),
    p('small snags tend to ease', '작은 걸림이 풀리는 편이에요'),
    '月德貴人',
    'woldeok gwiin'
  ),
  천덕귀인: mk(
    p('Smooth-over day', '매끄러워지는 날'),
    p('a saju marker for snags that ease', '걸림이 풀리는 것을 뜻하는 사주 표시'),
    p('small snags tend to ease', '작은 걸림이 풀리는 편이에요'),
    '天德貴人',
    'cheondeok gwiin'
  ),
  문창: mk(
    p('Study-and-writing day', '읽고 쓰기 좋은 날'),
    p('a saju marker for reading and writing', '읽기와 쓰기를 뜻하는 사주 표시'),
    p('reading, writing and study tend to go well', '읽기 · 쓰기 · 공부가 잘 되는 편이에요'),
    '文昌',
    'munchang'
  ),
  문곡: mk(
    p('Learning day', '배움의 날'),
    p('a saju marker for learning', '배움을 뜻하는 사주 표시'),
    p('picking up new things tends to come easier', '새로운 걸 익히기가 수월한 편이에요'),
    '文曲',
    'mungok'
  ),
  학당귀인: mk(
    p('Study day', '공부의 날'),
    p('a saju marker for study', '공부를 뜻하는 사주 표시'),
    p('study and practice tend to stick', '공부와 연습이 잘 남는 편이에요'),
    '學堂貴人',
    'hakdang gwiin'
  ),
  태극귀인: mk(
    p('Grounding day', '중심 잡는 날'),
    p('a saju marker for a steady center', '흔들리지 않는 중심을 뜻하는 사주 표시'),
    p('you tend to find your footing', '내 중심을 잡기 쉬운 편이에요'),
    '太極貴人',
    'taegeuk gwiin'
  ),
  천주귀인: mk(
    p('Comfort day', '편안한 날'),
    p('a saju marker for comfort and care', '편안함과 보살핌을 뜻하는 사주 표시'),
    p('small comforts tend to come your way', '작은 편안함이 찾아오는 편이에요'),
    '天廚貴人',
    'cheonju gwiin'
  ),
  금여성: mk(
    p('Grace day', '품위의 날'),
    p('a saju marker for grace with people', '사람 사이의 품위를 뜻하는 사주 표시'),
    p('you tend to come across with ease', '편안하게 보이는 편이에요'),
    '金輿星',
    'geumyeoseong'
  ),
  천의성: mk(
    p('Caring day', '돌보는 날'),
    p('a saju marker for looking after others', '남을 돌보는 것을 뜻하는 사주 표시'),
    p('looking out for others tends to come naturally', '남을 챙기는 일이 자연스러운 편이에요'),
    '天醫星',
    'cheonuiseong'
  ),
  천문성: mk(
    p('Intuition day', '직감의 날'),
    p('a saju marker for intuition', '직감을 뜻하는 사주 표시'),
    p('hunches tend to be worth a second look', '직감을 한 번 더 살펴볼 만한 편이에요'),
    '天門星',
    'cheonmunseong'
  ),
  건록: mk(
    p('Stand-on-your-own day', '스스로 서는 날'),
    p('a saju marker for your own strength', '내 힘을 뜻하는 사주 표시'),
    p('doing things yourself tends to go well', '내 손으로 하는 일이 잘 되는 편이에요'),
    '建祿',
    'geonrok'
  ),
  제왕: mk(
    p('Full-strength day', '힘이 가득한 날'),
    p('a saju marker for strength at its peak', '힘이 가장 센 때를 뜻하는 사주 표시'),
    p('you have plenty of push, so it is easy to overdo', '힘이 넘쳐서 무리하기 쉬워요'),
    '帝旺',
    'jewang'
  ),
  장성: mk(
    p('Lead day', '앞장서는 날'),
    p('a saju marker for taking the lead', '앞장서는 것을 뜻하는 사주 표시'),
    p('taking the lead tends to feel natural', '앞장서는 게 자연스러운 편이에요'),
    '將星',
    'jangseong'
  ),
  반안: mk(
    p('Steady-footing day', '자리 잡는 날'),
    p('a saju marker for settling in', '자리 잡는 것을 뜻하는 사주 표시'),
    p('settling into a routine tends to feel good', '하던 일에 자리 잡기 좋은 편이에요'),
    '攀鞍',
    'banan'
  ),
  화개: mk(
    p('Reflective day', '돌아보는 날'),
    p('a saju marker for quiet thought', '조용한 생각을 뜻하는 사주 표시'),
    p('quiet thinking and art tend to suit you', '조용히 생각하거나 만드는 일이 맞는 편이에요'),
    '華蓋',
    'hwagae'
  ),
  도화: mk(
    p('Charm day', '매력의 날'),
    p('a saju marker for charm', '매력을 뜻하는 사주 표시'),
    p('people tend to notice you', '사람들 눈에 띄는 편이에요'),
    '桃花',
    'dohwa'
  ),
  홍염살: mk(
    p('Charm day', '매력의 날'),
    p('a saju marker for charm', '매력을 뜻하는 사주 표시'),
    p('people tend to notice you', '사람들 눈에 띄는 편이에요'),
    '紅艶煞',
    'hongyeomsal'
  ),
  겁살: mk(
    p('Pushback day', '밀려나는 날'),
    p('a saju marker for pushback', '부딪힘을 뜻하는 사주 표시'),
    p('plans can meet pushback', '계획이 반대에 부딪힐 수 있어요'),
    '劫煞',
    'geopsal'
  ),
  재살: mk(
    p('Stuck day', '막히는 날'),
    p('a saju marker for feeling boxed in', '갇힌 느낌을 뜻하는 사주 표시'),
    p('things can feel boxed in', '일이 꽉 막힌 듯 느껴질 수 있어요'),
    '災煞',
    'jaesal'
  ),
  천살: mk(
    p('Out-of-your-hands day', '내 손을 떠난 날'),
    p('a saju marker for things you cannot steer', '내가 정할 수 없는 일을 뜻하는 사주 표시'),
    p('some things are out of your hands', '어떤 일은 내 뜻대로 되지 않을 수 있어요'),
    '天煞',
    'cheonsal'
  ),
  월살: mk(
    p('Slow-start day', '더디게 시작하는 날'),
    p('a saju marker for slow starts', '더딘 시작을 뜻하는 사주 표시'),
    p('new things can be slow to get going', '새 일이 더디게 움직일 수 있어요'),
    '月煞',
    'wolsal'
  ),
  망신: mk(
    p('Low-profile day', '조용히 지낼 날'),
    p('a saju marker for keeping a low profile', '드러내지 않는 것을 뜻하는 사주 표시'),
    p('it pays to keep a low profile', '조용히 지내는 편이 나아요'),
    '亡身',
    'mangsin'
  ),
  육해: mk(
    p('Snag day', '걸리는 날'),
    p('a saju marker for small snags', '작은 걸림을 뜻하는 사주 표시'),
    p('small snags can slow things down', '작은 걸림이 일을 늦출 수 있어요'),
    '六害',
    'yukhae'
  ),
  현침: mk(
    p('Sharp-edge day', '날 선 날'),
    p('a saju marker for sharp words', '날 선 말을 뜻하는 사주 표시'),
    p('words can come out sharper than you mean', '말이 뜻보다 날카롭게 나갈 수 있어요'),
    '懸針',
    'hyeonchim'
  ),
  고신: mk(
    p('Alone-time day', '혼자 있는 날'),
    p('a saju marker for time alone', '혼자 있는 시간을 뜻하는 사주 표시'),
    p('you may want more time to yourself', '혼자만의 시간이 더 필요할 수 있어요'),
    '孤辰',
    'gosin'
  ),
  과숙: mk(
    p('Alone-time day', '혼자 있는 날'),
    p('a saju marker for time alone', '혼자 있는 시간을 뜻하는 사주 표시'),
    p('you may want more time to yourself', '혼자만의 시간이 더 필요할 수 있어요'),
    '寡宿',
    'gwasuk'
  ),
  괴강: mk(
    p('Strong-willed day', '고집 센 날'),
    p('a saju marker for a strong will', '센 고집을 뜻하는 사주 표시'),
    p('you can dig in harder than usual', '평소보다 고집이 셀 수 있어요'),
    '魁罡',
    'goegang'
  ),
  양인: mk(
    p('Intense day', '센 날'),
    p('a saju marker for intensity', '센 기운을 뜻하는 사주 표시'),
    p('feelings can run hot', '마음이 뜨거워지기 쉬워요'),
    '羊刃',
    'yangin'
  ),
  백호: mk(
    p('Bumpy day', '덜컹이는 날'),
    p('a saju marker for a bumpy stretch', '덜컹이는 흐름을 뜻하는 사주 표시'),
    p('the day can feel bumpy', '하루가 덜컹일 수 있어요'),
    '白虎',
    'baekho'
  ),
  공망: mk(
    p('Hollow day', '비어 있는 날'),
    p('a saju marker for plans that feel thin', '빈 듯한 계획을 뜻하는 사주 표시'),
    p('plans may feel thinner than they look', '계획이 보기보다 비어 있을 수 있어요'),
    '空亡',
    'gongmang'
  ),
  귀문관: mk(
    p('Restless day', '마음이 들뜨는 날'),
    p('a saju marker for a restless mind', '들뜬 마음을 뜻하는 사주 표시'),
    p('your mind can feel restless', '마음이 들뜰 수 있어요'),
    '鬼門關',
    'gwimungwan'
  ),
  원진: mk(
    p('Touchy day', '예민한 날'),
    p('a saju marker for touchy moods', '예민함을 뜻하는 사주 표시'),
    p('small things can feel touchy', '작은 일에도 예민해질 수 있어요'),
    '怨嗔',
    'wonjin'
  ),
  천라지망: mk(
    p('Tangled day', '얽히는 날'),
    p('a saju marker for tangled plans', '얽힌 계획을 뜻하는 사주 표시'),
    p('plans can get tangled', '계획이 얽힐 수 있어요'),
    '天羅地網',
    'cheonra jimang'
  ),
  삼재: mk(
    p('Heavy day', '무거운 날'),
    p('a saju marker for a heavier stretch', '무거운 시기를 뜻하는 사주 표시'),
    p('the day can feel heavier than usual', '하루가 평소보다 무겁게 느껴질 수 있어요'),
    '三災',
    'samjae'
  ),
  역마: mk(
    p('On-the-move day', '움직이는 날'),
    p('a saju marker for movement', '움직임을 뜻하는 사주 표시'),
    p('you may feel like moving around', '이리저리 움직이고 싶을 수 있어요'),
    '驛馬',
    'yeokma'
  ),
}

/** 엔진 신살 이름 → 표 키('장성살' → '장성', '천을귀인 활성' → '천을귀인'). 없으면 null. */
export function markerKey(name: string): string | null {
  const base = name.replace(/ 활성$/, '').trim()
  if (MARKER[base]) return base
  const noSal = base.replace(/살$/, '')
  if (MARKER[noSal]) return noSal
  return null
}

// ── 12운성 — 글자 그대로의 이름(죽음 · 병 · 무덤)을 쓰지 않는다 ───────────────────
export interface StageWords {
  /** 단계 이름 — '“winding down” phase'. */
  name: Pair
  /** 'better for finishing than starting'. */
  gloss: Pair
  hanja: string
}
export const STAGE: Readonly<Record<string, StageWords>> = {
  장생: {
    name: p('starting to grow', '자라기 시작하는'),
    gloss: p('good for fresh starts', '새로 시작하기 좋은 때'),
    hanja: '長生',
  },
  목욕: {
    name: p('freshening up', '새로 씻는'),
    gloss: p('a time that can feel a little unsettled', '조금 들뜰 수 있는 때'),
    hanja: '沐浴',
  },
  관대: {
    name: p('getting ready', '채비하는'),
    gloss: p('good for getting ready and showing up', '채비하고 나서기 좋은 때'),
    hanja: '冠帶',
  },
  건록: {
    name: p('standing on your own', '스스로 서는'),
    gloss: p('good for doing things yourself', '내 손으로 하기 좋은 때'),
    hanja: '建祿',
  },
  제왕: {
    name: p('at full strength', '힘이 가득한'),
    gloss: p('strong, but easy to overdo', '힘이 세지만 무리하기 쉬운 때'),
    hanja: '帝旺',
  },
  쇠: {
    name: p('easing off', '힘을 빼는'),
    gloss: p('better for steady work than big pushes', '크게 밀기보다 꾸준히 하기 좋은 때'),
    hanja: '衰',
  },
  병: {
    name: p('running low', '기운이 낮은'),
    gloss: p('a time to pace yourself', '속도를 조절할 때'),
    hanja: '病',
  },
  사: {
    name: p('winding down', '마무리하는'),
    gloss: p('better for finishing than starting', '시작보다 마무리에 맞는 때'),
    hanja: '死',
  },
  묘: {
    name: p('storing away', '갈무리하는'),
    gloss: p('better for tidying up than launching', '새로 벌이기보다 정리하기 좋은 때'),
    hanja: '墓',
  },
  절: {
    name: p('ready to reset', '새로 고르는'),
    gloss: p('good for letting go of what is done', '끝난 일을 내려놓기 좋은 때'),
    hanja: '絶',
  },
  태: {
    name: p('a new seed', '새 씨앗인'),
    gloss: p('a time when ideas are just forming', '생각이 막 생기는 때'),
    hanja: '胎',
  },
  양: {
    name: p('being looked after', '보살핌 받는'),
    gloss: p('good for taking in support', '도움을 받아들이기 좋은 때'),
    hanja: '養',
  },
}
/** 엔진의 다른 이름 → 표 키. */
export const STAGE_ALIAS: Readonly<Record<string, string>> = { 임관: '건록', 왕지: '제왕' }

// ── 응용 격국(패턴) ────────────────────────────────────────────────────
export interface PatternWords {
  /** 'a support pattern' — '…ways' 목록과 이름에. */
  short: Pair
  /** 'learning and backing add to your strength'. */
  gloss: Pair
  /** 인성(도움) 쪽 패턴 — 도움 받는 날엔 그날 천간 묶음(stem)에 든다. */
  resource: boolean
}
export const PATTERN: Readonly<Record<string, PatternWords>> = {
  인생비겁: {
    short: p('a support pattern', '뒷받침 패턴'),
    gloss: p('learning and backing add to your strength', '배움과 도움이 내 힘을 더해요'),
    resource: true,
  },
  관인상생: {
    short: p('a duty-and-learning pattern', '책임과 배움 패턴'),
    gloss: p('duty and learning feed each other', '책임과 배움이 서로 북돋아요'),
    resource: true,
  },
  비겁탈재: {
    short: p('a crowding pattern', '붐비는 패턴'),
    gloss: p('too many hands reach for the same thing', '여러 손이 같은 것을 잡으려 해요'),
    resource: false,
  },
  재생관: {
    short: p('an effort-and-standing pattern', '노력과 자리 패턴'),
    gloss: p('steady effort builds your standing', '꾸준한 노력이 내 자리를 만들어요'),
    resource: false,
  },
  효식탈: {
    short: p('a blocked-output pattern', '막힌 표현 패턴'),
    gloss: p('overthinking gets in the way of making things', '생각이 많아 만들기가 막혀요'),
    resource: false,
  },
  식신제살: {
    short: p('a skill-over-pressure pattern', '솜씨로 압박을 다루는 패턴'),
    gloss: p('your skills help you handle pressure', '내 솜씨가 압박을 다루게 도와요'),
    resource: false,
  },
  관살혼잡: {
    short: p('a mixed-pressure pattern', '여러 압박 패턴'),
    gloss: p('pressure comes from several sides at once', '여러 쪽에서 한꺼번에 압박이 와요'),
    resource: false,
  },
}
/** '印生比劫 (인생비겁)' → '인생비겁'. */
export function patternKey(name: string): string | null {
  const m = /\(([가-힣]+)\)/u.exec(name)
  return m && PATTERN[m[1]] ? m[1] : null
}

// ── 점성 ──────────────────────────────────────────────────────────────
export const ASPECT_VERB: Readonly<Record<string, Pair>> = {
  '△': p('in harmony with', '조화를 이루는'),
  '✶': p('in step with', '호응하는'),
  '□': p('at odds with', '어긋나는'),
  '☍': p('opposite', '마주 보는'),
  '☌': p('meeting', '만나는'),
}
/**
 * 'For checking against an almanac' 접힘(EN) — 기호(☌ □ …) 대신 천문력 · 점성 달력이 쓰는 영어
 * 이름. 한국어 접힘은 원래 기호를 그대로 쓴다.
 */
export const ASPECT_TECH_EN: Readonly<Record<string, string>> = {
  '☌': 'conjunct',
  '☍': 'opposite',
  '□': 'square',
  '△': 'trine',
  '✶': 'sextile',
}
/** 본명 점의 영어 이름(EN 접힘) — 없으면 엔진 이름(행성은 이미 영어). */
export const POINT_TECH_EN: Readonly<Record<string, string>> = {
  'True Node': 'North Node',
  'Mean Node': 'North Node',
  Lilith: 'Lilith (the Moon’s far point)',
  Ascendant: 'Ascendant (rising point)',
  MC: 'Midheaven',
}
export const BODY: Readonly<Record<string, Pair>> = {
  Sun: p('Sun', '태양'),
  Moon: p('Moon', '달'),
  Mercury: p('Mercury', '수성'),
  Venus: p('Venus', '금성'),
  Mars: p('Mars', '화성'),
  Jupiter: p('Jupiter', '목성'),
  Saturn: p('Saturn', '토성'),
  Uranus: p('Uranus', '천왕성'),
  Neptune: p('Neptune', '해왕성'),
  Pluto: p('Pluto', '명왕성'),
}
/** 한국어 행성 이름(교차 신호 이름의 뒷부분) → 영어 키. */
export const BODY_OF_KO: Readonly<Record<string, string>> = {
  태양: 'Sun',
  달: 'Moon',
  수성: 'Mercury',
  금성: 'Venus',
  화성: 'Mars',
  목성: 'Jupiter',
  토성: 'Saturn',
  천왕성: 'Uranus',
  해왕성: 'Neptune',
  명왕성: 'Pluto',
}

export interface PointWords {
  /** 'your birth Venus'. */
  name: Pair
  /** 'love and the people you like'. */
  stands: Pair
}
const pt = (name: Pair, stands: Pair): PointWords => ({ name, stands })
export const POINT: Readonly<Record<string, PointWords>> = {
  Sun: pt(p('your birth Sun', '내 본명 태양'), p('who you are', '나라는 사람')),
  Moon: pt(p('your birth Moon', '내 본명 달'), p('home and feelings', '집과 마음')),
  Mercury: pt(p('your birth Mercury', '내 본명 수성'), p('thinking and talk', '생각과 말')),
  Venus: pt(
    p('your birth Venus', '내 본명 금성'),
    p('love and the people you like', '사랑과 좋아하는 사람')
  ),
  Mars: pt(p('your birth Mars', '내 본명 화성'), p('drive', '추진력')),
  Jupiter: pt(p('your birth Jupiter', '내 본명 목성'), p('growth and ideas', '성장과 생각')),
  Saturn: pt(p('your birth Saturn', '내 본명 토성'), p('duty and work', '책임과 일')),
  Uranus: pt(p('your birth Uranus', '내 본명 천왕성'), p('sudden change', '갑작스러운 변화')),
  Neptune: pt(p('your birth Neptune', '내 본명 해왕성'), p('dreams and imagination', '꿈과 상상')),
  Pluto: pt(p('your birth Pluto', '내 본명 명왕성'), p('deep change', '깊은 변화')),
  Chiron: pt(p('your birth Chiron', '내 본명 키론'), p('tender spots', '여린 곳')),
  'True Node': pt(
    p('your North Node', '내 북쪽 교점'),
    p('the direction you are growing in', '내가 자라 가는 방향')
  ),
  Lilith: pt(
    p('the Moon’s far point (Lilith)', '달의 가장 먼 점(릴리스)'),
    p('the parts of you that you keep to yourself', '혼자 간직하는 나의 면')
  ),
  Ascendant: pt(p('your rising sign', '내 상승점'), p('how you come across', '내가 드러나는 모습')),
  MC: pt(p('the top of your chart', '내 차트의 꼭대기'), p('work and standing', '일과 위치')),
}
/** 맞은편 각도점 — 달이 MC 맞은편이면 '차트의 바닥', 상승점 맞은편이면 '짝의 자리'. */
export const OPPOSITE_POINT: Readonly<Record<string, PointWords & { verb: Pair }>> = {
  MC: {
    name: p('the base of your chart', '내 차트의 바닥'),
    stands: p('home and roots', '집과 뿌리'),
    verb: p('on', '위에 있는'),
  },
  Ascendant: {
    name: p('your rising sign', '내 상승점'),
    stands: p('partners and the people closest to you', '짝과 가장 가까운 사람'),
    verb: p('opposite', '마주 보는'),
  },
}

/** 아라비아 로트 — 'Lot of Spirit' 의 뜻. */
export const LOT: Readonly<Record<string, Pair>> = {
  Spirit: p('will and purpose', '의지와 목적'),
  Fortune: p('everyday circumstances', '일상의 형편'),
  Eros: p('what you long for', '바라는 것'),
  Necessity: p('what you have to deal with', '다뤄야 할 일'),
  Victory: p('confidence and wins', '자신감과 성취'),
  Nemesis: p('what holds you back', '나를 붙잡는 것'),
  Courage: p('courage', '용기'),
}
export const LOT_KO: Readonly<Record<string, string>> = {
  Spirit: '정신의 로트',
  Fortune: '행운의 로트',
  Eros: '에로스의 로트',
  Necessity: '필연의 로트',
  Victory: '승리의 로트',
  Nemesis: '네메시스의 로트',
  Courage: '용기의 로트',
}

/**
 * 그날 사주 영역 → 'Where each one lands' 의 말. making 의 EN 은 그날 문장 · 괄호 라벨과 같은 이름
 * 'ideas and creative work'(dayCrossWords AREA_WORD 머리 주석) — 'Both land on ideas and creative work.'
 */
export const AGREE_AREA: Readonly<Record<Area, Pair>> = {
  you: p('you and your own plans', '나와 내 계획'),
  people: p('love and people', '사랑과 사람'),
  work: p('work', '일'),
  home: p('home and family', '집과 가족'),
  making: p('ideas and creative work', '생각과 만들기'),
}
/** 하우스로 영역을 얻은 점성 줄 — 'The Moon is passing the part of your chart for …'. */
export const ZONE_WORD: Readonly<Record<Area, Pair>> = {
  you: p('you', '나'),
  people: p('love and people', '사랑과 사람'),
  work: p('work', '일'),
  home: p('home and family', '집과 가족'),
  making: p('ideas and creative work', '생각과 만들기'),
}
/**
 * 본명 기둥이 서는 영역의 말(이유 줄의 '…stands for'). making 은 같은 이름으로 —
 * 'ideas and what you make' 는 괄호 라벨 '(ideas and creative work)' 바로 아래에서 세 번째 이름처럼 읽혔다.
 */
export const STANDS_FOR: Readonly<Record<Area, Pair>> = {
  you: p('you yourself', '나 자신'),
  home: p('home and family', '집과 가족'),
  work: p('work and the world around you', '일과 바깥 세상'),
  people: p('love and the people closest to you', '사랑과 가장 가까운 사람'),
  making: p('ideas and creative work', '생각과 내가 만드는 것'),
}

/**
 * 겹침의 기준율 — 5명 × 2달 310일에서 41%, 하늘을 같은 달 다른 날로 옮긴 우연 기준선 39%
 * (cal3 build/v21 sim-report). 'Where each one lands' 에만 둔다.
 */
export const BASE: Pair = p(
  'Saju and astrology land on the same part of life on about 4 in 10 days, about as often as chance, so this describes the day; it isn’t proof.',
  '사주와 점성은 열흘에 네 번쯤 같은 쪽을 가리켜요. 우연과 비슷한 정도라서, 이건 그날을 묘사하는 말이지 증거가 아니에요.'
)

const NUM_EN = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight']
/** 'N 개' 앞의 관형 수사 — '한 개' · '두 개'. */
const NUM_KO = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']

/** 'Two more Moon contacts also pulled the day down.' */
export function astroMoreWords(
  n: number,
  moonAll: boolean,
  dir: 'pull' | 'lift' | 'both',
  L: AppLocale
): string {
  if (L === 'ko') {
    const what = moonAll ? '달 접촉' : '행성 접촉'
    const how =
      dir === 'pull'
        ? '하루를 끌어내렸어요'
        : dir === 'lift'
          ? '하루를 끌어올렸어요'
          : '점수에 들었어요 — 올린 것도 내린 것도 있어요'
    return `${what} ${NUM_KO[n] ?? n} 개가 더 ${how}.`
  }
  const what = `${moonAll ? 'Moon contact' : 'planet contact'}${n > 1 ? 's' : ''}`
  if (dir === 'both')
    return `${NUM_EN[n] ?? String(n)} more ${what} also counted: ${n === 2 ? 'one lifted the day and one pulled it down' : 'some lifted the day and some pulled it down'}.`
  const how = dir === 'pull' ? 'pulled the day down' : 'lifted the day'
  return `${NUM_EN[n] ?? String(n)} more ${what} also ${how}.`
}

/**
 * 누구에게나 같은 하늘의 일(밝은 별과 만남 · 빈 달 · 택일 하늘) — 카드 점성 줄 뒤 한 줄. 내 차트와의
 * 접촉이 아니라서 'Moon contact' 로 세지 않는다(cal6 P9).
 */
export function astroSkyMoreWords(n: number, dir: 'pull' | 'lift' | 'both', L: AppLocale): string {
  if (L === 'ko') {
    const how =
      dir === 'pull'
        ? '하루를 끌어내렸어요'
        : dir === 'lift'
          ? '하루를 끌어올렸어요'
          : '점수에 들었어요 — 올린 것도 내린 것도 있어요'
    return `누구에게나 같은 하늘의 일 ${NUM_KO[n] ?? n} 개도 ${how}.`
  }
  const what =
    n === 1
      ? 'A sky event that everyone shares'
      : `${NUM_EN[n] ?? String(n)} sky events that everyone shares`
  if (dir === 'both')
    return `${what} also counted: ${n === 2 ? 'one lifted the day and one pulled it down' : 'some lifted the day and some pulled it down'}.`
  return `${what} also ${dir === 'pull' ? 'pulled the day down' : 'lifted the day'}.`
}

/** 누구에게나 같은 하늘의 일 — 카드 · 접힘 · almanac 접힘 머리의 앞말과 뜻 한 줄. */
export const SKY_EVENT = {
  // 'the sky' 는 날씨로 읽혀 내용 문장에 쓰지 않는다(HONESTY_BANNED_EN).
  prefix: p('Sky event for everyone: ', '모두의 하늘: '),
  starMean: p(
    'Astrologers read a bright star as a note on the day itself: the same sky for everyone, not a contact with your own chart.',
    '점성가들은 밝은 별을 그날 자체에 붙는 덧말로 읽어요. 누구에게나 같은 하늘이고, 내 차트와 닿는 접촉은 아니에요.'
  ),
  vocMean: p(
    'Astrologers call this a void Moon, and it is the same for everyone: a stretch better for finishing than starting.',
    '점성에서 ‘빈 달’이라 부르는 때로, 누구에게나 같아요. 새로 벌이기보다 마무리에 맞아요.'
  ),
  electionLabel: p('a sky astrologers favor for planning', '점성가들이 계획할 날로 반기는 하늘'),
  electionMean: p(
    'Astrologers pick dates from the day’s sky, which is the same for everyone where you are.',
    '점성가들은 그날 하늘로 날을 골라요. 그곳에선 누구에게나 같은 하늘이에요.'
  ),
  agree: p(
    'The astrology that counted is a sky event for everyone, so it doesn’t point at one part of your life.',
    '점수에 든 점성은 누구에게나 같은 하늘의 일이라, 내 삶의 한 부분을 가리키지 않아요.'
  ),
} as const

/**
 * 'About 9 of 10 parts saju, 1 part astrology.' (+ 방향 덧말). midMark — 들쭉날쭉 · 보통 날은 점성이
 * 표시를 '정한' 게 아니라 기울였을 뿐이라 'tipped the balance'.
 */
export function shareWords(
  sajuParts: number,
  clause: 'cancelPulls' | 'cancelLifts' | 'astroPulled' | 'astroLifted' | null,
  L: AppLocale,
  midMark = false
): string {
  if (L === 'ko') {
    if (sajuParts >= 10) return '10 모두 사주에서 왔어요.'
    let t = `10 가운데 사주 ${sajuParts}, 점성 ${10 - sajuParts} 정도예요.`
    if (clause === 'cancelPulls' || clause === 'cancelLifts')
      t += ` 사주의 올림과 내림이 거의 상쇄돼서, 점성의 ${clause === 'cancelPulls' ? '내림' : '올림'}이 ${midMark ? '균형을 기울였어요' : '이 표시를 정했어요'}.`
    else if (clause === 'astroPulled') t += ' 점성 쪽은 하루를 조금 끌어내렸어요.'
    else if (clause === 'astroLifted') t += ' 점성 쪽은 하루를 조금 끌어올렸어요.'
    return t
  }
  if (sajuParts >= 10) return 'All 10 parts from saju.'
  const a = 10 - sajuParts
  let t = `About ${sajuParts} of 10 parts saju, ${a} ${a === 1 ? 'part' : 'parts'} astrology.`
  if (clause === 'cancelPulls' || clause === 'cancelLifts')
    t += ` Saju's lifts and pulls nearly cancel, so astrology's ${clause === 'cancelPulls' ? 'pulls' : 'lifts'} ${midMark ? 'tipped the balance' : 'set this mark'}.`
  else if (clause === 'astroPulled') t += ' The astrology part pulled the day down a little.'
  else if (clause === 'astroLifted') t += ' The astrology part lifted the day a little.'
  return t
}

/** 'Counted 5 ways: a, b (twice).' */
export function waysWords(n: number, parts: Array<[string, number]>, L: AppLocale): string {
  if (L === 'ko') {
    const xs = parts.map(([d, k]) => (k > 1 ? `${d}(${k}번)` : d))
    return `${n}가지로 셌어요: ${xs.join(', ')}.`
  }
  const xs = parts.map(([d, k]) => (k > 1 ? `${d} (${k === 2 ? 'twice' : `${k} times`})` : d))
  return `Counted ${n} ways: ${xs.join(', ')}.`
}

export function hoursWaysWords(n: number, L: AppLocale): string {
  return L === 'ko'
    ? `${n}가지로 셌어요: 두 시간 칸마다 한 번씩.`
    : `Counted ${n} ways: once for each two-hour window.`
}

// ── 'Why:' 하루 한 문장(cal-plain step 2) ─────────────────────────────────
/**
 * 근거 카드가 이미 고른 사주 줄 하나와 점성 줄을 한 문장으로(22 낱말 이하). 판단을 하지 않는다:
 *  - 크기 · 방향은 그 줄의 띠(tag) 그대로 — 'is a big lift' · 'adds a small pull' (카드 줄의
 *    'Big lift' · 'Small pull' 과 같은 말).
 *  - 두 체계가 '맞는다' · '확인한다'고 하지 않는다 — 사주 쪽과 점성 쪽을 ';' 로 나란히 둘 뿐.
 *  - 'today' 를 쓰지 않는다 — 지난 날 · 앞날에 tense()가 'that day' 로 바꾸며 낱말이 늘지 않게.
 *  - 너무 길면 같은 줄의 짧은 이름으로, 그래도 길면 점성 쪽을 'the planets' 로 줄인다.
 */
export const BECAUSE_MAX_WORDS = 22

/**
 * 문장 속 이름 — full(그 줄 그대로) · mid(점성 접촉: 각의 말만 뺀 'the Moon touching your Venus') ·
 * short(같은 줄의 짧은 이름). 로케일 말로 이미 렌더된 것.
 */
export interface BecausePhrase {
  full: string
  /** 점성 줄만 — full 보다 짧고 short 보다 많이 말하는 이름(없으면 건너뛴다). */
  mid?: string
  short: string
  tag: ReasonTag
  /** 주어가 여럿('slower two-hour windows') — EN 동사 'are'. */
  plural?: boolean
  /**
   * full 이 이유를 말한다(오행의 역할 — 'which your chart finds hard,') — 길면 점성 이름을 먼저
   * 줄이고 이것은 지킨다.
   */
  keep?: boolean
}

/** 낱말 수(공백으로 나눈 조각) — EN · KO 같은 규칙. */
export const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length

const SIZE_EN = { big: 'big', medium: 'medium', small: 'small' } as const
/** 'a big lift' · 'a push and pull'. */
const tagNounEn = (t: ReasonTag): string =>
  t.dir === 'mix' || !t.size ? 'a push and pull' : `a ${SIZE_EN[t.size]} ${t.dir}`

/** 점성이 점수에 들지 않은 날의 뒷말. */
export const BECAUSE_QUIET: Readonly<Record<'small' | 'none', Pair>> = {
  small: p('the planets add too little to count', '점성은 점수에 들 만큼 크지 않아요'),
  none: p('no planet touches your chart closely', '내 차트에 가까이 닿는 행성은 없어요'),
}

const BECAUSE_NONE: Pair = p(
  'Nothing in saju or the planets stood out.',
  '사주에서도 점성에서도 두드러진 것이 없었어요.'
)

/** null = 점성 줄을 'the planets' 로만 말한다(이름이 너무 길 때). */
type AstroName = string | null

function frameEn(
  s: BecausePhrase,
  sName: string,
  a: BecausePhrase | null,
  aName: AstroName,
  quiet: 'small' | 'none'
): string {
  const head = `In saju, ${sName} ${s.plural ? 'are' : 'is'} ${tagNounEn(s.tag)}`
  if (!a) return `${head}; ${BECAUSE_QUIET[quiet].en}.`
  return aName === null
    ? `${head}; the planets add ${tagNounEn(a.tag)}.`
    : `${head}; ${aName} adds ${tagNounEn(a.tag)}.`
}
function frameKo(
  s: BecausePhrase,
  sName: string,
  a: BecausePhrase | null,
  aName: AstroName,
  quiet: 'small' | 'none'
): string {
  // 섞인 줄은 '올림과 내림이고' 대신 '올림과 내림을 함께 주고'(같은 뜻, 덜 어색하게).
  const mixed = (t: ReasonTag) => t.dir === 'mix' || !t.size
  const head = mixed(s.tag)
    ? `사주에서는 ${josa(sName, '이', '가')} 올림과 내림을 함께 주고`
    : `사주에서는 ${josa(sName, '이', '가')} ${tagWords(s.tag, 'ko')}이고`
  if (!a) return `${head}, ${BECAUSE_QUIET[quiet].ko}.`
  const tail = mixed(a.tag) ? '올림과 내림을 함께 줘요.' : `${tagWords(a.tag, 'ko')}이에요.`
  return aName === null
    ? `${head}, 점성은 ${tail}`
    : `${head}, 점성에서는 ${josa(aName, '이', '가')} ${tail}`
}

/**
 * 'In saju, the Ox day set against your birth-day Goat is a big pull; the Moon at odds with your
 * Mars adds a small pull.' — 22 낱말이 넘으면 차례로 줄인다(점성: 'the Moon touching your Mars' →
 * 'a Moon contact'). 마지막 후보(사주 짧은 이름 + 'the planets')는 늘 짧다.
 */
export function becauseWords(
  saju: BecausePhrase | null,
  astro: BecausePhrase | null,
  quiet: 'small' | 'none',
  L: AppLocale
): string {
  return becausePick(saju, astro, quiet, L).text
}

/** becauseWords 가 고른 문장과 그 문장에 쓴 이름(사주 · 점성) — short 가 같은 이름을 쓴다. */
interface BecausePicked {
  text: string
  sName: string | null
  aName: AstroName
}

function becausePick(
  saju: BecausePhrase | null,
  astro: BecausePhrase | null,
  quiet: 'small' | 'none',
  L: AppLocale
): BecausePicked {
  if (!saju) {
    // 상위 신호에 사주 줄이 하나도 없는 날(드묾) — 점성 줄만.
    if (!astro) return { text: BECAUSE_NONE[L], sName: null, aName: null }
    const one = (n: string) =>
      L === 'ko'
        ? `사주에서는 두드러진 기호가 없고, 점성에서는 ${josa(n, '이', '가')} ${tagWords(astro.tag, 'ko')}이에요.`
        : `In saju, no sign stood out; ${n} adds ${tagNounEn(astro.tag)}.`
    const full = one(astro.full)
    return wordCount(full) <= BECAUSE_MAX_WORDS
      ? { text: full, sName: null, aName: astro.full }
      : { text: one(astro.short), sName: null, aName: astro.short }
  }
  const frame = L === 'ko' ? frameKo : frameEn
  // 점성 이름은 full → mid → short 차례로 줄인다. 사주가 이유를 담은 이름(keep)이면 사주 full 을
  // 먼저 지키고, 아니면 사주를 먼저 줄인다.
  const aNames = [astro?.full, astro?.mid, astro?.short].filter((x): x is string => !!x)
  const tries: Array<[string, AstroName]> = astro
    ? [
        ...(saju.keep
          ? [
              ...aNames.map((a): [string, AstroName] => [saju.full, a]),
              ...aNames.map((a): [string, AstroName] => [saju.short, a]),
            ]
          : aNames.flatMap(
              (a): Array<[string, AstroName]> => [
                [saju.full, a],
                [saju.short, a],
              ]
            )),
        [saju.full, null],
        [saju.short, null],
      ]
    : [
        [saju.full, null],
        [saju.short, null],
      ]
  let out: BecausePicked = { text: '', sName: null, aName: null }
  for (const [sn, an] of tries) {
    out = { text: frame(saju, sn, astro, an, quiet), sName: sn, aName: an }
    if (wordCount(out.text) <= BECAUSE_MAX_WORDS) return out
  }
  return out
}

// ── 'Why:' 짧은 문장(압축 달력 T2 · T4) ────────────────────────────────
/**
 * 절의 크기 순위 — 띠 그대로(big 3 · medium 2 · small 1). 섞인 줄(push and pull)은 올림 · 내림이
 * 둘 다 있어 medium 과 같은 2.
 */
export function clauseRank(t: ReasonTag): number {
  if (t.dir === 'mix' || !t.size) return 2
  return t.size === 'big' ? 3 : t.size === 'medium' ? 2 : 1
}

/** 짧은 문장에서 어느 절을 보이나 — 'saju' · 'astro' · 'both'. */
export function becauseShortSide(
  saju: BecausePhrase | null,
  astro: BecausePhrase | null
): 'saju' | 'astro' | 'both' | 'none' {
  if (!saju && !astro) return 'none'
  if (!saju) return 'astro'
  if (!astro) return 'saju'
  const rs = clauseRank(saju.tag)
  const ra = clauseRank(astro.tag)
  if (ra > rs) return 'astro'
  // 같은 크기에 한쪽은 올림 · 한쪽은 내림 — 하나만 보이면 다른 쪽을 숨기는 셈이라 둘 다.
  if (
    ra === rs &&
    new Set([saju.tag.dir, astro.tag.dir]).size === 2 &&
    saju.tag.dir !== 'mix' &&
    astro.tag.dir !== 'mix'
  )
    return 'both'
  return 'saju'
}

/**
 * 압축 달력의 'Why:' — becauseWords 와 같은 줄 · 같은 이름에서, 더 큰 절 하나를 그 절의 출처 틀
 * ('In saju,' · 'In astrology,')과 함께(T4). 같은 크기면 사주, 같은 크기의 올림 · 내림이면 둘 다.
 * '점성은 점수에 들 만큼 크지 않다' 꼬리는 뺀다(T2) — 그 말은 접힘의 근거 카드에 그대로 있다.
 * 새 판단이 아니다: 크기 · 방향은 그 줄의 띠(tag) 그대로다.
 */
export function becauseShortWords(
  saju: BecausePhrase | null,
  astro: BecausePhrase | null,
  quiet: 'small' | 'none',
  L: AppLocale
): string {
  const picked = becausePick(saju, astro, quiet, L)
  const side = becauseShortSide(saju, astro)
  if (side === 'none') return picked.text
  const mixed = (t: ReasonTag) => t.dir === 'mix' || !t.size
  const sajuClause = (): string => {
    const s = saju!
    const n = picked.sName ?? s.full
    if (L === 'ko')
      return mixed(s.tag)
        ? `사주에서는 ${josa(n, '이', '가')} 올림과 내림을 함께 줘요.`
        : `사주에서는 ${josa(n, '이', '가')} ${tagWords(s.tag, 'ko')}이에요.`
    return `In saju, ${n} ${s.plural ? 'are' : 'is'} ${tagNounEn(s.tag)}`
  }
  const astroClause = (lead: boolean): string => {
    const a = astro!
    const n = picked.aName
    if (L === 'ko') {
      const tail = mixed(a.tag) ? '올림과 내림을 함께 줘요.' : `${tagWords(a.tag, 'ko')}이에요.`
      return n === null ? `점성은 ${tail}` : `점성에서는 ${josa(n, '이', '가')} ${tail}`
    }
    const body =
      n === null ? `the planets add ${tagNounEn(a.tag)}` : `${n} adds ${tagNounEn(a.tag)}`
    return `${lead ? 'In astrology' : 'in astrology'}, ${body}`
  }
  if (side === 'saju') return L === 'ko' ? sajuClause() : `${sajuClause()}.`
  if (side === 'astro') return L === 'ko' ? astroClause(true) : `${astroClause(true)}.`
  // both — KO 는 엔진 문장과 같은 꼴(사주 …이고, 점성에서는 …).
  if (L === 'ko') return frameKo(saju!, picked.sName ?? saju!.full, astro, picked.aName, quiet)
  const both = `${sajuClause()}; ${astroClause(false)}.`
  if (wordCount(both) <= BECAUSE_MAX_WORDS) return both
  // 'in astrology,' 두 낱말로 22 를 넘기면 이름을 줄인다.
  const s = saju!
  const a = astro!
  const head = (n: string) => `In saju, ${n} ${s.plural ? 'are' : 'is'} ${tagNounEn(s.tag)}`
  const tail = (n: string | null) =>
    n === null
      ? `in astrology, the planets add ${tagNounEn(a.tag)}`
      : `in astrology, ${n} adds ${tagNounEn(a.tag)}`
  // becausePick 과 같은 차례 — 사주가 이유를 담은 이름(keep)이면 사주 full 을 먼저 지키고, 아니면
  // 점성 이름을 지키며 사주를 먼저 줄인다. 이름이 다 안 맞으면 'the planets'.
  const aNamed = [a.full, a.mid, a.short].filter((x): x is string => !!x)
  const tries: Array<[string, string | null]> = [
    ...(s.keep
      ? [s.full, s.short].flatMap((sn) => aNamed.map((an): [string, string] => [sn, an]))
      : aNamed.flatMap(
          (an): Array<[string, string]> => [
            [s.full, an],
            [s.short, an],
          ]
        )),
    [s.full, null],
    [s.short, null],
  ]
  let out = both
  for (const [sn, an] of tries) {
    out = `${head(sn)}; ${tail(an)}.`
    if (wordCount(out) <= BECAUSE_MAX_WORDS) return out
  }
  return out
}
