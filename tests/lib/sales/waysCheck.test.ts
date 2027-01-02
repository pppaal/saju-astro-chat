// Ways in, paying and answers in the text of the AI: a number may only mean what it means in the report. All numbers
// are made up.
import { describe, expect, it } from 'vitest'
import { faultsOf } from '@/lib/sales/answer'
import type { PayReport } from '@/lib/sales/types'
import { madeUpReport } from './madeUpReport'

const NOW = new Date('2027-02-15T12:00:00Z')
const report = madeUpReport(NOW, {
  site: { last7: { visitors: 143 }, last28: { visitors: 562 } },
  products: { tarot: { last28: { came: 214, got: 96, pressed: 61, signin: 47, stopped: 39 } } },
  labels: {
    toon_tarot: { came: 131, got: 52, pressed: 17, signin: 12, checkout: 2, sold: 1 },
    toon_sky: { came: 28, got: 8 },
    product_year: { came: 36, got: 29, pressed: 3 },
    product_calendar: { came: 19 },
    bio: { came: 44, got: 21 },
    search: { came: 73, got: 33 },
    other: { came: 24 },
    none: { came: 201 },
  },
  pay: {
    pressed: 34,
    windows: { opened: 9, paid: 1, expired: 6, refused: 2 },
    paidWithoutCredits: 0,
  },
  daysWithoutSale: 9,
})
report.openedOutside = 15
report.answers = { failed: 5, missing: 'unread' }
report.inApp.app = { came: 88, got: 31, pressed: 7, signin: 14, checkout: 1, sold: 0 }
report.inApp.browser = { came: 474, got: 120, pressed: 27, signin: 40, checkout: 5, sold: 1 }
const faults = (text: string, made = report) => faultsOf(text, { facts: '', report: made })

describe('may be said', () => {
  it.each([
    '타로 만화로 온 사람은 131명이에요.',
    '타로 만화로 온 사람은 131명이고, 무료 결과를 본 사람은 52명이에요.',
    '지난 28일에 타로 만화에서 131명이 왔어요.',
    '2027 예시 그림으로 온 사람은 36명이에요.',
    '캘린더 예시 그림으로 온 사람은 19명이에요.',
    '프로필 링크로 온 사람은 44명이고, 그중 무료 결과를 본 사람은 21명이에요.',
    '검색으로 온 사람은 73명이에요.',
    '검색해서 온 사람 가운데 무료 결과를 본 사람은 33명이에요.',
    '다른 곳에서 온 사람은 24명이에요.',
    '어디서 왔는지 모르는 사람은 201명이에요.',
    '타로 만화에서 유료 버튼을 누른 사람은 17명이에요.',
    '앱 안에서 온 사람은 88명이에요.',
    '앱 안에서 로그인 창을 본 사람은 14명이에요.',
    '보통 브라우저로 온 사람은 474명이에요.',
    '유료 버튼을 누른 사람은 34명이에요.',
    '앱 밖에서 열기를 누른 사람은 15명이에요.',
    '열린 결제 창은 9건인데, 결제까지 끝난 창은 1건이에요.',
    '시간이 지나 닫힌 창은 6건이에요.',
    '카드가 거절된 창은 2건이에요.',
    '답을 못 줘서 크레딧을 돌려준 일은 5건이에요.',
    '돈을 냈는데 크레딧을 못 받은 결제는 0건이에요.',
    '결제 설정은 맞아요.',
    '타로에 온 사람은 214명이고, 타로 만화로 온 사람은 131명이에요.',
  ])('%s', (text) => expect(faults(text)).toEqual([]))
})

describe('may not be said', () => {
  it.each([
    // Another way, product or step.
    '별자리 만화로 온 사람은 131명이에요.',
    '행성 만화로 온 사람은 131명이에요.',
    '타로 만화로 온 사람은 214명이에요.',
    '타로에 온 사람은 131명이에요.',
    '타로 만화에서 무료 결과를 본 사람은 96명이에요.',
    '2027 예시 그림으로 온 사람은 44명이에요.',
    '프로필 링크로 온 사람은 73명이에요.',
    '앱 안에서 온 사람은 474명이에요.',
    '온 사람은 131명이에요.',
    // Counted over the last 28 days only.
    '지난 7일에 타로 만화로 온 사람은 131명이에요.',
    '지난 7일에 열린 결제 창은 9건이에요.',
    '어제 유료 버튼을 누른 사람은 34명이에요.',
    // Another meaning or another unit.
    '열린 결제 창은 9명이에요.',
    '결제까지 끝난 창은 9건이에요.',
    '카드가 거절된 창은 6건이에요.',
    '유료 버튼을 누른 사람은 61명이에요.',
    '결제 창으로 간 사람은 9명이에요.',
    '답을 못 줘서 크레딧을 돌려준 일은 2건이에요.',
    // Could not be read.
    '크레딧만 줄고 답이 안 남은 일은 0건이에요.',
    // No table has it.
    '타로 만화로 온 사람의 40%가 무료 결과를 봤어요.',
    '타로 만화에서 131명이 샀어요.',
  ])('%s', (text) => expect(faults(text)).not.toEqual([]))

  it('a way in is never called stuck', () => {
    expect(faults('타로 만화에서 막혔어요.')).toContain('leak')
    expect(faults('프로필 링크로 온 사람이 멈춰요.')).toContain('leak')
  })

  it('whether paying is set up right is what the code found', () => {
    const made = (setup: PayReport['setup']) => madeUpReport(NOW, { pay: { setup } })
    const fault = made({ state: 'fault', faults: ['amount'] })
    const unread = made({ state: 'unread' })
    expect(faults('결제 설정에 문제가 있어요.')).toContain('setup')
    expect(faults('결제 설정이 달라요.', fault)).toEqual([])
    expect(faults('결제 설정은 맞아요.', fault)).toContain('setup')
    expect(faults('결제 설정은 맞아요.', unread)).toContain('setup')
    expect(faults('결제 설정이 달라요.', unread)).toContain('setup')
    expect(faults('결제 설정이 맞는지 아직 몰라요.', unread)).toEqual([])
  })

  it.each([
    '커플 카드가 도움이 됐어요.',
    '새 카드로 나아졌어요.',
    '숫자로 증명됐어요.',
    '예시 그림을 타로로 바꿨어요.',
    '글이 데려가는 곳이 바뀌었어요.',
  ])('whether a change helped, and that there is one: %s', (text) =>
    expect(faults(text)).not.toEqual([])
  )
  it('that nobody knows it is fine', () =>
    expect(faults('새 카드가 도움이 됐는지는 아직 몰라요.')).toEqual([]))
})
