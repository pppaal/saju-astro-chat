// @vitest-environment node
//
// Every decision: each rule alone turns "go back" into "ring", and every way a run can end has one mark
// and at most one sentence.
import { describe, expect, it } from 'vitest'
import {
  BACK_RULES,
  finish,
  mayGoBack,
  mayPutOldStateBack,
  mode,
  otherDoor,
  switchPlan,
} from '../../scripts/release-watch/decide.mjs'
import {
  SENTENCES,
  clock as hour,
  compose,
  night,
  readRepair,
} from '../../scripts/release-watch/say.mjs'
import { sha, world } from './world'

const HOUR = 3_600_000
const NOW = Date.parse('2027-01-01T10:00:00Z')

it('the switch: missing, empty or misspelt is only looking', () => {
  for (const value of [undefined, '', 'look', 'ON', 'true', 'dry '])
    expect(mode(value)).toBe('look')
  expect(mode('dry')).toBe('dry')
  expect(mode('on')).toBe('on')
})

describe('going back', () => {
  const good = {
    live: 'dead',
    liveFor: HOUR,
    newest: true,
    wentBackAt: [NOW - 25 * HOUR],
    now: NOW,
    olderMark: 'healthy',
    olderNow: 'healthy',
    closed: [] as string[] | null,
  }
  it('all of it holds', () => {
    expect(mayGoBack(good)).toBe('may-go-back')
    expect(mayGoBack({ ...good, olderMark: 'false-alarm' })).toBe('may-go-back')
    expect(mayGoBack({ ...good, olderNow: 'could-not-look' })).toBe('may-go-back')
  })

  // One line per rule. A rule without a line here is a rule nobody tried.
  const breaks: Record<keyof typeof BACK_RULES, Partial<Record<keyof typeof good, unknown>>[]> = {
    'live look dead twice': [
      { live: 'dead-one' },
      { live: 'could-not-look' },
      { live: 'healthy' },
      { live: undefined },
    ],
    'live for less than two hours': [
      { liveFor: 2 * HOUR },
      { liveFor: -1 },
      { liveFor: NaN },
      { liveFor: undefined },
    ],
    'still the newest live version': [{ newest: false }, { newest: undefined }],
    'nobody went back in 24 hours': [
      { wentBackAt: [NOW - 23 * HOUR] },
      { wentBackAt: [NOW - 48 * HOUR, NOW] },
      { wentBackAt: [NaN] },
      { wentBackAt: null },
    ],
    'the older version was healthy': [
      { olderMark: 'not-checked' },
      { olderMark: 'held' },
      { olderMark: 'went-back' },
      { olderMark: null },
    ],
    'the older version is not dead now': [
      { olderNow: 'dead' },
      { olderNow: 'key-refused' },
      { olderNow: '' },
    ],
    'no closed place between the two': [{ closed: ['src/lib/credits/x.ts'] }, { closed: null }],
  }
  it('has exactly these rules', () => {
    expect(Object.keys(BACK_RULES).sort()).toEqual(Object.keys(breaks).sort())
  })
  it.each(
    Object.entries(breaks).flatMap(([rule, changes]) =>
      changes.map((change) => [rule, change] as const)
    )
  )('"%s" alone rings: %o', (_rule, change) => {
    expect(Object.keys(change).length).toBe(1)
    expect(mayGoBack({ ...good, ...change })).toBe('ring')
  })
})

describe('the switch job', () => {
  it.each([
    [{ own: 'healthy', place: 'ahead' }, 'promote'],
    [{ own: 'false-alarm', place: 'ahead' }, 'promote'],
    [{ own: 'could-not-look', place: 'ahead' }, 'promote'],
    [{ own: '', place: 'ahead' }, 'promote'],
    [{ own: 'dead', place: 'ahead' }, 'held'],
    // The host built the same commit again: a new build is looked at like a new version.
    [{ own: 'healthy', place: 'identical' }, 'promote'],
    [{ own: 'dead', place: 'identical' }, 'held'],
    [{ own: 'healthy', place: 'identical', mark: 'went-back' }, 'promote'],
    [{ own: 'healthy', place: 'behind' }, 'overtaken'],
    [{ own: 'healthy', place: 'diverged' }, 'overtaken'],
    [{ own: 'healthy', place: 'ahead', mark: 'went-back' }, 'went-back-before'],
  ])('%o', (facts, word) => expect(switchPlan({ mark: null, ...facts } as any)).toBe(word))
})

