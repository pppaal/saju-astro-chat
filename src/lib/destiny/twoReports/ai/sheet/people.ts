/** Whom the reader may meet, or how the two of them stand, and the good days for it. */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import { inside, monthOf } from '../../facts/dates'
import type { GoodDay } from '../../facts/days'
import type { ExtraDay, ExtraReason } from '../../facts/extraDays'
import type { LoveSignId } from '../../facts/months'
import type { AskSky } from '../../facts/work'
import type { MeetingWindow, SkySign } from '../../facts/windows'
import { placeOf, whoOf } from '../../compose/reasons'
import { LATER_NEWER } from '../../text/later'
import {
  AGE,
  DISTANCE,
  FACES,
  INTRODUCER,
  SEATS,
  WORK_OF_PLANET,
  YOUNGER_ADULT,
} from '../../text/person'
import type { Bi } from '../../types'
import { b, ELEMENT, josa, PLANET, SIGN } from '../../words'
import type { TextDay } from '../types'
import { questionsOf, type Question } from './couple'
import type { Desk } from './desk'
import { row, section, withArticle } from './pen'
import { partWords, type Contact } from './sky'
import { AREA, ASK_MEANS, ROLE_MEANS, SEAT_MANNER, STANDS_FOR, TRAIT } from './words'

const AN = (d: Desk, branch: string) => withArticle(d.animal(branch))

/** A point across the chart is the opposite angle to the point the reader knows. */
export function known({ body, aspect, target }: Contact): Contact {
  const across: Readonly<Record<string, string>> = { Descendant: 'Ascendant', IC: 'MC' }
  const other = across[target]
  if (!other) return { body, aspect, target }
  const turned = { conjunction: 'opposition', opposition: 'conjunction' }[aspect] ?? aspect
  return { body, aspect: turned, target: other }
}

// ── Whom the reader may meet ──────────────────────────────────────────────────────────────────

export function meetPart(d: Desk): string[] {
  const { f, c, pen, animal } = d
  const { t, l } = pen
  const p = f.partner
  if (!p) return []
  const seat = SEATS[p.seat]
  const place = placeOf(f)
  const newer = p.introducer.id === 'newer' && d.later
  const age = p.age && (p.age === 'younger' && c.ageOnJan1 < 30 ? YOUNGER_ADULT : AGE[p.age])
  const west = p.west
  const byHouse = west && p.place.startsWith('h')
  const introducer = p.introducer.letter
    ? l(
        'the letters hidden in the animal of your birth day name the go-between',
        '태어난 날의 동물 속에 숨은 글자가 이어 주는 사람을 말함'
      )
    : l(
        'no letter of your chart names a go-between',
        '이어 주는 사람을 뜻하는 글자가 내 사주에 없음'
      )
  return section(l('Whom the reader may meet', '누구를 만나는가'), [
    west
      ? l(
          `Face: ${FACES[west.sign].full.en} Rule: the sign across from the rising sign, ${SIGN[west.sign].en}, describes the partner`,
          `얼굴: ${FACES[west.sign].full.ko} 규칙: 상승 별자리의 맞은편인 ${josa(SIGN[west.sign].ko, '이')} 상대를 말함`
        )
      : l(
          `Face: not computed (needs the ${d.missing.en}). Say so once, do not invent a face`,
          `얼굴: 계산하지 않음(${josa(d.missing.ko, '이')} 필요함). 지어내지 말 것`
        ),
    l(
      `Build: ${seat.build ? seat.build.en : 'old books say nothing.'} Manner: ${t(SEAT_MANNER[p.seat])}. Rule: you were born on ${AN(d, p.seat)} day, and the animal of the birth day describes the partner`,
      `체격: ${seat.build ? seat.build.ko : '옛 책에 말이 없음.'} 성격: ${t(SEAT_MANNER[p.seat])}. 규칙: ${animal(p.seat)}의 날에 태어남. 태어난 날의 동물이 상대를 말함`
    ),
    west
      ? l(
          `Kind of work: ${WORK_OF_PLANET[west.work].list.en}. Rule: ${west.workFrom === 'ruler' ? `${PLANET[west.ruler].en} rules that sign` : `${PLANET[west.work].en} stands in that part of your chart`}. The one job to name, an example out of this list: ${whoOf(f).en}`,
          `하는 일: ${WORK_OF_PLANET[west.work].list.ko}. 규칙: ${west.workFrom === 'ruler' ? `그 별자리의 주인이 ${PLANET[west.ruler].ko}` : `${josa(PLANET[west.work].ko, '이')} 그 자리에 있음`}. 말할 직업 하나, 이 목록에서 고른 예: ${whoOf(f).ko}`
        )
      : l(
          `Work: not computed (needs the ${d.missing.en})`,
          `하는 일: 계산하지 않음(${josa(d.missing.ko, '이')} 필요함)`
        ),
    (p.place === 'self'
      ? l(
          'Where: the rule names no place. It says that you make the first step yourself (the first hello, the first message)',
          '어디서: 규칙이 장소를 말하지 않음. 내가 먼저 첫걸음을 뗀다는 것만 말함(첫인사, 첫 연락)'
        )
      : l(`Where: ${place.at.en}`, `어디서: ${place.at.ko}`)) +
      l('. Rule: ', '. 규칙: ') +
      (byHouse
        ? l(
            `${PLANET[west.ruler].en}, the planet of the partner, stands in ${partWords(west.house, pen)}`,
            `상대를 뜻하는 ${josa(PLANET[west.ruler].ko, '이')} ${partWords(west.house, pen)}에 있음`
          )
        : introducer),
    l(
      `Through whom: ${(newer ? LATER_NEWER : INTRODUCER[p.introducer.id]).en} How near: `,
      `누구를 통해: ${(newer ? LATER_NEWER : INTRODUCER[p.introducer.id]).ko} 얼마나 가까이: `
    ) +
      (p.distance
        ? t(DISTANCE[p.distance])
        : c.sex === 'other'
          ? l('not said, the old rule needs the sex.', '말하지 않음. 옛 규칙은 성별이 필요함.')
          : l(
              'not said; none of your letters is a partner letter, so the topic comes from outside, when a year or a month brings that letter.',
              '말하지 않음. 내 사주에 배우자를 뜻하는 글자가 없어서, 그 글자를 가져오는 해나 달에 밖에서 옴.'
            )) +
      (age ? ` ${t(age)}` : '') +
      l(
        ' Rule: where the partner letter and the go-between letter stand among your animals',
        ' 규칙: 배우자 글자와 이어 주는 글자가 사주의 어느 자리에 있는가'
      ),
    l(
      'Not computed, never say: sex, skin, race, exact age or height, a name, or that this person surely comes',
      '계산하지 않은 것, 말하지 말 것: 성별, 피부색, 정확한 나이나 키, 이름, 꼭 온다는 말'
    ),
    l(
      'The love days below hold as well for somebody the reader already has in mind',
      '아래의 사랑의 날은 이미 마음에 둔 사람이 있어도 똑같이 쓸 수 있음'
    ),
  ])
}

