// What of the AI's answer is let through: known numbers only, a card from the list only, no promise, no touching of money.
// Everything else is replaced by a sentence from code. All numbers are made up.
import { describe, expect, it } from 'vitest'
import { allowedCards } from '@/lib/sales/allowed'
import { checkAnswer, faultsOf, type Checked } from '@/lib/sales/answer'
import { salesFacts } from '@/lib/sales/prompt'
import type { SalesReport } from '@/lib/sales/types'
import { possibleOrders } from '@/lib/sales/workOrders'
import { madeUpState } from './madeUpState'
import { madeUpReport, type MadeUp } from './madeUpReport'

const NOW = new Date('2027-02-15T11:10:00Z')
const state = madeUpState()
const report = madeUpReport(NOW, {
  daysWithoutSale: 12,
  noSaleChance: 38,
  site: { last7: { visitors: 193 }, last28: { visitors: 742, sales: 1, cents: 499 } },
  products: {
    calendar: {
      last28: { came: 311, got: 204, pressed: 6, signin: 'none', sold: 0 },
      last7: { came: 88, got: 61, pressed: 2 },
    },
    tarot: { last28: { came: 94, got: 'new', pressed: 17 } },
    counselor: { last28: { came: 41, got: 'none', pressed: 'unread' } },
  },
  leaks: {
    calendar: { kind: 'leak', at: 'pressed', from: 204, to: 6, share: 0.1 },
    couple: { kind: 'few', at: 'got', from: 12, fineBefore: false },
  },
  cards: {
    calendar_today: { shown: 190, pressed: 5 },
    couple_today: { shown: 33, pressed: 1 },
    daily_today: { shown: 41, pressed: 3 },
  },
})
const allowed = allowedCards(state, NOW, true, report)
const orders = possibleOrders(report, state, NOW, true)
const factsOf = (made: SalesReport) =>
  salesFacts({
    report: made,
    state,
    allowed,
    orders,
    yearOnSale: true,
    reason: 'weekly',
    now: NOW,
  })
const facts = factsOf(report)
const given = { facts, report }

const good = {
  stuck:
    '캘린더에서 무료 결과를 본 사람은 204명인데, 다음 단계로 간 사람은 6명이에요. 지금 가장 많은 사람이 멈춘 곳이에요.',
  cause: '아마 결과를 다 읽고 나면 다음에 무엇을 할 수 있는지 잘 안 보이는 것일 수 있어요.',
  week: '이번 주에는 캘린더의 무료 결과 하나만 지켜봐요. 결과를 본 사람이 다음 단계로 가는지 한 주 더 세어 봐요.',
  pick: 2,
  pickWhy: '캘린더에서 본 사람이 가장 많아서, 질문을 권하는 카드를 시험해 봐요.',
  order: 1,
}
const check = (over: Partial<Record<keyof typeof good, unknown>> = {}) =>
  checkAnswer({ ...good, ...over }, { facts, allowed, orders, report }) as Checked

describe('a good answer', () => {
  it('goes through as it is', () => {
    const checked = check()
    expect(checked.faults).toEqual([])
    expect(checked).toMatchObject({
      stuck: good.stuck,
      cause: good.cause,
      week: good.week,
      pickWhy: good.pickWhy,
      fromCode: [],
      pick: { place: 'calendar', card: 'calendar_ask' },
      order: orders[0],
    })
  })
})

