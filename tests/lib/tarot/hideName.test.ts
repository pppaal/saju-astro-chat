/** 공유 그림 · 공개 링크에서 본인 이름 지우기 — 이름은 남지 않고, 문장은 자연스럽게 이어진다. */
import { describe, expect, it } from 'vitest'
import { hideName } from '@/lib/tarot/hideName'

describe('영어 — 부르는 말은 쉼표째 지운다', () => {
  it.each([
    ['I lean yes, Maya, I think he reaches out.', 'I lean yes, I think he reaches out.'],
    ['You already know this, Maya.', 'You already know this.'],
    ['I lean yes, Maya…', 'I lean yes…'],
    ['Maya, this is the turn. It holds.', 'This is the turn. It holds.'],
    ['Hi Maya, a new chapter is opening.', 'A new chapter is opening.'],
    ['Hey Maya! Trust the timing.', 'Trust the timing.'],
    ['Okay Maya, breathe.', 'Okay, breathe.'],
    ['Trust it — Maya — and go.', 'Trust it — and go.'],
    ['Maya’s heart is open. I see Maya’s worry.', 'Your heart is open. I see your worry.'],
  ])('%s', (text, expected) => {
    expect(hideName(text, 'Maya')).toBe(expected)
    // 저장된 이름이 "Maya Lopez" 여도 리딩은 이름만 부른다.
    expect(hideName(text, 'Maya Lopez')).toBe(expected)
    expect(hideName(text, 'maya')).toBe(expected)
  })

  it('성까지 부른 말도 지운다', () => {
    expect(hideName('Hi Maya Lopez, wait. Then go, Maya Lopez.', 'Maya Lopez')).toBe(
      'Wait. Then go.'
    )
  })

  it('자연스럽게 지울 수 없으면 그 문장을 뺀다', () => {
    expect(hideName('This is Maya at her best. The rest is quiet.', 'Maya')).toBe(
      'The rest is quiet.'
    )
    expect(hideName('This is Maya at her best.', 'Maya')).toBe('')
  })
})

describe('이름과 겹치는 보통 낱말 · 카드 이름은 그대로', () => {
  it.each([
    ['Will', 'He will text first.'],
    ['Hope', 'There is still hope here.'],
    ['Jisoo Moon', 'The Moon asks you to wait.'],
    ['Stephen King', 'King of Cups keeps calm.'],
    ['Maya', 'The Mayan calendar turns.'],
    ['이하나', '하나만 고르세요.'],
    ['김지원', '뜻밖의 지원을 받게 돼요.'],
    ['Al', 'Always look twice.'],
  ])('%s — %s', (name, text) => {
    expect(hideName(text, name)).toBe(text)
  })
})

describe('한국어 — "님" 과 조사까지 지운다', () => {
  it.each([
    ['이준영님, 오늘은 새로운 시작이에요.', '오늘은 새로운 시작이에요.'],
    ['그래서 준영님은 이미 알고 있어요.', '그래서 이미 알고 있어요.'],
    ['준영 님의 마음은 열려 있어요.', '마음은 열려 있어요.'],
    ['이준영이 웃어요. 끝이에요.', '끝이에요.'],
    ['준영님처럼 조용한 사람이에요. 끝이에요.', '끝이에요.'],
  ])('%s', (text, expected) => {
    expect(hideName(text, '이준영')).toBe(expected)
  })
})

describe('저장된 이름 그대로는 어떻게 적혀 있어도 남지 않는다', () => {
  it.each([
    ['maya', 'The Hermit waits for maya at the top. Go slowly.', 'Go slowly.'],
    ['준영', '준영은 이미 답을 알고 있어요. 천천히 가요.', '천천히 가요.'],
    ['준영', '이 카드는 준영에게 온 거예요. 천천히 가요.', '천천히 가요.'],
    ['山田太郎', 'I think 山田太郎 already knows. Go slowly.', 'Go slowly.'],
    ['山田太郎', '月は山田太郎を照らす。ゆっくり。', 'ゆっくり。'],
    ['山田太郎', 'Go slowly, 太郎. It holds.', 'Go slowly. It holds.'],
    ['王小明', '星星在等小明。慢慢来。', '慢慢来。'],
    ['A (test)', 'The Sun looks at A (test) again. Go slowly.', 'Go slowly.'],
    ['이준영', '그래서 준영은 이미 알아요. 천천히 가요.', '천천히 가요.'],
    ['하나', '하나는 이미 알아요. 천천히 가요.', '천천히 가요.'],
  ])('%s — %s', (name, text, expected) => {
    expect(hideName(text, name)).toBe(expected)
  })
})

it('이름을 모르거나 글에 이름이 없으면 글은 한 글자도 안 바뀐다', () => {
  const text = 'First line.\n\nSecond line, 3.5 weeks… “maybe.”\nThird'
  expect(hideName(text, 'Maya Lopez')).toBe(text)
  expect(hideName(`${text}, Maya`, null)).toBe(`${text}, Maya`)
  expect(hideName('', 'Maya')).toBe('')
})