// ── The two of them ───────────────────────────────────────────────────────────────────────────

export function twoPart(d: Desk): string[] {
  const { f, letters, pen, animal } = d
  const { t, l, range } = pen
  const p = f.partner
  if (!p) return []
  const west = p.west
  const there = west
    ? [...new Set([...west.also, ...(west.workFrom === 'seventh' ? [west.work] : [])])]
    : []
  return section(l('The two of you', '두 사람 사이'), [
    l(
      `How your partner reads in your chart: ${t(SEAT_MANNER[p.seat])}. Rule: you were born on ${AN(d, p.seat)} day, and the animal of the birth day describes the partner. It is a reading of YOUR chart, not of the partner's birthday`,
      `내 사주로 본 상대: ${t(SEAT_MANNER[p.seat])}. 규칙: ${animal(p.seat)}의 날에 태어남. 태어난 날의 동물이 상대를 말함. 상대의 생일이 아니라 내 사주로 본 것`
    ),
    west &&
      l(
        `Western: your part for one-to-one ties is in ${SIGN[west.sign].en}: the type you look for: ${t(TRAIT[west.sign].sun)}`,
        `서양: 일대일 사이 자리는 ${SIGN[west.sign].ko}. 내가 끌리는 사람: ${t(TRAIT[west.sign].sun)}`
      ) +
        there
          .map((x) =>
            l(
              `; ${PLANET[x].en} stands there = ${t(STANDS_FOR[x])} comes into the relationship`,
              `; ${josa(PLANET[x].ko, '이')} 그 자리에 있음 = 둘 사이에 ${t(STANDS_FOR[x])}`
            )
          )
          .join(''),
    west &&
      l(
        `The planet of the partner, ${PLANET[west.ruler].en}, stands in ${partWords(west.house, pen)} = that is where the two of you decide things`,
        `상대를 뜻하는 ${josa(PLANET[west.ruler].ko, '은')} ${partWords(west.house, pen)}에 있음 = 둘의 일이 거기서 정해짐`
      ),
    l(
      'The reader is with someone, so nobody new is to be met. Not known: whether they live together, share money, are married or want children',
      '만나는 사람이 있으니 새로 만날 사람은 없음. 모르는 것: 같이 사는지, 돈을 같이 쓰는지, 결혼했는지, 아이를 원하는지'
    ),
    ...d.months.map((m) => {
      const mine = letters.touches(m.stem, m.branch).filter((x) => x.area === 'day')
      return mine.length ? `${range(m)}: ${letters.lines(mine).join('; ')}` : null
    }),
  ])
}

