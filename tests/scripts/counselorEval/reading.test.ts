import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  answerHtml,
  joinChoices,
  makePairs,
  readingPage,
  signTest,
  type Choice,
  type Talk,
} from '../../../scripts/counselor-eval/blind'
import { datesNotInRequest, givenText } from '../../../scripts/counselor-eval/dates'
import type { TurnRecord } from '../../../scripts/counselor-eval/job'
import { blocks } from '../../../scripts/counselor-eval/report'
import {
  askedTurns,
  birthLine,
  readScenarios,
  visitorRequest,
} from '../../../scripts/counselor-eval/scenarios'
import { sizesOf } from '../../../scripts/counselor-eval/tokens'

describe('dates of the answer that the request does not write', () => {
  const request = [
    '[월운] 2027-03 정해 · 2027-04 무자',
    '[트랜짓, 정확한 날] 2027-03-14 · 2027-05-02~2027-08-20',
    '2월 3일 · January 1, 2027',
  ].join('\n')

  it('finds none when every date stands there, in any way of writing', () => {
    for (const answer of [
      '2027년 3월 14일과 5월 2일, 그리고 8월 20일이에요. 2월 3일도요.',
      'Around March 14, 2027, then May 2nd and August 20. January 1 too.',
      '2027년 3월에서 4월 사이, 2027년 6월도 그 기간 안이에요.',
      'In April 2027, and in June 2027 as well.',
    ])
      expect(datesNotInRequest(answer, request)).toEqual([])
  })

  it('names those that do not, once each', () => {
    expect(
      datesNotInRequest('3월 15일, 3월 14일~16일, 2027년 9월, 다시 3월 15일', request)
    ).toEqual(['03-15', '03-16', '2027-09'])
    expect(datesNotInRequest('March 9 to 14, September 2027', request)).toEqual([
      '03-09',
      '2027-09',
    ])
    expect(datesNotInRequest('2028년 3월 14일', request)).toEqual(['2028-03-14'])
  })

  it('leaves out months without a year, years, ages, and the verb "may"', () => {
    expect(
      datesNotInRequest(
        '11월쯤, 2031년, 35살, 10일 동안. You may 2 or 3 times. In October.',
        request
      )
    ).toEqual([])
  })
})

it('dates of its own earlier answers do not count as given, also where the site repeats them', () => {
  const body = {
    model: 'm',
    max_tokens: 1,
    messages: [
      { role: 'user', content: '[월운]\n- 2027-03-14' },
      { role: 'assistant', content: '## 때\n**4월 2일**이 좋아요. 그다음은 5월 3일이에요.' },
      {
        role: 'user',
        content: '[이미 말한 때]\n- 4월 2일이 좋아요.\n- 6월 1일 시험\n그럼 언제요?',
      },
    ],
  }
  expect(datesNotInRequest('3월 14일, 4월 2일, 5월 3일, 6월 1일', givenText(body))).toEqual([
    '04-02',
    '05-03',
  ])
})

