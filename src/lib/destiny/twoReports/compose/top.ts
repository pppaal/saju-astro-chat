/** Screen 1 and its two smaller copies: the free part on the public page and the picture to send. */
import type { Bi, ReportTop, SharePicture, TopArt, Why, YearFree } from '../types'

import { faceAlt, PROP_OF_JOB, PROP_OF_PLACE, THING_WORDS, thingAlt } from '../faceArt'
import type { ReportFacts } from '../facts'
import { inLongBreak, monthOf } from '../facts/dates'
import { GROUP_OF } from '../facts/months'
import { FACES, SEATS } from '../text/person'
import { YOUNG_TOP } from '../text/young'
import { b, dateWords, fill, join, monthWord, ROLE_NAME, STEM, why } from '../words'
import { LABELS, maybeOf, type Frame } from './frame'
import { mostOf, onDay, type Reach } from './month'
import { buildMonths } from './months'
import { buildParts } from './parts'
import { pickOf } from './pick'
import { placeOf, seatIndex, seatOf, topWhy, yearWhy } from './reasons'
import { buildScene } from './scene'
import { buildYearKind } from './year'

type TopText = Omit<ReportTop, 'date' | 'button' | 'promise' | 'otherVersion'>

function yearLabel(x: Frame): Bi {
  const y = x.f.year.year
  return x.version === 'with'
    ? b(`Your ${y}, the two of you`, `둘의 ${y}년`)
    : b(`Your ${y}`, `나의 ${y}년`)
}

/** A reader over fifty meets somebody of about that age, not a face of thirty. */
const GREY_FROM = 50

function artOf(x: Frame, reach: Reach): { art: TopArt; artNote: Bi | null } {
  const p = x.f.partner
  if (x.version === 'young' || !p)
    return {
      art: { kind: 'desk', alt: THING_WORDS.desk },
      artNote: null,
    }
  if (x.version === 'with')
    return {
      art: { kind: 'cups', alt: THING_WORDS.cups },
      artNote: null,
    }
  if (p.west) {
    const face = {
      sign: p.west.sign,
      older: x.f.context.ageOnJan1 > GREY_FROM,
      // Only the bought report names the job, and then the person wears the clothes for it.
      prop:
        reach === 'day' && x.main
          ? PROP_OF_JOB[p.west.work][seatIndex(x.f) % 4]
          : PROP_OF_PLACE[p.place],
    }
    return {
      art: {
        kind: 'face',
        ...face,
        alt: faceAlt(face),
      },
      artNote: null,
    }
  }
  const meta = x.f.context.facts.meta
  return {
    art: { kind: 'thing', place: p.place, alt: thingAlt(p.place) },
    artNote: meta.timeUnknown
      ? b(
          'Add your birth time and we can draw the face.',
          '태어난 시간을 넣으면 얼굴도 그려 드려요.'
        )
      : b(
          'Add the city you were born in and we can draw the face.',
          '태어난 도시를 넣으면 얼굴도 그려 드려요.'
        ),
  }
}

/** The reason of the headline: its month, and in the bought report its day. */
function mainWhy(x: Frame, reach: Reach): Why {
  const together = x.version === 'with'
  return x.main
    ? topWhy(x.f, x.v.windows[x.main.window], reach, together, x.dayWhy)
    : yearWhy(x.f, together)
}

function singleText(x: Frame, reach: Reach): TopText {
  const { f, main } = x
  const p = f.partner
  if (!p) throw new Error('no partner facts')
  const seat = SEATS[seatOf(f)]
  const place = placeOf(f)
  const face = p.west ? FACES[p.west.sign].short : null
  const build = seat.build
  // "Quiet, with a strong brow and chin." Without a face the build takes its place.
  const looks = face
    ? b(`${seat.manner.en}, ${face.en}.`, `${seat.manner.ko}, ${face.ko}.`)
    : build
      ? b(`${seat.manner.en}. ${build.en}`, `${seat.partner.ko}이에요. ${build.ko}`)
      : b(`${seat.manner.en}.`, `${seat.partner.ko}이에요.`)
  const at = b(`Most likely ${place.at.en}.`, `${place.at.ko} 만나기 쉬워요.`)
  const headline = main
    ? face
      ? fill(b('Look for this face {on}.', '{on}, 이\u00a0얼굴을 찾아보세요.'), {
          on: onDay(main.day.date, reach),
        })
      : fill(place.top ?? b('Say yes to one coffee {on}.', '{on}, 커피 한 번은 받아 보세요.'), {
          on: onDay(main.day.date, reach),
        })
    : face
      ? b('Look for this face this year.', '올해는 이\u00a0얼굴을 찾아보세요.')
      : b('Say yes to one introduction this year.', '올해는 소개를 한 번 받아 보세요.')
  const maybe = maybeOf(x, main)
  return {
    label: yearLabel(x),
    headline,
    // In the bought report the scene comes right after this and shows the person and the place.
    sentence: reach === 'day' && main ? maybe : join(looks, at, maybe),
    why: mainWhy(x, reach),
    ...artOf(x, reach),
  }
}

