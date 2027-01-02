// Room 2: in which order main and the repair are compared, and that every step without a clear yes ends it.
import sharp from 'sharp'
import { beforeAll, describe, expect, it } from 'vitest'
import { prove, readReport, showsTheFault } from '../../scripts/lane/prove.mjs'
import { PAGES, readKinds, readPages } from '../../scripts/lane/rules.mjs'
import { SCREENS } from '../../scripts/lane/walk.mjs'

type Run = { code: number; red?: string[]; why?: string; green?: string[]; broken?: string[] }

const NEW = 'tests/home/Card.test.tsx'
const EXPECTED = 'AssertionError: expected false to be true\n    at Card.test.tsx:9:20'

const run = ({
  code,
  red = [],
  why = EXPECTED,
  green = ['a.test.ts > stays'],
  broken = [],
}: Run) => ({
  code,
  red: new Map(red.map((name) => [name, why])),
  green: new Set(green),
  redFiles: [...new Set(red.map((name) => name.split(' > ')[0]))],
  broken,
})
const GREEN = run({ code: 0 })
const SHOWS = `${NEW} > the button reacts`
const FAILS = run({ code: 1, red: [SHOWS] })
const PASSES = run({ code: 0, green: [SHOWS, 'a.test.ts > stays'] })

const dead = { page: '/calendar', width: 360, kind: 'button', where: 'button "Next month"' }
const ways = [
  {
    page: '/',
    screen: 360,
    name: 'a "Ask"',
    words: 'Ask',
    target: '/destiny-counselor',
    seen: true,
  },
].map((way) => ({
  ...way,
  next: '200 Ask',
  x: 9,
  y: 9,
  width: 90,
  height: 44,
  contrast: 9,
  look: 'x',
}))
const seen = (faults: object[] = [], more: object = {}) => ({
  faults,
  ways,
  texts: [],
  links: [],
  buttons: [],
  ...more,
})

let white: Buffer
let black: Buffer
beforeAll(async () => {
  const plain = (shade: number) =>
    sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: shade, g: shade, b: shade } },
    })
      .png()
      .toBuffer()
  ;[white, black] = await Promise.all([plain(255), plain(0)])
})

const tests = (more: object = {}) => ({
  tests: {
    'repair with main': [GREEN],
    'repair with repair': [PASSES],
    'main with repair': [FAILS],
    ...more,
  } as Record<string, (ReturnType<typeof run> | null)[]>,
})

/** A room in which everything is as it should be, with the steps that were really taken. */
function room(change: object = {}) {
  const steps: string[] = []
  const world = {
    verdict: { ok: true, tests: [NEW], styleOnly: false } as object,
    ...tests(),
    builds: { main: true, repair: true } as Record<string, boolean>,
    walks: { main: [seen([dead])], repair: [seen()] } as Record<string, object[]>,
    picture: (_side: string, _page: string): Buffer | undefined => white,
    ...change,
  }
  const turn = <T>(list: T[], name: string) => {
    const before = steps.filter((step) => step === name).length
    steps.push(name)
    return list[Math.min(before, list.length - 1)]
  }
  const tools = {
    change: async () => world.verdict,
    test: async (side: string, tests: string, files?: string[]) => {
      const name = `${side} with ${tests}`
      const said = turn(world.tests[name], name)
      if (files) steps.push(files.join(' '))
      return said
    },
    build: async (side: string) => turn([world.builds[side]], `build ${side}`),
    walk: async (side: string) => {
      const walked = turn(world.walks[side], `walk ${side}`)
      const pictures = new Map<string, Buffer>()
      for (const { path } of PAGES)
        for (const { width } of SCREENS) {
          const picture = world.picture(side, path)
          if (picture) pictures.set(`${path} ${width}`, picture)
        }
      return { seen: walked, pictures }
    },
  }
  return { steps, prove: () => prove(tools as never) as Promise<Record<string, unknown>> }
}

