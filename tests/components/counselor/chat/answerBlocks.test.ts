import { describe, expect, it } from 'vitest'
import {
  parseAnswer,
  plainWords,
  standing,
  type Block,
} from '@/components/counselor/chat/answerBlocks'

/** Every word a reader sees, block by block. */
function shown(blocks: readonly Block[]): string[] {
  return blocks.flatMap((block): string[] => {
    if (block.kind === 'heading' || block.kind === 'paragraph') return [plainWords(block.words)]
    if (block.kind === 'quote') return shown(block.blocks)
    if (block.kind === 'table') return [block.head, ...block.rows].flat().map(plainWords)
    return block.items.flatMap((item) => [plainWords(item.words), ...shown(item.below)])
  })
}

const kinds = (text: string) => parseAnswer(text).map((block) => block.kind)

/** A long made-up answer with everything a writer may use. */
const LONG_EN = [
  '**You’re deep, fertile ground: quiet on the surface, feeling everything.**',
  '',
  '**Who you are underneath**',
  '',
  'You were born as soft, cultivated earth, the soil of a garden. **You take things in**, hold them and help them grow.',
  '',
  '**How you love**',
  '',
  'You love generously and forgive early. Both sides of your chart point to ‘**let yourself be held**’.',
  '',
  '**It takes time.** Then it stays. ‘**Slow love**’ is still love.',
  '**March 2027**: the first warm days',
  '',
  '**There is one thing that everybody who knows you well has seen before you did, and it is the reason why people come back to you.**',
  'You make a room calm.',
  '',
  '## Your next two years',
  '',
  '- **March to May 2027**: a warm stretch for love',
  '- **August 2027**: go slowly with money',
  '  - sign nothing in a hurry',
  '- **January 2028**: a new start at work',
  '',
  '| When | Love | Work |',
  '| --- | :-: | --: |',
  '| Spring 2027 | warm | busy |',
  '| Fall 2027 | quiet | **strong** |',
  '',
  '1. Say one need out loud this week.',
  '2. Rest on Sunday.',
  '',
  'Take care of yourself.',
].join('\n')

const LONG_KO = [
  '**겉은 고요하고 속은 다 느끼는, 아래로 물이 흐르는 흙 같은 사람이에요.**',
  '',
  '**타고난 모습**',
  '',
  '산보다는 정원의 흙으로 태어났어요. **받아들이고**, 품고, 자라게 하는 사람이에요.',
  '',
  '**사랑하는 방식**',
  '',
  "두 쪽 모두 '**기대어도 된다**'를 가리켜요. **내년 봄**이 가장 따뜻해요.",
  '',
  '**서두르지 마세요.** 마음이 먼저 알아요.',
  '',
  '- **2027년 3월~5월**: 연애가 따뜻해요',
  '- **2027년 8월**: 돈은 천천히',
  '',
  '이번 주엔 바라는 것 하나를 말해 보세요.',
].join('\n')

/** Lines whose beginning could still become something else. */
const ODD = [
  '“**Not yet**” is a kind answer, and **“no”**: a short one.',
  '',
  'Call before 9 a.m. and ask for $1,500, not for “**a bit more**”.',
  '**You are ready.**: say so.',
  '',
  '1️⃣ **Rest.** Two evenings are enough.',
  '2️⃣ "**Say it once**" and leave it there.',
  '',
  '- “**No**” is short.',
  '- **You love early.**: that is a gift.',
  '',
  '🌙 **March 2027**',
  'It gets *lighter*.',
  '*Slowly*, then all at once.',
].join('\n')

