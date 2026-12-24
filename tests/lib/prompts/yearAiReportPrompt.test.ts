/** The instruction of the yearly report written by an AI: short, in two languages, and nothing about a person. */
import { describe, expect, it } from 'vitest'
import type { FactSheet, Fault } from '@/lib/destiny/twoReports/ai/types'
import {
  YEAR_AI_INSTRUCTION,
  YEAR_AI_INSTRUCTIONS,
  yearAiReportPrompt as prompt,
} from '@/lib/prompts/yearAiReportPrompt'

const sheet = { text: '2027 facts\n\nTHE READER\nwoman, 38' } as FactSheet

describe('the instruction', () => {
  it('sends the final text unless the constant says otherwise', () => {
    expect(YEAR_AI_INSTRUCTION).toBe('final')
    expect(prompt.system('en')).toBe(YEAR_AI_INSTRUCTIONS.final.en)
    expect(prompt.system('ko')).toBe(YEAR_AI_INSTRUCTIONS.final.ko)
  })

  it.each(Object.entries(YEAR_AI_INSTRUCTIONS))('%s stays short and has both languages', (_, t) => {
    // Every added rule made the texts worse. A longer text needs a blind reading, not a new limit.
    expect(t.en.length).toBeLessThanOrEqual(1500)
    expect(t.ko.length).toBeLessThanOrEqual(900)
    expect(t.en).not.toMatch(/[가-힣]/)
    expect(t.ko).toMatch(/해요체/)
    // The form the reader of the answer relies on.
    for (const part of ['# <', '## <', '**January**', '**December**']) expect(t.en).toContain(part)
    for (const part of ['# <', '## <', '**1월**', '**12월**']) expect(t.ko).toContain(part)
  })

  it('hands over the sheet and nothing else', () => {
    expect(prompt.user(sheet)).toBe(sheet.text)
  })
})

describe('the second try', () => {
  const faults: Fault[] = [
    { code: 'weekday', month: 7, detail: '"Monday, July 13" is a Tuesday' },
    { code: 'word', month: null, detail: 'in the opening: "energy"' },
    { code: 'word', month: null, detail: 'in the opening: "energy"' },
  ]

  it('names each place once and asks for the whole text again', () => {
    const text = prompt.again(faults, 'en')
    expect(text).toContain('- July: "Monday, July 13" is a Tuesday\n- in the opening: "energy"\n\n')
    expect(text.split('in the opening')).toHaveLength(2)
    expect(text).toContain('Change only these places')
    expect(text).toContain('the whole text again')
  })

  it('speaks Korean for a Korean text', () => {
    const text = prompt.again(
      [{ code: 'date', month: 3, detail: '3월 31일은 사실에 없어요' }],
      'ko'
    )
    expect(text).toContain('- 3월: 3월 31일은 사실에 없어요')
    expect(text).toContain('이 부분만 고치고')
    expect(text).not.toMatch(/[A-Za-z]/)
  })
})