// ── The good days ─────────────────────────────────────────────────────────────────────────────

const dayName = (d: Desk, date: string) => {
  const animal = d.animal(dayPillarOf(date).branch)
  return d.pen.l(`${animal} day`, `${animal}의 날`)
}

/** "Rat day: Rat and Monkey, your animal for work, get along" */
function animalsAgree(d: Desk, date: string, area: 'month' | 'day', how: 'pair' | 'friends') {
  const { l } = d.pen
  const own = d.letters.pillars.find((p) => p.id === area)
  if (!own) return ''
  const [theirs, yours] = [d.animal(dayPillarOf(date).branch), d.animal(own.branch)]
  return l(
    `${dayName(d, date)}: ${theirs} and ${yours}, your animal for ${AREA[area].en}, ${how === 'pair' ? 'are an old pair' : 'get along'}`,
    `${dayName(d, date)}: ${josa(theirs, '과')} ${AREA[area].ko} 자리의 ${josa(yours, '은')} ${how === 'pair' ? '옛날부터 정해진 짝' : '사이가 좋음'}`
  )
}

function whyDay(d: Desk, { date, reasons }: GoodDay): string {
  const { l } = d.pen
  return row(
    reasons.map((r) => {
      if (r.id === 'sky') return d.words.contact(known(r))
      if (r.id === 'charm')
        return l(
          `${dayName(d, date)} is your charm day (people notice you more)`,
          `${dayName(d, date)}은 나의 도화일(사람들 눈에 잘 띔)`
        )
      return animalsAgree(d, date, 'day', r.id === 'join' ? 'pair' : 'friends')
    })
  )
}

function whyLove(d: Desk, sign: LoveSignId, pillar: string): string {
  const { l } = d.pen
  const { dayStem, dayBranch } = d.letters
  const [stem, animal] = [d.stem(pillar.charAt(0)), d.animal(pillar.charAt(1))]
  const mine = d.animal(dayBranch)
  const month = l(`${animal} month`, `${animal}의 달`)
  const words: Readonly<Record<LoveSignId, () => string>> = {
    joinBoth: () => l('both its letters pair with your birth day', '두 글자 모두 태어난 날과 짝'),
    join: () =>
      l(
        `${animal} and ${mine}, your animal for ${AREA.day.en}, are an old pair`,
        `${AREA.day.ko} 자리의 ${josa(mine, '과')} 옛날부터 정해진 짝`
      ),
    half: () =>
      l(
        `${animal} and ${mine}, your animal for ${AREA.day.en}, get along`,
        `${AREA.day.ko} 자리의 ${josa(mine, '과')} 사이가 좋음`
      ),
    self: () =>
      l(
        `its upper letter, ${stem}, pairs with yours, ${d.stem(dayStem)}`,
        `윗글자 ${josa(stem, '이')} 나를 뜻하는 ${josa(d.stem(dayStem), '과')} 짝`
      ),
    charm: () => l('your charm month (people notice you more)', '도화의 달(사람들 눈에 잘 띔)'),
    clash: () =>
      l(
        `${animal} stands opposite ${mine}, your animal for ${AREA.day.en} = sudden, unplanned, can also start with an argument`,
        `${AREA.day.ko} 자리의 ${josa(mine, '과')} 정반대 = 갑작스럽고 계획에 없던 일, 말다툼으로 시작할 수도 있음`
      ),
  }
  return `${month}: ${words[sign]()}`
}

function whySky(d: Desk, s: SkySign): string {
  const { l, range, short } = d.pen
  if (s.id === 'contact') return `${d.words.contact(known(s), false)}, ${short(s.date)}`
  // The stay is told with the days of our own list, so one stay never has two ends in one sheet.
  const stay = d.stays('Venus').find((x) => x.house === s.house && x.to >= s.from && x.from <= s.to)
  return l(
    `Venus (liking) is in ${partWords(s.house, d.pen)}, ${range(stay ?? s)}`,
    `금성(호감)이 ${partWords(s.house, d.pen)}에 있음, ${range(stay ?? s)}`
  )
}

