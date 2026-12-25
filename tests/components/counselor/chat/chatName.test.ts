/**
 * What a chat is called: in the bar at the top, in the list and in the window that renames it.
 */
import { describe, expect, it } from 'vitest'
import { chatName, nameFrom } from '@/components/counselor/chat/chatName'

const CARDS =
  '🃏 **Tarot Reading — Mia & Noah** (Two Cards)\n\n**Question:** Will we move?\n\n**Cards:**\n• Now: The Star'

describe('chatName', () => {
  it('leaves a name as somebody wrote it', () => {
    expect(chatName(' 2 * 3 * 4 and my_file ')).toBe('2 * 3 * 4 and my_file')
    expect(chatName('💔 Why did he leave?')).toBe('💔 Why did he leave?')
  })

  it('takes the marks off a chat that began with cards', () => {
    expect(chatName(CARDS)).toBe('Tarot Reading — Mia & Noah (Two Cards)')
    // The server keeps the first 30 letters of the first question.
    expect(chatName('🃏 One more clarifier card dr…')).toBe('One more clarifier card dr…')
  })
})

describe('nameFrom', () => {
  it('is the whole question when it is short', () => {
    expect(nameFrom('Will I\nmove this year?')).toBe('Will I move this year?')
  })

  it('is the question in front when more was written', () => {
    expect(
      nameFrom(
        'Should I change jobs this year? I like my team, but I have done the same for years.'
      )
    ).toBe('Should I change jobs this year?')
    expect(
      nameFrom(
        '올해 직장을 옮겨도 될까요? 팀은 좋은데 4년째 같은 일만 하고 있고 아무도 알아주지 않아요. 월급도 그대로예요.'
      )
    ).toBe('올해 직장을 옮겨도 될까요?')
  })

  it('never ends in the middle of a word', () => {
    const name = nameFrom(
      'My boyfriend and I have been together for four years and he never wants to talk about it.'
    )
    expect(name).toBe('My boyfriend and I have been together for four years and…')
  })

  it('cuts letters that have no space between them', () => {
    expect(nameFrom('q'.repeat(100))).toBe(`${'q'.repeat(59)}…`)
  })
})
