/**
 * 끝난 답은 스트리밍 때 보인 그대로 — 실제 말풍선 경로 전체로 그려 견준다.
 *  - 스트리밍: 흘러온 글 → ChatBubbleContent
 *  - 끝: useChatApi 가 표시·저장하는 normalizeCounselorResponse(글, 답 언어) → ChatBubbleContent
 * ChatBubbleContent = repairMojibakeText → stripReportMarkdown → naturalizeAstroSymbols →
 * MarkdownMessage(normalizeChatMarkdown → react-markdown, CommonMark).
 *
 * 예전엔 끝난 답에서 굵은 제목 줄이 옛 구역 이름으로 바뀌고('**Why**' → '## Evidence',
 * '**Action**' → '## Action Plan'), 말풍선이 '## '를 지우면 굵기를 잃고 아래 문단에 붙었다 — 스트리밍
 * 땐 멀쩡했다. 모델이 쓴 제목은 제 낱말 그대로 제 줄에 굵게 남아야 한다('## X'로 써도).
 */
import React from 'react'
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import ChatBubbleContent from '@/components/chat/ChatBubbleContent'
import { normalizeCounselorResponse } from '@/lib/counselor/responseContract'
import type { PromptLang } from '@/lib/prompts/destinyCounselorPrompt'
import { RICH_ANSWERS } from '../../fixtures/counselor/richAnswers'

const LANGS: PromptLang[] = ['en', 'ko']

interface Bubble {
  html: string
  text: string
  /** 굵은 글씨 하나만 든 문단(작은 제목·굵은 한 줄 답)의 글. */
  boldLines: string[]
  /** 문단마다의 글. */
  paragraphs: string[]
}

function bubble(content: string): Bubble {
  const { container, unmount } = render(<ChatBubbleContent role="assistant" content={content} />)
  const ps = [...container.querySelectorAll('p')]
  const paragraphs = ps.map((p) => p.textContent ?? '')
  const boldLines = ps
    .filter((p) => p.children.length === 1 && p.firstElementChild?.tagName === 'STRONG')
    .filter((p) => p.textContent === p.firstElementChild?.textContent)
    .map((p) => p.textContent ?? '')
  const out = {
    html: container.innerHTML,
    text: container.textContent ?? '',
    boldLines,
    paragraphs,
  }
  unmount()
  return out
}

/** 스트리밍 화면과 끝난 화면(답 언어 둘 다 — 영어 사이트의 한국어 대화는 effectiveLang 'en'). */
function streamAndFinished(raw: string) {
  const streaming = bubble(raw)
  const finished = LANGS.map((lang) => bubble(normalizeCounselorResponse(raw, lang)))
  return { streaming, finished }
}

function expectSameAndClean(raw: string): Bubble {
  const { streaming, finished } = streamAndFinished(raw)
  for (const f of finished) expect(f.html).toBe(streaming.html)
  expect(streaming.text).not.toContain('**')
  expect(streaming.text).not.toContain('##')
  return streaming
}

// 옛 네 구역 이름 — 모델이 쓰지 않은 이 이름이 화면에 나타나면 제목이 바뀐 것이다.
const OLD_SECTION_NAMES = [
  'Direct Answer',
  'Evidence',
  'Action Plan',
  'Avoid / Recheck',
  '한 줄 결론',
  '실행 계획',
  '주의/재확인',
]

// 굵은 한 줄 답 → 문단 → 제목 → 본문. 제목 뒤 빈 줄은 지침대로 두거나(blankAfter) 빼 본다(바로 다음 줄에 본문).
function answerWith(heading: string, lang: PromptLang, blankAfter: boolean): string {
  const [first, body, after] =
    lang === 'en'
      ? [
          '**Yes, raise it in March; April is not the time.**',
          'You carry more than you show (yang Earth day master 戊).',
          'The year from February 4 brings backing (the year from February 4, Direct Resource).',
        ]
      : [
          '**네, 3월에 꺼내세요. 4월은 아니에요.**',
          '묵직하고 믿음직한 사람이에요(戊토 일간, 늦겨울생).',
          '2월 4일 입춘부터의 해가 **뒷배**를 줘요(2월 4일부터의 해, 정인).',
        ]
  return [first, '', body, '', heading, ...(blankAfter ? [''] : []), after].join('\n')
}

// [모델이 쓴 제목 줄, 화면에 보일 제목 낱말, 본문 언어]
const HEADING_CASES: Array<[string, string, PromptLang]> = [
  ['**Why**', 'Why', 'en'],
  ['**Action**', 'Action', 'en'],
  ['**Answer**', 'Answer', 'en'],
  ['## Why', 'Why', 'en'],
  ['# Why', 'Why', 'en'],
  ['## Action Plan', 'Action Plan', 'en'],
  ['**근거**', '근거', 'ko'],
  ['**주의사항**', '주의사항', 'ko'],
  ['**핵심 결론**', '핵심 결론', 'ko'],
  ['## 근거', '근거', 'ko'],
]

