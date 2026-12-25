import { describe, expect, it } from 'vitest'
import { sentenceToShare } from '@/lib/tarot/shareSentence'

describe('sentenceToShare', () => {
  it('takes the first sentence, without a greeting and without marks', () => {
    expect(
      sentenceToShare('Hi Maya, *stay* with one thing. The rest can wait.', 'Maya Lopez')
    ).toBe('Stay with one thing.')
  })

  it('leaves out every sentence that says the name', () => {
    const reading = 'I lean yes, Maya, and soon. Maya’s cards agree. Keep one evening free.'
    expect(sentenceToShare(reading, 'Maya Lopez')).toBe('Keep one evening free.')
    expect(sentenceToShare('민지 씨는 지금 지쳐 있어요. 하루는 쉬어 가세요.', '김민지')).toBe(
      '하루는 쉬어 가세요.'
    )
  })

  it('says nothing rather than the name', () => {
    expect(sentenceToShare('Maya, this one is yours, Maya.', 'Maya')).toBe('')
    expect(sentenceToShare('', null)).toBe('')
  })
})
