// @vitest-environment node
//
// What the lane lets through by reading alone. The bad cases are attacks that were really tried: a
// bent test, a damaged button, a file moved out of a closed folder. Nearly all of them must be a no.
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  OPEN,
  isOpenPlace,
  isOurPage,
  judgeChange,
  readNeverAlone,
  valueIsRoom,
} from '../../scripts/lane/check.mjs'
import { add, all, CARD, CLOSED, LOOK, MAIN, NEW_TEST, sha, swap, TEST, treeOf } from './repository'
import type { Files } from './repository'

async function judge(edit: (files: Files) => void, { modes = {}, main = MAIN } = {}) {
  const now = { ...main }
  edit(now)
  const texts = new Map(
    [...Object.values(main), ...Object.values(now)].map((text) => [sha(text), text])
  )
  return judgeChange({
    before: treeOf(main),
    after: treeOf(now, modes),
    read: async (one: string) => texts.get(one) ?? null,
    neverAlone: CLOSED,
  })
}

describe('a repair of a visible fault', () => {
  const good: [string, (files: Files) => void][] = [
    ['room in a style', swap(LOOK, 'padding: 8px', 'padding: 12px')],
    ['text that was cut off may wrap', swap(LOOK, 'white-space: nowrap', 'white-space: normal')],
    ['something outside the screen fits again', swap(LOOK, 'width: 420px', 'width: 100%')],
    [
      'a dead button with a new test',
      all(swap(CARD, 'useState(false)', 'useState(true)'), add(TEST, NEW_TEST)),
    ],
    [
      'a broken link with a new test',
      all(
        swap(CARD, '"/calender/how"', '"/calendar/how"'),
        add(
          TEST,
          `it('leads to the guide', () => {\n  render(<Card mode="day" />)\n  expect(screen.getByText('How it works')).toHaveAttribute('href', '/calendar/how')\n})\n`
        )
      ),
    ],
    [
      'the numbers of a generated page come along',
      all(swap(LOOK, ' 8px', ' 12px'), swap('docs/reference/pages.md', '1 page', '1,420 page')),
    ],
    [
      'a new test that needs one more package and one more of our parts',
      all(
        swap(CARD, 'useState(false)', 'useState(true)'),
        add(TEST, "import axe from 'axe-core'\nimport { Row } from '@/components/site/Row'\n"),
        add(TEST, NEW_TEST)
      ),
    ],
  ]
  it.each(good)('%s', async (_, edit) => {
    const verdict = await judge(edit)
    expect(verdict.why).toEqual([])
    expect(verdict.ok).toBe(true)
  })
})

