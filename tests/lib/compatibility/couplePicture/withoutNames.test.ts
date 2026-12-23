import { describe, expect, it } from 'vitest'
import { reasonWithoutNames, withoutNames } from '@/lib/compatibility/couplePicture/withoutNames'
import type { CouplePersonView } from '@/lib/compatibility/coupleReport/types'

const PICTURES = {
  flower: ['Flower', '꽃'],
  mountain: ['Mountain', '산'],
  river: ['River', '강'],
  sun: ['Sun', '해'],
} as const

function person(name: string | null, picture: keyof typeof PICTURES): CouplePersonView {
  const [en, ko] = PICTURES[picture]
  return {
    name,
    label: name ? { en: name, ko: `${name} 님` } : { en: `the ${en}`, ko: `${ko} 님` },
    picture,
    pictureName: { en: `The ${en}`, ko },
  }
}

const people = [person('Ethan', 'flower'), person('Maya', 'mountain')] as const

describe('withoutNames', () => {
  it('puts the two pictures where the names were, big at the start of a sentence or a quote', () => {
    const en = (text: string) => withoutNames(text, people, 'en')
    expect(en('Ethan has a type, and it’s Maya.')).toBe(
      'The Flower has a type, and it’s the Mountain.'
    )
    expect(en('Nobody talks Maya into anything. Ethan does, before lunch.')).toBe(
      'Nobody talks the Mountain into anything. The Flower does, before lunch.'
    )
    expect(en('Maya says, “Ethan is late.”')).toBe('The Mountain says, “The Flower is late.”')
    expect(en('Ethan tells Maya’s story better than Maya, and Maya lets it happen.')).toBe(
      'The Flower tells the Mountain’s story better than the Mountain, and the Mountain lets it happen.'
    )
  })

  it('keeps the Korean particles right', () => {
    const korean = [person('이선', 'flower'), person('마야', 'mountain')] as const
    expect(withoutNames('이선 님은 취향이 뚜렷해요. 마야 님이에요.', korean, 'ko')).toBe(
      '꽃 님은 취향이 뚜렷해요. 산 님이에요.'
    )
  })

  it('leaves whole words alone that only begin like a name', () => {
    const short = [person('Al', 'flower'), person('May', 'mountain')] as const
    expect(withoutNames('Always ask Al. Maybe May knows.', short, 'en')).toBe(
      'Always ask the Flower. Maybe the Mountain knows.'
    )
  })

  it('does not mix up a person called River with the picture of a river', () => {
    const mixed = [person('River', 'sun'), person('Omar', 'river')] as const
    expect(withoutNames('River calls. Omar answers.', mixed, 'en')).toBe(
      'The Sun calls. The River answers.'
    )
  })

  it('tells two people with the same picture apart', () => {
    const twins = [person('Ruth', 'sun'), person('Omar', 'sun')] as const
    expect(withoutNames('Ruth calls. So does Omar.', twins, 'en')).toBe(
      'One Sun calls. So does the other Sun.'
    )
  })

  it('changes nothing when nobody typed a name', () => {
    const nobody = [person(null, 'flower'), person(null, 'mountain')] as const
    const text = 'The Flower has a type, and it’s the Mountain.'
    expect(withoutNames(text, nobody, 'en')).toBe(text)
  })

  it.each([
    ['one letter', 'E', 'Maya'],
    ['written small', 'it', 'Maya'],
    ['the same name twice', 'Alex', 'Alex'],
  ])('gives up rather than guess: %s', (_why, first, second) => {
    const pair = [person(first, 'flower'), person(second, 'mountain')] as const
    expect(withoutNames(`${first} says it. ${second} means it.`, pair, 'en')).toBeNull()
  })

  it('gives up when only one of two equal pictures has a name', () => {
    const pair = [person('Ruth', 'sun'), person(null, 'sun')] as const
    expect(withoutNames('Ruth calls. The Sun answers.', pair, 'en')).toBeNull()
  })
})

describe('reasonWithoutNames', () => {
  it('says "one person" and "the other" in the order they turn up', () => {
    expect(
      reasonWithoutNames(
        'Maya’s Sun lines up with Ethan’s Venus, the planet of attraction.',
        people,
        'en'
      )
    ).toBe('One person’s Sun lines up with the other’s Venus, the planet of attraction.')
    expect(
      reasonWithoutNames('In saju Ethan’s birth day is wood, Maya’s is earth.', people, 'en')
    ).toBe('In saju one person’s birth day is wood, the other’s is earth.')
  })

  it('does the same for people who typed no name', () => {
    const nobody = [person(null, 'flower'), person(null, 'mountain')] as const
    expect(
      reasonWithoutNames('The Mountain’s Sun sits right on the Flower’s Venus.', nobody, 'en')
    ).toBe('One person’s Sun sits right on the other’s Venus.')
    expect(
      reasonWithoutNames('산 님의 태양과 꽃 님의 금성이 같은 자리에 있어요.', nobody, 'ko')
    ).toBe('한 사람의 태양과 다른 사람의 금성이 같은 자리에 있어요.')
  })

  it('leaves a reason without anybody in it as it is', () => {
    const text = 'In saju these two are one of the five classic matches.'
    expect(reasonWithoutNames(text, people, 'en')).toBe(text)
  })
})
