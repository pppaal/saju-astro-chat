/**
 * normalizeChatMarkdown — react-markdown(CommonMark) 앞의 좁은 정리 둘.
 * 1) 굵은 구절 하나뿐인 줄(작은 제목) 뒤엔 빈 줄 — 한 줄 바꿈은 공백이라 다음 줄 본문과 한 문단으로 붙었다.
 * 2) 굵은 글씨를 통째로 감싼 따옴표는 바깥으로 — `**'…'**를`은 닫는 **가 따옴표 뒤·조사 앞이라 닫히지 않았다.
 *    ** 는 줄에서 왼쪽부터 짝짓는다 — 한 줄의 바른 굵은 말 둘('**A**'를, '**B**'를)을 하나로 읽어 깨뜨렸다.
 * 낱말은 하나도 바꾸지 않고, 덜 흘러온 스트림·코드 블록은 건드리지 않는다.
 */
import { describe, it, expect } from 'vitest'
import { normalizeChatMarkdown } from '@/lib/text/normalizeChatMarkdown'

describe('normalizeChatMarkdown — bold header line', () => {
  it('puts a blank line after a line that is only a bold phrase', () => {
    expect(normalizeChatMarkdown('**언제가 좋을까**\n3월은 돈과 인정이 함께 와요.')).toBe(
      '**언제가 좋을까**\n\n3월은 돈과 인정이 함께 와요.'
    )
    expect(normalizeChatMarkdown('**When it opens up**\nMarch puts money in view.')).toBe(
      '**When it opens up**\n\nMarch puts money in view.'
    )
  })

  it('also separates it from text right above it', () => {
    expect(normalizeChatMarkdown('앞 문단이에요.\n**언제가 좋을까**\n본문이에요.')).toBe(
      '앞 문단이에요.\n\n**언제가 좋을까**\n\n본문이에요.'
    )
  })

  it('leaves a header that already has blank lines, and a bold first-line answer, as they are', () => {
    const ok = '**네, 3월에 꺼내세요.**\n\n묵직한 사람이에요.\n\n**언제가 좋을까**\n\n3월이에요.'
    expect(normalizeChatMarkdown(ok)).toBe(ok)
  })

  it('does not treat a line with bold inside a sentence as a header', () => {
    for (const line of [
      '**A** and **B** both count.',
      '3월은 **숫자를 들고 들어갈** 달이에요.',
      '- **list item**',
    ]) {
      const text = `${line}\n다음 줄이에요.`
      expect(normalizeChatMarkdown(text)).toBe(text)
    }
  })

  it('a header at the very end, or a stream that has not closed its bold, is untouched', () => {
    expect(normalizeChatMarkdown('본문이에요.\n\n**언제가 좋을까**')).toBe(
      '본문이에요.\n\n**언제가 좋을까**'
    )
    expect(normalizeChatMarkdown('**언제가 좋을\n')).toBe('**언제가 좋을\n')
    expect(normalizeChatMarkdown('')).toBe('')
    expect(normalizeChatMarkdown('굵은 글씨 없는 답이에요.\n다음 줄.')).toBe(
      '굵은 글씨 없는 답이에요.\n다음 줄.'
    )
  })
  it('treats a header line that ends in \\r (CRLF text) as a header too', () => {
    expect(normalizeChatMarkdown('**Why**\r\nBody text.')).toBe('**Why**\r\n\nBody text.')
    expect(normalizeChatMarkdown('Above.\r\n**언제가 좋을까**\r\n본문')).toBe(
      'Above.\r\n\n**언제가 좋을까**\r\n\n본문'
    )
  })
})

describe('normalizeChatMarkdown — quotes wrapping a bold phrase', () => {
  it('moves one matching pair of wrapping quotes outside the bold', () => {
    expect(normalizeChatMarkdown("둘 다 **'지금은 닫아 둘 때'**를 가리켜요.")).toBe(
      "둘 다 '**지금은 닫아 둘 때**'를 가리켜요."
    )
    expect(normalizeChatMarkdown('둘 다 **"쌓아 온 걸 꺼내 놓을 때"**를 가리켜요.')).toBe(
      '둘 다 "**쌓아 온 걸 꺼내 놓을 때**"를 가리켜요.'
    )
    expect(normalizeChatMarkdown('둘 다 **‘조용히 쌓을 때’**예요.')).toBe(
      '둘 다 ‘**조용히 쌓을 때**’예요.'
    )
    expect(normalizeChatMarkdown('Both point to **“show what you’ve built”**.')).toBe(
      'Both point to “**show what you’ve built**”.'
    )
  })

  it('leaves quotes alone when they do not wrap the whole bold phrase', () => {
    for (const text of [
      "**'A' and 'B'** both count.",
      "**지금은 '닫아 둘 때'**예요.",
      "'**이미 바깥**'에 있어요.",
      "**'반쪽만** 열렸어요.",
    ]) {
      expect(normalizeChatMarkdown(text)).toBe(text)
    }
  })

  it('pairs ** left to right: two quoted bold phrases on one line stay as written', () => {
    for (const text of [
      "사주는 '**쉬어 갈 때**'를, 별은 '**새로 시작할 때**'를 가리켜요.",
      "'**A**'를, '**B**'를",
      '"**지금**"과 "**나중**"을 나눠요.',
      '"**now**" and "**later**"',
      "모두 '**쉬어 갈 때**' 쪽이에요. 그래서 '**지금은 닫아 둘 때**'예요.",
    ]) {
      expect(normalizeChatMarkdown(text)).toBe(text)
    }
  })

  it('fixes only the phrase that needs it when right and wrong sit on one line', () => {
    expect(normalizeChatMarkdown("'**A**'와 **'B'**를")).toBe("'**A**'와 '**B**'를")
    expect(normalizeChatMarkdown("**'A'**와 '**B**'를")).toBe("'**A**'와 '**B**'를")
    expect(normalizeChatMarkdown("**'지금'**과 **'나중'**은 달라요.")).toBe(
      "'**지금**'과 '**나중**'은 달라요."
    )
  })

  it('an odd number of ** on a line (bold not closed yet while streaming) is untouched', () => {
    for (const text of [
      "사주는 '**쉬어 갈 때**'를, 별은 **'새로",
      "**'지금은 닫아 둘 때'**를, 별은 **'새로",
      "**'반쪽만",
    ]) {
      expect(normalizeChatMarkdown(text)).toBe(text)
    }
  })

  it('does not move quotes that leave a space just inside the bold', () => {
    expect(normalizeChatMarkdown("**' 띄운 말 '**이에요.")).toBe("**' 띄운 말 '**이에요.")
  })

  it('a quoted bold header line gets both fixes', () => {
    expect(normalizeChatMarkdown("**'언제가 좋을까'**\n3월이에요.")).toBe(
      "'**언제가 좋을까**'\n\n3월이에요."
    )
  })
})

describe('normalizeChatMarkdown — code blocks', () => {
  it('never touches a fenced code block', () => {
    const text = "```\n**'quoted'**\n**header**\nbody\n```\n**밖의 제목**\n본문."
    expect(normalizeChatMarkdown(text)).toBe(
      "```\n**'quoted'**\n**header**\nbody\n```\n\n**밖의 제목**\n\n본문."
    )
    const twoOnALine = "```\n'**A**'와 **'B'**를\n```"
    expect(normalizeChatMarkdown(twoOnALine)).toBe(twoOnALine)
  })
})
