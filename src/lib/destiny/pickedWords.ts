/**
 * '계산이 고른 때'(pickedTimes) 의 낱말표 — 센 사실마다 쉬운 말 하나(ko/en 한 쌍). 셈도 고르기도 없다.
 *
 * 말의 규칙
 *   - 십성마다 말이 셋이다: 그 오행이 돕는 쪽이면 good, 짐이면 hard, 어느 쪽도 아니면(한신) even. even 은 좋다고도
 *     힘들다고도 하지 않는다 — 한신을 그 줄의 쪽으로 읽어 '돈 걱정이 커짐'이라 적었다가 돈이 드는 때를 뒤집은 적이 있다.
 *   - 답은 줄의 말을 옮긴다. 그래서 일어날 일로 장담하지 않고, 돈이 생긴다거나 사람이 나타난다고 약속하지 않는다.
 *   - 부딪치는 자리 뒤의 {work} · {home} 은 보기를 넣는 자리다. 블록에서 처음 나올 때만 보기가 되고 그 뒤로는
 *     비운다(resolveExamples).
 */
import type { LoveYearSign } from '@/lib/destiny/loveYears'
import type { TenGodKey } from '@/lib/destiny/yearReport/areas'

export type Pair = Readonly<Record<'ko' | 'en', string>>
export const w = (ko: string, en: string): Pair => ({ ko, en })

/** 십성 다섯 묶음 — 나 · 내놓는 것 · 돈 · 맡은 일 · 배움. */
export type GodGroup = 'self' | 'output' | 'wealth' | 'duty' | 'learn'
export type Tone = 'good' | 'hard' | 'even'
export type GodWord = Readonly<Record<Tone, Pair>>
export type GodWords = Readonly<Record<TenGodKey, GodWord>>

const said = (good: Pair, hard: Pair, even: Pair): GodWord => ({ good, hard, even })
/** 한 묶음의 두 십성이 같은 말을 쓰는 표. */
const byGroup = (g: Readonly<Record<GodGroup, GodWord>>): GodWords => ({
  companion: g.self,
  robWealth: g.self,
  eatingGod: g.output,
  hurtingOfficer: g.output,
  indirectWealth: g.wealth,
  directWealth: g.wealth,
  sevenKillings: g.duty,
  directOfficer: g.duty,
  indirectResource: g.learn,
  directResource: g.learn,
})

const WEALTH = said(
  w('돈을 모으기 좋음', 'a good time to put money aside'),
  w('돈 걱정이 커지기 쉬움', 'money worries are more likely'),
  w('돈이 들고 나는 일이 많아짐', 'more money coming in and going out')
)
const MORE_DUTY = w('맡는 일과 책임이 늘어남', 'more tasks and responsibility')

/** 어른의 10년 칸과 해 — 십성마다 따로 적어, 줄마다 같은 말이 되풀이되지 않게 한다. */
export const LIFE_WORDS: GodWords = {
  companion: said(
    w('내 방식대로 밀고 나감', 'you push ahead your own way'),
    w('혼자 떠맡고 지침', 'you carry it alone and wear out'),
    w('내 방식대로 하려는 마음이 커짐', 'you want to do things your own way')
  ),
  robWealth: said(
    w('뜻이 맞는 사람과 함께 밀고 나감', 'you push ahead with people on your side'),
    w('남과 견주고 다투느라 지침', 'competing and comparing wear you out'),
    w('경쟁할 일이 많아짐', 'more competition around you')
  ),
  eatingGod: said(
    w('할 줄 아는 것이 결과로 나옴', 'what you can do turns into results'),
    w('일을 너무 벌임', 'too many things started'),
    w('만들고 벌이는 일이 많아짐', 'more things made and started')
  ),
  hurtingOfficer: said(
    w('새로운 생각과 말이 통함', 'your ideas and the way you say them land'),
    w('하고 싶은 말이 앞서 부딪침', 'words come out too fast and cause trouble'),
    w('바꾸고 싶은 것이 많아짐', 'more you want to say and change')
  ),
  indirectWealth: WEALTH,
  directWealth: WEALTH,
  sevenKillings: said(
    w('어려운 일을 맡아 인정받기 쉬움', 'you are more likely to be trusted with the hard tasks'),
    w('책임에 눌림', 'duties weigh on you'),
    MORE_DUTY
  ),
  directOfficer: said(
    w('책임과 자리가 커짐', 'more responsibility and standing'),
    w('지킬 것이 많아 답답함', 'too many rules and expectations'),
    MORE_DUTY
  ),
  indirectResource: said(
    w('한 가지를 깊이 파고들어 실력이 늘어남', 'you go deep on one thing and get good at it'),
    w('생각만 길고 결과가 늦음', 'long thinking, late results'),
    w('혼자 생각하는 시간이 길어짐', 'more time thinking on your own')
  ),
  directResource: said(
    w('배우고 준비함', 'learning and preparing'),
    w('더 준비하려다 시작이 늦음', 'waiting to be ready, starting late'),
    w('배우는 일이 많아짐', 'more time spent learning')
  ),
}