describe('situations', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'counselor-eval-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const one = {
    id: 'X1',
    lang: 'ko',
    mode: 'both',
    now: '2027-01-05T03:00:00Z',
    route: 'destiny',
    person: 'p',
    destinyPersons: { p: { body: { name: '민서', birthDate: '1990-01-02' } } },
    turns: [
      { n: 1, say: '첫 질문' },
      { n: 2, say: '다음 질문' },
    ],
  }
  const save = (folder: string, s: object = one) => {
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, 'X1.json'), JSON.stringify(s))
    return folder
  }

  it('asks nothing that already has an answer, and refuses a talk without any question', () => {
    const [first, second] = one.turns
    const given = { ...one, turns: [{ ...first, answer: '앞의 답' }, second] }
    expect(askedTurns(readScenarios(save(dir, given))[0])).toEqual([second])
    expect(() => readScenarios(save(dir, { ...one, turns: [given.turns[0]] }))).toThrow()
  })

  it('sends the earlier questions and answers with the next question', () => {
    const [s] = readScenarios(save(dir))
    const { path: route, body } = visitorRequest(s, s.turns[1], [
      { role: 'user', content: '첫 질문' },
      { role: 'assistant', content: '첫 답' },
    ])
    expect(route).toBe('counselor/realtime')
    expect(body).toMatchObject({ name: '민서', turnId: 'X1-2' })
    expect(body.messages.map((m) => m.content)).toEqual(['첫 질문', '첫 답', '다음 질문'])
  })

  it('gives the reader what is needed to cast the charts again, in the time of the visitor', () => {
    const common = {
      id: 'X',
      lang: 'en',
      mode: 'both',
      now: '2026-12-30T17:00:00Z',
      turns: [],
    } as const
    const mina = {
      name: 'Mina',
      birthDate: '1990-03-04',
      birthTime: '10:20',
      gender: 'female',
      city: 'Seoul',
      timezone: 'Asia/Seoul',
    }
    expect(
      birthLine({
        ...common,
        turns: [],
        route: 'destiny',
        person: 'p',
        destinyPersons: { p: { body: mina } },
      })
    ).toBe('Mina 1990-03-04 10:20 여 Seoul · 물은 때 2026-12-31 02:00 (Asia/Seoul)')
    const holly = {
      name: 'Holly',
      date: '1995-02-11',
      time: '16:05',
      gender: 'F',
      city: 'Atlanta',
      timeZone: 'America/New_York',
    }
    const colin = {
      name: 'Colin',
      date: '1993-07-01',
      time: '00:00',
      timeUnknown: true,
      gender: 'M',
      city: 'Leeds',
      timeZone: 'Europe/London',
    }
    expect(
      birthLine({
        ...common,
        turns: [],
        route: 'compat',
        pair: ['h', 'c'],
        tz: 'America/New_York',
        compatPersons: { h: holly, c: colin },
      })
    ).toBe(
      'Holly 1995-02-11 16:05 여 Atlanta + Colin 1993-07-01 시각 모름 남 Leeds · 물은 때 2026-12-30 12:00 (America/New_York)'
    )
  })

  it('keeps the sealed folder closed, also through a link', () => {
    const sealed = save(path.join(dir, 'holdout'))
    expect(() => readScenarios(sealed)).toThrow('sealed')
    symlinkSync(sealed, path.join(dir, 'harmless'))
    expect(() => readScenarios(path.join(dir, 'harmless'))).toThrow('sealed')
    const open = save(path.join(dir, 'open'))
    symlinkSync(path.join(sealed, 'X1.json'), path.join(open, 'X2.json'))
    expect(() => readScenarios(open)).toThrow('sealed')
    expect(() => readScenarios(save(path.join(dir, 'Holdout-copy')))).toThrow('sealed')
  })

  it('says which situation is not complete', () => {
    expect(() => readScenarios(save(dir, { ...one, person: 'nobody' }))).toThrow('X1')
    expect(() => readScenarios(save(dir, { ...one, id: '../X1' }))).toThrow('../X1')
  })
})

it('sizes stand under the headings of the request', () => {
  const text = '오늘\n[대운]\n가나다\n[세운] 2027\n甲乙'
  const sizes = sizesOf({ model: 'm', max_tokens: 1, messages: [{ role: 'user', content: text }] })
  expect(sizes.map((s) => s.title)).toEqual(['(no heading)', '대운', '세운'])
})

