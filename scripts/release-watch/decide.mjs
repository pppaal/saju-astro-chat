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
  // "identical" = visitors have this commit, and the host built it again, for example after a changed
  // setting. The new build is treated like a new version.
  // A version that was taken back stays back until a person decides.
  if (mark === 'went-back' && place !== 'identical') return 'went-back-before'
  // Only forward: what is live is this version, or an older one.
  if (place !== 'ahead' && place !== 'identical') return 'overtaken'
  return own === 'dead' ? 'held' : 'promote'
}

/**
 * What the look at the live site is for, after this word of the switch job: this version, whichever is
 * shown, or nothing. The build line changes the database before the look. So when such a version is held,
 * the older one has to work with the changed database, and somebody must see that it does.
 */
export function whatToLookAt(word, database) {
  if (word === 'held') return database === 'yes' ? 'any' : 'no'
  return word === 'overtaken' || word === 'went-back-before' ? 'no' : 'this'
}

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

/** The practice needs two healthy versions, so only the rules about the two of them count. */
export const mayPractise = (facts) =>
  [
    'still the newest live version',
    'the older version was healthy',
    'no closed place between the two',
  ].every((name) => BACK_RULES[name](facts))

/**
 * May main get the old files back? `changed` are the files between the live version and main, and
 * `onlyThis` says that all of them came with the held version: work that came before it and that visitors
 * never had is not thrown out with it. A job may not write workflow files, and a database step is never
 * taken out behind somebody's back.
 */
export function mayPutOldStateBack({ held, mainHead, liveIsOlder, onlyThis, changed }) {
  if (mainHead !== held) return 'main-moved'
  if (!liveIsOlder) return 'closed-place'
  if (changed.length === 0) return 'same-already'
  if (!onlyThis) return 'closed-place'
  if (changed.some((file) => /^(prisma|\.github)\//.test(file))) return 'closed-place'
  return 'old-state-back'
}

/**
 * Did this commit reach main through neither door? A repair branch goes through the lane, which merges as
 * the robot and only what it judged: then the branch had exactly these files. Everything else comes
 * through a pull request, or it is the old state this folder puts back.
 */
export const isRepair = (pull) => /^claude\/repair-/.test(pull?.head?.ref ?? '')
export function otherDoor({ pull, old, sameFiles }) {
  if (!pull) return !old
  return isRepair(pull) && !(pull.merged_by?.login === 'github-actions[bot]' && sameFiles)
}

/** The host was asked and said no. */
const CLEAR_NO = [
  'bad-request', 'key-refused', 'plan-refused', 'not-allowed', 'not-found', 'gone', 'not-possible',
] // prettier-ignore
/** The host was asked, and nobody knows whether it did it. */
const OPEN = ['busy', 'too-many', 'host-down', 'no-answer', 'unclear']
const REFUSED = new Set([...CLEAR_NO, ...OPEN])

export const isDead = (word) => word === 'dead' || word === 'dead-one'

/** After these words main no longer ends with the version that did not pass. After every other it does. */
const MAIN_IS_FINE = new Set(['old-state-back', 'same-already', 'main-moved'])

/** The end after a dead live site: what going back, and looking again, came to. */
function afterDead(w) {
  const ring = { mark: null, message: 'ring', red: true }
  const unsure = { mark: null, message: 'not-checked', red: true }
  const message = MAIN_IS_FINE.has(w.oldState) ? 'went-back' : 'went-back-main'
  const back = { mark: 'went-back', message, red: false }
  // It is live again after all. The mark "went back" would be wrong on it.
  const liveAfterAll = { ...ring, mark: 'not-checked' }
  if (w.back === 'overtaken') return { mark: 'not-checked', message: null, red: false }
  if (w.back !== 'went-back') return ring
  // The older one was healthy at its own address and stays, but nobody could see it on the live site.
  if (w.liveBack === 'could-not-look' && w.olderNow === 'healthy') return unsure
  const forward = w.forward === 'promoted' || w.forward === 'already-live'
  if (w.liveBack !== 'healthy') return forward ? liveAfterAll : ring
  if (w.again !== 'healthy') return back
  if (!forward) return OPEN.includes(w.forward) ? unsure : back
  if (w.liveAgain !== 'dead') return { mark: 'false-alarm', message: 'false-alarm', red: false }
  return w.backAgain === 'went-back' ? back : liveAfterAll
}

/**
 * The end of a run: which mark the release gets, which sentence the owner gets, and whether the run is red.
 * No mark (null) means the last one stays. Dead and not repaired has no mark of its own: the marks are
 * public, and a release without one is never taken for a healthy one.
 */
export function finish(w) {
  const end = endOf(w)
  // "Not checked" says nothing new about a version that was seen healthy before, or about one that visitors
  // do not have and that has its mark already. This is a run of an earlier day, started again.
  const known = w.before === 'healthy' || w.before === 'false-alarm' || w.switch === 'overtaken'
  return end.mark === 'not-checked' && w.before && known ? { ...end, mark: null } : end
}

function endOf(w) {
  const blind = { mark: 'not-checked', message: 'not-checked', red: REFUSED.has(w.switch) }

  if (w.arrive === 'not-on-main') return { mark: null, message: null, red: true }
  // The first job broke. Nothing was looked at, and a version that waits is still waiting.
  if (w.arrive !== 'arrived' && w.arrive !== 'missing') return { ...blind, red: true }
  if (w.arrive === 'missing') {
    // The build line changes the database before it builds. So the live site is looked at at once.
    if (w.database === 'yes' && isDead(w.live)) return { mark: null, message: 'ring', red: true }
    // The old state on main that did not get built: visitors have exactly these files already.
    return w.old === 'yes' ? { ...blind, message: null } : blind
  }
  if (w.switch === 'held') {
    // A second build of the version visitors have: the version itself is not held.
    const mark = w.rebuild ? null : 'held'
    if (isDead(w.live)) return { mark, message: 'ring', red: true }
    // After a change of the database nobody says "all is well" before it was seen.
    if (w.database === 'yes' && w.live !== 'healthy') return { ...blind, mark }
    return { mark, message: MAIN_IS_FINE.has(w.oldState) ? 'held' : 'held-main', red: false }
  }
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
  // Visitors still have an older version. The host refused, and we know why; or versions wait and nobody
  // is there to let them go.
  if (w.live === 'waiting' && !blind.red) return { ...blind, message: 'waiting', red: true }
  return isDead(w.live) ? afterDead(w) : blind
}