it('the old state comes back only when main still ends with the held version and nothing closed changed', () => {
  const good = {
    held: 'x',
    mainHead: 'x',
    liveIsOlder: true,
    onlyThis: true,
    changed: ['src/a.ts'],
  }
  expect(mayPutOldStateBack(good)).toBe('old-state-back')
  expect(mayPutOldStateBack({ ...good, mainHead: 'y' })).toBe('main-moved')
  expect(mayPutOldStateBack({ ...good, liveIsOlder: false })).toBe('closed-place')
  expect(mayPutOldStateBack({ ...good, onlyThis: false })).toBe('closed-place')
  expect(mayPutOldStateBack({ ...good, onlyThis: false, changed: [] })).toBe('same-already')
  for (const file of ['prisma/schema.prisma', '.github/workflows/ci.yml']) {
    expect(mayPutOldStateBack({ ...good, changed: ['src/a.ts', file] })).toBe('closed-place')
  }
})

it('the door: a repair branch comes through the lane, everything else through a pull request', () => {
  const pull = (ref: string, login: string) => ({ head: { ref }, merged_by: { login } })
  const lane = { pull: pull('claude/repair-x', 'github-actions[bot]'), old: false }
  expect(otherDoor({ ...lane, sameFiles: true })).toBe(false)
  // Merged together with something the lane had not seen.
  expect(otherDoor({ ...lane, sameFiles: false })).toBe(true)
  const person = { pull: pull('claude/repair-x', 'somebody'), old: false }
  expect(otherDoor({ ...person, sameFiles: true })).toBe(true)
  const other = { pull: pull('claude/other', 'somebody'), old: false, sameFiles: false }
  expect(otherDoor(other)).toBe(false)
  expect(otherDoor({ ...other, pull: null })).toBe(true)
  expect(otherDoor({ ...other, pull: null, old: true })).toBe(false)
})

