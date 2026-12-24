/** Who reads, the raw birth chart, and the traits it really shows. */
import iljuData from '@/lib/chart-dictionary/ilju-60.json'
import { GROUP_OF, type RoleGroup } from '../../facts/months'
import { signIndex, signOf } from '../../facts/context'
import { SIGN_IDS, type Answer, type Bi, type SignId } from '../../types'
import { b, ELEMENT, josa, PLANET, SIGN, STEM, STEM_ELEMENT, type ElementId } from '../../words'
import type { AiLang } from '../types'
import type { Desk } from './desk'
import { BRANCH_ELEMENT, ELEMENTS, type LetterPillar, type TouchHow } from './letters'
import { row, section } from './pen'
import { AREA, GROUP_MEANS, NATAL, PART, ROLE_MEANS, TRAIT, type TraitId } from './words'

const ANSWERS: Readonly<Record<Answer, Bi>> = {
  single: b('Single', '혼자예요'),
  with: b('With someone', '만나는 사람이 있어요'),
  unsaid: b(
    'Rather not say (so never write that they are single)',
    '말하지 않을래요(그러니 혼자라고 쓰지 말 것)'
  ),
}

/** Age and sex, no birthday: with the age it would be the date of birth. */
export function readerPart(d: Desk): string[] {
  const { c, pen, answer } = d
  const { t, l, day } = pen
  const { turns } = c.facts.age
  const who = t(
    { female: b('Woman', '여자'), male: b('Man', '남자'), other: b('Sex not given', '성별 모름') }[
      c.sex
    ]
  )
  const started = c.today >= c.span.from
  return section(l('The reader', '읽는 사람'), [
    l(
      `${who}, ${c.ageOnJan1} on January 1, turns ${turns} in ${c.year}`,
      `${who}, 1월 1일에 만 ${c.ageOnJan1}세, ${c.year}년 생일이 지나면 만 ${turns}세`
    ),
    l(
      `Asked "Are you single, or with someone?" and answered: ${t(ANSWERS[answer])}`,
      `"혼자인가요, 만나는 사람이 있나요?"에 대한 답: ${t(ANSWERS[answer])}`
    ),
    l(
      'Nothing else is known: not the job, not whether there is one, not children, health, money or home',
      '그 밖에는 아무것도 모름: 직업(있는지도), 자녀, 건강, 돈, 사는 집'
    ),
    l(
      `Today is ${day(c.today)}. ${started ? 'What lies before it is over. ' : ''}Days are counted where the reader is`,
      `오늘은 ${day(c.today)}. ${started ? '그 전의 일은 이미 지남. ' : ''}날짜는 읽는 사람이 있는 곳의 날짜`
    ),
  ])
}

const PILLAR: Readonly<Record<LetterPillar['id'], Bi>> = {
  year: b('year (family, where you come from)', '해(가족, 자란 곳)'),
  month: b('month (work, parents)', '달(일, 부모)'),
  day: b('day (you, and below it the person closest to you)', '날(나, 그 아래는 가장 가까운 사람)'),
  time: b('hour (your own plans, later years, children)', '시간(내 계획, 나중의 삶, 자녀)'),
}
const PLANETS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
] as const

/** Letters that stand for each element, the hour only when it is certain. */
export function elementCount(d: Desk): Record<ElementId, number> {
  const count = Object.fromEntries(ELEMENTS.map((e) => [e, 0])) as Record<ElementId, number>
  for (const p of d.letters.pillars) {
    count[STEM_ELEMENT[p.stem]]++
    count[BRANCH_ELEMENT[p.branch]]++
  }
  return count
}

const STEMS = Object.keys(STEM)
const SHORT: Readonly<Record<TouchHow, Bi>> = {
  clash: b('sudden change', '갑작스러운 변화'),
  rub: b('small friction', '작은 마찰'),
  pair: b('comes together', '맞아떨어짐'),
  three: b('help', '도움'),
}

