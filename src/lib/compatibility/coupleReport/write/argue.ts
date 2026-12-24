/** One small argument from the first word to the last, all of it from the two Mars signs. */
import { elementOfSign, type SkyElement } from '../facts/sky'
import { ARGUE_REPLIES, ARGUE_SCENES, type ArgueScene, type Heard } from '../text/argue'
import { bi, fill, fillPart } from '../text/fill'
import { ARGUMENT_TITLE, STARTS } from '../text/fixed'
import { MARS_GLOSS, WHY_ARGUMENT } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { Argument, ArgumentTurn, Line, Who } from '../types'
import { againstOthers, fitsDecides, looksOut, quotesIn } from './acts'
import { hold, otherOf, type Couple } from './couple'
import { reason } from './reason'
import { signLike } from './signs'

const QUICK: ReadonlySet<SkyElement> = new Set(['fire', 'air'])
export const isQuick = (element: SkyElement) => QUICK.has(element)

/** Null when Mars changed signs on that birthday and the time is missing. */
const marsOf = (couple: Couple, who: Who) => {
  const { sign, signSure } = couple.people[who].sky.Mars
  return signSure ? sign : null
}

const heardBy = (couple: Couple, listener: Who, { quick, slow }: Heard) =>
  bi(isQuick(elementOfSign(couple.people[listener].sky.Mars.sign)) ? quick : slow)

/**
 * The sentence somebody says in any argument, and what the other one hears. For a crush: the one the
 * visitor leaves for later. Null when a Mars sign is unsure.
 */
export function replyOf(
  couple: Couple,
  speaker: Who,
  quotes: readonly string[] = []
): (ArgumentTurn & { row: string }) | null {
  const listener = otherOf(speaker)
  const sign = marsOf(couple, speaker)
  if (!sign || !marsOf(couple, listener)) return null
  const replies = ARGUE_REPLIES[sign]
  const from = Math.floor(couple.turn / 8) % replies.length
  const order = replies.map((_, step) => (from + step) % replies.length)
  const index = order.find((i) => !quotes.includes(quotesIn(`“${replies[i].says[0]}”`)[0])) ?? from
  const { says, hears } = replies[index]
  return {
    speaker,
    says: bi(says),
    hears: heardBy(couple, listener, hears),
    row: `${sign}.${index}`,
  }
}

/* ------------------------------------------------------- what starts it -- */

/** What the report has shown before it comes to the argument. */
export interface ShownSoFar {
  /** Everybody who acts while the other one hesitates. */
  actors: readonly Who[]
  /** Whom "Who goes first" shows ahead, or that both are alike there. */
  front: Who | 'even' | null
  /** Everybody whom "in short" shows asking or noticing. */
  looks: readonly Who[]
  /** Everybody who is said to like being left alone. */
  quiet: readonly Who[]
  /** Everything in quotation marks may stand there only once. */
  quotes: string
}

/** True when this scene can stand next to everything else the report says. {N} is `who`. */
function fits(couple: Couple, who: Who, scene: ArgueScene, shown: ShownSoFar): boolean {
  const { ahead, careless, when, says } = scene
  const other = otherOf(who)
  if (careless && (looksOut(couple, other) || shown.looks.includes(other))) return false
  if (careless && shown.quiet.includes(who)) return false
  const said = quotesIn(shown.quotes)
  if (quotesIn(`${when[0]} “${says[0]}”`).some((quote) => said.includes(quote))) return false
  if (!ahead) return true
  const actor = ahead === 'N' ? who : other
  if (shown.front !== null && shown.front !== actor) return false
  return fitsDecides(couple, actor) && !againstOthers(shown.actors, actor)
}

interface Picked {
  who: Who
  scene: ArgueScene
  id: string
}

/**
 * Both birthdays say who it sets off and by what, so that two friends who compare their reports with
 * the same visitor don't read one and the same argument. Somebody who "takes a plan seriously" in the
 * reason below doesn't change it an hour before, as long as another scene fits.
 */
function pickScene(couple: Couple, shown: ShownSoFar): Picked | null {
  const first: Who = couple.turn % 2 === 0 ? 0 : 1
  const fitting: Picked[] = []
  for (const who of [first, otherOf(first)]) {
    const sign = marsOf(couple, who)
    if (!sign) return null
    const scenes = ARGUE_SCENES[sign]
    const from = Math.floor(couple.turn / 2) % scenes.length
    for (let step = 0; step < scenes.length; step += 1) {
      const index = (from + step) % scenes.length
      const scene = scenes[index]
      if (!fits(couple, who, scene, shown)) continue
      const picked = { who, scene, id: `${sign}.${index}` }
      const { sign: others } = couple.people[otherOf(who)].sky.Mars
      if (!scene.unlike?.includes(others)) return picked
      fitting.push(picked)
    }
  }
  if (fitting.length) return fitting[0]
  throw new Error('couple report: every sign has two scenes that fit everywhere')
}

function writeStart(couple: Couple, { who, scene, id }: Picked): Line {
  const [S, T] = couple.people.map(({ sky }) => bi(SIGN_NAME[sky.Mars.sign]))
  const same = S.en === T.en
  const g = same
    ? bi(MARS_GLOSS[couple.people[0].sky.Mars.sign])
    : signLike(couple.people[0], 'Mars')
  const h = signLike(couple.people[1], 'Mars')
  return {
    id: `argument.starts.${id}`,
    text: fill(STARTS, { a: fillPart(scene.when, hold(couple, { N: who, O: otherOf(who) })) }),
    why: reason(
      WHY_ARGUMENT[same ? 'same' : 'two'],
      { ...hold(couple, { A: 0, B: 1 }), S, T, g, h },
      'sky',
      { ours: true }
    ),
  }
}

export interface Argued {
  argument: Argument
  /** The one of the two turns that a stranger gets without having been there. */
  clear: ArgumentTurn
}

/** Null when Mars changed signs on one of the two birthdays and the time is missing. */
export function writeArgument(couple: Couple, shown: ShownSoFar): Argued | null {
  const picked = pickScene(couple, shown)
  if (!picked) return null
  const { who, scene } = picked
  const other = otherOf(who)
  const quotes = quotesIn(`${shown.quotes} ${scene.when[0]} “${scene.says[0]}”`)
  const answer = replyOf(couple, other, quotes)
  if (!answer) return null
  const opener: ArgumentTurn = {
    speaker: who,
    says: bi(scene.says),
    hears: heardBy(couple, other, scene.hears),
  }
  const reply: ArgumentTurn = { speaker: other, says: answer.says, hears: answer.hears }
  const end = (couple.voice === 'young' && scene.endYoung) || scene.end
  return {
    argument: {
      title: bi(ARGUMENT_TITLE[couple.form === 'friends' ? 'friends' : 'couple']),
      starts: writeStart(couple, picked),
      turns: [opener, reply],
      end: { speaker: other, say: bi(end) },
    },
    clear: scene.alone ? opener : reply,
  }
}