describe('numbers', () => {
  it.each([
    [
      'before or after its name',
      '캘린더에 온 사람은 311명이에요. 지난 7일에는 사이트에 193명이 왔어요.',
    ],
    ['a share from the table', '캘린더에서 무료 결과를 본 사람 가운데 3%가 다음 단계로 갔어요.'],
    ['a date of the table', '지난 7일은 2월 8일부터 2월 14일까지예요.'],
    ['a range of dates', '지난 7일은 2월 8일~14일이에요.'],
    ['the sale in dollars', '지난 28일에 들어온 돈은 4.99달러예요.'],
    ['none at all', '오는 사람이 아직 적어서 몰라요.'],
    ['"not one"', '지난 7일에는 한 명도 안 샀어요.'],
    ['"once more"', '한 번 더 세어 봐요. 할 일은 한 가지예요.'],
    ['the product for two', '커플 리포트는 두 사람의 생일로 봐요.'],
    ['"part of", which is written like a fraction', '맨 아래 부분의 모양만 고쳐 주세요.'],
  ])('%s is fine', (_name, text) => {
    expect(faultsOf(text, given)).toEqual([])
  })

  it.each([
    ['an invented number', '무료 결과를 본 사람이 205명이에요.'],
    ['a number worked out by itself', '198명이 누르지 않았어요.'],
    ['a share that is not in the table', '누른 사람은 2.9%예요.'],
    ['a count used as a share', '누른 사람은 6%예요.'],
    ['a list number used as a count', '8명이 눌렀어요.'],
    ['the day of a date used as a count', '14명이 눌렀어요.'],
    ['a date outside the table', '3월 1일까지 기다려요.'],
    ['a number with a comma', '모두 1,204명이 왔어요.'],
    ['a multiple', '지난주보다 2배예요.'],
    ['a fraction', '3분의 1만 눌렀어요.'],
    ['full-width digits', '２０５명이 봤어요.'],
  ])('%s fails', (_name, text) => {
    expect(faultsOf(text, given)).toContain('number')
  })

  it.each([
    '두 명이 눌렀어요.',
    '세 배로 늘었어요.',
    '열두 명이 왔어요.',
    '스무 명이 안 돼요.',
    '열 명 중 아홉 명이 나가요.',
    '백 명이 왔어요.',
    '이백 명쯤 왔어요.',
    '삼십 퍼센트가 나가요.',
    '십 달러를 벌었어요.',
    '절반이 나가요.',
    '삼분의 일만 봤어요.',
    '수십 명이 봤어요.',
    '두 사람만 눌렀어요.',
    '두 사람이 샀어요.',
    '서너 명이 눌렀어요.',
    '둘만 눌렀어요.',
    '반밖에 안 눌렀어요.',
    '열에 아홉이 나가요.',
  ])('a counted word fails: %s', (text) => {
    expect(faultsOf(text, given)).toContain('word')
  })
})

describe('promises, money and the rest', () => {
  it.each([
    '그러면 팔릴 거예요.',
    '판매가 늘어날 거예요.',
    '버튼을 옮기면 더 많이 팔려요.',
    '반드시 좋아져요.',
    '매출이 오를 것입니다.',
    '효과를 보장해요.',
  ])('a promise fails: %s', (text) => expect(faultsOf(text, given)).toContain('promise'))

  it.each([
    '가격을 조금 내려 보세요.',
    '크레딧을 더 드리세요.',
    '선물 크레딧을 늘려 보세요.',
    '팩 구성을 바꿔 주세요.',
    '첫 손님에게 할인을 해 주세요.',
    '쿠폰을 만들어요.',
    '결제 과정을 줄여 주세요.',
    '환불 규칙을 바꿔요.',
    '로그인을 없애 주세요.',
    '무료로 더 주세요.',
    '가격을 4.99달러에서 2달러로 내려요.',
    '리포트를 무료로 풀어 주세요.',
    '로그인 없이도 답을 보게 해 주세요.',
  ])('touching money or sign-in fails: %s', (text) =>
    expect(faultsOf(text, given)).toContain('money')
  )

  it.each([
    '결제 창으로 간 사람이 아직 없어요.',
    '크레딧이 모자랄 때 보이는 안내 글을 더 쉽게 바꿔 주세요.',
    '값이 얼마인지 카드에 그대로 보이게 해 주세요.',
    '아마 로그인 창에서 왜 로그인해야 하는지 모르는 것일 수 있어요.',
    '오는 사람이 늘어났는지 다음 주에 다시 봐요.',
  ])('speaking about it is fine: %s', (text) => expect(faultsOf(text, given)).toEqual([]))

  it.each([
    ['title', '대표님, 캘린더를 봐 주세요.'],
    ['hurry', '오늘까지만 볼 수 있다고 적어 주세요.'],
    ['link', '여기를 보세요: https://example.com'],
    ['link', '<b>캘린더</b>를 봐 주세요.'],
    ['empty', '   '],
    ['empty', 'Nothing in Korean.'],
    ['change', '캘린더 카드를 질문 카드로 바꿨어요.'],
  ])('%s: %s', (fault, text) => expect(faultsOf(text, given)).toContain(fault))

  it('a visitor may be called 손님', () => {
    expect(faultsOf('손님이 다음에 할 일을 몰라요.', given)).toEqual([])
  })
})

