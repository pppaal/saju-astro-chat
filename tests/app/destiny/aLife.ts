import type { LifeUser } from '@/lib/report/facts/lifeFacts'
import type { DestinyLifeCurveMark, DestinyLifetime } from '@/types/calendar'

/** How high each ten years lie, from birth to 90: a low in the thirties, a high in the fifties. */
const HEIGHTS = [5, 5, 7, 1, 5, 9, 5, 3, 5, 5]

const mark = (kind: DestinyLifeCurveMark['kind'], age: number): DestinyLifeCurveMark => ({
  kind,
  age,
  year: 1990 + age,
})

/** The life of a made-up person, born in 1990 and 36 years old, with a clear shape. */
export const aLife = (change: Partial<DestinyLifetime> = {}): DestinyLifetime =>
  ({
    birthYear: 1990,
    currentYear: 2026,
    nowAge: 36,
    daewoon: HEIGHTS.map((_, i) => ({
      gz: { h: '庚子', kr: '경자', en: 'gyeongja' },
      start: 1991 + i * 10,
      end: 2001 + i * 10,
      startAge: 1 + i * 10,
      endAge: 11 + i * 10,
      sibsin: '편관',
      known: true,
      now: i === 3,
    })),
    lifeStages: [
      { id: 'youth', name: '청년기', nameEn: 'Young adulthood', now: true },
    ] as DestinyLifetime['lifeStages'],
    milestones: [
      {
        year: 2041,
        age: 51,
        kind: 'daewoon',
        label: '정유 대운 — 상관',
        labelEn: 'Jeongyu luck cycle — Hurting-Officer',
        meaning: '상관 대운이 열려요 — 재능이 톡톡 튀는 10년',
        meaningEn: 'Hurting-Officer (Sanggwan) decade opens — a decade of standout talent',
      },
      {
        year: 2019,
        age: 29,
        kind: 'saturn',
        label: '첫 토성 회귀 — 어른이 되는 때',
        labelEn: 'First Saturn return — growing up',
        meaning: '직업에서 어른이 되는 때예요.',
        meaningEn: 'The rite of becoming an adult at work.',
      },
      {
        year: 2033,
        age: 43,
        kind: 'uranus',
        label: '천왕성 마주봄 — 중년의 각성',
        labelEn: 'Uranus opposition — waking up at midlife',
      },
    ],
    zrSpiritChapters: [],
    zrFortuneChapters: [],
    lifePattern: {
      key: 'late-bloomer',
      ko: '대기만성형',
      en: 'Late bloomer',
      line: '늦게 피어요.',
      lineEn: 'You land late, and you stay.',
      daeun: [
        { startAge: 31, gz: '庚子', favor: -2 },
        { startAge: 51, gz: '庚子', favor: 2 },
      ],
    },
    lifeCurve: {
      points: Array.from({ length: 91 }, (_, age) => ({
        age,
        year: 1990 + age,
        value: HEIGHTS[Math.min(9, Math.max(0, Math.floor((age - 1) / 10)))] / 10,
      })),
      peaks: [mark('peak', 0), mark('peak', 25), mark('peak', 55), mark('peak', 90)],
      troughs: [mark('trough', 38), mark('trough', 75)],
      nowAge: 36,
      now: { slope: 'falling', nextPeak: mark('peak', 55), nextTrough: mark('trough', 38) },
    },
    thisYear: {
      gz: '丙午',
      gzKr: '병오',
      gzEn: 'byeongo',
      sibsin: '정관',
      area: '일·책임',
      areaEn: 'duty & standing',
    },
    sibsinRadar: [
      { category: '재성', labelKo: '재물운', labelEn: 'Wealth', count: 1 },
      { category: '식상', labelKo: '재능·표현', labelEn: 'Creativity', count: 3 },
      { category: '비겁', labelKo: '추진력·자립', labelEn: 'Drive', count: 3 },
    ],
    lifeStrategy: {
      lucky: {
        colors: ['빨강', '주황'],
        colorsEn: ['Red', 'Orange'],
        direction: '남쪽',
        directionEn: 'South',
        numbers: [2, 7],
      },
      guin: { animals: ['소띠'], animalsEn: ['Ox'] },
      caution: { years: [{ age: 38, year: 2028 }] },
    },
    ...change,
  }) as DestinyLifetime

export const aUser = (change: Partial<LifeUser> = {}): LifeUser =>
  ({
    ilgan: { hanja: '甲', kr: '갑', en: 'Gap, Yang Wood', elem: '목' },
    elements: { 목: 3, 화: 3, 토: 1, 금: 1, 수: 0 },
    gangyak: '약(弱)',
    yongsin: { kr: '수', en: 'Water' },
    gyeokguk: '편관격',
    gyeokgukStatus: '편관격 · 반성반파 (+편관 존재 / -비겁 과다)',
    dominantSibsin: { name: '비견', count: 3, pct: 38 },
    iljuArchetype: {
      ko: {
        character: '숲 속의 큰 나무',
        strength: '추진력이 있어요.',
        weakness: '성급해요.',
        career: '사업이 맞아요.',
        love: '열정적이에요.',
      },
      en: {
        character: 'A great tree in the forest.',
        strength: 'Drive and courage.',
        weakness: 'Hasty.',
        career: 'Business fits you.',
        love: 'Passionate and devoted.',
      },
    },
    lots: [
      { name: 'Fortune', korean: '복점·재물', sign: 'Leo', degree: 8.4, house: 3 },
    ] as LifeUser['lots'],
    ...change,
  }) as LifeUser
