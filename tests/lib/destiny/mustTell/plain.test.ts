/** 때의 표지를 생활의 말로 옮긴 표 — 모든 별과 궁, 만남, 행성에 뜻이 있고, 두 말이 짝이며, 싫어하는 말이 없다. */
import { describe, expect, it } from 'vitest'
import {
  changePlain,
  contactPlain,
  meant,
  meetingLegend,
  meetingPlain,
} from '@/lib/destiny/mustTell/plain'
import { poeticHit } from '../../../helpers/poeticWords'

const LANGS = ['ko', 'en'] as const
/** 열 천간의 화록과 화기 — 유파는 엔진의 것(src/lib/ziwei). */
const LU = 'lianzhen tianji tiantong taiyin tanlang wuqu taiyang jumen tianliang pojun'.split(' ')
const JI = 'taiyang taiyin lianzhen jumen tianji wenqu tiantong wenchang wuqu tanlang'.split(' ')
const PALACES =
  'life siblings spouse children wealth health travel friends career property fortune parents'.split(
    ' '
  )
const PILLARS = ['year', 'month', 'day', 'time'] as const
const KINDS = [
  '천간합',
  '지지육합',
  '지지반합',
  '지지삼합',
  '천간충',
  '지지충',
  '지지형',
  '지지해',
  '지지파',
  '원진',
]
const BODIES = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
const TARGETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Ascendant', 'MC']

const all = (lang: (typeof LANGS)[number]): string[] => [
  ...PALACES.flatMap((palace) =>
    [true, false].flatMap((love) => [
      ...LU.map((star) => changePlain({ id: 'lu', star, palace }, lang, love)),
      ...JI.map((star) => changePlain({ id: 'ji', star, palace }, lang, love)),
    ])
  ),
  ...KINDS.flatMap((kind) => PILLARS.map((pillar) => meetingPlain(kind, pillar, lang))),
  ...BODIES.flatMap((body) =>
    TARGETS.flatMap((target) =>
      [true, false].map((easy) => contactPlain({ body, target, easy }, lang))
    )
  ),
]

describe('때의 표지를 생활의 말로', () => {
  it.each(LANGS)('%s: 빠진 뜻이 없고, 차트의 낱말이나 표지라는 말로 되돌아가지 않는다', (lang) => {
    const texts = all(lang)
    expect(texts.every(Boolean)).toBe(true)
    for (const text of [...texts, meetingLegend(lang)]) {
      expect(poeticHit(text, lang), text).toBeNull()
      // 이름을 뜻인 듯 되풀이하지 않는다.
      expect(text).not.toMatch(/걸리는|표시|화록|화기|궁|\b(?:gain|snag|sign|mark|palace)\b/i)
    }
    for (const text of texts) {
      // 목록은 쉼표와 빗금으로 나눈다 — 뜻 안에는 없다.
      expect(text).not.toMatch(/[,/()|]/)
      if (lang === 'en') expect(text).not.toMatch(/[가-힣]/)
      else expect(text).not.toMatch(/[A-Za-z]/)
    }
  })
  it('좋은 것과 힘든 것은 같은 말이 아니다', () => {
    for (const lang of LANGS)
      for (const palace of PALACES) {
        const [lu, ji] = [LU, JI].map((stars, i) =>
          stars.map((star) => changePlain({ id: i ? 'ji' : 'lu', star, palace }, lang, true))
        )
        expect(new Set([...lu, ...ji]).size).toBe(20)
      }
  })
  it('짝으로 읽지 않는 사이의 부부궁은 배우자를 말하지 않는다', () => {
    for (const [lang, words] of [
      ['ko', /배우자|연인/],
      ['en', /partner/],
    ] as const)
      for (const love of [true, false]) {
        const text = changePlain({ id: 'lu', star: 'wuqu', palace: 'spouse' }, lang, love)
        expect(words.test(text)).toBe(love)
      }
  })
  it('뜻이 먼저, 차트의 이름은 괄호에. 모르는 이름이면 이름만', () => {
    const money = changePlain({ id: 'ji', star: 'wuqu', palace: 'property' }, 'ko', false)
    expect(meant(money, '화기 무곡 전택궁', 'ko')).toBe(
      '집이나 가게 자리에서 돈 문제로 막힘(화기 무곡 전택궁)'
    )
    expect(contactPlain({ body: 'Saturn', target: 'Mercury', easy: false }, 'en')).toBe(
      'talks and paperwork get slower and heavier'
    )
    expect(changePlain({ id: 'lu', star: 'toString', palace: 'life' }, 'en', false)).toBe('')
    expect(meant('', 'Lu X in Life Palace', 'en')).toBe('Lu X in Life Palace')
  })
})