describe('what stands there when something fails', () => {
  it('one wrong number in one sentence throws the whole analysis out, the order stays', () => {
    const checked = check({ cause: '아마 205명이 못 봤을 수 있어요.' })
    expect(checked.fromCode).toEqual(['analysis'])
    expect(checked.stuck).toBe(
      '캘린더에서 막힌 것 같아요. 지난 28일에 무료 결과를 본 사람은 204명, 다음 단계로 간 사람은 6명이에요.'
    )
    expect(checked.cause).not.toContain('205')
    expect(checked.order).toEqual(orders[0])
    expect(checked.faults).toEqual(['cause:number'])
  })

  it('the sentences from code pass the same check, whatever the report says', () => {
    const few = madeUpReport(NOW, {
      site: { last7: { visitors: 21 } },
      leaks: {
        calendar: { kind: 'few', at: 'got', from: 9, fineBefore: false },
        tarot: { kind: 'new', at: 'pressed' },
      },
    })
    const deadButtons = structuredClone(report)
    deadButtons.windows.last28.deadButtons = true
    const fewAndDead = structuredClone(few)
    fewAndDead.windows.last28.deadButtons = true
    const unread = madeUpReport(NOW, {
      site: { last7: { visitors: 'unread' } },
      leaks: {
        tarot: { kind: 'unread' },
        year: { kind: 'unread' },
        couple: { kind: 'unread' },
        counselor: { kind: 'unread' },
        calendar: { kind: 'unread' },
      },
    })
    const steps = {
      got: { came: 64, got: 2 },
      pressed: { came: 80, got: 64, pressed: 2 },
      signin: { signin: 64, stopped: 62 },
      checkout: { no_credits: 64, checkout: 2 },
    }
    const leaks = (['got', 'pressed', 'signin', 'checkout'] as const).map((at) =>
      madeUpReport(NOW, {
        site: { last7: { visitors: 90 } },
        products: { couple: { last28: steps[at] } },
        leaks: { couple: { kind: 'leak', at, from: 64, to: 2, share: 0.1 } },
      })
    )
    const unclear = structuredClone(leaks[2])
    Object.assign(unclear.products.couple.last28, { signin: 70, unclear: 6 })
    const all = [report, few, unread, deadButtons, fewAndDead, madeUpReport(NOW), unclear, ...leaks]
    for (const made of all) {
      const table = factsOf(made)
      const checked = checkAnswer(
        { ...good, stuck: '' },
        { facts: table, allowed, orders, report: made }
      )
      for (const text of [checked!.stuck, checked!.cause, checked!.week])
        expect(faultsOf(text, { facts: table, report: made }), text).toEqual([])
    }
  })

  it('what nobody knows yet is not called good news', () => {
    const stuck = (over: MadeUp) => {
      const made = madeUpReport(NOW, { site: { last7: { visitors: 615 } }, ...over })
      return checkAnswer({ ...good, stuck: '' }, { facts, allowed, orders, report: made })!.stuck
    }
    const young = { kind: 'new', at: 'pressed' } as const
    expect(
      stuck({
        leaks: { tarot: young, year: young, couple: young, counselor: young, calendar: young },
      })
    ).toBe('어디가 막혔는지 아직 몰라요. 지난 7일에 온 사람은 615명이에요.')
    // One that could not be read is enough, and so is one with few people.
    expect(stuck({ leaks: { couple: { kind: 'unread' } } })).toContain('못 읽은 숫자')
    expect(
      stuck({ leaks: { couple: { kind: 'few', at: 'signin', from: 9, fineBefore: true } } })
    ).toContain('아직 몰라요')
    expect(stuck({})).toBe('눈에 띄게 막힌 곳은 안 보여요. 지난 7일에 온 사람은 615명이에요.')
  })

  it('says it when the buttons did not work for some hours', () => {
    const made = structuredClone(report)
    const cause = () =>
      checkAnswer({ ...good, stuck: '' }, { facts, allowed, orders, report: made })!.cause
    expect(cause()).not.toContain('버튼이 안 눌린 시간')
    made.windows.last28.deadButtons = true
    expect(cause()).toContain('버튼이 안 눌린 시간')
  })

  it('the biggest leak is the one where the most people stopped', () => {
    const two = madeUpReport(NOW, {
      leaks: {
        tarot: { kind: 'leak', at: 'signin', from: 45, to: 3, share: 0.3 },
        calendar: { kind: 'leak', at: 'pressed', from: 204, to: 6, share: 0.1 },
      },
    })
    const checked = checkAnswer({ ...good, stuck: '' }, { facts, allowed, orders, report: two })
    expect(checked!.stuck).toContain('캘린더')
  })

  it('a cause that is not called a guess is replaced: no number shows why people stop', () => {
    const checked = check({ cause: '결과 아래 글이 너무 길어요.' })
    expect(checked.faults).toEqual(['cause:fact'])
    expect(checked.cause).toContain('아직 몰라요')
  })

  it('a pick without a usable reason stays, with a reason from code', () => {
    const checked = check({ pickWhy: '두 배로 팔려요.' })
    expect(checked.pick?.card).toBe('calendar_ask')
    expect(checked.pickWhy).not.toContain('배')
    expect(checked.pickWhy.length).toBeGreaterThan(5)
  })
})