describe('parseAnswer: the shapes a counselor writes', () => {
  it('takes a line that is only bold as a heading, with or without empty lines around it', () => {
    const blocks = parseAnswer('**Who you are**\nYou are calm.\n\n**How you love:**\nWarmly.')
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'heading', 'paragraph'])
    expect(shown(blocks)).toEqual(['Who you are', 'You are calm.', 'How you love', 'Warmly.'])
  })

  it('lets a long sentence in bold stand on its own, but not as a title', () => {
    const long = `${'Slow and steady wins. '.repeat(7)}`.trim()
    expect(kinds(`**${long}**\nThen the rest.`)).toEqual(['paragraph', 'paragraph'])
    expect(parseAnswer(`**${long}**`)).toEqual([
      { kind: 'paragraph', words: [{ mark: 'strong', words: [long] }] },
    ])
  })

  it('keeps bold at the start of a sentence inside the sentence', () => {
    const [block] = parseAnswer('**March 2027** is a warm month.')
    expect(block).toEqual({
      kind: 'paragraph',
      words: [{ mark: 'strong', words: ['March 2027'] }, ' is a warm month.'],
    })
  })

  it('reads # headings by depth, without closing marks or bold marks', () => {
    expect(parseAnswer('# One\n### Two ###\n#### **Three**')).toEqual([
      { kind: 'heading', level: 3, words: ['One'] },
      { kind: 'heading', level: 3, words: ['Two'] },
      { kind: 'heading', level: 4, words: ['Three'] },
    ])
  })

  it('shows an emoji label as a heading without the emoji, and a framed label without its frame', () => {
    expect(shown(parseAnswer('🎯 구조적 정체성\n\n【지금】\n\n[양면성]\n\n좋아요.'))).toEqual([
      '구조적 정체성',
      '지금',
      '양면성',
      '좋아요.',
    ])
  })

  it('pairs bold next to quotes and Korean particles, where a markdown library leaves the stars', () => {
    expect(parseAnswer("두 쪽 모두 '**기대어도 된다**'를 가리켜요.")).toEqual([
      {
        kind: 'paragraph',
        words: ["두 쪽 모두 '", { mark: 'strong', words: ['기대어도 된다'] }, "'를 가리켜요."],
      },
    ])
  })

  it('makes one list of loose points, keeps the first number and what stands indented', () => {
    const [list] = parseAnswer('3. First\n\n4. Second\n   - inside\n\n5) Third\nwraps here')
    expect(list).toMatchObject({ kind: 'list', ordered: true, start: 3 })
    expect(shown([list])).toEqual(['First', 'Second', 'inside', 'Third wraps here'])
  })

  it('starts a second list when dashes follow numbers', () => {
    const lists = parseAnswer('1. a\n2. b\n- c\n- d')
    expect(lists.map((l) => l.kind === 'list' && l.ordered)).toEqual([true, false])
  })

  it('does not take a year or a price at the start of a line for a number of a list', () => {
    expect(kinds('2027. That is your year.')).toEqual(['paragraph'])
    expect(kinds('$5 - nothing more')).toEqual(['paragraph'])
  })

  it('reads a table, fills missing cells and keeps an escaped bar', () => {
    const [table] = parseAnswer('| When | Love |\n|---|---|\n| Spring | a \\| b |\n| Fall |')
    expect(table).toEqual({
      kind: 'table',
      head: [['When'], ['Love']],
      rows: [
        [['Spring'], ['a | b']],
        [['Fall'], []],
      ],
    })
  })

  it('shows lines with bars as plain words when they are not a table', () => {
    expect(kinds('Love | Work')).toEqual(['paragraph'])
  })

  it('takes a table without its line of dashes, and shows a single row as words', () => {
    expect(parseAnswer('| When | Love |\n| Spring | warm |')).toEqual([
      { kind: 'table', head: [['When'], ['Love']], rows: [[['Spring'], ['warm']]] },
    ])
    expect(shown(parseAnswer('| Spring | warm |'))).toEqual(['Spring · warm'])
    expect(parseAnswer('| --- | --- |')).toEqual([])
    expect(parseAnswer('|  |  |')).toEqual([])
  })

  it('breaks the line inside a cell where the counselor wrote <br>', () => {
    expect(
      shown(parseAnswer('| When | Love |\n| --- | --- |\n| Spring | warm<br>and calm |'))
    ).toEqual(['When', 'Love', 'Spring', 'warm\nand calm'])
  })

  it('knows a part of a long answer from a title inside it', () => {
    const answer =
      '# Yes, in spring.\n\nWell.\n\n### Early\n\n## The timing\n\n### Spring\n\n**Fall**\n\n#### Late'
    const titles = parseAnswer(answer).flatMap((b) =>
      b.kind === 'heading' ? [[plainWords(b.words), b.level, b.part ?? false]] : []
    )
    expect(titles).toEqual([
      ['Yes, in spring.', 3, false],
      ['Early', 3, false],
      ['The timing', 3, true],
      ['Spring', 4, false],
      ['Fall', 4, false],
      ['Late', 4, false],
    ])
  })

  it('leaves out rules and code fences and keeps quotes together', () => {
    expect(kinds('One\n\n---\n\n```\nTwo\n```\n\n> Three\n> four')).toEqual([
      'paragraph',
      'paragraph',
      'quote',
    ])
  })

  it('shows single stars, stray double stars and escapes the way a person expects', () => {
    expect(shown(parseAnswer('5 * 3 = 15 and 2*3*4'))).toEqual(['5 * 3 = 15 and 2*3*4'])
    expect(shown(parseAnswer('A **lost mark here.'))).toEqual(['A lost mark here.'])
    expect(shown(parseAnswer('Not \\*bold\\* at all'))).toEqual(['Not *bold* at all'])
    expect(shown(parseAnswer('snake_case_name'))).toEqual(['snake_case_name'])
  })

  it('leaves out a star that stands alone at the end of an answer that broke off', () => {
    expect(shown(parseAnswer('It asks one question: *'))).toEqual(['It asks one question: '])
    expect(shown(parseAnswer('It asks one question: *do'))).toEqual(['It asks one question: do'])
    expect(shown(parseAnswer('Read more*'))).toEqual(['Read more*'])
  })
})