describe('the end of a run', () => {
  const healthy = { arrive: 'arrived', own: 'healthy', switch: 'promoted', live: 'healthy' }
  const held = { ...healthy, own: 'dead', switch: 'held', live: '' }
  const changed = { ...held, database: 'yes', oldState: 'closed-place' }
  const dead = { ...healthy, live: 'dead' }
  const wentBack = {
    ...dead,
    olderNow: 'healthy',
    back: 'went-back',
    liveBack: 'healthy',
    oldState: 'old-state-back',
  }
  type End = [string, object, string | null, string | null, boolean]
  it.each<End>([
    ['a normal release says nothing', healthy, 'healthy', null, false],
    ['only looking', { arrive: 'arrived', live: 'healthy' }, 'healthy', null, false],
    ['without a key', { ...healthy, own: 'no-key', switch: 'no-key' }, 'healthy', null, false],
    ['a repair of the lane', { ...healthy, repair: true }, 'healthy', 'repaired', false],
    ['held', { ...held, oldState: 'old-state-back' }, 'held', 'held', false],
    ['held, and main has moved on', { ...held, oldState: 'main-moved' }, 'held', 'held', false],
    ...['closed-place', 'push-refused', 'stopped', ''].map(
      (oldState): End => [
        `held, and main still ends with it (${oldState || 'no word'})`,
        { ...held, oldState },
        'held',
        'held-main',
        false,
      ]
    ),
    [
      'held, a second build',
      { ...held, rebuild: true, oldState: 'same-already' },
      null,
      'held',
      false,
    ],
    ['held, database, older one well', { ...changed, live: 'healthy' }, 'held', 'held-main', false],
    ['held, database, older one dead', { ...changed, live: 'dead-one' }, 'held', 'ring', true],
    [
      'held, database, not seen',
      { ...changed, live: 'could-not-look' },
      'held',
      'not-checked',
      false,
    ],
    ['held, database, the look broke', { ...changed, live: '' }, 'held', 'not-checked', false],
    ['the first job broke', { arrive: 'stopped' }, 'not-checked', 'not-checked', true],
    ['the first job never said a word', { arrive: '' }, 'not-checked', 'not-checked', true],
    [
      'somebody asked for a commit that is not on main',
      { arrive: 'not-on-main' },
      null,
      null,
      true,
    ],
    [
      'it waits, nobody lets it go',
      { arrive: 'arrived', live: 'waiting' },
      'not-checked',
      'waiting',
      true,
    ],
    [
      'it waits, because the host refused',
      { ...healthy, switch: 'plan-refused', live: 'waiting' },
      'not-checked',
      'not-checked',
      true,
    ],
    ['a false alarm before', { ...healthy, own: 'false-alarm' }, 'false-alarm', null, false],
    [
      'nobody could look',
      { ...healthy, live: 'could-not-look' },
      'not-checked',
      'not-checked',
      false,
    ],
    ['the look broke', { ...healthy, live: '' }, 'not-checked', 'not-checked', false],
    [
      'the key is refused and the version waits',
      { ...healthy, switch: 'key-refused', live: 'could-not-look' },
      'not-checked',
      'not-checked',
      true,
    ],
    ['a newer one came', { ...healthy, live: 'overtaken' }, 'not-checked', null, false],
    ['taken back before', { ...healthy, switch: 'went-back-before' }, 'went-back', null, false],
    ['did not arrive', { arrive: 'missing' }, 'not-checked', 'not-checked', false],
    [
      'did not arrive, database changed, site dead',
      { arrive: 'missing', database: 'yes', live: 'dead' },
      null,
      'ring',
      true,
    ],
    [
      'did not arrive, database changed, site healthy',
      { arrive: 'missing', database: 'yes', live: 'healthy' },
      'not-checked',
      'not-checked',
      false,
    ],
    ['the old state did not arrive', { arrive: 'missing', old: 'yes' }, 'not-checked', null, false],
    ['dead, one witness', { ...healthy, live: 'dead-one' }, null, 'ring', true],
    ['dead, only looking', { arrive: 'arrived', live: 'dead' }, null, 'ring', true],
    ['dead, may not go back', dead, null, 'ring', true],
    ['dead, in dry', { ...dead, back: 'would-go-back' }, null, 'ring', true],
    ['dead, the host refuses', { ...dead, back: 'plan-refused' }, null, 'ring', true],
    [
      'went back, newer one dead too',
      { ...wentBack, again: 'dead' },
      'went-back',
      'went-back',
      false,
    ],
    [
      'went back, newer one not seen, so main keeps it',
      { ...wentBack, again: 'could-not-look', oldState: '' },
      'went-back',
      'went-back-main',
      false,
    ],
    [
      'went back, false alarm',
      { ...wentBack, again: 'healthy', forward: 'promoted', liveAgain: 'healthy' },
      'false-alarm',
      'false-alarm',
      false,
    ],
    [
      'went back, newer one again and dead again',
      {
        ...wentBack,
        again: 'healthy',
        forward: 'promoted',
        liveAgain: 'dead',
        backAgain: 'went-back',
      },
      'went-back',
      'went-back',
      false,
    ],
    [
      'the same, and the second way back is refused',
      { ...wentBack, again: 'healthy', forward: 'promoted', liveAgain: 'dead', backAgain: 'busy' },
      'not-checked',
      'ring',
      true,
    ],
    [
      'went back, the newer one is refused',
      { ...wentBack, again: 'healthy', forward: 'not-possible', oldState: '' },
      'went-back',
      'went-back-main',
      false,
    ],
    [
      'went back, nobody knows which one is live',
      { ...wentBack, again: 'healthy', forward: 'no-answer' },
      null,
      'not-checked',
      true,
    ],
    [
      'went back and it did not help',
      { ...wentBack, liveBack: 'dead', forward: 'promoted' },
      'not-checked',
      'ring',
      true,
    ],
    [
      'went back, it did not help, and the newer one is refused',
      { ...wentBack, liveBack: 'dead', forward: 'busy' },
      null,
      'ring',
      true,
    ],
    [
      'went back, the healthy older one cannot be seen on the live site',
      { ...wentBack, liveBack: 'could-not-look' },
      null,
      'not-checked',
      true,
    ],
  ])('%s', (_name, words, mark, message, red) => {
    expect(finish(words as any)).toEqual({ mark, message, red })
  })
})

it('"not checked" never takes the place of something that somebody saw', () => {
  const blind = { arrive: 'arrived', switch: 'promoted', live: 'could-not-look' }
  const late = { arrive: 'arrived', switch: 'overtaken' }
  const mark = (words: object) => finish(words as any).mark
  for (const before of ['healthy', 'false-alarm']) {
    expect(mark({ ...blind, before })).toBeNull()
    expect(mark({ ...late, before })).toBeNull()
  }
  for (const before of ['held', 'went-back']) {
    // It is live now, so this mark would be wrong.
    expect(mark({ ...blind, before })).toBe('not-checked')
    expect(mark({ ...late, before })).toBeNull()
  }
  expect(mark(late)).toBe('not-checked')
  expect(mark({ ...late, before: 'healthy', switch: 'held' })).toBe('held')
})

