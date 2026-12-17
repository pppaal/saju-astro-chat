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

  // r4 — 연도 숫자가 붙은 해 이름(2027 입춘 시리즈 소재명)은 띠 사람이 아니라 해 — 세지 않는다.
  // 전에는 "2027 Fire Goat year for Rat-year people" 가 다른 띠(양)로 시작한다고 통째로 빠졌다.
  it('연도 숫자가 붙은 해 이름("2027 Fire Goat year", "The 2027 Goat year", "Goat year 2027")은 세지 않는다', () => {
    const keep = [
      '2027 Fire Goat year for Rat-year people',
      "2027's Fire Goat year: what it means for Rats",
      'Born in a Tiger year? Your 2027 Goat year',
      'The 2027 Goat year vs your Snake sign: your sign feeds the year',
      'Goat year 2027: Rats, start slow.',
      'Goat Year (2027) for Dragon-year people',
    ]
    for (const t of keep) expect(oneAnimalTexts([t])).toEqual([t])
    expect(oneAnimalTexts(['2027 Fire Goat year for Rat-year people'], 'rat')).toEqual([
      '2027 Fire Goat year for Rat-year people',
    ])
    // 띠 사람은 여전히 센다 — 연도가 있어도 "Goat-year people" 은 양띠 사람.
    expect(oneAnimalTexts(['Goat-year people in 2027 lead; Rats wait.'], 'rat')).toEqual([''])
    expect(oneAnimalTexts(['Rats shine in 2027, Horses rest.'], 'rat')).toEqual([
      'Rats shine in 2027',
    ])
    // 해 이름 뒤에 다른 띠가 사람으로 나오면 그 절은 자른다.
    expect(
      oneAnimalTexts(
        ['The 2027 Goat year vs your Ox sign: a direct clash; the Goat sits opposite the Ox.'],
        'ox'
      )
    ).toEqual(['The 2027 Goat year vs your Ox sign: a direct clash'])
  })

  // r5 — 소문자로 독자를 부르는 띠(복수 · 사람 말 앞뒤 · 절 첫머리)와 다른 이름(mice · rams · boars · hens)도
  // 한 마리로 센다. 검증 프로브: 소문자 후크 "horses, …; monkeys, …" 가 이미지에 두 띠를 찍었다.
  it.each([
    [
      'horses, ask that favor today; monkeys, pause before you sign.',
      'horse',
      'horses, ask that favor today',
    ],
    [
      "If you're a rat, say yes today; if you're a horse, sleep on it.",
      'rat',
      "If you're a rat, say yes today",
    ],
    ['Good day for rats, slow day for horses.', 'rat', 'Good day for rats'],
    ['Rat-year people, say yes; horse people, wait.', 'rat', 'Rat-year people, say yes'],
    [
      'Year of the Rat folks: go. Year of the Horse folks: wait.',
      'rat',
      'Year of the Rat folks: go.',
    ],
    ['Rats go first today. The horse waits.', 'rat', 'Rats go first today.'],
    ['Rats go. Mice wait.', 'rat', 'Rats go.'],
    ['Rats lead today, rams rest until Friday.', 'rat', 'Rats lead today'],
    ['Rats go, boars wait.', 'rat', ''],
    ['Rats go, roosters and hens wait.', 'rat', ''],
    ['RATS GO, HORSES WAIT.', 'rat', ''],
  ])('%j (anchor %s) -> %j', (text, anchor, want) => {
    expect(oneAnimalTexts([text], anchor)).toEqual([want])
  })

  it('소문자 목적어 · 관용구는 띠가 아니다', () => {
    const keep = [
      'Walk the dog, Rats. Today rewards slow steps.',
      'Hold your horses, Rats: today rewards patience.',
      'Rats: skip the rabbit hole tonight.',
      'Rats, the dog park is calling.',
      'Rats, leave the rat race at the door.',
      "Rats: don't count your chickens before Friday.",
      'Pigs might fly before Rats give up.',
    ]
    for (const t of keep) expect(oneAnimalTexts([t], 'rat'), t).toEqual([t])
  })

  it('기준 띠는 여러 문구에 걸쳐 이어진다(제목 → 헤드라인 → 본문)', () => {
    expect(
      oneAnimalTexts(['Ox rising (Wood day)', 'Ox-years, send it.', 'Tigers: pause. Rest early.'])
    ).toEqual(['Ox rising (Wood day)', 'Ox-years, send it.', ''])
  })
})