/** 만 70세부터 시작하는 칸 — 자리와 성과가 아니라 그 나이의 하루로 적는다. */
export const SENIOR_WORDS: GodWords = byGroup({
  self: said(
    w('내 방식대로 편하게 지냄', 'you live the way you like'),
    w('혼자 참다가 지침', 'you keep things to yourself and tire'),
    w('내 방식대로 하려는 마음이 커짐', 'you want to do things your own way')
  ),
  output: said(
    w('할 줄 아는 것을 나눠 주는 재미가 있음', 'passing on what you know is a pleasure'),
    w('하고 싶은 일이 많아 지치기 쉬움', 'wanting to do too much can tire you'),
    w('만들고 이야기하는 시간이 많아짐', 'more time making things and talking')
  ),
  wealth: said(
    w('모아 둔 돈과 살림을 챙기기 좋음', 'a good time to look after savings and the home'),
    w('쓸 돈에 신경이 쓰임', 'spending is more on your mind'),
    w('돈과 살림을 정리할 일이 많아짐', 'more sorting out of money and belongings')
  ),
  duty: said(
    w('주변에서 믿고 물어보는 어른이 됨', 'people come to you for advice'),
    w('챙길 일이 많아 부담스러움', 'looking after everything can feel heavy'),
    w('챙길 일이 늘어남', 'more to look after')
  ),
  learn: said(
    w('배우고 돌아보는 시간이 즐거움', 'time to learn and look back is a pleasure'),
    w('생각이 많아 결정이 늦음', 'long thinking, slow decisions'),
    w('혼자 생각하는 시간이 길어짐', 'more time thinking on your own')
  ),
})

/** 만 18세가 되기 전의 해와 칸 — 돈은 용돈으로. */
export const YOUNG_WORDS: GodWords = {
  ...LIFE_WORDS,
  ...(() => {
    const wealth = said(
      w('용돈과 물건을 알뜰히 챙김', 'careful with pocket money and belongings'),
      w('갖고 싶은 것이 자꾸 늘어남', 'you keep finding one more thing to want'),
      w('용돈 쓸 일이 많아짐', 'more ways to spend pocket money')
    )
    const duty = said(
      w('맡은 일을 잘 해냄', 'you handle what you are trusted with'),
      w('지킬 것이 많아 답답함', 'too many rules and expectations'),
      w('맡는 일이 늘어남', 'you are given more to do')
    )
    return {
      indirectWealth: wealth,
      directWealth: wealth,
      sevenKillings: duty,
      directOfficer: duty,
    }
  })(),
}

