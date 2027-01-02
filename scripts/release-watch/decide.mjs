// Every decision of the release watch, without a single request: words in, one word out. The jobs only ask
// the questions and do what comes out here.
import { MINUTE } from './words.mjs'

const DAY = 24 * 60 * MINUTE

/** RELEASE_GUARD: look (also when it is missing or misspelt), dry, on. */
export const mode = (value) => (value === 'dry' || value === 'on' ? value : 'look')

/**
 * One round = the plain look and the browser look together. Both dead, or the calculation dead, is "dead".
 * One witness alone is "dead-one": enough to hold a version, never enough to take one back.
 */
export function oneRound(plain, browser) {
  if (plain.word === 'other-version' || browser.word === 'other-version') return 'other-version'
  if (plain.engine === 'dead') return 'dead'
  const dead = [plain.word, browser.word].filter((word) => word === 'dead').length
  if (dead === 2) return 'dead'
  if (dead === 1) return 'dead-one'
  return plain.word === 'healthy' && browser.word === 'healthy' ? 'healthy' : 'could-not-look'
}

/** What the switch job does with the word of the look at the version's own address. */
export function switchPlan({ own, mark, place }) {
  // A version that was taken back stays back until a person decides.
  if (mark === 'went-back') return 'went-back-before'
  if (place === 'identical') return 'already-live'
  // Only forward: what is live is this version, or an older one.
  if (place !== 'ahead') return 'overtaken'
  return own === 'dead' ? 'held' : 'promote'
}

/** After these words of the switch job visitors surely do not see the new version: no look at it there. */
export const NOT_LIVE = new Set(['held', 'overtaken', 'went-back-before'])

/** May this older version come back? Not when it is dead itself. Unseen is allowed: then we look after it. */
export const olderMayCome = (word) => word === 'healthy' || word === 'could-not-look'

/** All of it must hold. One rule that does not, or one unknown answer, and a person is called. */
export const BACK_RULES = {
  'live look dead twice': (f) => f.live === 'dead',
  'live for less than two hours': (f) => f.liveFor >= 0 && f.liveFor < 2 * 60 * MINUTE,
  'still the newest live version': (f) => f.newest === true,
  'nobody went back in 24 hours': (f) =>
    Array.isArray(f.wentBackAt) && f.wentBackAt.every((at) => f.now - at > DAY),
  'the older version was healthy': (f) =>
    f.olderMark === 'healthy' || f.olderMark === 'false-alarm',
  'the older version is not dead now': (f) => olderMayCome(f.olderNow),
  'no closed place between the two': (f) => Array.isArray(f.closed) && f.closed.length === 0,
}

export const mayGoBack = (facts) =>
  Object.values(BACK_RULES).every((rule) => rule(facts)) ? 'may-go-back' : 'ring'

/**
 * May main get the old files back? `changed` are the files between the live version and main. A job may
 * not write workflow files, and a database step is never taken out behind somebody's back.
 */
export function mayPutOldStateBack({ held, mainHead, liveIsOlder, changed }) {
  if (mainHead !== held) return 'main-moved'
  if (!liveIsOlder) return 'closed-place'
  if (changed.length === 0) return 'same-already'
  if (changed.some((file) => /^(prisma|\.github)\//.test(file))) return 'closed-place'
  return 'old-state-back'
}

/**
 * Did this commit reach main through neither door? A repair branch goes through the lane, which merges as
 * the robot; everything else through a pull request, or it is the old state this folder puts back.
 */
export function otherDoor({ pull, old }) {
  if (!pull) return !old
  return (
    /^claude\/repair-/.test(pull.head?.ref ?? '') && pull.merged_by?.login !== 'github-actions[bot]'
  )
}

/** The host was asked and said no. */
const CLEAR_NO = [
  'bad-request', 'key-refused', 'plan-refused', 'not-allowed', 'not-found', 'gone', 'not-possible',
] // prettier-ignore
/** The host was asked, and nobody knows whether it did it. */
const OPEN = ['busy', 'too-many', 'host-down', 'no-answer', 'unclear']
const REFUSED = new Set([...CLEAR_NO, ...OPEN])

const isDead = (word) => word === 'dead' || word === 'dead-one'

/** The end after a dead live site: what going back, and looking again, came to. */
function afterDead(w) {
  const ring = { mark: null, message: 'ring', red: true }
  const unsure = { mark: null, message: 'not-checked', red: true }
  const back = { mark: 'went-back', message: 'went-back', red: false }
  if (w.back === 'overtaken') return { mark: 'not-checked', message: null, red: false }
  if (w.back !== 'went-back') return ring
  // The older one was healthy at its own address and stays, but nobody could see it on the live site.
  if (w.liveBack === 'could-not-look' && w.olderNow === 'healthy') return unsure
  if (w.liveBack !== 'healthy') return ring
  if (w.again !== 'healthy') return back
  if (w.forward !== 'promoted' && w.forward !== 'already-live') {
    return OPEN.includes(w.forward) ? unsure : back
  }
  if (w.liveAgain !== 'dead') return { mark: 'false-alarm', message: 'false-alarm', red: false }
  return w.backAgain === 'went-back' ? back : ring
}

/**
 * The end of a run: which mark the release gets, which sentence the owner gets, and whether the run is red.
 * No mark (null) means the last one stays. Dead and not repaired has no mark of its own: the marks are
 * public, and a release without one is never taken for a healthy one.
 */
export function finish(w) {
  const blind = { mark: 'not-checked', message: 'not-checked', red: REFUSED.has(w.switch) }

  if (w.arrive !== 'arrived') {
    if (w.arrive !== 'missing') return { mark: null, message: null, red: true }
    // The build line changes the database before it builds. So the live site is looked at at once.
    if (w.database === 'yes' && isDead(w.live)) return { mark: null, message: 'ring', red: true }
    // The old state on main that did not get built: visitors have exactly these files already.
    return w.old === 'yes' ? { ...blind, message: null } : blind
  }
  if (w.switch === 'held') return { mark: 'held', message: 'held', red: false }
  if (w.switch === 'went-back-before') return { mark: 'went-back', message: null, red: false }
  // A newer version is there. Its own run looks at it.
  if (w.switch === 'overtaken' || w.live === 'overtaken') {
    return { mark: 'not-checked', message: null, red: false }
  }
  if (w.live === 'healthy') {
    const alarm = w.own === 'false-alarm' && w.switch === 'promoted'
    return {
      mark: alarm ? 'false-alarm' : 'healthy',
      message: w.repair ? 'repaired' : null,
      red: false,
    }
  }
  return isDead(w.live) ? afterDead(w) : blind
}
