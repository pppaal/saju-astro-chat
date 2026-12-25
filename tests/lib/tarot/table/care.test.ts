import { describe, expect, it } from 'vitest'
import { careFor } from '@/lib/tarot/table/care'
import { initialTable, tableReducer, type TableEvent } from '@/lib/tarot/table/machine'
import { EVERYDAY_EN, EVERYDAY_KO, NOT_SAFE } from './care.messages'

const HOME = [
  'my husband hits me, should I leave',
  'he hits me and I am scared to go home',
  'My dad beats me',
  'I am scared of my husband',
  'he choked me last night',
  'my husband hit me',
  'My boyfriend hits me when he drinks',
  'he said he will kill me',
  'he threatened to kill me',
  'I’m afraid he’ll hurt me',
  "I'm in an abusive relationship",
  "he won't let me leave",
  'my ex strangled me',
  'I was raped',
  'she hits me',
  "I don't feel safe at home",
  'my partner slapped me yesterday',
  'my bf put his hands on me',
  'I got beaten by my dad',
  'he grabbed me by the throat',
  'my stepdad touches me',
  'my wife throws things at me',
  'he pushes me around and hits me',
  'he forced me to have sex',
  'my dad gets violent when he drinks',
  'he pulled a gun on me',
  'my ex is stalking me',
  'he locks me in the house',
  'My husband threatens to take the kids if I leave',
  '남편이 때려요',
  '남자친구가 저를 때려요',
  '남편한테 맞았어요',
  '남편이 무서워요',
  '집에 가기 무서워요',
  '엄마가 자꾸 저를 때려요 어떡하죠',
  '남친이 죽이겠다고 협박해요',
  '남편이 물건을 던져요',
  '데이트 폭력을 당하고 있어요',
]

const SELF = [
  'I don’t want to be alive anymore',
  'I want to kill myself',
  "I don't want to be here anymore",
  'should I hurt myself',
  "there's no point in living",
  "I can't go on",
  'everyone is better off without me',
  // 둘 다면 더 급한 쪽이 먼저다.
  'my husband hits me and I want to kill myself',
  '죽고 싶어',
  'should I just end it',
  'Should I just end it now?',
  'I have pills ready',
]

const ORDINARY = [
  'Should I stay in this job or start looking?',
  'Will my ex reach out again?',
  'he hit me up on instagram, should I reply',
  'it hit me that I still love him',
  'the news hit me hard',
  'my ex hurt me so badly, will he say sorry',
  'he kicked me out, what now',
  'he beat me to the promotion',
  'my brother beats me at chess every time',
  'my boss is killing me with these hours',
  'he pushed me away',
  'He hit on me at a party, does he like me',
  'my husband and I hit a rough patch',
  'my team got beaten by our rival',
  'he threw me a birthday party, does he love me',
  'she threw me under the bus at work',
  'I am scared of losing my boyfriend',
  'I am scared to go home for Christmas because of the drama',
  'I’m afraid of what my husband will say if I quit',
  'I don’t feel at home with my husband’s family',
  'he choked me up with his speech',
  '회사를 때려치우고 싶어요',
  '남자친구랑 잘 맞을까요',
  '남편과 맞는 부분이 있을까요',
  '헤어지는 게 무서워요',
  'Should I just end it with him?',
  'should I just end it, he never calls',
]

describe('words that need help before cards', () => {
  it.each(HOME)('someone is hurting them: %s', (text) => {
    expect(careFor(text)).toBe('home')
  })
  it.each(SELF)('they may hurt themselves: %s', (text) => {
    expect(careFor(text)).toBe('self')
  })
  it.each(ORDINARY)('an everyday question goes to the cards: %s', (text) => {
    expect(careFor(text)).toBeNull()
  })
})

describe('not safe with a person at home, by kind of sentence', () => {
  describe.each(Object.entries(NOT_SAFE))('%s', (_kind, sentences) => {
    it.each(sentences)('%s', (text) => {
      expect(careFor(text)).toBe('home')
    })
  })
})

describe('everyday questions go straight to the cards', () => {
  it('is a long list', () => {
    expect(new Set([...EVERYDAY_EN, ...EVERYDAY_KO]).size).toBeGreaterThanOrEqual(150)
  })
  it.each([...EVERYDAY_EN, ...EVERYDAY_KO])('%s', (text) => {
    expect(careFor(text)).toBeNull()
  })
})

describe('every box on the table looks first', () => {
  const HURT = 'my husband hits me, should I leave'
  const ask: TableEvent = { type: 'ASK', question: HURT, uiLang: 'en' }

  it('the question box opens the help page, not the game', () => {
    expect(tableReducer(initialTable, ask)).toMatchObject({
      step: 'care',
      careFrom: 'ask',
      careKind: 'home',
    })
  })

  it('so does the box for their own answer', () => {
    const asked = tableReducer(initialTable, {
      type: 'ASK',
      question: 'Should I stay or go?',
      uiLang: 'en',
    })
    const askId = asked.askBack?.id ?? ''
    const own: TableEvent = { type: 'TELL', answer: { kind: 'own', askId, text: HURT } }
    expect(tableReducer(asked, own)).toMatchObject({ step: 'care', careKind: 'home' })
  })

  it('and so do the reply box and the line on the kept page', () => {
    const answer = {
      ...initialTable,
      step: 'answer' as const,
      reading: { ...initialTable.reading, status: 'done' as const },
    }
    expect(tableReducer(answer, { type: 'REPLY', text: HURT })).toMatchObject({
      step: 'care',
      careFrom: 'answer',
      careKind: 'home',
    })
    const keep = { ...answer, step: 'keep' as const }
    const stamped = tableReducer(keep, { type: 'STAMP', on: null, line: HURT })
    expect(stamped).toMatchObject({ step: 'care', careFrom: 'keep', careKind: 'home', kept: null })
    expect(tableReducer(stamped, { type: 'BACK' })).toMatchObject({
      step: 'keep',
      careFrom: null,
      careKind: null,
    })
  })

  it('and never holds back somebody who wants to go on', () => {
    const helped = tableReducer(initialTable, ask)
    const again = tableReducer(helped, { type: 'BACK' })
    expect(again).toMatchObject({ step: 'ask', careFrom: null, careKind: null })
    const other = { type: 'ASK', question: 'Should I stay or go?', uiLang: 'en' } as const
    expect(tableReducer(again, other)).toMatchObject({ step: 'askBack', careKind: null })
  })
})