const TOUCHY_TIME: readonly [Bi, Bi] = [
  b(
    '{when} is the touchy time. Talk in the daytime, and never when one of you is hungry.',
    '{when:은} 부딪히기 쉬운 때예요. 얘기는 낮에, 둘 다 배부를 때 하세요.'
  ),
  b(
    'In {when} small things turn into arguments. Take turns choosing the movie.',
    '{when:은} 작은 일로 다투기 쉬운 때예요. 영화는 번갈아 고르세요.'
  ),
]

/** In the month of their own evening "September" would be the good and the bad time at once. */
const TOUCHY_BESIDE: readonly [Bi, Bi] = [
  b(
    'The weeks right {side} it are the touchy time. Talk in the daytime, and never when one of you is hungry.',
    '바로 {side} 몇 주는 부딪히기 쉬운 때예요. 얘기는 낮에, 둘 다 배부를 때 하세요.'
  ),
  b(
    'In the weeks right {side} it small things turn into arguments. Take turns choosing the movie.',
    '바로 {side} 몇 주는 작은 일로 다투기 쉬운 때예요. 영화는 번갈아 고르세요.'
  ),
]

function touchyLine({ f, main }: Frame): Bi | null {
  const touchy = f.touchy[0]
  if (!touchy) return null
  const row = pickOf(f, 'withSentence', 2)
  const month = mostOf(f.year.year, touchy)
  if (main && monthOf(main.day.date) === month)
    return fill(TOUCHY_BESIDE[row], {
      side: touchy.from > main.day.date ? b('after', '뒤') : b('before', '앞'),
    })
  return fill(TOUCHY_TIME[row], { when: monthWord(month) })
}

function withText(x: Frame, reach: Reach): TopText {
  const { f, main } = x
  const headline = main
    ? reach === 'day'
      ? fill(b('Keep {when} for the two of you.', '{when:은} 둘만의 날로 비워 두세요.'), {
          when: dateWords.plain(main.day.date),
        })
      : fill(
          b(
            'Keep one evening in {when} for the two of you.',
            '{when}의 하루 저녁은 둘만을 위해 비워 두세요.'
          ),
          { when: monthWord(monthOf(main.day.date)) }
        )
    : b('Take turns choosing this year.', '올해는 번갈아 고르세요.')
  const sentence =
    touchyLine(x) ??
    b('No month of this year presses on the two of you.', '올해는 둘 사이를 누르는 달이 없어요.')
  return {
    label: yearLabel(x),
    headline,
    sentence: join(sentence, maybeOf(x, main)),
    why: mainWhy(x, reach),
    ...artOf(x, reach),
  }
}

const asksOf = (x: Frame) => x.v.path.filter((s) => s.rule === 'ask')

function youngStep(x: Frame) {
  const asks = asksOf(x)
  const open = asks.filter((s) => s.to >= x.f.context.today)
  const atSchool = open.filter((s) => !inLongBreak(s))
  const clear = atSchool.find((s) => s.ask.sky || s.ask.reasons.includes('join'))
  return clear ?? atSchool[0] ?? open[0] ?? asks[0]
}

type AskStep = ReturnType<typeof asksOf>[number]
/** Why this month is one for asking: the planet, the pair with the birth month, or whom its letters stand for. */
function youngWhy(x: Frame, { month, ask }: AskStep): Why {
  const { sky, reasons, role, topic } = ask
  const values = { month: monthWord(month) }
  const house = (body: Bi, n: number) =>
    fill(b('{body} in house {n} (whole signs).', '{body:이} {n}하우스에 있어요(홀사인).'), {
      body,
      n: b(String(n), String(n)),
    })
  if (sky === 'venusCareer' || sky === 'venusDaily')
    return why(
      fill(YOUNG_TOP.whyVenus, values),
      house(b('Venus', '금성'), sky === 'venusCareer' ? 10 : 6)
    )
  if (sky === 'sunCareer')
    return why(fill(YOUNG_TOP.whySun, values), house(b('The Sun', '태양'), 10))
  if (sky)
    return why(
      fill(YOUNG_TOP.whyJupiter, values),
      sky === 'jupiterCareer'
        ? b('Jupiter conjunct the MC.', '목성이 MC와 합.')
        : b('Jupiter sextile or trine the MC.', '목성이 MC와 육분각 또는 삼분각.')
    )
  const exact = fill(b('Upper letter of the month: {role}.', '월간: {role}.'), {
    role: ROLE_NAME[role],
  })
  if (reasons.includes('join')) return why(fill(YOUNG_TOP.whyJoin, values), exact)
  const group = GROUP_OF[reasons.includes('role') ? role : topic]
  const people =
    (reasons.includes('role') || reasons.includes('topic')) &&
    (group === 'officer' || group === 'resource')
      ? group
      : 'helper'
  return why(
    fill(YOUNG_TOP.why, {
      ...values,
      stem: b(`a ${STEM[x.f.context.natal.dayStem].en}`, STEM[x.f.context.natal.dayStem].ko),
      means: YOUNG_TOP.people[people],
    }),
    exact
  )
}

