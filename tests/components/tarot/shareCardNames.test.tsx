import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TarotShareCard, type ShareCardData } from '@/components/tarot/TarotShareCard'

const picture = (isKo: boolean, names: Array<[string, boolean]>): ShareCardData => ({
  question: 'x',
  spreadTitle: 'x',
  cards: names.map(([name, isReversed], i) => ({ image: `/c${i}.webp`, name, isReversed })),
  keyMessage: 'A hello may come before an answer does',
  isKo,
})

describe('card names on the share picture', () => {
  it('shows a long name in full, with its reversed mark, on a 5-card picture', () => {
    render(
      <TarotShareCard
        data={picture(false, [
          ['Knight of Pentacles', true],
          ['Queen of Pentacles', true],
          ['The High Priestess', false],
          ['Wheel of Fortune', false],
          ['Queen of Swords', true],
        ])}
      />
    )
    for (const text of [
      'Knight of Pentacles (R)',
      'Queen of Pentacles (R)',
      'The High Priestess',
      'Wheel of Fortune',
      'Queen of Swords (R)',
    ]) {
      // 한 줄로 묶거나 말줄임하면 그림에서 "Knight of Pentac…"가 되고 (R)도 사라진다.
      const { whiteSpace, textOverflow, overflow } = screen.getByText(text).style
      expect({ text, whiteSpace, textOverflow, overflow }).toEqual({
        text,
        whiteSpace: '',
        textOverflow: '',
        overflow: '',
      })
    }
  })

  it('never leaves the reversed mark alone on its own line', () => {
    const { container } = render(
      <>
        <TarotShareCard data={picture(false, [['Queen of Swords', true]])} />
        <TarotShareCard data={picture(true, [['소드의 여왕', true]])} />
      </>
    )
    expect(container.textContent).toContain('Queen of Swords\u00a0(R)')
    expect(container.textContent).toContain('소드의 여왕\u00a0(역)')
  })
})
