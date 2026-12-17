/**
 * 스타일 C('대화형+근거') 답이 채팅 화면에서 그대로 보이는지 — 프롬프트의 예시 답(모드 셋 × ko/en)을
 * 실제 말풍선 경로(stripReportMarkdown → naturalizeAstroSymbols → normalizeChatMarkdown → react-markdown)로
 * 그려 본다. 작은 굵은 제목은 제 줄에 남고, 괄호 근거 꼬리표는 하나도 지워지지 않고, ** 는 남지 않는다.
 * 폰 화면에서 본 두 렌더 문제(제목이 다음 줄 본문에 붙음, 따옴표 뒤 ** 가 조사 앞에서 안 닫힘)도 잠근다.
 */
import React from 'react'
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import ReactMarkdown from 'react-markdown'
import ChatBubbleContent from '@/components/chat/ChatBubbleContent'
import MarkdownMessage from '@/components/ui/MarkdownMessage'
import { stripReportMarkdown } from '@/lib/text/stripReportMarkdown'
import {
  buildDestinyCounselorPrompt,
  type DestinySources,
  type PromptLang,
} from '@/lib/prompts/destinyCounselorPrompt'

const MODES: Array<[string, DestinySources]> = [
  ['both', { saju: true, astro: true }],
  ['saju-only', { saju: true, astro: false }],
  ['astro-only', { saju: false, astro: true }],
]
const LANGS: PromptLang[] = ['en', 'ko']

function exampleAnswers(lang: PromptLang, sources: DestinySources): string[] {
  const prompt = buildDestinyCounselorPrompt(lang, sources)
  return [...prompt.matchAll(/<example>\n[\s\S]*?\n(?:답|Answer):\n([\s\S]*?)\n<\/example>/g)].map(
    (m) => m[1]
  )
}

const BOLD_ONLY_LINE = /^\*\*[^*\n]+\*\*$/
const tagsOf = (answer: string): string[] => answer.match(/\([^()\n]+\)/g) ?? []
const headersOf = (answer: string): string[] =>
  answer
    .split('\n')
    .filter((l) => BOLD_ONLY_LINE.test(l))
    .slice(1) // 첫 줄의 굵은 한 줄 답은 제목이 아니다.

describe('style C example answers survive stripReportMarkdown', () => {
  for (const [name, sources] of MODES) {
    it.each(LANGS)(`${name} %s: every line, heading and source tag is kept`, (lang) => {
      const answers = exampleAnswers(lang, sources)
      expect(answers).toHaveLength(3)
      for (const a of answers) {
        const out = stripReportMarkdown(a)
        const outLines = out.split('\n')
        for (const line of a.split('\n').filter((l) => l.trim())) expect(outLines).toContain(line)
        for (const h of headersOf(a)) expect(out).toContain(`\n\n${h}\n\n`)
        for (const t of tagsOf(a)) expect(out).toContain(t)
        expect(tagsOf(a).length).toBeGreaterThanOrEqual(2)
      }
      // 첫 예시엔 작은 제목 하나 — 이 경로를 실제로 시험한다.
      expect(headersOf(answers[0])).toHaveLength(1)
    })
  }
})

describe('style C example answers render on the chat screen', () => {
  for (const [name, sources] of MODES) {
    it.each(LANGS)(`${name} %s: bold closes, headings stand alone, tags show`, (lang) => {
      for (const a of exampleAnswers(lang, sources)) {
        const { container, unmount } = render(<ChatBubbleContent role="assistant" content={a} />)
        const text = container.textContent ?? ''
        expect(text).not.toContain('**')
        for (const t of tagsOf(a)) expect(text).toContain(t)
        const strongs = [...container.querySelectorAll('strong')].map((s) => s.textContent)
        // 굵은 한 줄 답(감정을 받는 문장이 있으면 그 뒤)이 첫 굵은 글씨.
        const answerLine = a.split('\n').find((l) => BOLD_ONLY_LINE.test(l)) ?? ''
        expect(strongs[0]).toBe(answerLine.replace(/^\*\*|\*\*$/g, ''))
        // 작은 제목은 제 문단 하나를 통째로 차지한다.
        for (const h of headersOf(a)) {
          const inner = h.replace(/^\*\*|\*\*$/g, '')
          const p = [...container.querySelectorAll('p')].find((el) => el.textContent === inner)
          expect(p, `heading "${inner}" in its own paragraph`).toBeDefined()
          expect(p?.querySelector('strong')?.textContent).toBe(inner)
        }
        unmount()
      }
    })
  }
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
