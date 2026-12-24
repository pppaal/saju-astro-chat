/** Screen 1 and its two smaller copies: the free part on the public page and the picture to send. */
import type { Bi, ReportTop, SharePicture, TopArt, Why, YearFree } from '../types'

import { faceAlt, THING_WORDS, thingAlt } from '../faceArt'
import type { ReportFacts } from '../facts'
import { inLongBreak, monthOf, monthSpan, overlapDays } from '../facts/dates'
import { HABITS } from '../text/habits'
import { ROLE_MEANS } from '../text/monthRows'
import { FACES, SEATS } from '../text/person'
import { PLACES } from '../text/places'
import { YOUNG_TOP } from '../text/young'
import { b, dateWords, fill, join, listBi, monthWord, ROLE_NAME, STEM, why } from '../words'
import { LABELS, type Frame } from './frame'
import { buildParts } from './parts'
import { pickOf } from './pick'
import { seatOf, touchyWhy, yearWhy } from './reasons'
import { buildScene } from './scene'

/** "on August 3" / "in August", for the paid and the free part. */
type Reach = 'day' | 'month'
const onDay = (date: string, reach: Reach): Bi =>
  reach === 'day'
    ? b(`on ${dateWords.plain(date).en}`, dateWords.plain(date).ko)
    : b(`in ${monthWord(monthOf(date)).en}`, monthWord(monthOf(date)).ko)

type TopText = Omit<ReportTop, 'also' | 'date' | 'button' | 'promise' | 'otherVersion'>

function yearLabel(x: Frame): Bi {
  const y = x.f.year.year
  return x.version === 'with'
    ? b(`Your ${y}, the two of you`, `둘의 ${y}년`)
    : b(`Your ${y}`, `나의 ${y}년`)
}

