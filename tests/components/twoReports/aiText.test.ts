/** The text of the AI on its way to the page: the same words, set in type. */
import { describe, expect, it } from 'vitest'
import { aiText, spokenApart } from '@/components/twoReports/aiText'
import { aiSample } from './aiSample'

const spoken = (paragraph: string) =>
  spokenApart(paragraph)
    .filter((piece) => piece.spoken)
    .map(({ text }) => text)

describe('spoken words', () => {
  it.each([
    [
      'You could say: “I liked arguing with you. Dinner?” And later: “I’m not joking this time.”',
      ['“I liked arguing with you. Dinner?”', '“I’m not joking this time.”'],
    ],
    [
      'You could say, “I’d like to keep doing this.” Then wait.',
      ['“I’d like to keep doing this.”'],
    ],
    ['“I need to tell you something.”', ['“I need to tell you something.”']],
    ['Say that early on. “I like to take my time.” It helps.', ['“I like to take my time.”']],
    [
      '있다면 이렇게 말해 볼 수 있어요. “이것까지 맡고 있어요.” 찾는 중이라면 연락해 보세요.',
      ['“이것까지 맡고 있어요.”'],
    ],
  ])('stand apart: %s', (paragraph, words) => {
    expect(spoken(paragraph)).toEqual(words)
  })

  it.each([
    'With somebody behind you who says “go.” Leaving might mean moving.',
    'The two points for “what I want to do” and “whom I like” sit close.',
    'When the neighbor gets up, this person says, “You’re good at that. Does anyone ask you?”',
    'Small mix-ups need a quick “What did you mean?”',
    'She answers at once: “No.”',
    '집에서도 “그거 정말 괜찮더라”라는 말을 들어요.',
    // A scene: somebody asks, somebody answers. None of it is a line for the reader.
    '“이거 어떻게 하는 거예요?” 하고 물으니 대답이 와요. “저도 몰라서 웃은 거예요.” 그날은 그랬어요.',
    'A pair of marks is missing: “and nothing ends',
  ])('stay in their sentence: %s', (paragraph) => {
    expect(spokenApart(paragraph)).toEqual([{ spoken: false, text: paragraph }])
  })

  it('loses nothing', () => {
    const paragraph = 'One. “Two words more.” Three: “Four and five.” Six “and seven” eight.'
    const pieces = spokenApart(paragraph).map(({ text }) => text)
    expect(pieces.join(' ')).toBe(paragraph)
  })
})

describe('the text for the page', () => {
  it('has curly marks and dates in one piece, and the same words', () => {
    const { text, days, version } = aiText(aiSample(), 'en')!
    expect(version).toBe('single')
    expect(text.parts[0].paragraphs[0]).toBe(
      'It’s a weeknight. You put the cloth down and say: “I need to tell you something, and I’m not angry.”'
    )
    expect(text.overview.lines[1].when).toBe('August\u00a010 to 24')
    expect(text.parts[1].paragraphs[0]).toBe('Write it down on August\u00a03.')
    expect(days[0]).toMatchObject({ date: '2027-03-16', kind: 'work', title: 'Ask at work' })
    const back = JSON.stringify(text)
      .replaceAll('\u00a0', ' ')
      .replace(/[“”]/g, '\\"')
      .replaceAll('’', "'")
    expect(JSON.parse(back)).toEqual(aiSample().text)
  })

  it('is there in its own language only', () => {
    expect(aiText(aiSample(), 'ko')).toBeNull()
    expect(aiText(aiSample({ lang: 'ko' }), 'ko')).not.toBeNull()
    expect(aiText(undefined, 'en')).toBeNull()
  })
})