const whyWeeks = (d: Desk, w: MeetingWindow) =>
  row([...w.love.map((x) => whyLove(d, x, w.pillar)), ...w.sky.map((x) => whySky(d, x))])

function venusThen(d: Desk, date: string): string {
  const stay = d.stays('Venus').find((s) => inside(date, s))
  return stay
    ? d.pen.l(
        `Venus (liking) is that day in ${partWords(stay.house, d.pen)}`,
        `그날 금성(호감)은 ${partWords(stay.house, d.pen)}에 있음`
      )
    : ''
}

function loveLines(d: Desk): string[] {
  const { l, day, range } = d.pen
  return d.meet.map((x, k) => {
    const w = d.v.windows[x.window]
    const first = !k && d.picks.main?.day.date === x.day.date
    const name = d.together ? l('FOR THE TWO OF YOU', '둘을 위한 날') : l('LOVE', '사랑')
    const also = row([venusThen(d, x.day.date), ...d.near(x.day.date)])
    const evening =
      first && d.together
        ? l(
            ' The evening to keep free for each other: nothing to settle, no papers.',
            ' 둘만의 저녁으로 비워 둘 날. 정할 일도 서류도 없이.'
          )
        : ''
    const agree =
      x.strength === 'strong'
        ? l('saju and the planets agree on these weeks', '사주와 행성이 같이 가리키는 때')
        : l('only saju points to these weeks', '사주만 가리키는 때')
    return (
      `${name}${first ? l(', FIRST CHOICE', ', 첫째') : ''}: ${day(x.day.date)}${d.past(x.day.date)}.${evening} ` +
      l(
        `Why the day: ${whyDay(d, x.day)}. Why these weeks (${range(x.weeks)}; ${agree}): ${whyWeeks(d, w)}`,
        `그날인 이유: ${whyDay(d, x.day)}. 그 무렵(${range(x.weeks)}; ${agree})인 이유: ${whyWeeks(d, w)}`
      ) +
      (also ? l(`. Also: ${also}`, `. 또: ${also}`) : '')
    )
  })
}

export const SKY_FOR_WORK: Readonly<Record<AskSky, Bi>> = {
  venusCareer: b('Venus in your career part', '금성이 직업 자리에 있음'),
  sunCareer: b('the Sun in your career part', '태양이 직업 자리에 있음'),
  venusDaily: b('Venus in your part for daily work', '금성이 매일의 일 자리에 있음'),
  jupiterCareer: b('Jupiter on your career point', '목성이 직업 지점에'),
  jupiterAngle: b('Jupiter at a helpful angle to your career point', '목성이 직업 지점을 도와줌'),
}

function whyExtra(d: Desk, { kind, date }: ExtraDay, r: ExtraReason): string {
  const { t, l, range } = d.pen
  const { stem, branch } = dayPillarOf(date)
  const { letters } = d
  switch (r.id) {
    case 'tie':
      return animalsAgree(d, date, r.area, r.animals)
    case 'role': {
      if (kind !== 'talk') {
        // "Pressure and hard deadlines" is no reason to ask on that day, "people who decide" is.
        const means = t((kind === 'work' && ASK_MEANS[r.role]) || ROLE_MEANS[r.role])
        return l(`the day's upper letter = ${means}`, `그날의 윗글자 = ${means}`)
      }
      const upper = r.letter === 'upper'
      const element = t(ELEMENT[letters.elementOf(upper ? stem : branch)])
      const mine = d.stem(letters.dayStem)
      return l(
        `the ${r.letter} letter of the day is ${element}: for someone born on ${withArticle(mine)} day that element stands for saying what you think`,
        `그날의 ${upper ? '윗글자' : '아랫글자'}는 ${element}: ${mine}의 날에 태어난 사람에게 생각을 말로 꺼내는 원소`
      )
    }
    case 'moneyElement': {
      const element = t(ELEMENT[letters.moneyElement])
      return r.letters === 2
        ? l(
            `both letters of the day are ${element}, your element for money`,
            `그날의 두 글자가 모두 ${element}, 나에게 돈을 뜻하는 원소`
          )
        : l(
            `the day carries ${element}, your element for money`,
            `그날에 ${element}, 곧 나에게 돈을 뜻하는 원소가 있음`
          )
    }
    case 'moneyMonth':
      return l('the month carries it too', '그 달에도 같은 원소가 있음')
    case 'helper':
      return l(
        `the ${d.animal(branch)} is one of the two helper animals of your birth day`,
        `${josa(d.animal(branch), '은')} 태어난 날의 도와주는 동물 둘 중 하나`
      )
    case 'sky':
      return d.words.contact(known(r))
    case 'house': {
      const stay = d.stays(r.body).find((s) => inside(date, s)) ?? r
      return l(
        `${PLANET[r.body].en} is in ${partWords(r.house, d.pen)} (${range(stay)})`,
        `${josa(PLANET[r.body].ko, '이')} ${partWords(r.house, d.pen)}에 있음(${range(stay)})`
      )
    }
  }
}