const signName = (d: Desk, index: number) => d.pen.t(SIGN[SIGN_IDS[index]])

export function chartPart(d: Desk): string[] {
  const { c, letters, sky, timed, pen, stem, animal } = d
  const { t, l } = pen
  const count = elementCount(d)
  const total = letters.pillars.length * 2
  const bare = (name: string) => t(PLANET[name]).replace(/^the /, '')
  const planet = (name: string): string => {
    const [from, to] = timed ? [0, 0] : sky.signsOfBirthDay(name)
    if (from !== to)
      return `${bare(name)} ${signName(d, from)} ${l('or', '또는')} ${signName(d, to)}`
    const sign = signName(d, signIndex(c.longitudes[name]))
    const house = sky.houseOf(name)
    return `${bare(name)} ${sign}${house ? l(` in part ${house}`, ` ${house}번째 자리`) : ''}`
  }
  const short = (x: Bi) => t(x).split(/[:,]/)[0]
  return section(l('The birth chart itself', '태어날 때의 차트'), [
    ...letters.pillars.map((p) => {
      const upper = p.id === 'day' ? l('yourself', '나 자신') : t(ROLE_MEANS[letters.role(p.stem)])
      const lower = t(ROLE_MEANS[letters.lowerRole(p.branch)])
      return l(
        `Saju ${t(PILLAR[p.id])}: ${stem(p.stem)} over ${animal(p.branch)} = upper: ${upper}; lower: ${lower}`,
        `사주 ${t(PILLAR[p.id])}: 위 ${stem(p.stem)}, 아래 ${animal(p.branch)} = 위: ${upper}; 아래: ${lower}`
      )
    }),
    l(
      `The five elements in ${total === 8 ? 'the eight letters' : 'the six letters that are certain'}: `,
      `${total === 8 ? '여덟 글자' : '확실한 여섯 글자'}의 다섯 원소: `
    ) +
      ELEMENTS.map((e) => `${t(ELEMENT[e])} ${count[e]}`).join(', ') +
      l('. For you: ', '. 나에게는: ') +
      ELEMENTS.map((e) => {
        const means = t(GROUP_MEANS[letters.groupOfElement(e)])
        return l(`${t(ELEMENT[e])} = ${means}`, `${josa(t(ELEMENT[e]), '은')} ${means}`)
      }).join('; '),
    (c.asc === null
      ? l('Western (signs only): ', '서양(별자리만): ')
      : l(
          `Western: ${signName(d, signIndex(c.asc))} rising. `,
          `서양: 상승 별자리 ${signName(d, signIndex(c.asc))}. `
        )) + PLANETS.map(planet).join(', '),
    timed
      ? l('The twelve parts of the Western chart: ', '서양 차트의 열두 자리: ') +
        Object.entries(PART)
          .map(([house, words]) => `${house} ${short(words)}`)
          .join('; ')
      : null,
  ])
}

type IljuText = Readonly<Record<'strength' | 'weakness' | 'love', string>>
const ILJU = iljuData as unknown as Readonly<Record<string, Readonly<Record<AiLang, IljuText>>>>

/** Rows of the dictionary with words this product does not use, said plainly. */
const PLAIN: Readonly<Record<string, Partial<Record<AiLang, Partial<IljuText>>>>> = {
  丁卯: { ko: { weakness: '쉽게 상처받고 혼자 곱씹는 경향이 있어 금방 지쳐요.' } },
  癸未: { ko: { strength: '공감 능력이 뛰어나고, 사람 마음을 섬세하게 읽어요.' } },
  甲午: {
    en: {
      strength: 'Lively and expressive, and people are drawn to you.',
      weakness: 'Big mood swings, and you give so much that you burn out.',
    },
    ko: {
      strength: '활기차고 표현력이 뛰어나고, 사람을 끌어모으는 매력이 있어요.',
      weakness: '감정 기복이 크고, 너무 많이 애써서 번아웃이 와요.',
    },
  },
  戊戌: {
    en: { weakness: 'Stubborn and slow to change, so you notice a change late.' },
    ko: { weakness: '고집이 세고 변화에 둔감해, 때를 놓칠 수 있어요.' },
  },
  癸卯: { ko: { strength: '직관과 학습력이 좋고, 사람 마음을 섬세하게 읽어요.' } },
  丙午: {
    en: { strength: 'Strong drive; you set the mood in a room.' },
    ko: {
      strength: '추진력이 강하고, 분위기를 끌고 가는 힘이 있어요.',
      weakness: '감정이 격하고 자기 중심이 될 수 있어, 사람을 지치게 해요.',
    },
  },
  辛亥: { ko: { love: '신중하고 우아함. 나를 천천히 알아보는 사람과 깊게 가요.' } },
  壬午: {
    en: { love: 'Affectionate but free. You like to walk beside someone, not to be tied down.' },
  },
}

