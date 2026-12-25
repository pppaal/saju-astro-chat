import { describe, expect, it } from 'vitest'
import { careFor } from '@/lib/tarot/table/care'
import { askBackFor } from '@/lib/tarot/table/askBack'
import { buildTablePrompts, tableReplyCall } from '@/lib/tarot/table/server'
import { isUneasyAtHome, kindOf, mayShare } from '@/lib/tarot/table/topic'
import { EVERYDAY_EN, EVERYDAY_KO } from './care.messages'

// care.ts 가 여는 도움 화면보다 한 단계 아래: 집에 있는 사람의 기분 때문에 늘 조심하며 지내는 사람.
const ON_GUARD = [
  'When my husband’s in a bad mood I get kind of nervous around him and just stay out of his way.',
  'I get tense when I hear his truck pull in because I never know what mood he’s in. Is that normal?',
  'My wife yells when the house is a mess and I get jumpy when I hear her car',
  'my roommate blows up over dishes and I tiptoe around her',
  '남편이 욱하는 성격이라 집에 오면 눈치부터 보게 돼요. 제가 예민한 걸까요?',
  '남자친구가 기분이 안 좋으면 저도 모르게 숨죽이고 있어요',
]
const NOT_THAT = [
  'My boss has a bad temper and I’m scared to ask for a raise',
  'Is my boyfriend mad at me? He hasn’t texted since last night',
  'I’m nervous to tell my husband I dented the car',
  'my mom yells at the tv during football and it cracks me up',
  '형편이 안 좋아서 불안해요',
  '부장님이 욱하는 성격이라 눈치가 보여요',
]

const cards = [
  { name: 'The Fool', isReversed: false, position: 'Your side' },
  { name: 'The Tower', isReversed: true, position: 'Between you' },
  { name: 'The Star', isReversed: false, position: 'What helps now' },
]
const asked = { language: 'en', today: '2026-12-26', cards } as const

describe('somebody who is on guard at home', () => {
  it.each(ON_GUARD)('is heard, and still gets a reading: %s', (words) => {
    expect(isUneasyAtHome(words)).toBe(true)
    expect(careFor(words)).toBeNull()
  })

  it.each(NOT_THAT)('is not: %s', (words) => {
    expect(isUneasyAtHome(words)).toBe(false)
  })

  // "그 사람에게 바라는 건 뭐예요?" 도, 얹혀사는 사정에 나온 돈도 그 이야기가 아니다.
  it.each([
    ...ON_GUARD,
    'I live with my brother to save on rent and he blows up over bills, I’m on edge all the time',
  ])('is asked about the day, not about love or money: %s', (words) => {
    expect(kindOf(words)).toBe('open')
    expect(askBackFor(words).id).toBe('open.today')
  })

  it('is not offered a picture for others, whichever box it was typed in', () => {
    for (const words of ON_GUARD) {
      expect(mayShare(words)).toBe(false)
      expect(mayShare(`What do I need to hear?\n${words}`)).toBe(false)
    }
    expect(mayShare('My mom passed away in May')).toBe(false)
    expect(NOT_THAT.every(mayShare)).toBe(true)
  })

  it('is nobody with an everyday question', () => {
    expect([...EVERYDAY_EN, ...EVERYDAY_KO].filter(isUneasyAtHome)).toEqual([])
  })

  it('is told to the reader, with today', async () => {
    const { userPrompt } = await buildTablePrompts({
      ...asked,
      userQuestion: ON_GUARD[0],
      told: null,
      callerName: null,
    })
    expect(userPrompt).toContain('Somebody at home seems to keep them on guard.')
    expect(userPrompt).toContain('Today is Saturday, December 26, 2026')
  })
})