describe('parseAnswer: links and pictures', () => {
  it('links only to safe addresses and never loads a picture', () => {
    const [block] = parseAnswer(
      'See [the calendar](/calendar), [site](https://example.com), [no](javascript:alert) and ![a cup](https://x.test/a.png)'
    )
    const links = block.kind === 'paragraph' ? block.words.filter((w) => typeof w !== 'string') : []
    expect(links).toEqual([
      { mark: 'link', href: '/calendar', words: ['the calendar'] },
      { mark: 'link', href: 'https://example.com', words: ['site'] },
    ])
    expect(shown([block])[0]).toBe('See the calendar, site, no and a cup')
  })

  it('does not follow an address that only looks like one of our pages', () => {
    const [block] = parseAnswer('[x](//evil.test)')
    expect(block).toEqual({ kind: 'paragraph', words: ['x'] })
  })
})

describe.each([
  ['English', LONG_EN],
  ['Korean', LONG_KO],
  ['odd', ODD],
])('while an answer is being written (%s)', (_, answer) => {
  const steps = Array.from({ length: answer.length + 1 }, (_step, n) =>
    parseAnswer(answer.slice(0, n), true)
  )

  it('never shows a mark', () => {
    for (const blocks of steps) {
      for (const line of shown(blocks)) expect(line).not.toMatch(/\*\*|^#|\|/)
    }
  })

  it('never takes back a block or changes what it is, so nothing jumps', () => {
    for (let n = 1; n < steps.length; n++) {
      const before = steps[n - 1]
      const now = steps[n]
      expect(now.length).toBeGreaterThanOrEqual(before.length)
      expect(now.slice(0, before.length).map((b) => b.kind)).toEqual(before.map((b) => b.kind))
    }
  })

  it('only adds words to what already stands', () => {
    for (let n = 1; n < steps.length; n++) {
      const before = shown(steps[n - 1]).join(' ')
      const now = shown(steps[n]).join(' ')
      expect(now.startsWith(before.trimEnd())).toBe(true)
    }
  })

  it('stands in the end exactly as the finished answer', () => {
    expect(parseAnswer(answer, true)).toEqual(parseAnswer(answer))
  })
})

describe('standing', () => {
  it('shows whole words only', () => {
    expect(standing('Your spring will be war')).toBe('Your spring will be ')
    expect(standing('Your spring will be warm.')).toBe('Your spring will be warm.')
    // What stands after a full stop inside a word stays.
    expect(standing('Call before 9 a')).toBe('Call before 9 ')
    expect(standing('Call before 9 a.')).toBe('Call before 9 a.')
    expect(standing('Call before 9 a.m')).toBe('Call before 9 a.')
  })

  it('waits with a first bold phrase until it is clear whether it is a heading', () => {
    expect(standing('Calm.\n**Love')).toBe('Calm.\n')
    expect(standing('Calm.\n**Love**')).toBe('Calm.\n')
    expect(standing('Calm.\n**Love** i')).toBe('Calm.\n')
    expect(standing('Calm.\n**Love** is near')).toBe('Calm.\n**Love** is ')
  })

  it('brings a table in with its first row, then row by row, never half a row', () => {
    const head = '| When | Love |\n| --- | --- |\n'
    const row = '| Spring | warm |\n'
    expect(standing('| When | Lo')).toBe('')
    expect(standing('| When | Love |\n')).toBe('')
    expect(standing('| When | Love |\n| --')).toBe('')
    expect(standing(`Look.\n\n${head}`)).toBe('Look.\n\n')
    expect(standing(`Look.\n\n${head}| Spr`)).toBe('Look.\n\n')
    expect(standing(`Look.\n\n${head}${row}`)).toBe(`Look.\n\n${head}${row}`)
    expect(standing(`Look.\n\n${head}${row}| Fall | sl`)).toBe(`Look.\n\n${head}${row}`)
    expect(standing(`${head}${row}\n`)).toBe(`${head}${row}\n`)
    expect(standing(`${head}${row}T`)).toBe(`${head}${row}`)
  })
})
