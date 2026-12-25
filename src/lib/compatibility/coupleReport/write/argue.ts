/** One small argument from the first word to the last, all of it from the two Mars signs. */
import { elementOfSign, type SkyElement } from '../facts/sky'
import { ARGUE_SCENES, type ArgueScene } from '../text/argue'
import { bi, fill, fillPart } from '../text/fill'
import { ARGUMENT_TITLE, STARTS } from '../text/fixed'
import { ANSWERS_BY, MARS_GLOSS, WHY_ARGUMENT, WHY_SIGNS_AGAIN } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { Argument, Line, Who } from '../types'
import { againstOthers, fitsDecides, looksOut, quotesIn } from './acts'
import { hold, otherOf, type Couple } from './couple'
import { reason } from './reason'

const QUICK: ReadonlySet<SkyElement> = new Set(['fire', 'air'])
export const isQuick = (element: SkyElement) => QUICK.has(element)

/** Null when Mars changed signs on that birthday and the time is missing. */
export const marsOf = (couple: Couple, who: Who) => {
  const { sign, signSure } = couple.people[who].sky.Mars
  return signSure ? sign : null
}

const quickMars = ({ people }: Couple, who: Who) =>
  isQuick(elementOfSign(people[who].sky.Mars.sign))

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
  /** The page has already said in which signs the two have Mars. */
  marsTold: boolean
}

/** True when this scene can stand next to everything else the report says. {N} is `who`. */
function fits(couple: Couple, who: Who, scene: ArgueScene, shown: ShownSoFar): boolean {
  const { ahead, careless, when, says } = scene
  const other = otherOf(who)
  if (careless && (looksOut(couple, other) || shown.looks.includes(other))) return false
  if (careless && shown.quiet.includes(who)) return false
  const said = quotesIn(shown.quotes)
  const { back } = quickMars(couple, other) ? scene.quick : scene.slow
  const words = `${when[0]} “${says[0]}” “${back[0]}”`
  if (quotesIn(words).some((quote) => said.includes(quote))) return false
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
 * the same visitor don't read one and the same argument. Somebody whose sign takes a plan seriously
 * doesn't change it an hour before, as long as another scene fits. Two married people argue about
 * something at home.
 */
function pickScene(couple: Couple, shown: ShownSoFar): Picked | null {
  const first: Who = couple.turn % 2 === 0 ? 0 : 1
  const signs = [marsOf(couple, 0), marsOf(couple, 1)] as const
  const fitting: Picked[] = []
  const atHome = couple.voice === 'married' ? [true, false] : [false]
  for (const [home, who] of atHome.flatMap((home) =>
    [first, otherOf(first)].map((who) => [home, who] as const)
  )) {
    const [sign, others] = [signs[who], signs[otherOf(who)]]
    if (!sign || !others) return null
    const scenes = ARGUE_SCENES[sign]
    const from = Math.floor(couple.turn / 2) % scenes.length
    for (let step = 0; step < scenes.length; step += 1) {
      const index = (from + step) % scenes.length
      const scene = scenes[index]
      if ((home && !scene.home) || !fits(couple, who, scene, shown)) continue
      const picked = { who, scene, id: `${sign}.${index}` }
      if (!scene.unlike?.includes(others)) return picked
      fitting.push(picked)
    }
  }
  if (fitting.length) return fitting[0]
  throw new Error('couple report: every sign has two scenes that fit everywhere')
}

/**
 * The sign of the one it sets off says why it sets that person off, and the sign of the other one
 * only how the answer comes, because that is all the code reads from it.
 */
function writeStart(couple: Couple, { who, scene, id }: Picked, told: boolean): Line {
  const other = otherOf(who)
  const [N, O] = [who, other].map((one) => couple.people[one].sky.Mars.sign)
  const [S, T] = [N, O].map((sign) => bi(SIGN_NAME[sign]))
  const same = told ? WHY_SIGNS_AGAIN.same : WHY_ARGUMENT.same
  const g = bi(scene.because ?? MARS_GLOSS[N])
  const h = bi(ANSWERS_BY[quickMars(couple, other) ? 'quick' : 'slow'])
  return {
    id: `argument.starts.${id}`,
    text: fill(STARTS, { a: fillPart(scene.when, hold(couple, { N: who, O: other })) }),
    why: reason(
      N === O ? same : WHY_ARGUMENT[told ? 'again' : 'two'],
      { ...hold(couple, { A: who, B: other }), S, T, g, h },
      'sky',
      { ours: true }
    ),
  }
}

/**
 * From the first word to the last: what {N} says, what {O} makes of it and says, what {N} makes of
 * that, and one sentence from each. Null when Mars changed signs on one of the two birthdays and the
 * time is missing.
 */
export function writeArgument(couple: Couple, shown: ShownSoFar): Argument | null {
  const picked = pickScene(couple, shown)
  if (!picked) return null
  const { who, scene } = picked
  const other = otherOf(who)
  const { hears, back, heard } = quickMars(couple, other) ? scene.quick : scene.slow
  const [mine, theirs] = scene.end
  return {
    title: bi(ARGUMENT_TITLE[couple.form === 'friends' ? 'friends' : 'couple']),
    starts: writeStart(couple, picked, shown.marsTold),
    turns: [
      { speaker: who, says: bi(scene.says), hears: bi(hears) },
      { speaker: other, says: bi(back), hears: bi(heard) },
    ],
    closes: [
      { speaker: who, say: bi(mine) },
      { speaker: other, say: bi(theirs) },
    ],
  }
}