/** The three lines about a birth day, in the words of this product. */
export const birthDayText = (pillar: string, lang: AiLang): IljuText => {
  const { strength, weakness, love } = ILJU[pillar][lang]
  return { strength, weakness, love, ...PLAIN[pillar]?.[lang] }
}

const TRAIT_ROWS: ReadonlyArray<readonly [TraitId, string, Bi]> = [
  ['asc', 'Ascendant', b('Rising sign (first impression)', '상승 별자리(첫인상)')],
  ['sun', 'Sun', b('Sun (what drives you)', '태양(나를 움직이는 것)')],
  ['moon', 'Moon', b('Moon (when upset, at home)', '달(속상할 때, 집에서)')],
  // The birth day says how somebody talks in love: "few words" there and "quick with words" here are both true.
  [
    'mercury',
    'Mercury',
    b('Mercury (how you talk about plans and facts)', '수성(일과 계획을 말하는 방식)'),
  ],
  ['venus', 'Venus', b('Venus (how you like someone)', '금성(좋아하는 방식)')],
  ['mars', 'Mars', b('Mars (how you act and argue)', '화성(움직이고 다투는 방식)')],
]

const ONE_TOPIC = b('stand together = the two are one topic', '같은 자리 = 둘이 한 가지 일')
const ARGUMENT = b(
  'pull against each other = an inner argument you know well',
  '서로 당김 = 스스로 잘 아는 속의 줄다리기'
)
const EASY = b('help each other = this comes easily', '서로 도움 = 힘들이지 않고 됨')
const INNER: ReadonlyArray<readonly [number, Bi]> = [
  [0, ONE_TOPIC],
  [90, ARGUMENT],
  [120, EASY],
  [180, ARGUMENT],
]

/** Two points of the birth chart at an angle within three degrees, the closest four. */
function innerAngles(d: Desk): string[] {
  const { points } = d.sky
  const { t, l } = d.pen
  const name = (x: string) => t(NATAL[x]).replace(/^(your |태어날 때의 )/, '')
  const found: Array<{ orb: number; line: string }> = []
  points.forEach((one, i) =>
    points.slice(i + 1).forEach((two) => {
      if (one.name === 'Ascendant' && two.name === 'MC') return
      const gap = Math.abs(((((one.longitude - two.longitude) % 360) + 540) % 360) - 180)
      for (const [angle, how] of INNER) {
        const orb = Math.abs(gap - angle)
        if (orb > 3) continue
        const line = l(
          `Close in your chart: ${name(one.name)} and ${name(two.name)} ${how.en} (${orb.toFixed(1)}°)`,
          `차트에서 가까운 만남: ${name(one.name)} · ${name(two.name)}: ${how.ko} (${orb.toFixed(1)}°)`
        )
        found.push({ orb, line })
      }
    })
  )
  return found
    .sort((a, z) => a.orb - z.orb)
    .slice(0, 4)
    .map((x) => x.line)
}

