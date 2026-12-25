/** 도움 전화 번호는 한 곳에서 — 위기 안내, 채팅 창, 두 상담사의 규칙 글이 같은 번호를 부른다. */
import { describe, expect, it } from 'vitest'
import { CHAT_I18N } from '@/components/destiny-map/chat-i18n'
import { crisisMessage } from '@/lib/safety/crisis'
import { CRISIS_LINE } from '@/lib/safety/crisisLines'

describe('the free lines for people in distress', () => {
  it('are the ones the help answer names, in both languages', () => {
    for (const locale of ['en', 'ko'])
      for (const line of Object.values(CRISIS_LINE)) expect(crisisMessage(locale)).toContain(line)
  })
  it('are the ones the chat window names', () => {
    for (const lang of ['en', 'ko'] as const)
      expect(JSON.stringify(CHAT_I18N[lang])).toContain(
        lang === 'en' ? CRISIS_LINE.us : CRISIS_LINE.kr
      )
  })
})
