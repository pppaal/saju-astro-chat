// What the sales AI is given to read. All numbers are made up.
import { describe, expect, it } from 'vitest'
import { allowedCards } from '@/lib/sales/allowed'
import { faultsOf } from '@/lib/sales/answer'
import { SALES_SYSTEM, salesFacts } from '@/lib/sales/prompt'
import {
  FIRST_VALUES,
  LEAK_MIN_PEOPLE,
  type PlanReason,
  type SalesReport,
  type SalesState,
} from '@/lib/sales/types'
import { possibleOrders } from '@/lib/sales/workOrders'
import { madeUpState } from './madeUpState'
import { madeUpReport, type MadeUp } from './madeUpReport'

const NOW = new Date('2027-02-15T11:10:00Z')
const first = madeUpState()
const read = (
  over: MadeUp = {},
  state: SalesState = first,
  { reason = 'weekly', edit }: { reason?: PlanReason; edit?: (report: SalesReport) => void } = {}
) => {
  const report = madeUpReport(NOW, over)
  edit?.(report)
  const allowed = allowedCards(state, NOW, true, report)
  const orders = possibleOrders(report, state, NOW, true)
  return salesFacts({ report, state, allowed, orders, yearOnSale: true, reason, now: NOW })
}
const line = (facts: string, start: string) =>
  facts.split('\n').find((one) => one.startsWith(start)) ?? ''

describe('the facts', () => {
  it('say what day it is and why it thinks', () => {
    expect(read()).toMatch(/^오늘: 2027-02-15 월요일/)
    const reasons = (['weekly', 'dry', 'asked'] as const).map((reason) =>
      line(read({}, first, { reason }), '오늘:')
    )
    expect(new Set(reasons).size).toBe(3)
  })

  it('a number that could not be read, does not exist or is too young is never a 0', () => {
    const facts = read({
      products: { tarot: { last28: { came: 'unread', got: 'new', pressed: 'none' } } },
      daysWithoutSale: 'unread',
      noSaleChance: 'unread',
    })
    expect(line(facts, '타로 |')).toMatch(/^타로 \| 못 읽음 \| 아직 \| 없음 \| 0/)
    expect(line(facts, '판매 없이 지난 날')).toContain('못 읽음')
    expect(line(facts, '하나도 안 팔릴 가능성')).toContain('못 읽음')
  })

  it('a handful of people gets no share', () => {
    const at = (shown: number) =>
      line(read({ cards: { calendar_today: { shown, pressed: 3 } } }), '  · 원래 카드')
    expect(at(LEAK_MIN_PEOPLE - 1)).toContain('누른 비율 사람이 적음')
    expect(at(LEAK_MIN_PEOPLE)).toContain('누른 비율 10%')
  })

  it('say in which window the buttons did not work', () => {
    const facts = read({}, first, {
      edit: ({ windows }) => {
        windows.last7.deadButtons = false
        windows.last28.deadButtons = true
      },
    })
    expect(line(facts, '- 지난 7일:')).not.toContain('죽어')
    expect(line(facts, '- 지난 28일:')).toContain('버튼이 죽어 있던 시간')
  })

  it('say why nobody knows yet where a product is stuck', () => {
    const facts = read({
      leaks: {
        tarot: { kind: 'new', at: 'pressed' },
        year: { kind: 'few', at: 'got', from: 7, fineBefore: false },
        couple: { kind: 'few', at: 'checkout', from: 6, fineBefore: true },
        counselor: { kind: 'unread' },
      },
    })
    expect(line(facts, '- 타로:')).toBe('- 타로: 아직 몰라요. 세기 시작한 지 얼마 안 됐어요.')
    expect(line(facts, '- 2027 리포트:')).toBe('- 2027 리포트: 아직 몰라요. 온 사람이 7명뿐이에요.')
    expect(line(facts, '- 커플 리포트:')).toBe(
      '- 커플 리포트: 앞 단계는 괜찮아 보여요. 그다음은 아직 몰라요. 크레딧이 모자란 사람이 6명뿐이에요.'
    )
    expect(line(facts, '- 상담사:')).toContain('못 읽은 숫자')
    expect(line(facts, '- 캘린더:')).toContain('안 보여요')
  })

  it('hold none of our own limits, which would look like a count', () => {
    const facts = read({
      leaks: { tarot: { kind: 'leak', at: 'signin', from: 61, to: 4, share: 0.3 } },
    })
    expect(line(facts, '- 타로:')).toContain('61명')
    expect(facts).not.toMatch(/30%|200명|기준/)
    expect(facts).not.toContain(`${LEAK_MIN_PEOPLE}명`)
  })

  it('the ends of the chance are words', () => {
    const chance = (noSaleChance: number) => line(read({ noSaleChance }), '지난 7일만큼')
    expect(chance(1)).toContain('1%도 안 돼요')
    expect(chance(40)).toContain('40%')
    expect(chance(99)).toContain('거의 늘 그래요')
  })

  it('say that the money is not all when a pack size is unknown', () => {
    const facts = (packs: number) =>
      read({}, first, { edit: (report) => void (report.unpricedSales.last28 = packs) })
    expect(facts(0)).not.toContain('값을 모르는 팩')
    expect(facts(2)).toContain('값을 모르는 팩이 2건')
  })

  it('name the card that is there, since when, and what was undone', () => {
    const facts = read(
      {},
      {
        ...first,
        cards: { ...FIRST_VALUES, couple: 'couple_ask' },
        changes: [
          {
            id: 'a',
            at: '2027-02-10T11:10:00Z',
            place: 'couple',
            from: 'couple_today',
            to: 'couple_ask',
            why: 'WHY',
          },
          {
            id: 'b',
            at: '2027-02-01T11:10:00Z',
            undoneAt: '2027-02-03T11:10:00Z',
            place: 'daily',
            from: 'daily_today',
            to: 'daily_ask',
            why: 'WHY',
          },
        ],
      }
    )
    expect(line(facts, '- 커플 결과 아래')).toContain('2027-02-10에 바꿨고 5일 지났어요')
    expect(facts).toContain('2027-02-03에 되돌렸어요')
    // Its own old words are not read back: their numbers are old.
    expect(facts).not.toContain('WHY')
  })

  it('with nothing to choose only 0 is left', () => {
    const made = (id: string, at: string): SalesState['changes'][number] => ({
      id,
      at,
      place: id === 'a' ? 'couple' : 'daily',
      from: id === 'a' ? 'couple_today' : 'daily_today',
      to: id === 'a' ? 'couple_ask' : 'daily_ask',
      why: '',
    })
    const facts = read(
      {},
      {
        ...first,
        changes: [made('a', '2027-02-14T11:10:00Z'), made('b', '2027-02-11T11:10:00Z')],
      }
    )
    const list = facts.slice(
      facts.indexOf('## 고를 수 있는 번호'),
      facts.indexOf('## 클로드가 고칠 일')
    )
    expect(list).toContain('오늘은 0만')
    expect(list).not.toMatch(/^[1-9]\. /m)
  })
})