const kindName = (d: Desk, { kind }: ExtraDay): Bi =>
  ({
    work: d.later
      ? b(
          'ASK FOR A YES (at work if there is a job, else at a club, an office or in the family)',
          '부탁하기(일이 있으면 일에서, 없으면 모임, 관공서, 가족에게)'
        )
      : b(
          'ASK AT WORK (a raise or a new role; looking for a job: an application, a call; with a business of their own: a customer, a landlord)',
          '일에서 부탁하기(급여나 역할; 일을 찾는 중이면 지원과 연락; 내 가게가 있으면 손님이나 건물주)'
        ),
    money: b('MONEY PAPERS (compare, sign, ask for a price)', '돈 서류(비교, 서명, 가격 묻기)'),
    talk: b('A TALK THAT MATTERS', '중요한 얘기'),
  })[kind]

const questionFor = (questions: readonly Question[], date: string) =>
  questions.find((q) => q.date === date)

function extraLine(d: Desk, x: ExtraDay, questions: readonly Question[]): string {
  const { t, l, day } = d.pen
  const weeks =
    x.kind === 'work' &&
    d.picks.asks.find(({ ask }) => ask.strength === 'strong' && ask.sky && inside(x.date, ask))?.ask
      .sky
  const question = x.kind === 'talk' ? questionFor(questions, x.date) : undefined
  return (
    `${t(kindName(d, x))}: ${day(x.date)}${d.past(x.date)}. ` +
    (question
      ? l(
          `The question for this day: "${question.words.en}" Why this one: ${question.reasons.join('; ') || 'every couple has it'}. `,
          `이날의 질문: "${question.words.ko}" 이 질문인 이유: ${question.reasons.join('; ') || '어느 두 사람에게나 있는 질문'}. `
        )
      : '') +
    l('Why the day: ', '그날인 이유: ') +
    row(x.reasons.map((r) => whyExtra(d, x, r))) +
    (weeks
      ? l(`. These weeks: ${t(SKY_FOR_WORK[weeks])}`, `. 이 무렵: ${t(SKY_FOR_WORK[weeks])}`)
      : '')
  )
}

/** One question for each day of talk. Only for two people. */
export const coupleQuestions = (d: Desk): Question[] =>
  d.together
    ? questionsOf(
        d,
        d.extra.filter((x) => x.kind === 'talk').map((x) => x.date)
      )
    : []

export function goodDaysPart(d: Desk): string[] {
  const { l } = d.pen
  const questions = coupleQuestions(d)
  return section(l('The good days', '좋은 날'), [
    ...loveLines(d),
    ...d.extra.map((x) => extraLine(d, x, questions)),
  ])
}

// ── The same days for the year grid and the calendar file ─────────────────────────────────────

export function textDaysOf(d: Desk): TextDay[] {
  const questions = coupleQuestions(d)
  const work = d.later
    ? {
        title: b('Ask for a yes', '부탁하기 좋은 날'),
        note: b('A good day to ask for something you want.', '원하는 것을 부탁하기 좋은 날이에요.'),
      }
    : {
        title: b('Ask at work', '일에서 부탁하기'),
        note: b(
          'A good day to ask for a raise, a new role or a yes.',
          '급여, 역할, 허락을 부탁하기 좋은 날이에요.'
        ),
      }
  const money = {
    title: b('Money papers', '돈 서류 보는 날'),
    note: b(
      'A good day to compare prices, read a contract and sign.',
      '가격을 비교하고, 계약서를 읽고, 서명하기 좋은 날이에요.'
    ),
  }
  const talk = (date: string) => ({
    title: b('A talk that matters', '중요한 얘기 하는 날'),
    note:
      questionFor(questions, date)?.words ??
      b('A good day to say what you have put off.', '미뤄 둔 말을 꺼내기 좋은 날이에요.'),
  })
  return d.extra
    .map(
      ({ kind, date }): TextDay => ({
        kind,
        date,
        to: null,
        month: monthOf(date),
        tone: 'ask',
        ...{ work, money, talk: talk(date) }[kind],
      })
    )
    .sort((a, z) => a.date.localeCompare(z.date))
}