describe('finished answer renders its headings exactly as the stream did', () => {
  for (const [line, words, bodyLang] of HEADING_CASES) {
    for (const blankAfter of [true, false]) {
      it(`${JSON.stringify(line)} (${blankAfter ? 'blank line after' : 'body on the next line'})`, () => {
        const raw = answerWith(line, bodyLang, blankAfter)
        const shown = expectSameAndClean(raw)
        // 제 낱말 그대로, 굵은 글씨만 든 제 문단 하나.
        expect(shown.boldLines).toContain(words)
        // 이름이 바뀌지 않았다.
        for (const name of OLD_SECTION_NAMES) {
          if (!raw.includes(name)) expect(shown.text).not.toContain(name)
        }
        // 아래 문단에 붙지 않았다 — 제목 낱말이 든 문단은 제목 문단 하나뿐.
        expect(shown.paragraphs.filter((p) => p.includes(words))).toEqual([words])
      })
    }
  }

  it('two headings in one answer both stay, each on its own bold line', () => {
    const raw = [
      '**Short answer: yes.**',
      '',
      'Some body text here (Libra Moon).',
      '',
      '**Why**',
      'The month from March 6 brings money into view (Direct Wealth).',
      '',
      '## Action',
      '',
      'Send the email on March 10.',
    ].join('\n')
    const shown = expectSameAndClean(raw)
    expect(shown.boldLines).toEqual(['Short answer: yes.', 'Why', 'Action'])
  })

  it('two quoted bold phrases on one line both close (finished = streamed)', () => {
    const raw =
      "**네, 쉬어 가요.**\n\n사주는 '**쉬어 갈 때**'를, 별은 '**새로 시작할 때**'를 가리켜요."
    const shown = expectSameAndClean(raw)
    expect(shown.text).toContain("사주는 '쉬어 갈 때'를, 별은 '새로 시작할 때'를 가리켜요.")
  })
})

describe('every rich answer sample: finished = streamed, no raw markup', () => {
  it.each(LANGS)('%s', (lang) => {
    const answers = RICH_ANSWERS[lang]
    expect(answers).toHaveLength(3)
    for (const a of answers) {
      const shown = expectSameAndClean(a)
      // 굵은 한 줄 답과 굵은 제목은 제 줄에 굵게 — 표본의 굵은 줄 수만큼.
      const boldOnly = a.split('\n').filter((l) => /^\*\*[^*\n]+\*\*$/.test(l))
      expect(shown.boldLines).toEqual(boldOnly.map((l) => l.slice(2, -2)))
    }
  })
})

describe('lists in an answer stay lists', () => {
  const items = (html: string, tag: 'ul' | 'ol') => {
    const box = document.createElement('div')
    box.innerHTML = html
    return [...box.querySelectorAll(tag)].map((list) => ({
      start: list.getAttribute('start'),
      items: [...list.querySelectorAll('li')].map((li) => li.textContent?.trim()),
    }))
  }

  it('dots, numbers and bold beginnings, with the text above and below in its own paragraph', () => {
    const raw = [
      '이런 때가 있어요.',
      '- **3월 초**: 일이 잘 풀려요.',
      '- **4월 중순**: 새 약속을 잡아요.',
      '- 배송 준비',
      '',
      '이렇게 해 보세요.',
      '',
      '1. **먼저**: 돈부터 적어요.',
      '2. 그다음 역할을 나눠요.',
      '급하지 않아요.',
    ].join('\n')
    const shown = expectSameAndClean(raw)
    expect(items(shown.html, 'ul')).toEqual([
      {
        start: null,
        items: ['3월 초: 일이 잘 풀려요.', '4월 중순: 새 약속을 잡아요.', '배송 준비'],
      },
    ])
    expect(items(shown.html, 'ol')).toEqual([
      { start: null, items: ['먼저: 돈부터 적어요.', '그다음 역할을 나눠요.'] },
    ])
    expect(shown.paragraphs).toEqual(['이런 때가 있어요.', '이렇게 해 보세요.', '급하지 않아요.'])
  })

  it('numbers go on after a paragraph between two items', () => {
    const raw = '1. **Talk first**\n\nSay it at dinner.\n\n2. **Then plan**\n\nPick a month.'
    const shown = expectSameAndClean(raw)
    expect(items(shown.html, 'ol')).toEqual([
      { start: null, items: ['Talk first'] },
      { start: '2', items: ['Then plan'] },
    ])
  })

  it('a stream that stops at a bare mark never turns the line above into a heading', () => {
    for (const cut of ['This suits you.\n-', 'This suits you.\n- ', 'This suits you.\n1.'])
      expect(bubble(cut).html).toBe(bubble('This suits you.').html)
  })

  it('a year at the start of a line stays a year', () => {
    const shown = expectSameAndClean('2031. That year asks for patience.')
    expect(shown.paragraphs).toEqual(['2031. That year asks for patience.'])
  })
})