function youngText(x: Frame, reach: Reach): TopText {
  const { f } = x
  const step = youngStep(x)
  if (!step)
    return {
      label: yearLabel(x),
      headline: YOUNG_TOP.quietHeadline,
      sentence: YOUNG_TOP.quietSentence,
      why: why(YOUNG_TOP.whyQuiet, YOUNG_TOP.whyQuiet),
      ...artOf(x, reach),
    }
  const away = inLongBreak(step)
  const headline =
    reach === 'day'
      ? fill(away ? YOUNG_TOP.headlineBreak : YOUNG_TOP.headline, {
          range: dateWords.range(step.ask),
        })
      : fill(away ? YOUNG_TOP.headlineBreakFree : YOUNG_TOP.headlineFree, {
          on: b(`in ${monthWord(step.month).en}`, monthWord(step.month).ko),
        })
  return {
    label: yearLabel(x),
    headline,
    sentence: pickOf(f, 'youngTop', 2) ? YOUNG_TOP.sentenceMore : YOUNG_TOP.sentence,
    why: youngWhy(x, step),
    ...artOf(x, reach),
  }
}

const textOf = (x: Frame, reach: Reach): TopText =>
  x.version === 'young'
    ? youngText(x, reach)
    : x.version === 'with'
      ? withText(x, reach)
      : singleText(x, reach)

export function buildTop(x: Frame): ReportTop {
  const text = textOf(x, 'day')
  return {
    ...text,
    date: x.main?.day.date ?? null,
    button:
      x.version === 'single'
        ? text.art.kind === 'face'
          ? b('Ask a friend: who is this?', '친구에게 물어보기: 이 사람 누구야?')
          : b('Ask a friend: who should I meet?', '친구에게 물어보기: 누구 소개해 줄래?')
        : x.version === 'with' && x.main
          ? b('Send the date to the two of you', '둘이 볼 날짜 보내기')
          : null,
    promise: LABELS.promise,
    otherVersion:
      x.version === 'single'
        ? {
            to: 'with',
            line: b(
              'With someone? There is a version for the two of you.',
              '만나는 사람이 있나요? 둘을 위한 글도 있어요.'
            ),
            button: b('Show that one', '그 글 보기'),
          }
        : x.version === 'with'
          ? {
              to: 'single',
              line: b(
                'Single at the moment? There is a version about the person to meet.',
                '지금 혼자인가요? 만날 사람에 대한 글도 있어요.'
              ),
              button: b('Show me that one', '그 글로 바꾸기'),
            }
          : null,
  }
}

/** One finished month as a taste: an ordinary one, so no day of the bought report is given away. */
function sampleOf(x: Frame): YearFree['sample'] {
  const { rows } = buildMonths(x).months
  const digits = /\d/
  const plain = rows.filter(
    (r) =>
      r.date === null &&
      (r.rule === 'do' || r.rule === 'rest') &&
      ![r.order, r.detail, r.why.plain, ...(r.say ? [r.say] : [])].some((t) => digits.test(t.en))
  )
  const row = plain.find((r) => r.rule === 'do') ?? plain[0]
  if (!row) return null
  const { month, name, order, say, detail, why } = row
  return { month, name, order, say, detail, why }
}

export function buildFree(x: Frame): YearFree {
  const scene = buildScene(x)
  const days = x.version === 'young' ? asksOf(x).length : scene ? 1 + scene.more.length : 0
  const { sentence, ...text } = textOf(x, 'month')
  if (!sentence) throw new Error('the free page needs its sentence')
  return {
    version: x.version,
    ...text,
    sentence,
    promise: LABELS.promise,
    // The one for a partner speaks of a night that only the bought report has picked.
    share: x.version === 'single' ? buildShare(x, 'month') : null,
    year: buildYearKind(x, 'month'),
    sample: sampleOf(x),
    days,
    parts: buildParts(x).map((part) => part.id),
  }
}

/** No birthday, no name, no exact date: only the drawing and one line. */
export function buildShare(x: Frame, reach: Reach): SharePicture | null {
  // Without a day there is nothing to send to a partner.
  if (x.version === 'young' || (x.version === 'with' && !x.main)) return null
  const { art } = artOf(x, reach)
  const y = x.f.year.year
  if (x.version === 'with')
    return {
      art,
      line: b(
        `One night of ${y} is already ours. When are you free?`,
        `${y}년의 하룻저녁은 벌써 우리 거래. 언제 시간 돼?`
      ),
      message: b(
        'My report picked a night for the two of us.',
        '리포트가 우리 둘 날짜를 골라 줬어.'
      ),
    }
  if (art.kind === 'face')
    return {
      art,
      line: b(
        `My ${y} chart drew this person. Who do I know?`,
        `${y}년 내 차트가 그린 사람이에요. 아는 사람 있어요?`
      ),
      message: b('Do we know anyone who looks like this?', '이렇게 생긴 사람, 우리 주변에 있어?'),
    }
  return {
    art,
    line: b(
      `My ${y} chart says you may know the person. Who is it?`,
      `${y}년 내 차트를 보니 네가 아는 사람일 수도 있대. 누굴까?`
    ),
    message: b('Do we know anyone I should meet?', '내가 만나 볼 만한 사람 있어?'),
  }
}
