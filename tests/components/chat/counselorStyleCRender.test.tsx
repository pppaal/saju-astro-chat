/**
 * 풍부한 풀이판 답이 채팅 화면에서 그대로 보이는지 — 그 모양의 고정 표본(굵은 한 줄로 열고 굵은 짧은 제목
 * 줄 아래 짧은 문단, ko/en)을 실제 말풍선 경로(stripReportMarkdown → naturalizeAstroSymbols →
 * normalizeChatMarkdown → react-markdown)로 그려 본다. 굵은 제목은 제 줄에 남고, ** 는 남지 않는다.
 * 폰 화면에서 본 두 렌더 문제(제목이 다음 줄 본문에 붙음, 따옴표 뒤 ** 가 조사 앞에서 안 닫힘)도 잠근다.
 * (프롬프트에서 예시 답을 뺀 뒤로 표본은 tests/fixtures/counselor/richAnswers.ts 에 있다.)
 */
import React from 'react'
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import ChatBubbleContent from '@/components/chat/ChatBubbleContent'
import MarkdownMessage from '@/components/ui/MarkdownMessage'
import { stripReportMarkdown } from '@/lib/text/stripReportMarkdown'
import type { PromptLang } from '@/lib/prompts/destinyCounselorPrompt'
import { RICH_ANSWERS } from '../../fixtures/counselor/richAnswers'

const LANGS: PromptLang[] = ['en', 'ko']

const BOLD_ONLY_LINE = /^\*\*[^*\n]+\*\*$/
const headersOf = (answer: string): string[] =>
  answer
    .split('\n')
    .filter((l) => BOLD_ONLY_LINE.test(l))
    .slice(1) // 첫 줄의 굵은 한 줄 답은 제목이 아니다.

describe('rich answers survive stripReportMarkdown', () => {
  it.each(LANGS)('%s: every line and heading is kept', (lang) => {
    const answers = RICH_ANSWERS[lang]
    expect(answers).toHaveLength(3)
    for (const a of answers) {
      const out = stripReportMarkdown(a)
      const outLines = out.split('\n')
      for (const line of a.split('\n').filter((l) => l.trim())) expect(outLines).toContain(line)
      for (const h of headersOf(a)) expect(out).toContain(`\n\n${h}\n\n`)
    }
    // 전체 풀이 토막엔 굵은 제목 둘 — 이 경로를 실제로 시험한다.
    expect(headersOf(answers[0])).toHaveLength(2)
  })
})

describe('rich answers render on the chat screen', () => {
  it.each(LANGS)('%s: bold closes, headings stand alone', (lang) => {
    for (const a of RICH_ANSWERS[lang]) {
      const { container, unmount } = render(<ChatBubbleContent role="assistant" content={a} />)
      const text = container.textContent ?? ''
      expect(text).not.toContain('**')
      const strongs = [...container.querySelectorAll('strong')].map((s) => s.textContent)
      // 굵은 한 줄 답이 첫 굵은 글씨.
      const answerLine = a.split('\n').find((l) => BOLD_ONLY_LINE.test(l)) ?? ''
      expect(strongs[0]).toBe(answerLine.replace(/^\*\*|\*\*$/g, ''))
      // 굵은 제목은 제 문단 하나를 통째로 차지한다.
      for (const h of headersOf(a)) {
        const inner = h.replace(/^\*\*|\*\*$/g, '')
        const p = [...container.querySelectorAll('p')].find((el) => el.textContent === inner)
        expect(p, `heading "${inner}" in its own paragraph`).toBeDefined()
        expect(p?.querySelector('strong')?.textContent).toBe(inner)
      }
      unmount()
    }
  })
})

describe('the two phone render problems', () => {
  it('a bold heading followed by its body on the next line gets its own paragraph', () => {
    const md = '**언제가 좋을까**\n3월은 돈과 인정이 함께 와요(3월 6일부터의 달, 정재·정관).'
    // CommonMark 만으로는 한 줄 바꿈이 공백이라 제목과 본문이 한 문단이 된다.
    const raw = render(<ReactMarkdown>{md}</ReactMarkdown>)
    expect(raw.container.querySelectorAll('p')).toHaveLength(1)
    raw.unmount()
    const { container } = render(<MarkdownMessage content={md} />)
    const ps = [...container.querySelectorAll('p')].map((p) => p.textContent)
    expect(ps).toEqual([
      '언제가 좋을까',
      '3월은 돈과 인정이 함께 와요(3월 6일부터의 달, 정재·정관).',
    ])
  })

  it('bold wrapped in quotes before a Korean particle closes', () => {
    const md = "사주도 별도 모두 **'지금은 닫아 둘 때'**를 가리켜요."
    // CommonMark 만으로는 닫는 ** 가 따옴표 뒤·조사 앞이라 닫히지 않는다.
    const raw = render(<ReactMarkdown>{md}</ReactMarkdown>)
    expect(raw.container.textContent).toContain('**')
    raw.unmount()
    const { container } = render(<MarkdownMessage content={md} />)
    expect(container.textContent).toBe("사주도 별도 모두 '지금은 닫아 둘 때'를 가리켜요.")
    expect(container.querySelector('strong')?.textContent).toBe('지금은 닫아 둘 때')
  })
})
