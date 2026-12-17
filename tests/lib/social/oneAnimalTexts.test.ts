import { describe, it, expect } from 'vitest'
import { oneAnimalTexts } from '@/lib/social/publicTextRules'

// 이미지 한 장 = 띠 한 마리(오너 규칙). 정규 띠운세 후크는 잘 풀리는 띠와 조심할 띠를 함께 부른다 —
// 피드 카드·릴스 커버·"New on the feed" 스토리에는 그림의 띠만 남긴다(Threads 본문은 그대로).
describe('oneAnimalTexts — image text names one animal', () => {
  const cases: Array<[string[], string | undefined, string[]]> = [
    [
      [
        'Ox rising · Tiger caution (Wood day)',
        'Ox-years, ask that favor; Tigers, pause before you sign.',
      ],
      undefined,
      ['Ox rising (Wood day)', 'Ox-years, ask that favor'],
    ],
    [
      ['Rat rising (Fire day)', 'Rats shine today, Horses go slow.'],
      undefined,
      ['Rat rising (Fire day)', 'Rats shine today'],
    ],
    [
      ['', 'Born in a Rat year? Ask that favor. Born in a Horse year? Slow down.'],
      undefined,
      ['', 'Born in a Rat year? Ask that favor.'],
    ],
    // 다른 띠로 시작하는 문장과 그 뒤 띠 없는 문장(그 띠의 말)은 함께 빠진다.
    [
      ['', 'Horses, slow down. Not your day for big moves. Rats, go ask.'],
      'rat',
      ['', 'Rats, go ask.'],
    ],
    [
      ['', 'Rat-year people get the green light today while Horse-year people should pause.'],
      'rat',
      ['', 'Rat-year people get the green light today'],
    ],
    [
      ['', "today's luckiest sign is the Rat — and the Horse should take it easy"],
      undefined,
      ['', "today's luckiest sign is the Rat"],
    ],
    [
      ['', 'Dragon-year friends: send the email. Monkeys, wait a day.'],
      undefined,
      ['', 'Dragon-year friends: send the email.'],
    ],
    // 띠 이름만 남는 조각은 빼고, 다 빠지면 '' (호출자가 제목으로 채운다).
    [['', 'Rats and Horses: today splits you two.'], undefined, ['', '']],
    [['', 'Rat luck, Horse caution — check your sign.'], undefined, ['', '']],
    [
      ['Rat rising (Fire day)', 'Horses, take it slow today.'],
      'rat',
      ['Rat rising (Fire day)', ''],
    ],
  ]
  it.each(cases)('%j (anchor %s)', (texts, anchor, want) => {
    expect(oneAnimalTexts(texts, anchor)).toEqual(want)
  })

  it('한 마리뿐이거나 띠가 아닌 말은 그대로(공백만 정리)', () => {
    const keep = [
      'Walk the dog, Rats. Today rewards slow steps.',
      'The Fire Horse year ends soon — Rats, finish strong.',
      'Year of the Goat energy: Rats lead the way.',
      'Rats: a good day to ask for help.',
      'A Wood day for steady plans.',
      '',
    ]
    for (const t of keep) expect(oneAnimalTexts([t])).toEqual([t])
  })

  it('기준 띠는 여러 문구에 걸쳐 이어진다(제목 → 헤드라인 → 본문)', () => {
    expect(
      oneAnimalTexts(['Ox rising (Wood day)', 'Ox-years, send it.', 'Tigers: pause. Rest early.'])
    ).toEqual(['Ox rising (Wood day)', 'Ox-years, send it.', ''])
  })
})