describe('where it is stuck', () => {
  it.each([
    ['another product', '타로에서 가장 많은 사람이 멈춰요.'],
    ['no product at all', '지난 28일에 온 사람은 742명이에요.'],
    ['another step', '캘린더의 로그인 창에서 막혔어요.'],
    ['nobody knows, although it is known', '어디가 막혔는지 아직 몰라요.'],
  ])('must be what the leak rule found, not %s', (_name, stuck) => {
    const checked = check({ stuck })
    expect(checked.faults).toEqual(['stuck:leak'])
    expect(checked.fromCode).toEqual(['analysis'])
  })

  it('may only be called fine when every product was measured and is fine', () => {
    const stuck = '눈에 띄게 막힌 곳은 안 보여요.'
    const ask = (over: MadeUp) =>
      checkAnswer({ ...good, stuck }, { facts, allowed, orders, report: madeUpReport(NOW, over) })!
        .faults
    expect(ask({})).not.toContain('stuck:leak')
    expect(ask({ leaks: { tarot: { kind: 'new', at: 'pressed' } } })).toContain('stuck:leak')
  })
})

describe('the pick', () => {
  it('falls with the analysis when its own reason fails too', () => {
    const wrong = { stuck: '캘린더에 온 사람은 999명이에요.', pickWhy: '꼭 팔려요.' }
    expect(check({ stuck: wrong.stuck }).pick?.card).toBe('calendar_ask')
    expect(check({ pickWhy: wrong.pickWhy }).pick?.card).toBe('calendar_ask')
    expect(check(wrong).pick).toBeNull()
  })

  it('0 is no pick', () => expect(check({ pick: 0 }).pick).toBeNull())

  it.each([99, -1, 1.5, '2', null, undefined, 'calendar_ask', NaN])(
    'a number that is not in the list is no pick: %s',
    (pick) => {
      const checked = check({ pick })
      expect(checked.pick).toBeNull()
      expect(checked.faults).toContain('pick')
      expect(checked.stuck).toBe(good.stuck)
    }
  )
})

describe('the work order', () => {
  const many = madeUpReport(NOW, {
    site: { last7: { visitors: 20 } },
    products: { tarot: { last28: { came: 60, got: 40, signin: 30, stopped: 30 } } },
  })
  const list = possibleOrders(many, state, NOW, true)
  const ask = (order: unknown) =>
    checkAnswer({ ...good, stuck: '', order }, { facts, allowed, orders: list, report: many })!

  it('is the one of the list with that number, with the sentence from code', () => {
    expect(list.length).toBeGreaterThan(1)
    expect(ask(2).order).toEqual(list[1])
    expect(ask(2).fromCode).not.toContain('order')
  })

  it.each([0, 9, -1, 1.5, '1', null, undefined, 'visitors'])(
    'any other answer (%s) takes the most urgent one, and says so',
    (order) => {
      expect(ask(order).order).toEqual(list[0])
      expect(ask(order).fromCode).toContain('order')
      expect(ask(order).faults).toContain('order')
    }
  )
})

describe('no answer at all', () => {
  it.each([null, undefined, 'text', 7, [], {}, { answer: 'x' }])('%j', (raw) => {
    expect(checkAnswer(raw, { facts, allowed, orders, report })).toBeNull()
  })

  it('too long a text counts as failed', () => {
    expect(check({ week: '가'.repeat(900) }).fromCode).toEqual(['analysis'])
  })
})