/** Twelve years earlier the animal was the same and the upper letter two places before. */
function lastSameAnimal(d: Desk): string {
  const { c, letters, pen, animal } = d
  const { t, l } = pen
  const { stem, branch } = c.facts.year
  const before = STEMS[(STEMS.indexOf(stem) + 8) % 10]
  const age = c.facts.age.turns - 12
  const touched = letters
    .touches(before, branch)
    .filter((x) => !x.upper)
    .map((x) => `${t(AREA[x.area])}: ${t(SHORT[x.how])}`)
  return (
    l(
      `The last ${animal(branch)} year was ${c.year - 12}, the year you turned ${age}: `,
      `지난 ${animal(branch)}의 해는 ${c.year - 12}년, 만 ${age}세가 된 해: `
    ) +
    (row(touched, ', ') || l('nothing special in the letters', '글자에는 특별한 것이 없음')) +
    l('. Useful as a question, never as proof', '. 질문으로만 쓰고 증거로 쓰지 말 것')
  )
}

export function traitsPart(d: Desk): string[] {
  const { c, letters, sky, timed, pen, stem, animal } = d
  const { t, l, lang } = pen
  const { dayStem, dayBranch } = letters
  const text = birthDayText(dayStem + dayBranch, lang)

  const count = new Map<RoleGroup, number>()
  const add = (g: RoleGroup) => count.set(g, (count.get(g) ?? 0) + 1)
  for (const p of letters.pillars) {
    if (p.id !== 'day') add(GROUP_OF[letters.role(p.stem)])
    add(GROUP_OF[letters.lowerRole(p.branch)])
  }
  const all = [...count.values()].reduce((sum, n) => sum + n, 0)
  const most = Math.max(...count.values())
  const top = [...count].filter(([, n]) => n === most)
  const none = (Object.keys(GROUP_MEANS) as RoleGroup[]).filter((g) => !count.has(g))
  const missing =
    !timed || letters.onEdge
      ? ''
      : none.length
        ? l(
            `. None stands for: ${none.map((g) => t(GROUP_MEANS[g])).join('; ')} = you do that on purpose, not by itself`,
            `. 하나도 없는 것: ${none.map((g) => t(GROUP_MEANS[g])).join('; ')} = 저절로 되지 않고 마음먹고 해야 함`
          )
        : l('. Every group is there', '. 빠진 것이 없음')

  const traits = TRAIT_ROWS.map(([id, name, label]): string | null => {
    const longitude = name === 'Ascendant' ? c.asc : c.longitudes[name]
    if (longitude === null) return null
    const [from, to] = timed || name === 'Ascendant' ? [0, 0] : sky.signsOfBirthDay(name)
    if (from !== to)
      return l(
        `${t(label)}: ${signName(d, from)} or ${signName(d, to)}, depending on the ${d.missing.en}: leave it out or say both`,
        `${t(label)}: ${d.missing.ko}에 따라 ${signName(d, from)} 또는 ${signName(d, to)}. 빼거나 둘 다 말할 것`
      )
    const sign: SignId = signOf(longitude)
    return `${t(label)}: ${t(SIGN[sign])} = ${t(TRAIT[sign][id])}`
  })

  return section(l('You (traits the chart really shows)', '나(차트에 정말 있는 성격)'), [
    l(
      `Birth day ${stem(dayStem)} ${animal(dayBranch)}: strong side: ${text.strength} Weak side: ${text.weakness} In love: ${text.love}`,
      `태어난 날 ${stem(dayStem)} ${animal(dayBranch)}: 강한 쪽: ${text.strength} 약한 쪽: ${text.weakness} 사랑: ${text.love}`
    ),
    l(
      `Most of your letters stand for: ${top.map(([g, n]) => `${t(GROUP_MEANS[g])} (${n} of ${all})`).join('; ')}`,
      `가장 많은 글자: ${top.map(([g, n]) => `${t(GROUP_MEANS[g])}(${all}개 중 ${n}개)`).join('; ')}`
    ) + missing,
    ...traits,
    ...innerAngles(d),
    lastSameAnimal(d),
  ])
}