/** 지나간 어린 시절 — 지난 일이고, 우리가 본 일이 아니라 그랬을 수 있는 일이다. */
export const CHILDHOOD_WORDS: GodWords = byGroup({
  self: said(
    w('하고 싶은 대로 하며 컸을 수 있음', 'you may have grown up doing things your own way'),
    w('혼자 참은 일이 많았을 수 있음', 'you may have kept a lot to yourself'),
    w('하고 싶은 것이 뚜렷했을 수 있음', 'you may have known early what you wanted')
  ),
  output: said(
    w(
      '만들고 말하고 노는 일이 잘 맞았을 수 있음',
      'you may have loved making, talking and playing'
    ),
    w('이것저것 벌이다 말았을 수 있음', 'you may have started many things and finished few'),
    w('만들고 말하는 일이 많았을 수 있음', 'you may have spent much time making and talking')
  ),
  wealth: said(
    w('집에서 돈 걱정이 적었을 수 있음', 'money at home may have been little of a worry'),
    w('집안의 돈 걱정을 보고 컸을 수 있음', 'you may have seen money worries at home'),
    w('집안 살림을 일찍 알았을 수 있음', 'you may have noticed early how money works at home')
  ),
  duty: said(
    w('맡은 일을 잘 해내는 아이였을 수 있음', 'you may have been the child people could count on'),
    w(
      '지킬 것과 눈치 볼 일이 많았을 수 있음',
      'you may have grown up with many rules and expectations'
    ),
    w('어려서부터 맡은 일이 있었을 수 있음', 'you may have been given tasks early')
  ),
  learn: said(
    w('배우는 일이 잘 맞았을 수 있음', 'learning may have come easily'),
    w('생각은 많고 말은 적었을 수 있음', 'you may have thought a lot and said little'),
    w('혼자 생각하는 시간이 많았을 수 있음', 'you may have spent much time thinking')
  ),
})

export const MONEY_WORDS: GodWords = byGroup({
  self: said(
    w('내 힘으로 버는 돈이 늘기 쉬움', 'earning more by your own hands is more likely'),
    w(
      '남과 얽힌 돈이 나가기 쉬움(동업, 보증, 빌려주기, 한턱)',
      'money tied up with other people tends to go out (partnerships, co-signing, lending, treating)'
    ),
    w('함께 쓰는 돈이 늘어남(모임, 선물)', 'more shared spending (groups, gifts)')
  ),
  output: said(
    w('만든 것과 솜씨에 값을 매기고 청구하기 좋음', 'a good time to price your work and bill it'),
    w('벌인 일에 돈이 듦', 'the things you started cost money'),
    w('만든 것을 내놓고 값을 말할 일이 많아짐', 'more chances to offer your work and name a price')
  ),
  wealth: said(
    w(
      '들어올 돈과 쓸 돈이 또렷함(계약, 수금, 견적 비교)',
      'money in and out is clear (contracts, collecting, comparing quotes)'
    ),
    w('쓸 데가 자꾸 보임', 'you keep seeing one more thing to buy'),
    w('돈이 들고 나는 일이 많아짐', 'more money coming in and going out')
  ),
  duty: said(
    w(
      '맡은 일로 버는 돈이 안정되기 쉬움(월급, 수당)',
      'regular money through the job is steadier (salary, bonus)'
    ),
    w('낼 돈이 몰리기 쉬움(세금, 납부, 회비)', 'bills tend to pile up (taxes, payments, fees)'),
    w(
      '회사나 관공서와 정리할 돈이 생기기 쉬움(정산, 신고)',
      'more to settle with an employer or an office (paperwork, filing)'
    )
  ),
  learn: said(
    w(
      '서류 일이 풀리기 쉬움(계약서, 지원금)',
      'paperwork tends to go your way (contracts, grants)'
    ),
    w(
      '서류를 대충 보면 손해 보기 쉬움(계약서, 약관)',
      'skimming the paperwork can cost you (contracts, fine print)'
    ),
    w('읽고 챙길 서류가 많아짐', 'more paperwork to read')
  ),
})

