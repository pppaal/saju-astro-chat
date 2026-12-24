/** The tight weeks, work, money and rest. */
import { SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'
import { signIndex } from '../../facts/context'
import { dayGap, inside, overlap, overlapDays } from '../../facts/dates'
import { SIGN_NAMES } from '../../facts/days'
import { HARD, type HeavyWeek } from '../../facts/heavy'
import { GROUP_OF } from '../../facts/months'
import type { AskStretch, HoldStretch, MoveSign } from '../../facts/work'
import { SIGN_IDS, type Bi, type Span } from '../../types'
import { b, ELEMENT, josa, PLANET, SIGN } from '../../words'
import { monthAt, type Desk } from './desk'
import { BRANCH_ELEMENT, type LetterPillar } from './letters'
import { known, SKY_FOR_WORK } from './people'
import { row, section, withArticle } from './pen'
import { partWords } from './sky'
import { ASK_MEANS, ROLE_MEANS, STANDS_FOR } from './words'

// ── The tightest weeks ────────────────────────────────────────────────────────────────────────

/** Days of a week to wait with work that must lie in a tight week before it is said there. */
const HOLD_DAYS = 4

function tightLine(d: Desk, w: HeavyWeek): string {
  const { l, day, range, short } = d.pen
  const { words } = d
  const body = d.f.heavy?.body ?? 'Saturn'
  const main = known({ body, aspect: w.aspect, target: w.point })
  const hits = d.sky.slow.filter(
    (x) => x.body !== 'Jupiter' && HARD.has(x.aspect) && inside(x.date, w)
  )
  const told = hits.map(
    (x) => `${words.contact(x)}, ${short(x.date)}${words.turnOf(x)}${words.spread(x)}`
  )
  if (!hits.some((x) => x.body === main.body && x.target === main.target))
    told.unshift(`${words.contact(main)}, ${short(w.date)}`)
  const eclipses = d.eclipses
    .filter((e) => e.touches.length && inside(e.date, w))
    .map((e) =>
      l(
        `${d.eclipseName(e)} on ${short(e.date)}${d.eclipseTouch(e)}`,
        `${short(e.date)} ${d.eclipseName(e)}${d.eclipseTouch(e)}`
      )
    )
  const month = monthAt(d, w.date)
  const clash = month
    ? d.letters.lines(
        d.letters.touches(month.stem, month.branch).filter((x) => x.how === 'clash'),
        2
      )
    : []
  const wait = d.picks.holds.some((h) => overlap(w, h) && overlapDays(w, h) >= HOLD_DAYS)
  return (
    l(
      `${range(w)}, peak ${day(w.date)}${d.past(w.to)}. `,
      `${range(w)}, 한가운데 ${day(w.date)}${d.past(w.to)}. `
    ) +
    row([...told, ...eclipses]) +
    (clash.length
      ? l(`. The month adds: ${clash.join('; ')}`, `. 그 달이 더하는 것: ${clash.join('; ')}`)
      : '') +
    (wait
      ? l('. No big decision at work in this week', '. 이 주에는 일에서 큰 결정을 하지 말 것')
      : '')
  )
}

export const tightPart = (d: Desk): string[] => {
  const { l } = d.pen
  return section(
    l('The tightest weeks', '가장 빡빡한 때'),
    d.heavy.length
      ? [
          ...d.heavy.map((w) => tightLine(d, w)),
          l('No other stretch of the year comes out as hard', '그 밖에 힘들게 나온 때는 없음'),
        ]
      : [l('No tight stretch is computed for this year', '올해 힘들게 나온 때는 없음')]
  )
}

// ── Work ──────────────────────────────────────────────────────────────────────────────────────

const rulerOf = (sign: number): string => SIGN_RULERS_BY_SIGN[SIGN_NAMES[sign]]

/** Planets of the birth chart in one part of it, each with what it stands for. */
const standing = (d: Desk, house: number): string[] =>
  d.sky.points
    .filter((p) => d.sky.houseOf(p.name) === house)
    .map(({ name }) =>
      d.pen.l(
        `${PLANET[name].en} (${STANDS_FOR[name].en})`,
        `${PLANET[name].ko}(${STANDS_FOR[name].ko})`
      )
    )

const VERDICT: Readonly<Record<'move' | 'look' | 'stay', Bi>> = {
  move: b('A move is easier than usual this year', '평소보다 옮기기 쉬운 해'),
  look: b('Look around, no need to jump', '둘러보되 뛰어들 필요는 없음'),
  stay: b(
    'Nothing pushes for a change; stay and get better terms',
    '바꾸라고 미는 것이 없음. 있으면서 조건을 좋게'
  ),
}

/** Every sign the rule looks at, there or not. The pair of letters is named as it really is. */
function moveSigns(d: Desk, own: LetterPillar): string[] {
  const { l } = d.pen
  const { signs, tie } = d.f.work.shape
  const { stem, branch } = d.c.facts.year
  const animal = d.animal(branch)
  const joins = () =>
    row(
      [
        tie?.animals &&
          l(
            `the ${animal} ${tie.animals === 'pair' ? 'pairs with' : 'gets along with'} your work animal, the ${d.animal(own.branch)}`,
            `${josa(animal, '과')} 일 자리의 ${josa(d.animal(own.branch), '은')} ${tie.animals === 'pair' ? '옛날부터 정해진 짝' : '사이가 좋음'}`
          ),
        tie?.upper &&
          l(
            `${d.stem(stem)}, the upper letter of ${d.c.year}, pairs with ${d.stem(own.stem)}, your upper letter for work`,
            `${d.c.year}년의 윗글자 ${josa(d.stem(stem), '과')} 일 자리의 윗글자 ${josa(d.stem(own.stem), '이')} 옛날부터 정해진 짝`
          ),
      ],
      l(' and ', ', ')
    )
  const yes: Readonly<Record<MoveSign, () => string>> = {
    yearJoinsWork: joins,
    yearClashesWork: () =>
      l(
        `the ${animal} stands opposite your work animal, the ${d.animal(own.branch)}`,
        `${josa(animal, '이')} 일 자리의 ${josa(d.animal(own.branch), '과')} 정반대`
      ),
    careerYear: () => l('the birthday rule is on career', '생일 규칙이 직업 자리에 있음'),
    jupiterWork: () =>
      l('Jupiter is exactly on your career point', '목성이 직업 지점과 정확히 겹침'),
  }
  const no: Readonly<Record<MoveSign, string>> = {
    yearJoinsWork: l(
      `the ${animal} does not pair with your work animal`,
      `${josa(animal, '이')} 일 자리의 동물과 짝이 아님`
    ),
    yearClashesWork: l(
      `the ${animal} does not stand against your work animal`,
      `${josa(animal, '이')} 일 자리의 동물과 정반대도 아님`
    ),
    careerYear: l(
      'the birthday rule is not on career this year',
      '생일 규칙이 올해 직업 자리에 있지 않음'
    ),
    // The sign is a stay exactly on the point: a tense or an easy angle may well stand in the same sheet.
    jupiterWork: l(
      'Jupiter is not exactly on your career point this year',
      '목성이 올해 직업 지점과 정확히 겹치지는 않음'
    ),
  }
  const seen: MoveSign[] = d.timed
    ? ['yearJoinsWork', 'yearClashesWork', 'careerYear', 'jupiterWork']
    : ['yearJoinsWork', 'yearClashesWork']
  return seen.map((id) => (signs.includes(id) ? yes[id]() : no[id]))
}

/** Why these weeks are good to ask for something: only what helps, as our rule counted it. */
function whyAsk(d: Desk, ask: AskStretch, own: LetterPillar): string {
  const { t, l } = d.pen
  const { reasons, tie, pillar } = ask
  const [stem, branch] = [pillar.charAt(0), pillar.charAt(1)]
  return row([
    reasons.includes('role') && t(ASK_MEANS[ask.role] ?? ROLE_MEANS[ask.role]),
    reasons.includes('topic') &&
      !(reasons.includes('role') && ask.topic === ask.role) &&
      t(ASK_MEANS[ask.topic] ?? ROLE_MEANS[ask.topic]),
    ask.sky && t(SKY_FOR_WORK[ask.sky]),
    tie?.animals &&
      l(
        `the ${d.animal(branch)} month ${tie.animals === 'pair' ? 'pairs with' : 'gets along with'} your work animal, the ${d.animal(own.branch)}`,
        `${d.animal(branch)}의 달과 일 자리의 ${josa(d.animal(own.branch), '은')} ${tie.animals === 'pair' ? '옛날부터 정해진 짝' : '사이가 좋음'}`
      ),
    tie?.upper &&
      l(
        `${d.stem(stem)}, the upper letter of the month, pairs with ${d.stem(own.stem)}, your upper letter for work`,
        `그 달의 윗글자 ${josa(d.stem(stem), '과')} 일 자리의 윗글자 ${josa(d.stem(own.stem), '은')} 옛날부터 정해진 짝`
      ),
    reasons.includes('helper') &&
      l(
        `the ${d.animal(branch)} is one of your two helper animals`,
        `${josa(d.animal(branch), '은')} 나를 도와주는 동물 둘 중 하나`
      ),
  ])
}

function whyWait(d: Desk, { reason }: HoldStretch, own: LetterPillar): string {
  const { l, short } = d.pen
  if (reason.id === 'planet')
    return `${d.words.contact({ body: reason.body, aspect: reason.aspect, target: 'MC' })}, ${short(reason.date)}`
  const [theirs, mine] = reason.lower
    ? [d.animal(reason.branch), d.animal(own.branch)]
    : [d.stem(reason.stem), d.stem(own.stem)]
  return l(
    `the month's ${theirs} stands against your ${reason.lower ? 'work animal, the' : 'work letter,'} ${mine}`,
    `그 달의 ${josa(theirs, '이')} 내 일 자리의 ${josa(mine, '과')} 정반대`
  )
}

/** Which of the two counts, or the reader is told to sign and not to sign in the same weeks. */
const signLater = (d: Desk, weeks: Span): string =>
  d.backward
    .flatMap((s) => overlap(s, weeks) ?? [])
    // A day or two at the edge moves nothing.
    .filter((s) => dayGap(s.from, s.to) > 1)
    .map((s) => {
      const all = s.from === weeks.from && s.to === weeks.to
      const when = d.pen.range(s)
      return d.pen.l(
        `. ${all ? 'All these weeks Mercury goes backward' : `Inside these weeks Mercury goes backward, ${when}`}: compare and ask then, sign before or after`,
        `. ${all ? '이때는 내내 수성 역행:' : `이 가운데 ${when}은 수성 역행: 그때는`} 비교하고 묻기만, 서명은 그 전이나 뒤에`
      )
    })
    .join('')

export function workPart(d: Desk): string[] {
  const { c, f, letters, pen, sky } = d
  const { t, l, range } = pen
  const own = letters.pillars.find((p) => p.id === 'month') as LetterPillar
  const { verdict } = f.work.shape
  const career = c.asc === null ? null : (signIndex(c.asc) + 9) % 12
  const ruler = career === null ? null : rulerOf(career)
  const there = standing(d, 10)
  return section(l('Work', '일'), [
    l(
      `What suits you: your work animal (birth month) is ${withArticle(d.animal(own.branch))}; it stands for ${t(ROLE_MEANS[letters.lowerRole(own.branch)])}; above it: ${t(ROLE_MEANS[letters.role(own.stem)])}`,
      `어울리는 일: 태어난 달의 동물은 ${d.animal(own.branch)} = ${t(ROLE_MEANS[letters.lowerRole(own.branch)])}; 그 위 글자는 ${t(ROLE_MEANS[letters.role(own.stem)])}`
    ),
    career !== null && ruler
      ? l(
          `Career sign: ${SIGN[SIGN_IDS[career]].en}; its planet, ${PLANET[ruler].en}, stands in ${partWords(sky.houseOf(ruler) as number, pen)} = your work leads there`,
          `직업 별자리: ${SIGN[SIGN_IDS[career]].ko}; 그 주인 ${josa(PLANET[ruler].ko, '이')} ${partWords(sky.houseOf(ruler) as number, pen)}에 있음 = 일이 그쪽으로 이어짐`
        ) +
        (there.length
          ? l(
              `. In the career part itself: ${there.join(', ')}`,
              `. 직업 자리에 있는 것: ${there.join(', ')}`
            )
          : '')
      : null,
    (d.later
      ? l('If there is a job: change it or keep it? ', '일을 하고 있다면, 옮길까 있을까: ')
      : l('Change jobs or stay? ', '옮길까 있을까: ')) +
      t(VERDICT[verdict]) +
      l('. Why: ', '. 이유: ') +
      row(moveSigns(d, own)) +
      (d.timed
        ? ''
        : l(
            `. Two more signs need the ${d.missing.en}`,
            `. 나머지 신호 둘은 ${josa(d.missing.ko, '이')} 있어야 보임`
          )),
    ...d.picks.asks.map(
      ({ from, to, ask }) =>
        l(
          `Good weeks to ask: ${range({ from, to })}${d.past(to)} = ${whyAsk(d, ask, own)}`,
          `부탁하기 좋은 때: ${range({ from, to })}${d.past(to)} = ${whyAsk(d, ask, own)}`
        ) + signLater(d, { from, to })
    ),
    ...d.picks.holds.map((h) =>
      l(
        `Do not push a decision at work: ${range(h)}${d.past(h.to)} = ${whyWait(d, h, own)}`,
        `일에서 결정을 서두르지 말 때: ${range(h)}${d.past(h.to)} = ${whyWait(d, h, own)}`
      )
    ),
  ])
}

// ── Money ─────────────────────────────────────────────────────────────────────────────────────

const MONEY_HABIT: ReadonlyArray<Bi> = [
  b(
    'money is not what you think about first; it needs a fixed habit',
    '돈을 먼저 생각하는 편이 아님. 정해 둔 습관이 필요함'
  ),
  b(
    'one clear money letter: you notice prices, but it does not run your life',
    '돈 글자가 하나 뚜렷함: 값은 잘 보지만 돈이 전부는 아님'
  ),
  b(
    'money matters are always on your mind and you handle them actively',
    '돈 문제가 늘 머리에 있고 직접 움직임'
  ),
]
const IN_MONEY_PART: Readonly<Record<'Venus' | 'Mars' | 'Jupiter' | 'Saturn', Bi>> = {
  Venus: b(
    'nice things: money goes out for them, and offers are friendly',
    '좋아하는 것에 돈이 나가고 제안은 부드러움'
  ),
  Mars: b('quick spending, arguments about bills', '빠른 지출, 돈 때문에 하는 말다툼'),
  Jupiter: b('more room and goodwill, also bigger spending', '여유와 호의, 씀씀이도 커짐'),
  Saturn: b('less room, careful with every contract', '여유가 적고 계약마다 조심'),
}
const MONEY_PARTS = [2, 8] as const

function moneySky(d: Desk): string[] {
  const { c, pen, sky, words } = d
  const { t, l, day, range } = pen
  if (c.asc === null)
    return [
      l(
        `The money parts of the Western chart need the ${d.missing.en} and are left out`,
        `서양 점성술의 돈 자리는 ${josa(d.missing.ko, '이')} 필요해서 뺌`
      ),
    ]
  const signAt = (house: number) => (signIndex(c.asc as number) + house - 1) % 12
  const ruler = rulerOf(signAt(2))
  const inside2 = standing(d, 2)
  const inside8 = standing(d, 8)
  const inIt = (all: readonly string[]) =>
    all.length ? l(`; in it: ${all.join(', ')}`, `; 그 안에: ${all.join(', ')}`) : ''
  const own = l(
    `your part for own money is ${SIGN[SIGN_IDS[signAt(2)]].en}, its planet ${PLANET[ruler].en} stands in ${partWords(sky.houseOf(ruler) as number, pen)}`,
    `내 돈 자리는 ${SIGN[SIGN_IDS[signAt(2)]].ko}, 주인 ${josa(PLANET[ruler].ko, '은')} ${partWords(sky.houseOf(ruler) as number, pen)}에`
  )
  const shared = l(
    `Your part for shared money is ${SIGN[SIGN_IDS[signAt(8)]].en}`,
    `같이 쓰는 돈 자리는 ${SIGN[SIGN_IDS[signAt(8)]].ko}`
  )
  const moneyPoint = (name: string) => MONEY_PARTS.some((h) => sky.houseOf(name) === h)
  return [
    `${l('Western: ', '서양: ')}${own}${inIt(inside2)}. ${shared}${inIt(inside8)}`,
    ...MONEY_PARTS.flatMap((house) => {
      const guests = (['Venus', 'Mars', 'Jupiter', 'Saturn'] as const).flatMap((body) => {
        const all = d.stays(body).filter((s) => s.house === house)
        return all.length
          ? [
              `${t(PLANET[body])} (${t(IN_MONEY_PART[body])}) ${all.map(range).join(l(' and ', ', '))}`,
            ]
          : []
      })
      const name = house === 2 ? l('own money', '내 돈') : l('shared money', '같이 쓰는 돈')
      return guests.length
        ? [l(`In your part for ${name}: `, `${name} 자리: `) + guests.join('; ')]
        : []
    }),
    ...sky.slow
      .filter((x) => x.target === ruler || (moneyPoint(x.target) && x.weight >= 5))
      .map((x) => {
        const place =
          x.target === ruler
            ? l('rules your money part', '돈 자리를 맡음')
            : l('stands in a money part', '돈 자리에 있음')
        return l(
          `Exact on ${day(x.date)}${words.turnOf(x)}: ${words.contact(x)}; that point ${place}`,
          `${day(x.date)}${words.turnOf(x)} 정확함: ${words.contact(x)}. 태어날 때의 그 행성이 ${place}`
        )
      }),
    ...d.eclipses
      .filter((e) => e.house === 2 || e.house === 8)
      .map((e) =>
        l(
          `${d.eclipseName(e)} on ${day(e.date)} in ${partWords(e.house as number, pen)} = an old arrangement about it ends or is written new within weeks`,
          `${day(e.date)} ${d.eclipseName(e)}: ${partWords(e.house as number, pen)} = 그 일의 오래된 약속이 끝나거나 새로 쓰임`
        )
      ),
  ]
}

export function moneyPart(d: Desk): string[] {
  const { c, f, letters, pen } = d
  const { t, l, range } = pen
  const wealth = letters.moneyElement
  const element = t(ELEMENT[wealth])
  const { stem, branch } = c.facts.year
  const all = letters.pillars.flatMap((p) => [p.stem, p.branch])
  const count = all.filter((x) => letters.elementOf(x) === wealth).length
  const unsure =
    all.length < 8
      ? l(
          ' (the hour letters are not certain and not counted, so never write that the chart has none)',
          '(확실하지 않은 글자 둘은 세지 않음. "하나도 없다"고 쓰지 말 것)'
        )
      : ''
  const mine = d.stem(letters.dayStem)
  const yearHas = [stem, branch].filter((x) => letters.elementOf(x) === wealth)
  const yearName = yearHas[0] === stem ? d.stem(stem) : d.animal(branch)
  const yearRole = yearHas[0] === stem ? letters.role(stem) : letters.lowerRole(branch)
  const best = f.money?.good ?? []
  const careful = f.money?.careful
  const others = d.months.filter(
    (m) =>
      (letters.elementOf(m.stem) === wealth || BRANCH_ELEMENT[m.branch] === wealth) &&
      !best.some((x) => overlap(x, m))
  )
  return section(l('Money', '돈'), [
    l(
      `For someone born on ${withArticle(mine)} day, ${element} stands for money. Your own chart has ${count} of it in ${all.length} letters${unsure} = ${t(MONEY_HABIT[Math.min(2, count)])}`,
      `${mine}의 날에 태어난 사람에게 돈은 ${element}. 내 사주 ${all.length}글자 중 ${count}개${unsure} = ${t(MONEY_HABIT[Math.min(2, count)])}`
    ),
    yearHas.length
      ? l(
          `The year itself carries it (${yearName}): ${t(ROLE_MEANS[yearRole])}. The topic comes up all year; the rule says nothing about how much`,
          `해 자체에 그 원소가 있음(${yearName}): ${t(ROLE_MEANS[yearRole])}. 한 해 내내 돈 얘기가 나옴. 얼마인지는 규칙이 말하지 않음`
        )
      : l(
          `The year ${c.year} itself does not carry it = money is not the main topic of the year; the months below are`,
          `${c.year}년 자체에는 그 원소가 없음 = 돈이 올해의 중심은 아님. 아래의 달이 중요함`
        ),
    ...best.map(
      (m) =>
        l(
          `Best weeks for money matters: ${range(m)}${d.past(m.to)} = ${t(ROLE_MEANS[m.role])}`,
          `돈 일을 하기 가장 좋은 때: ${range(m)}${d.past(m.to)} = ${t(ROLE_MEANS[m.role])}`
        ) +
        (m.venus ? l('; Venus is in a money part of your chart', '; 금성이 돈 자리에 있음') : '') +
        signLater(d, m)
    ),
    others.length
      ? l('Other months that carry it: ', '그 원소가 있는 다른 달: ') +
        others.map((m) => `${range(m)} (${d.stem(m.stem)} ${d.animal(m.branch)})`).join('; ')
      : null,
    careful
      ? l(
          `Weeks to lend nothing: ${range(careful)}${d.past(careful.to)} = ${t(ROLE_MEANS[careful.role])}; old books say: lend nothing you need back, split bills on the spot`,
          `돈을 빌려주지 말 때: ${range(careful)}${d.past(careful.to)} = ${t(ROLE_MEANS[careful.role])}; 옛 책의 말: 꼭 돌려받아야 할 돈은 빌려주지 말고, 나눠 낼 돈은 그 자리에서`
        )
      : null,
    ...moneySky(d),
    l(
      `Mercury goes backward (read every paper twice, no hurry with a signature): ${d.backward.map(range).join('; ')}`,
      `수성 역행(서류는 두 번 읽고 서명은 서두르지 않기): ${d.backward.map(range).join('; ')}`
    ),
    l(
      'No amount, no promise of income, no advice to invest, bet or buy anything',
      '금액, 수입 약속, 투자나 내기나 구매 권유는 하지 말 것'
    ),
  ])
}

// ── Rest ──────────────────────────────────────────────────────────────────────────────────────

export function restPart(d: Desk): string[] {
  const { l, range } = d.pen
  const quiet = d.months.filter((m) => GROUP_OF[m.role] === 'resource')
  const sunIn = (house: number) =>
    d
      .stays('Sun')
      .filter((s) => s.house === house)
      .map(range)
      .join('; ')
  const [alone, routine] = [sunIn(12), sunIn(6)]
  return section(l('Body and rest (no health claims)', '몸과 쉼(건강 얘기는 하지 않음)'), [
    quiet.length
      ? l('Months that stand for learning, papers and rest: ', '배움, 서류, 쉼을 뜻하는 달: ') +
        quiet.map(range).join('; ')
      : l(
          'No month of this year stands for learning and rest = rest has to be planned',
          '올해는 배움과 쉼을 뜻하는 달이 없음 = 쉬는 날을 미리 정해 둘 것'
        ),
    alone
      ? l(
          `The Sun is in your quiet, private part ${alone} = a good time for early nights and fewer plans`,
          `태양이 조용한 혼자만의 자리에 있는 때 ${alone} = 일찍 자고 약속을 줄이기 좋음`
        )
      : null,
    routine
      ? l(
          `The Sun is in your part for daily routine ${routine} = the best time to start one small habit`,
          `태양이 생활 습관 자리에 있는 때 ${routine} = 작은 습관 하나를 시작하기 좋음`
        )
      : null,
  ])
}
