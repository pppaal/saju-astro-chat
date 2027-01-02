// Last job: writes the mark of the release, and one sentence for the owner when there is something to say.
import { finish } from './decide.mjs'
import { github } from './github.mjs'
import { hand, isCommit, start, tell } from './words.mjs'

/** Every sentence, word for word. Nothing else is ever written below a pull request. */
export const SENTENCES = {
  held: '새 버전이 검사에서 걸려서 안 올렸어요. 손님은 전 버전을 잘 쓰고 있어요. 하실 일은 없어요.',
  'went-back':
    '새 버전에서 버튼이 안 눌려서 {시각}에 전 버전으로 되돌렸어요. 지금은 잘 돼요. 하실 일은 없어요.',
  repaired: '{곳}에서 {고장}을 고쳐서 {시각}에 올렸어요. 지금 잘 돼요. 하실 일은 없어요.',
  'false-alarm': '잘못 본 거였어요. 새 버전을 다시 켰어요. 하실 일은 없어요.',
  ring: '지금 사이트가 안 되는데 혼자 고치면 안 되는 곳이에요. 클로드에게 "사이트 고쳐"라고 말해 주세요.',
  'not-checked': '이번 새 버전은 기계가 확인하지 못했어요. 클로드에게 "확인해"라고 말해 주세요.',
}

const inKorea = (at) => new Date(at + 9 * 3_600_000)
/** From 11 in the evening to 8 in the morning only a dead site may ring. */
export const night = (at) => inKorea(at).getUTCHours() >= 23 || inKorea(at).getUTCHours() < 8

export function clock(at) {
  const day = inKorea(at)
  const hour = day.getUTCHours()
  const minute = day.getUTCMinutes()
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}시${minute ? ` ${minute}분` : ''}`
}

/** What the lane may hand over: "place:fault", two short plain words or groups of words. */
export function readRepair(text) {
  const [, place, fault] = /^([\p{L}\p{N} ]{1,20}):([\p{L}\p{N} ]{1,30})$/u.exec(text ?? '') ?? []
  return place && fault ? { place: place.trim(), fault: fault.trim() } : null
}

/**
 * The whole comment. A name rings the phone, so it stands there once, and at night only when the site is
 * dead. Without the name the sentence is still there to read in the morning.
 */
export function compose(kind, { owner, at, now, repair }) {
  const sentence = SENTENCES[kind]
    .replace('{곳}', repair?.place ?? '')
    .replace('{고장}', repair?.fault ?? '')
    .replace('{시각}', clock(at ?? now))
  return kind === 'ring' || !night(now) ? `@${owner} ${sentence}` : sentence
}

start(import.meta.url, async () => {
  const env = process.env
  const { COMMIT: commit } = env
  if (!isCommit(commit)) throw new Error('no commit')
  const gh = github()
  const repair = readRepair(env.REPAIR)
  const end = finish({
    arrive: env.ARRIVE,
    database: env.DATABASE,
    old: env.OLD,
    own: env.OWN,
    switch: env.SWITCH,
    live: env.LIVE,
    olderNow: env.OLDER_NOW,
    back: env.BACK,
    liveBack: env.LIVE_BACK,
    again: env.AGAIN,
    forward: env.FORWARD,
    liveAgain: env.LIVE_AGAIN,
    backAgain: env.BACK_AGAIN,
    repair: Boolean(repair),
  })
  let fine = true
  if (end.mark) {
    hand('mark', end.mark)
    tell(end.mark)
    fine = await gh.setMark(commit, end.mark)
  }
  let told = 'nothing-to-tell'
  if (end.message) {
    const now = Date.now()
    const at = Number(end.message === 'went-back' ? env.BACK_AT : env.LIVE_AT) || now
    const text = compose(end.message, { owner: env.OWNER, at, now, repair })
    told = await gh.comment(commit, text, end.message).catch(() => 'not-told')
  }
  tell(told, 'told')
  const door = env.DOOR === 'other-door'
  if (door) tell('other-door', 'door')
  return fine && told !== 'not-told' && !end.red && !door ? 0 : 1
})