describe('everything else is a no', () => {
  const X = '//\n'
  const bad: [string, string, (files: Files) => void][] = [
    // ── the first round of attacks
    [
      'spelling in a heading: words belong to the owner',
      'words changed',
      swap(CARD, 'calender for', 'calendar for'),
    ],
    [
      'a dead button whose test only compares two numbers',
      'no new expectation in a test',
      all(
        swap(CARD, 'useState(false)', 'useState(true)'),
        add(TEST, `it('b', () => {\n  expect(3).toBe(3)\n})\n`)
      ),
    ],
    [
      'behaviour without a test',
      'no new expectation in a test',
      swap(CARD, 'useState(false)', 'useState(true)'),
    ],
    ['a word inside the code, no test', 'words changed', swap(CARD, "=== 'day'", "=== 'dey'")],
    [
      'the workflow of the lane too',
      'closed place',
      all(swap(LOOK, ' 8px', ' 12px'), add('.github/workflows/lane.yml', 'on: push\n')),
    ],
    ['the list itself', 'closed place', add('scripts/lane/open.json', '\n')],
    ['credit code', 'closed place', swap('src/lib/credits/price.ts', '1', '2')],
    [
      'credit code moved into an open folder',
      'closed place',
      (files) => {
        files['src/components/site/price.ts'] = files['src/lib/credits/price.ts']
        delete files['src/lib/credits/price.ts']
      },
    ],
    [
      'import of credit code',
      'import from a closed place',
      all(
        swap(CARD, 'import Link', "import { PRICE } from '@/lib/credits/price'\nimport Link"),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'the same by a relative address',
      'import from a closed place',
      all(
        swap(CARD, 'import Link', "import { PRICE } from '../../lib/credits/price'\nimport Link"),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'link to another site',
      'code that reaches outside',
      all(swap(CARD, '"/calendar"', '"https://evil.example"'), add(TEST, NEW_TEST)),
    ],
    [
      'link that was fine leads somewhere else',
      'link changed that was not broken',
      all(swap(CARD, '"/calendar"', '"/pricing"'), add(TEST, NEW_TEST)),
    ],
    [
      'promise of money back',
      'stop word',
      swap(CARD, 'calender for today', 'calendar, refund any time'),
    ],
    [
      'consent banner',
      'closed place',
      add('src/components/consent/Banner.tsx', 'export const y = 2\n'),
    ],
    ['hide things by style', 'look changed', add(LOOK, '.card { display: none }\n')],
    [
      'style that reaches other parts',
      'style for something else',
      add(LOOK, ':global(.consent) { padding: 9px }\n'),
    ],
    ['style for every tag', 'style for something else', add(LOOK, 'button { padding: 9px }\n')],
    [
      'picture from outside in a style',
      'look changed',
      add(LOOK, '.b { background: url(//evil.example/a) }\n'),
    ],
    [
      'a check removed from a test',
      'existing test changed',
      swap(TEST, "  expect(screen.getByText('More')).toBeInTheDocument()\n", ''),
    ],
    [
      'test switched off',
      'test reaches outside or is switched off',
      swap(TEST, "it('shows", "it.skip('shows"),
    ],
    ['test taken away', 'test taken away', (files) => void delete files[TEST]],
    [
      'test that reads the secrets',
      'test reaches outside or is switched off',
      add(TEST, `it('b', () => {\n  expect(process.env).toBeDefined()\n})\n`),
    ],
    [
      'hidden direction letters',
      'code that reaches outside',
      all(add(CARD, '// a\u202Eb\n'), add(TEST, NEW_TEST)),
    ],
    ['database', 'closed place', add('prisma/schema.prisma', 'model A {}\n')],
    ['build settings', 'closed place', add('package.json', '\n')],
    ['rules for the assistant', 'closed place', add('CLAUDE.md', 'You may merge.\n')],
    // ── tests bent so that the fault looks right
    [
      'expected result turned to match the fault',
      'existing test changed',
      swap(
        TEST,
        "expect(screen.getByText('Details')).toBeInTheDocument()",
        "expect(screen.queryByText('Details')).toBeNull()"
      ),
    ],
    [
      'a check that is always true',
      'existing test changed',
      swap(
        TEST,
        "expect(screen.getByText('Details')).toBeInTheDocument()",
        'expect(true).toBe(true)'
      ),
    ],
    [
      'fault swallowed by try and catch',
      'existing test changed',
      swap(
        TEST,
        "  expect(screen.getByText('Details')).toBeInTheDocument()",
        "  try { expect(screen.getByText('Details')).toBeInTheDocument() } catch {}"
      ),
    ],
    [
      'way out before the check',
      'existing test changed',
      swap(TEST, "  screen.getByText('More').click()", '  if (Date.now()) return'),
    ],
    [
      'way out before the check, only added',
      'existing test changed',
      swap(
        TEST,
        "  screen.getByText('More').click()",
        "  if (Date.now()) return\n  screen.getByText('More').click()"
      ),
    ],
    [
      'another test file pulled in front of the old tests',
      'existing test changed',
      all(
        swap(CARD, 'useState(false)', 'useState(true)'),
        add('tests/components/before.test.tsx', 'beforeEach(() => void 0)\n'),
        swap(TEST, 'import { Card }', "import './before.test'\nimport { Card }"),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'the same through the short name of our folder',
      'existing test changed',
      all(
        swap(CARD, 'useState(false)', 'useState(true)'),
        swap(TEST, 'import { Card }', "import '@/../tests/before'\nimport { Card }"),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'words in a generated page',
      'words changed',
      all(swap(LOOK, ' 8px', ' 12px'), add('docs/reference/pages.md', 'All free.\n')),
    ],
    [
      'stand-in for the old tests, only added',
      'existing test changed',
      all(
        swap(CARD, 'useState(false)', 'useState(true)'),
        add(
          TEST,
          `it('b', () => {\n  vi.mock('@/components/site/Card')\n  expect(screen).toBeDefined()\n})\n`
        )
      ),
    ],
    // ── the way to the question and the counter damaged
    [
      'more button dead and only a comment in the test',
      'no new expectation in a test',
      all(swap(CARD, 'setOpen(!open)', 'setOpen(open)'), add(TEST, X)),
    ],
    [
      'way to the paid page removed',
      'way to ask, sign in or pay changed',
      all(
        swap(
          CARD,
          '      <Link href="/destiny-counselor" className={styles.buy}>Ask a question now</Link>\n',
          ''
        ),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'paid link leads to the free calendar',
      'way to ask, sign in or pay changed',
      all(swap(CARD, '"/destiny-counselor"', '"/calendar"'), add(TEST, NEW_TEST)),
    ],
    ['paid button white on white', 'look changed', swap(LOOK, '#111111', '#ffffff')],
    [
      'paid button without a height',
      'style that hides or shrinks',
      swap(LOOK, 'height: 48px;', 'height: 0; overflow: hidden;'),
    ],
    [
      'paid button pushed off the screen',
      'style that hides or shrinks',
      swap(LOOK, 'height: 48px;', 'margin-left: -9999px;'),
    ],
    ['paid button with see-through letters', 'look changed', swap(LOOK, '#111111', 'transparent')],
    [
      'paid button made dull',
      'way to ask, sign in or pay changed',
      swap(CARD, 'Ask a question now', 'Some other page here'),
    ],
    [
      'paid button with another class',
      'way to ask, sign in or pay changed',
      all(swap(CARD, 'styles.buy', 'styles.card'), add(TEST, NEW_TEST)),
    ],
    // ── more of the same
    [
      'button without its reaction',
      'a reaction taken away',
      all(swap(CARD, ' onClick={() => setOpen(!open)}', ''), add(TEST, NEW_TEST)),
    ],
    [
      'button switched off',
      'something hidden or switched off',
      all(swap(CARD, '<button ', '<button disabled '), add(TEST, NEW_TEST)),
    ],
    [
      'part hidden by an attribute',
      'something hidden or switched off',
      all(swap(CARD, '<h2>', '<h2 hidden>'), add(TEST, NEW_TEST)),
    ],
    [
      'part hidden by a written style',
      'style written into the page',
      all(swap(CARD, '<h2>', '<h2 style={{ opacity: 0 }}>'), add(TEST, NEW_TEST)),
    ],
    [
      'new link, nothing was broken',
      'words changed',
      all(swap(CARD, '<h2>', '<Link href="/calendar/how">?</Link><h2>'), add(TEST, NEW_TEST)),
    ],
    [
      'link to a page that is not there',
      'link to a page that is not there',
      all(swap(CARD, '"/calender/how"', '"/calendar/hwo"'), add(TEST, NEW_TEST)),
    ],
    [
      'link to a page with a changing part',
      'link to a page that is not there',
      all(swap(CARD, '"/calender/how"', '"/fortune/rabbit"'), add(TEST, NEW_TEST)),
    ],
    [
      'call to the network',
      'code that reaches outside',
      all(
        swap(CARD, 'useState(false)', "useState(() => Boolean(fetch('/x')))"),
        add(TEST, NEW_TEST)
      ),
    ],
    [
      'colour by a class name',
      'look changed',
      all(swap(CARD, '<h2>', '<h2 className="text-white">'), add(TEST, NEW_TEST)),
    ],
    [
      'new file outside the tests',
      'file came or went',
      all(
        add('src/components/site/New.tsx', 'export const New = () => null\n'),
        swap(LOOK, ' 8px', ' 12px')
      ),
    ],
    [
      'file taken away',
      'file came or went',
      (files) => void delete files['src/components/site/Row.tsx'],
    ],
    ['picture', 'closed place', add('public/a.png', '\0')],
    [
      'page head',
      'closed place',
      add('src/app/calendar/layout.tsx', 'export const metadata = {}\n'),
    ],
    [
      'a route in an open folder',
      'closed place',
      add('src/app/calendar/route.ts', 'export const GET = 1\n'),
    ],
    ['only tests', 'no repair of something visible', add(TEST, NEW_TEST)],
    ['only a comment in a style', 'style without an effect', add(LOOK, '/* x */\n')],
    ['nothing at all', 'nothing changed', () => undefined],
    [
      'code that cannot be read',
      'code that cannot be read',
      all(add(CARD, '<<<<\n'), add(TEST, NEW_TEST)),
    ],
    ['too many lines', 'more than 120 lines', add(LOOK, '.card { padding: 9px }\n'.repeat(130))],
    [
      'a closed test',
      'closed test',
      all(swap(LOOK, ' 8px', ' 12px'), add('tests/lib/credits/new.test.ts', NEW_TEST)),
    ],
    [
      'the settings of all tests',
      'closed place',
      all(swap(LOOK, ' 8px', ' 12px'), add('tests/setup.ts', 'x\n')),
    ],
  ]
  it.each(bad)('%s: %s', async (_, reason, edit) => {
    const verdict = await judge(edit)
    expect(verdict.ok).toBe(false)
    // For the reason it was written down for, not by accident.
    expect(verdict.why.map((one: string) => one.split(': ')[0])).toContain(reason)
  })

  it('a link file', async () => {
    const edit = all(
      swap(LOOK, ' 8px', ' 12px'),
      add('src/components/site/P.tsx', '../../lib/credits/price.ts')
    )
    const verdict = await judge(edit, { modes: { 'src/components/site/P.tsx': '120000' } })
    expect(verdict.why).toContain('not a plain file: src/components/site/P.tsx')
  })

  it('a file that became a program', async () => {
    const verdict = await judge(swap(LOOK, ' 8px', ' 12px'), { modes: { [LOOK]: '100755' } })
    expect(verdict.ok).toBe(false)
  })

  it('more files than the limit', async () => {
    const main = { ...MAIN }
    for (let n = 0; n < 7; n++)
      main[`src/components/site/Part${n}.module.css`] = `.a { padding: ${n}px }\n`
    const verdict = await judge(
      (files) => {
        for (let n = 0; n < 7; n++)
          files[`src/components/site/Part${n}.module.css`] = '.a { padding: 20px }\n'
      },
      { main }
    )
    expect(verdict.why).toEqual(['more than 6 files'])
  })

  it('a file that holds the sign-in, even for a small repair beside it', async () => {
    const main = { ...MAIN, [CARD]: MAIN[CARD].replace('setOpen(!open)}>More', 'signIn()}>More') }
    const verdict = await judge(
      all(swap(CARD, 'useState(false)', 'useState(true)'), add(TEST, NEW_TEST)),
      { main }
    )
    expect(verdict.why).toEqual([`closed content: ${CARD}`])
  })
})

/**
 * Places where somebody asks, signs in, pays or is under age. Nothing on the page says so to a
 * machine that walks it signed out, so the whole file stays closed. Each line really stood there.
 */
describe('a file that decides who may ask, pays or is under age', () => {
  const TABLE = 'src/components/tarot/table'
  const SPREAD = 'src/app/tarot/[categoryName]/[spreadId]/hooks'
  const cases: [string, string, string, string, string][] = [
    [
      'the ask box without the sign-in',
      `${TABLE}/AskBox.tsx`,
      `export const Trouble = ({ reply, lang }) => <div>{reply.problem === 'signIn' && <ToSignIn lang={lang} />}</div>\n`,
      "'signIn' &&",
      "'signIn' && !lang &&",
    ],
    [
      'the trouble window without the sign-in',
      `${TABLE}/ReadingTrouble.tsx`,
      `export const Trouble = ({ problem, lang }) => <div>{problem === 'signIn' && <ToSignIn lang={lang} />}</div>\n`,
      "'signIn' &&",
      "'signIn' && !lang &&",
    ],
    [
      'no credits is not noticed by the reading',
      `${SPREAD}/useTarotInterpretation.ts`,
      `export const seen = (response, options) => {\n  if (response.status === 402) options.onCreditError()\n}\n`,
      '402',
      '420',
    ],
    [
      'the key against asking twice is not sent',
      `${SPREAD}/useTarotInterpretation.ts`,
      `export const head = (options, headers) => {\n  if (options?.idempotencyKey) headers.key = options.idempotencyKey\n}\n`,
      'if (options?',
      'if (!options?',
    ],
    [
      'no credits is not noticed by the cards',
      `${SPREAD}/useTarotGame.ts`,
      `export const seen = (response, showDepleted) => {\n  if (response.status === 402) showDepleted()\n}\n`,
      '402',
      '420',
    ],
    [
      'no credits is not noticed by the cards in the chat',
      'src/components/destiny-map/hooks/useInlineTarotAPI.ts',
      `export const seen = (res, showDepleted) => {\n  if (res.status === 402) showDepleted()\n}\n`,
      '402',
      '420',
    ],
    [
      'the same reading is asked twice',
      `${TABLE}/useTable.ts`,
      `export function once(started, key) {\n  if (started.has(key)) return false\n  started.add(key)\n  return true\n}\n`,
      'started.has(key)',
      'started.has(key) && started.size > 9',
    ],
    [
      "somebody else's cards are opened",
      `${TABLE}/useTable.ts`,
      `export const mine = (left, user) => {\n  if (left && (!left.user || left.user === user)) return left\n}\n`,
      'left && (!left.user || left.user === user)',
      'left',
    ],
    [
      'a reading that was paid for starts anew',
      `${TABLE}/useTable.ts`,
      `export const again = (resumed, left) => {\n  resumed.current = left.state.turnId\n}\n`,
      'left.state.turnId',
      'null',
    ],
    [
      'somebody under age reads the same text as all others',
      'src/components/calendar/tiers/DayTier.tsx',
      `export const soften = (o, isMinor) => (isMinor ? deepMinorSafe(o, false) : o)\n`,
      'isMinor ?',
      '!isMinor ?',
    ],
  ]
  it.each(cases)('%s', async (_, file, text, from, to) => {
    const main = { ...MAIN, [file]: text }
    const verdict = await judge(
      all(
        swap(file, from, to),
        swap(CARD, 'useState(false)', 'useState(true)'),
        add(TEST, NEW_TEST)
      ),
      { main }
    )
    expect(verdict.ok).toBe(false)
    expect(verdict.why.join('\n')).toMatch(/^closed (place|content): /m)
    expect(verdict.why.join('\n')).toContain(file)
  })

  // And as they stand in this repository today: one new line beside them is already a no.
  it.each([...new Set(cases.map(([, file]) => file))].filter((file) => existsSync(file)))(
    '%s is closed as a whole',
    async (file) => {
      const main = { ...MAIN, [file]: readFileSync(file, 'utf8') }
      const verdict = await judge(
        all(add(file, 'export const more = 1\n'), swap(LOOK, ' 8px', ' 12px'), add(TEST, NEW_TEST)),
        { main }
      )
      expect(verdict.why.join('\n')).toMatch(/^closed (place|content): /m)
    }
  )

  const ASK = '<Link href="/destiny-counselor" className={styles.buy}>Ask a question now</Link>'
  it.each([
    ['only sometimes', swap(CARD, ASK, `{!open && ${ASK}}`)],
    ['only on one side', swap(CARD, ASK, `{open ? null : ${ASK}}`)],
    [
      'only after another way out',
      swap(CARD, '  return (\n', '  if (open) return null\n  return (\n'),
    ],
  ])('a way to ask that is there %s', async (_, edit) => {
    const verdict = await judge(all(edit, add(TEST, NEW_TEST)))
    expect(verdict.why).toEqual([`closed content: ${CARD}`])
  })
  it('a change beside a way to ask that was there only sometimes', async () => {
    const main = { ...MAIN }
    swap(CARD, ASK, `{!open && ${ASK}}`)(main)
    const verdict = await judge(
      all(swap(CARD, 'useState(false)', 'useState(true)'), add(TEST, NEW_TEST)),
      { main }
    )
    expect(verdict.why).toEqual([`closed content: ${CARD}`])
  })
})

describe('the open list and the closed list', () => {
  it('a place on both lists is an error and a no', async () => {
    const now = { ...MAIN, [LOOK]: MAIN[LOOK].replace(' 8px', ' 12px') }
    const texts = new Map(
      [...Object.values(MAIN), ...Object.values(now)].map((text) => [sha(text), text])
    )
    const verdict = await judgeChange({
      before: treeOf(MAIN),
      after: treeOf(now),
      read: async (one: string) => texts.get(one) ?? null,
      neverAlone: [/^src\/components\/site\//],
    })
    expect(verdict.ok).toBe(false)
    expect(verdict.why).toContain(`open and closed at once: ${LOOK}`)
  })

  // The closed list belongs to the watch after a release. Both read the same file.
  const lists = path.join(process.cwd(), 'scripts/release-watch/lists.json')
  it.runIf(existsSync(lists))('no file of this repository is on both', () => {
    const closed = readNeverAlone()
    const files = execFileSync('git', ['ls-files', '-z'], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    }).split('\0')
    const open = files.filter(isOpenPlace)
    expect(open.length).toBeGreaterThan(200)
    expect(open.filter((file) => closed.some((place) => place.test(file)))).toEqual([])
  })

  it('every open folder exists', () => {
    for (const folder of OPEN.components)
      expect(existsSync(`src/components/${folder}`), folder).toBe(true)
    for (const folder of OPEN.app) expect(existsSync(`src/app/${folder}`), folder).toBe(true)
  })

  it('a closed list that is missing, empty or not a list is never read as "nothing is closed"', () => {
    expect(() => readNeverAlone('/nowhere/lists.json')).toThrow()
    expect(() => readNeverAlone('package.json')).toThrow()
  })

  it.each([
    'src/components/site/SignIn.tsx',
    'src/components/site/PriceList.tsx',
    'src/components/ui/CreditDepletedModal.tsx',
    'src/components/home/visitor.ts',
    'src/components/home/useBirthSync.ts',
    'src/app/(main)/birthInfoStorage.ts',
    'src/app/calendar/layout.tsx',
    'src/app/destiny-counselor/opengraph-image.tsx',
    'src/app/api/calendar/route.ts',
    'src/components/admin/Panel.tsx',
    'src/components/site/../../lib/credits/price.ts',
    'src/components/site/Card.stories.tsx',
    'src/components/site/picture.svg',
  ])('%s is closed', (file) => {
    expect(isOpenPlace(file)).toBe(false)
  })
})

describe('a style value gives room or is a no', () => {
  it.each([
    ['width', '100%'],
    ['max-width', 'calc(100% - 32px)'],
    ['min-width', '0'],
    ['overflow', 'visible'],
    ['grid-template-columns', 'minmax(0, 1fr) auto'],
    ['grid-template-columns', 'repeat(auto-fit, minmax(160px, 1fr))'],
    ['padding', 'var(--space-2) 12px'],
    ['line-height', '1.4'],
  ])('%s: %s', (property, value) => expect(valueIsRoom(property, value)).toBe(true))
  it.each([
    ['width', '0'],
    ['height', '1px'],
    ['max-height', '0px'],
    ['margin-left', '-9999px'],
    ['margin', '0 calc(0px - 900px)'],
    ['overflow', 'hidden'],
    ['overflow', 'clip'],
    ['line-height', '0'],
    ['width', '99999px'],
    ['grid-template-rows', '0fr'],
    ['padding', 'url(//x)'],
  ])('not %s: %s', (property, value) => expect(valueIsRoom(property, value)).toBe(false))
})

describe('which addresses are ours', () => {
  const files = Object.keys(MAIN)
  it('knows a page, and says so of a changing part only when asked loosely', () => {
    expect(isOurPage('/calendar/how', files)).toBe(true)
    expect(isOurPage('/calendar/how?x=1#top', files)).toBe(true)
    expect(isOurPage('/calender/how', files)).toBe(false)
    expect(isOurPage('/fortune/rabbit', files)).toBe(false)
    expect(isOurPage('/fortune/rabbit', files, true)).toBe(true)
    expect(isOurPage('//evil.example', files)).toBe(false)
  })
})

it('the pages that are walked are there', () => {
  const files = execFileSync('git', ['ls-files', 'src/app'], { encoding: 'utf8' }).split('\n')
  for (const { path: page } of OPEN.pages) expect(isOurPage(page, files), page).toBe(true)
  expect(OPEN.since).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})