describe('blind reading', () => {
  const talk = (id: string, answer: string): Talk => ({
    id,
    who: '1990년생',
    turns: [{ say: `질문 ${id}`, answer }],
  })
  const ids = Array.from({ length: 40 }, (_, i) => `D${i}`)
  const talks = {
    a: ids.map((id) => talk(id, `old ${id}`)),
    e1: ids.map((id) => talk(id, `new ${id}`)),
  }
  const made = makePairs(talks, [['a', 'e1']], 'seed')

  it('mixes sides and order by the seed alone', () => {
    expect(makePairs(talks, [['a', 'e1']], 'seed')).toEqual(made)
    expect(makePairs(talks, [['a', 'e1']], 'other').key).not.toEqual(made.key)
    const left = made.key.filter((k) => k.left === 'a').length
    expect(left).toBeGreaterThan(8)
    expect(left).toBeLessThan(32)
    expect(made.key.map((k) => k.id)).not.toEqual(ids)
  })

  it('the key says truly which answer stands where', () => {
    for (const k of made.key) {
      const pair = made.pairs[k.no - 1]
      expect(pair.turns[0].left).toBe(`${k.left === 'a' ? 'old' : 'new'} ${k.id}`)
      expect(pair.turns[0].right).toBe(`${k.right === 'a' ? 'old' : 'new'} ${k.id}`)
    }
  })

  it('leaves out talks that only one version has answered to the end', () => {
    const { pairs } = makePairs({ a: talks.a, e1: talks.e1.slice(0, 3) }, [['a', 'e1']], 's')
    expect(pairs).toHaveLength(3)
  })

  it('the page names neither versions nor situations nor the seed', () => {
    const plain = { a: [talk('D7', 'yes')], 'a-plus': [talk('D7', 'no')] }
    plain.a[0].turns[0].say = plain['a-plus'][0].turns[0].say = '언제요?'
    const page = readingPage(makePairs(plain, [['a', 'a-plus']], 'my-seed').pairs)
    for (const told of ['a-plus', 'D7', 'my-seed', 'http']) expect(page).not.toContain(told)
  })

  it('choices of an earlier page never stand in a new one', () => {
    // The browser keeps the choices of all pages opened from the disk in one place.
    const place = (answer: string) =>
      readingPage(
        makePairs({ a: [talk('D7', 'yes')], e1: [talk('D7', answer)] }, [['a', 'e1']], 'one').pairs
      ).match(/const store='([^']+)'/)?.[1]
    expect(place('no')).toBeTruthy()
    expect(place('no')).toBe(place('no'))
    expect(place('no')).not.toBe(place('perhaps'))
  })

  it('shows an answer as text, never as code', () => {
    const html = answerHtml(
      '## 올해 <b>\n**좋은** 때 <script>\n| 달 | 뜻 |\n| --- | --- |\n| 3월 | & |'
    )
    expect(html).toContain('<h4>올해 &lt;b&gt;</h4>')
    expect(html).toContain('<b>좋은</b> 때 &lt;script&gt;')
    expect(html).toContain('<td>3월</td><td>&amp;</td>')
    expect(html).not.toContain('---')
  })

  it('joins the choices with the key', () => {
    // The reader likes every "new" answer but two, finds one real fault in an old one, and leaves one pair out.
    // Both answers of the first ten pairs are good enough, of the next five only the new one, of the rest none.
    const better = (no: number) => {
      const side = made.pairs[no - 1].turns[0].left.startsWith('new') ? 'left' : 'right'
      return no <= 2 ? (side === 'left' ? 'right' : 'left') : side
    }
    const choices: Choice[] = made.key.slice(0, 39).map((k) => ({
      no: k.no,
      better: k.no === 3 ? 'same' : better(k.no),
      good: k.no <= 10 ? 'both' : k.no > 15 ? 'none' : k.left === 'e1' ? 'left' : 'right',
      marks: k.no === 4 ? { craft: better(4) } : {},
      faults:
        k.no === 5
          ? { left: k.left === 'a' ? 'real' : 'none', right: k.right === 'a' ? 'real' : 'none' }
          : {},
    }))
    const { scores, faults, unread } = joinChoices(made.key, choices)
    expect(scores).toHaveLength(1)
    expect(scores[0]).toMatchObject({ one: 'a', other: 'e1', won: 2, same: 1, lost: 36 })
    expect(scores[0].byCriterion).toEqual({ craft: [0, 0, 1] })
    expect(faults.a).toEqual({ real: 1, school: 0, good: 10, read: 39 })
    expect(faults.e1).toEqual({ real: 0, school: 0, good: 15, read: 39 })
    expect(unread).toEqual([40])
  })

  it('sign test, against values worked out by hand', () => {
    expect(signTest(0, 5)).toBeCloseTo(2 / 32)
    expect(signTest(3, 3)).toBe(1)
    expect(signTest(8, 2)).toBeCloseTo((2 * (1 + 10 + 45)) / 1024)
    expect(signTest(0, 0)).toBe(1)
  })
})

it('sizes of blocks: per kind of question, both people of a couple together, without names', () => {
  const record = (route: string, lang: 'ko' | 'en', sizes: Array<[string, number]>) =>
    ({
      turn: 1,
      route,
      lang,
      sizes: sizes.map(([title, tokens]) => ({ where: 'user', title, tokens })),
    }) as unknown as TurnRecord
  const text = blocks({
    a: [
      record('destiny', 'ko', [['월운', 100]]),
      record('destiny', 'ko', [['월운', 300]]),
      record('compat', 'en', [
        ['Ann: PERIOD INDEX, the facts of 2026', 10],
        ['Bo: PERIOD INDEX, the facts of 2027', 30],
      ]),
    ],
    e1: [record('destiny', 'ko', [['월운', 50]])],
  })
  expect(text).toContain('### Korean, one person (2, 1 questions)')
  expect(text).toContain('| 월운 | 200 | 50 |')
  expect(text).toContain('### English, a couple (1, 0 questions)')
  expect(text).toContain('| PERIOD INDEX | 40 | 0 |')
  expect(text).toContain('| in all | 40 | 0 |')
  expect(text).not.toMatch(/Ann|English, one/)
})