describe('room 2, the whole proof', () => {
  it('says yes, with the page and the fault as numbers the next room can read', async () => {
    const { steps, prove } = room()
    const verdict = await prove()
    expect(verdict).toEqual({ word: 'yes', pages: [1], kinds: [0] })
    expect(readPages(String(verdict.pages))).toEqual([1])
    expect(readKinds(String(verdict.kinds))).toEqual(['button'])
    expect(steps).toEqual([
      'repair with main',
      ...['repair with repair', NEW, 'repair with repair', NEW],
      ...['main with repair', NEW, 'main with repair', NEW],
      ...['build main', 'build repair'],
      ...['walk main', 'walk repair', 'walk main', 'walk repair'],
    ])
  })

  it('a repair of styles only needs no new test, its proof is the walk', async () => {
    const { steps, prove } = room({ verdict: { ok: true, tests: [], styleOnly: true } })
    expect((await prove()).word).toBe('yes')
    expect(steps[1]).toBe('build main')
  })

  it('one bad moment of an old test is forgiven, when it is green alone', async () => {
    const shaky = run({ code: 1, red: ['tests/a.test.ts > slow'] })
    const { steps, prove } = room(tests({ 'repair with main': [shaky, GREEN] }))
    expect((await prove()).word).toBe('yes')
    expect(steps.slice(0, 3)).toEqual(['repair with main', 'repair with main', 'tests/a.test.ts'])
  })

  const otherFault = { ...dead, kind: 'cut', where: '"January"' }
  const no: [string, string, object][] = [
    [
      'change',
      'the rules say no here as well',
      { verdict: { ok: false, tests: [], styleOnly: false } },
    ],
    ['change', 'code without a test', { verdict: { ok: true, tests: [], styleOnly: false } }],
    [
      'old-tests',
      'an old test is red',
      tests({ 'repair with main': [run({ code: 1, red: ['a > b'] })] }),
    ],
    [
      'old-tests',
      'six files red at first',
      tests({
        'repair with main': [
          run({ code: 1, red: [1, 2, 3, 4, 5, 6].map((n) => `${n} > b`) }),
          GREEN,
        ],
      }),
    ],
    [
      'old-tests',
      'a test file that does not start',
      tests({ 'repair with main': [run({ code: 1, broken: ['a'] }), GREEN] }),
    ],
    [
      'old-tests',
      'all green, and the program still ended badly',
      tests({ 'repair with main': [run({ code: 1 })] }),
    ],
    ['old-tests', 'nothing ran', tests({ 'repair with main': [run({ code: 0, green: [] })] })],
    ['old-tests', 'no report', tests({ 'repair with main': [null] })],
    ['new-tests', 'the new test is red on the repair', tests({ 'repair with repair': [FAILS] })],
    ['new-tests', 'it is green only once', tests({ 'repair with repair': [PASSES, FAILS] })],
    [
      'new-tests',
      'it is green on main, so it shows nothing',
      tests({ 'main with repair': [PASSES] }),
    ],
    ['new-tests', 'it is red on main only once', tests({ 'main with repair': [FAILS, PASSES] })],
    [
      'new-tests',
      'it is red because of a crash',
      tests({
        'main with repair': [run({ code: 1, red: [SHOWS], why: 'TypeError: x is not a function' })],
      }),
    ],
    [
      'new-tests',
      'it is red because a file is missing',
      tests({ 'main with repair': [run({ code: 1, broken: [NEW] })] }),
    ],
    [
      'new-tests',
      'what is red on main did not run on the repair',
      tests({ 'repair with repair': [GREEN] }),
    ],
    ['build', 'main cannot be built', { builds: { main: false, repair: true } }],
    ['build', 'the repair cannot be built', { builds: { main: true, repair: false } }],
    ['walk', 'no fault on main', { walks: { main: [seen()], repair: [seen()] } }],
    [
      'walk',
      'the fault is still there',
      { walks: { main: [seen([dead])], repair: [seen([dead])] } },
    ],
    [
      'walk',
      'another fault came',
      { walks: { main: [seen([dead])], repair: [seen(), seen([otherFault])] } },
    ],
    [
      'walk',
      'another page looks different',
      {
        picture: (side: string, page: string) =>
          side === 'repair' && page === '/about' ? black : white,
      },
    ],
    [
      'walk',
      'too much of the repaired page looks different',
      {
        picture: (side: string, page: string) =>
          side === 'repair' && page === '/calendar' ? black : white,
      },
    ],
    [
      'walk',
      'a picture is missing',
      { picture: (_: string, page: string) => (page === '/tarot' ? undefined : white) },
    ],
    [
      'walk',
      'the fault is on a page that is only looked at',
      {
        walks: { main: [seen([{ ...dead, page: '/pricing' }])], repair: [seen()] },
      },
    ],
    [
      'ways',
      'a way is gone',
      { walks: { main: [seen([dead])], repair: [seen([], { ways: [] })] } },
    ],
    [
      'ways',
      'a way leads somewhere else',
      {
        walks: {
          main: [seen([dead])],
          repair: [seen([], { ways: [{ ...ways[0], target: '/about' }] })],
        },
      },
    ],
  ]
  it.each(no)('no at %s: %s', async (step, _name, change) => {
    expect(await room(change).prove()).toEqual({ word: 'not-proven', step })
  })

  it('a step that breaks is not caught here, so the job says unreadable', async () => {
    const tools = { change: () => Promise.reject(new Error('away')) }
    await expect(prove(tools as never)).rejects.toThrow('away')
  })
})

describe('what a test run said', () => {
  const report = {
    testResults: [
      {
        name: '/room/repair/tests/a.test.ts',
        status: 'passed',
        assertionResults: [
          { fullName: 'a stays', status: 'passed' },
          { fullName: 'a later', status: 'skipped' },
        ],
      },
      {
        name: '/room/repair/tests/b.test.tsx',
        status: 'failed',
        assertionResults: [
          { fullName: 'b reacts', status: 'failed', failureMessages: [EXPECTED] },
          { fullName: 'b stays', status: 'passed' },
        ],
      },
      { name: '/room/repair/tests/c.test.ts', status: 'failed', assertionResults: [] },
    ],
  }

  it('sorts red, green and files that did not start', () => {
    expect(readReport(report, '/room/repair')).toEqual({
      red: new Map([['tests/b.test.tsx > b reacts', EXPECTED]]),
      green: new Set(['tests/a.test.ts > a stays', 'tests/b.test.tsx > b stays']),
      redFiles: ['tests/b.test.tsx'],
      broken: ['tests/c.test.ts'],
    })
  })

  it('an empty report holds nothing green', () => {
    expect(readReport({}).green.size).toBe(0)
  })

  it.each([
    'AssertionError: expected 1 to be 2',
    'TestingLibraryElementError: Unable to find an element',
    'Error: expect(element).toBeVisible()',
    'Error: Unable to find a label with the text of: Name',
  ])('an expectation: %s', (why) => {
    const red = { ...FAILS, red: new Map([[SHOWS, why]]) }
    expect(showsTheFault([red, red], [PASSES, PASSES])).toBe(true)
  })

  it.each([
    'TypeError: Cannot read properties of undefined',
    'Error: Test timed out in 5000ms.',
    'Error: Cannot find module',
    'ReferenceError: AssertionError is not defined',
    '',
  ])('no expectation: %s', (why) => {
    const red = { ...FAILS, red: new Map([[SHOWS, why]]) }
    expect(showsTheFault([red, red], [PASSES, PASSES])).toBe(false)
  })
})
