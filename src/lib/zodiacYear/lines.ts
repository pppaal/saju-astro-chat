/**
 * One line per animal and year: the hub's list, the animal's own page and the table of twelve.
 *
 * A file of its own, because the table needs all twelve in the browser and must not load the long texts.
 * Only the year or a month acts here, never one animal against another: at a family table with a Goat and a Rat a line
 * about the two would be a verdict on two people. The months are the animal's own months in facts.ts.
 */
import type { Localized, YearAnimal } from './types'

export const YEAR_LINES = {
  2027: {
    rat: {
      en: 'The Goat year can cross the Rat’s wires. Say it twice, in plain words. April and August go with you.',
      ko: '양의 해에는 쥐띠의 말이 엇갈리기 쉬워요. 쉬운 말로 한 번 더 말해 주세요. 4월과 8월이 잘 맞아요.',
    },
    ox: {
      en: '2027 moves what the Ox has kept still. Move one thing at a time, and use May.',
      ko: '2027년은 소띠가 가만히 두었던 것을 움직여요. 한 번에 하나씩 옮기고, 5월을 쓰세요.',
    },
    tiger: {
      en: '2027 pulls the Tiger neither way. You set the direction, and June is the month to push.',
      ko: '2027년은 호랑이띠를 어느 쪽으로도 당기지 않아요. 방향은 내가 정하고, 힘은 6월에 쓰세요.',
    },
    rabbit: {
      en: '2027 goes with the Rabbit, most of all from November. A good year for what you keep putting off.',
      ko: '2027년은 토끼띠와 잘 맞고, 11월부터는 더 그래요. 미뤄 둔 일을 꺼내기 좋은 해예요.',
    },
    dragon: {
      en: 'A Goat year is made of the same earth as the Dragon. Build something slowly. August helps.',
      ko: '양의 해는 용띠와 같은 흙으로 되어 있어요. 무언가를 천천히 쌓아 보세요. 8월이 거들어요.',
    },
    snake: {
      en: 'A Goat year asks a lot of the Snake. Choose who gets your time, and go easy in November.',
      ko: '양의 해는 뱀띠에게 많은 것을 달라고 해요. 시간을 누구에게 줄지 고르고, 11월은 천천히 가세요.',
    },
    horse: {
      en: 'After your own year in 2026 comes the Horse’s closest match. Do this one together with somebody.',
      ko: '내 해였던 2026년 다음에 말띠와 가장 가까운 해가 와요. 이번 해는 누군가와 함께 하세요.',
    },
    goat: {
      en: 'It’s your own year. 2027 gives you more of yourself, so pick the part you like best.',
      ko: '양띠의 해예요. 2027년에는 내 모습이 더 또렷해지니, 가장 마음에 드는 면을 고르세요.',
    },
    monkey: {
      en: 'A Goat year feeds the Monkey. Start something in April and finish it in December.',
      ko: '양의 해는 원숭이띠를 북돋아요. 4월에 시작해서 12월에 마쳐 보세요.',
    },
    rooster: {
      en: 'The Goat year looks after the Rooster. April and May are the time to ask.',
      ko: '양의 해는 닭띠를 챙겨 줘요. 부탁할 일이 있으면 4월과 5월에 하세요.',
    },
    dog: {
      en: '2027 rubs the Dog a little the wrong way. Let the small things go, and use March.',
      ko: '2027년은 개띠와 조금 삐걱거려요. 작은 일은 흘려보내고, 3월을 쓰세요.',
    },
    pig: {
      en: '2027 goes with the Pig, and March starts it. Bring people along early.',
      ko: '2027년은 돼지띠와 잘 맞고, 3월에 시작돼요. 사람들에게 일찍 함께하자고 하세요.',
    },
  },
} satisfies Record<number, Record<YearAnimal, Localized>>

/** The years whose twelve lines are written. */
export type LineYear = keyof typeof YEAR_LINES