function artOf(x: Frame): { art: TopArt; artNote: Bi | null } {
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
  if (p.west)
    return {
      art: {
        kind: 'face',
        sign: p.west.sign,
        prop: p.place,
        alt: faceAlt(p.west.sign, p.place),
      },
      artNote: null,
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

function singleText(x: Frame, reach: Reach): TopText {
  const { f, main } = x
  const p = f.partner
  if (!p) throw new Error('no partner facts')
  const seat = SEATS[seatOf(f)]
  const place = PLACES[p.place]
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
  return { label: yearLabel(x), headline, sentence: join(looks, at), why: yearWhy(f), ...artOf(x) }
}

const TOUCHY_TIME: readonly [Bi, Bi] = [
  b(
    '{when} is the touchy time. Talk in the daytime, and never when one of you is hungry.',
    '{when:은} 부딪히기 쉬운 때예요. 얘기는 낮에, 둘 다 배부를 때 하세요.'
  ),
  b(
    '{when} is when a small thing turns into an argument. Take turns choosing.',
    '{when:은} 작은 일로 다투기 쉬운 때예요. 번갈아 고르세요.'
  ),
]

function withText(x: Frame, reach: Reach): TopText {
  const { f, main } = x
  const touchy = f.touchy[0]
  const headline = main
    ? fill(b('Plan your night out {when}.', '{when}에 둘이 저녁을 잡으세요.'), {
        when:
          reach === 'day'
            ? b(`for ${dateWords.plain(main.day.date).en}`, dateWords.plain(main.day.date).ko)
            : b(
                `for ${monthWord(monthOf(main.day.date)).en}`,
                monthWord(monthOf(main.day.date)).ko
              ),
      })
    : b('Take turns choosing this year.', '올해는 번갈아 고르세요.')
  const when = touchy
    ? reach === 'day'
      ? dateWords.range(touchy)
      : monthWord(mostOf(f.year.year, touchy))
    : null
  const sentence = when
    ? fill(TOUCHY_TIME[pickOf(f, 'withSentence', 2)], { when })
    : b('No month of this year presses on the two of you.', '올해는 둘 사이를 누르는 달이 없어요.')
  return {
    label: yearLabel(x),
    headline,
    sentence,
    why: touchy
      ? touchyWhy(f, touchy, reach === 'day' ? null : mostOf(f.year.year, touchy))
      : yearWhy(f, true),
    ...artOf(x),
  }
}

/** The calendar month that holds most of a stretch. */
export function mostOf(year: number, s: { from: string; to: string }): number {
  let best = monthOf(s.from)
  for (let m = best; m <= monthOf(s.to); m++)
    if (overlapDays(s, monthSpan(year, m)) > overlapDays(s, monthSpan(year, best))) best = m
  return best
}

/** What the free part leaves out: the other days, and the date on which something new starts. */
function alsoOf(x: Frame): Bi | null {
  const { f, main, version } = x
  const { today, minor } = f.context
  const { careerFrom } = f.work.shape
  const { chapter } = f.year
  const days = x.days.filter((d) => d !== main && d.day.date >= today)
  const asks = asksOf(x).filter((s) => s.to >= today && s !== youngStep(x))
  const more =
    version === 'young'
      ? asks.map((s) => dateWords.range(s.ask))
      : days.map((d) => dateWords.plain(d.day.date))
  const line = more.length
    ? fill(
        version === 'young'
          ? b('Also good for speaking up: {more}.', '{more}도 말하기 좋은 때예요.')
          : more.length > 1
            ? b('More good days: {more}.', '{more}도 좋은 날이에요.')
            : b('One more good day: {more}.', '{more}도 좋은 날이에요.'),
        { more: listBi(more) }
      )
    : null
  const turn =
    chapter && chapter.date >= today
      ? fill(
          b(
            'A new ten-year chapter starts around {date}.',
            '{date} 무렵에는 새로운 10년이 시작돼요.'
          ),
          {
            date: dateWords.plain(chapter.date),
          }
        )
      : careerFrom && careerFrom >= today && !minor
        ? fill(b('Your year for career starts on {date}.', '{date}부터 1년은 직업의 해예요.'), {
            date: dateWords.plain(careerFrom),
          })
        : null
  return line && turn ? join(line, turn) : (line ?? turn)
}

const asksOf = (x: Frame) => x.v.path.filter((s) => s.rule === 'ask')

function youngStep(x: Frame) {
  const asks = asksOf(x)
  const open = asks.filter((s) => s.to >= x.f.context.today)
  return open.find((s) => !inLongBreak(s)) ?? open[0] ?? asks[0]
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
      ...artOf(x),
    }
  const away = inLongBreak(step)
  const { sky } = step.ask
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
    why: why(
      fill(sky?.startsWith('venus') ? YOUNG_TOP.whyVenus : YOUNG_TOP.why, {
        stem: b(`a ${STEM[f.context.natal.dayStem].en}`, STEM[f.context.natal.dayStem].ko),
        month: monthWord(step.month),
        means: ROLE_MEANS[step.ask.role],
      }),
      sky === 'venusCareer' || sky === 'venusDaily'
        ? fill(
            b('Venus in house {house} (whole signs).', '금성이 {house}하우스에 있어요(홀사인).'),
            {
              house: sky === 'venusCareer' ? b('10', '10') : b('6', '6'),
            }
          )
        : fill(b('Upper letter of the month: {role}.', '월간: {role}.'), {
            role: ROLE_NAME[step.ask.role],
          })
    ),
    ...artOf(x),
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
    also: alsoOf(x),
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

export function buildFree(x: Frame): YearFree {
  const scene = buildScene(x)
  const days = x.version === 'young' ? asksOf(x).length : scene ? 1 + scene.more.length : 0
  return {
    version: x.version,
    ...textOf(x, 'month'),
    promise: LABELS.promise,
    // The one for a partner speaks of a night that only the bought report has picked.
    share: x.version === 'single' ? buildShare(x) : null,
    habit: HABITS[x.f.context.natal.dayStem + x.f.context.natal.dayBranch].headline,
    days,
    parts: buildParts(x).map((part) => part.id),
  }
}

/** No birthday, no name, no exact date: only the drawing and one line. */
export function buildShare(x: Frame): SharePicture | null {
  // Without a day there is nothing to send to a partner.
  if (x.version === 'young' || (x.version === 'with' && !x.main)) return null
  const { art } = artOf(x)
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