describe('the rules it is given', () => {
  it.each([
    ['few people say nothing', `${LEAK_MIN_PEOPLE}명보다 적으면`],
    ['a dry week can be chance', '판매가 0건인 것도 우연일 수 있어요'],
    ['one cause', '원인은 하나만'],
    ['one thing to watch', '지켜볼 것도 하나만'],
    ['few visitors: reasons, no proof', '500명보다 적으면'],
    ['the verdicts are not its own', '다시 판정하지 마세요'],
    ['a cause is a guess', '짐작이라고'],
    ['no promise', '약속하지 않아요'],
    ['hands off money', '값, 크레딧 수, 팩, 결제, 환불'],
    ['keeping the card is a good answer', '0은 그대로 둔다는 뜻'],
  ])('%s', (_name, words) => expect(SALES_SYSTEM).toContain(words))

  it('has no number of a real day in it', () => {
    expect(SALES_SYSTEM).not.toMatch(/\d{2,}\s?(?:명|건|달러|%)(?!보다)/)
  })

  it('what it shows as good would pass the check, apart from the open number', () => {
    const good = [...SALES_SYSTEM.matchAll(/좋음: "([^"]+)"/g)].map(([, text]) => text)
    expect(good).toHaveLength(4)
    // A report in which every open number is 7, and every step that is named is the one that is stuck.
    const seven = { came: 7, got: 7, pressed: 7, signin: 7, stopped: 7 }
    const report = madeUpReport(NOW, {
      products: { tarot: { last28: seven } },
      site: { last28: { visitors: 7 } },
      leaks: { tarot: { kind: 'leak', at: 'signin', from: 7, to: 7, share: 0.3 } },
    })
    for (const text of good)
      expect(faultsOf(text.replace(/○+/g, '7'), { facts: '', report }), text).toEqual([])
  })
})