describe('the sentences', () => {
  const day = Date.parse('2027-01-01T10:04:00Z')
  const late = Date.parse('2027-01-01T14:30:00Z')
  const how = { owner: 'the-owner', at: day, now: day, repair: null }

  it('word for word', () => {
    expect(SENTENCES).toEqual({
      held: '새 버전이 검사에서 걸려서 안 올렸어요. 손님은 전 버전을 잘 쓰고 있어요. 하실 일은 없어요.',
      'held-main':
        '새 버전이 검사에서 걸려서 안 올렸어요. 손님은 전 버전을 잘 쓰고 있어요. 다음 버전을 올리기 전에 클로드에게 "고쳐"라고 말해 주세요.',
      'went-back':
        '새 버전에서 버튼이 안 눌려서 {시각}에 전 버전으로 되돌렸어요. 지금은 잘 돼요. 하실 일은 없어요.',
      'went-back-main':
        '새 버전에서 버튼이 안 눌려서 {시각}에 전 버전으로 되돌렸어요. 지금은 잘 돼요. 다음 버전을 올리기 전에 클로드에게 "고쳐"라고 말해 주세요.',
      repaired: '{곳}에서 {고장}을 고쳐서 {시각}에 올렸어요. 지금 잘 돼요. 하실 일은 없어요.',
      'false-alarm': '잘못 본 거였어요. 새 버전을 다시 켰어요. 하실 일은 없어요.',
      ring: '지금 사이트가 안 되는데 혼자 고치면 안 되는 곳이에요. 클로드에게 "사이트 고쳐"라고 말해 주세요.',
      'not-checked':
        '이번 새 버전은 기계가 확인하지 못했어요. 클로드에게 "확인해"라고 말해 주세요.',
      waiting:
        '새 버전이 못 나가고 기다리고 있어요. 손님은 전 버전을 쓰고 있어요. 클로드에게 "기다림 풀어 줘(setup-off)"라고 말해 주세요.',
      'other-door':
        '새 버전이 정해진 길로 오지 않았어요. 클로드에게 "누가 올렸는지 확인해"라고 말해 주세요.',
    })
  })
  it('Korean time in plain words', () => {
    expect(hour(day)).toBe('오후 7시 4분')
    expect(hour(Date.parse('2027-01-01T15:00:00Z'))).toBe('오전 12시')
    expect(hour(Date.parse('2027-01-01T03:30:00Z'))).toBe('오후 12시 30분')
    expect(compose('went-back', how)).toContain('오후 7시 4분에 전 버전으로')
  })
  it('names the owner once; at night only when the site is dead', () => {
    for (const kind of Object.keys(SENTENCES)) {
      const byDay = compose(kind, { ...how, repair: { place: '달력', fault: '안 눌리는 버튼' } })
      expect(byDay.match(/@the-owner/g)).toHaveLength(1)
      expect(byDay).not.toMatch(/[{}]/)
      expect(compose(kind, { ...how, now: late }).includes('@')).toBe(kind === 'ring')
    }
    expect([22, 23, 0, 7, 8].map((h) => night(Date.UTC(2027, 0, 1, h - 9 + 24)))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ])
  })
  it('the lane hands over plain words and nothing else', () => {
    expect(readRepair('달력:안 눌리는 버튼')).toEqual({ place: '달력', fault: '안 눌리는 버튼' })
    for (const text of [
      '',
      undefined,
      '달력',
      ':x',
      '@all:x',
      'a:<b>',
      'a:b:c',
      `a:${'x'.repeat(40)}`,
    ]) {
      expect(readRepair(text)).toBeNull()
    }
  })
  it('below the pull request, or below the commit when there is none, and never twice', async () => {
    const [one, two] = [sha('a'), sha('b')]
    const made = world([
      { commit: one, ready: 0 },
      { commit: two, ready: 0, pull: null },
    ])
    expect(await made.gh.comment(one, 'text', 'held')).toBe('told')
    expect(await made.gh.comment(one, 'text', 'held')).toBe('told-before')
    expect(await made.gh.comment(one, 'text', 'ring')).toBe('told')
    expect(await made.gh.comment(two, 'text', 'held')).toBe('told')
    expect(Object.entries(made.comments).map(([place, texts]) => [place, texts.length])).toEqual([
      ['/issues/7/comments', 2],
      [`/commits/${two}/comments`, 1],
    ])
  })
})