/** 혼자인 사람에게도 짝이 있는 사람에게도 읽히는 말. 만난다고 약속하지 않는다. */
export const LOVE_WORDS: Readonly<Record<LoveYearSign, Pair>> = {
  partner: w(
    '오래 함께할 만한 사람이 눈에 들어오기 쉬움',
    'you are more likely to notice someone you could build something with'
  ),
  tie: w('만나면 금방 가까워지기 쉬움', 'getting close tends to go quickly'),
  charm: w('사람들이 먼저 말을 걸어오기 쉬움', 'people are more likely to start talking to you'),
  shake: w(
    '가까운 사람과 부딪치고 마음이 자주 바뀌기 쉬움',
    'you may clash with the person closest to you and change your mind'
  ),
  jupiter7: w(
    '소개를 받거나, 짝이 있으면 결혼 이야기를 꺼내기 좋음',
    'a good time for introductions, or, with a partner, to bring up marriage'
  ),
  saturn7: w('오래갈 사이인지 따져 보기 쉬움', 'you are more likely to weigh whether it can last'),
  jupiter5: w('데이트와 놀러 갈 일이 늘기 쉬움', 'more dates and outings are likely'),
}
/** 좋은 달과 해에도 배우자 자리나 집이 걸리면 '다만' 뒤에 적는 말. */
export const LOVE_CARE = {
  hardYear: w('한 해 전체로는 힘이 드는 편', 'a year to take with care overall'),
  touchy: w('작은 일에 서운해지기 쉬움', 'small things are more likely to hurt'),
  home: w('집안일이 겹치기 쉬움', 'family matters may get in the way'),
  unsure: w('마음이 자주 바뀌기 쉬움', 'you may change your mind'),
}

export const VOID_WORD = w(
  '시작보다 준비와 마무리',
  'for preparing and finishing, not for starting'
)
/** 사랑에서 그 말이 무슨 뜻인지 — '가장 좋은 때'와 나란히 서면 뒤집는 말로 들린다. */
export const VOID_IN_LOVE = w(
  '시작보다 준비와 마무리: 만나서 알아 가되 큰 약속은 천천히',
  'for preparing and finishing, not for starting: meet and get to know each other, take big promises slowly'
)

export const WORK = w('하는 일', 'work')
export const HOME = w('집', 'home')
export const PEOPLE = w('가까운 사이', 'close ties')
export const SCHOOL = w('학교', 'school')
/** 어르신의 일터 — 다니는 직장이 아니라 집 밖의 일. */
export const OUTSIDE = w('바깥일', 'life outside the home')

/** 풀이가 붙은 긴 말은 처음 한 번만, 그 뒤로는 풀이를 떼고 — long 은 short 로 시작한다. */
export function explainOnce(text: string, short: string, long: string): string {
  const tail = long.slice(short.length)
  const [first, ...rest] = text.split(tail)
  return rest.length ? `${first}${tail}${rest.join('')}` : text
}

const EXAMPLES: Readonly<Record<'work' | 'home', Pair>> = {
  work: w('(맡은 일, 부서, 회사)', ' (tasks, team, employer)'),
  home: w('(이사, 식구 사이)', ' (a move, family matters)'),
}
/** 보기 자리를 채운다 — 블록에서 처음 나올 때만. */
export function resolveExamples(text: string, locale: 'ko' | 'en'): string {
  const seen = new Set<string>()
  return text.replace(/\{(work|home)\}/g, (_, at: 'work' | 'home') => {
    if (seen.has(at)) return ''
    seen.add(at)
    return EXAMPLES[at][locale]
  })
}

/** 크게 부딪치고 바뀐 지난 해 — 무엇이 바뀌었을지까지 적어야 본인이 떠올려 볼 수 있다. */
export const PAST_CHANGE = {
  work: w(
    '회사를 옮기거나 하던 일이 크게 바뀌었기 쉬움',
    'a change of job, or a big change in the work itself, was likely'
  ),
  people: w(
    '가까운 사람과의 사이가 크게 달라졌기 쉬움',
    'a big change with somebody close was likely'
  ),
  home: w('이사나 집안의 큰 변화가 있었기 쉬움', 'a move or a big change in the family was likely'),
}
