/** What kind of year it is. One sentence by the letter of the year, then one line for each part of life. */
import type { Bi } from '../types'
import type { RoleId } from '../facts/months'
import type { SeatLink } from '../facts/around'
import { b } from '../words'

/** The role is the old rule; the everyday sentence is ours. */
export const YEAR_KIND: Readonly<Record<RoleId, readonly [Bi, Bi]>> = {
  비견: [
    b(
      '{year} is a year of friends, and of splitting the bill.',
      '{year}년은 사람이 모이고, 계산은 나눠 내는 해예요.'
    ),
    b(
      'In {year} you do more with others than alone.',
      '{year}년은 혼자보다 같이 하는 일이 많은 해예요.'
    ),
  ],
  겁재: [
    b('{year} is a year to say what is yours.', '{year}년은 내 몫을 말로 챙기는 해예요.'),
    b(
      'In {year} others want a share. Say early what you keep.',
      '{year}년은 나누자는 사람이 많은 해예요. 내 몫을 먼저 말하세요.'
    ),
  ],
  식신: [
    b('{year} is a year to finish what you make.', '{year}년은 만들던 걸 끝까지 해내는 해예요.'),
    b(
      '{year} is a year to do what you are good at, without a hurry.',
      '{year}년은 잘하는 걸 서두르지 않고 하는 해예요.'
    ),
  ],
  상관: [
    b('{year} is a year to say it out loud.', '{year}년은 하고 싶은 말을 하는 해예요.'),
    b('In {year} you say what you used to swallow.', '{year}년은 삼키던 말을 하게 되는 해예요.'),
  ],
  편재: [
    b(
      '{year} is a year of many chances. Pick two.',
      '{year}년은 기회가 많은 해예요. 두 개만 고르세요.'
    ),
    b(
      '{year} is a year of new contacts. Keep one day a week free.',
      '{year}년은 새로 아는 사람이 느는 해예요. 일주일에 하루는 비워 두세요.'
    ),
  ],
  정재: [
    b(
      '{year} is a steady year. Small steps pay off.',
      '{year}년은 꾸준한 해예요. 작은 걸음이 쌓여요.'
    ),
    b(
      '{year} is a year to put things in order, one at a time.',
      '{year}년은 하나씩 정리하는 해예요.'
    ),
  ],
  편관: [
    b(
      '{year} is a year with a lot on your plate. Say no sooner.',
      '{year}년은 할 일이 몰리는 해예요. 거절을 빨리 하세요.'
    ),
    b(
      'In {year} a lot is asked of you. Choose what to drop.',
      '{year}년은 맡는 일이 많은 해예요. 뭘 내려놓을지 정하세요.'
    ),
  ],
  정관: [
    b('{year} is a year when people count on you.', '{year}년은 사람들이 나에게 맡기는 해예요.'),
    b(
      '{year} is a year to do it by the book, and get credit for it.',
      '{year}년은 정해진 대로 하고 인정받는 해예요.'
    ),
  ],
  편인: [
    b('{year} is a year to learn one thing well.', '{year}년은 하나를 깊이 배우는 해예요.'),
    b(
      '{year} is a year to think first and move later.',
      '{year}년은 먼저 생각하고 나중에 움직이는 해예요.'
    ),
  ],
  정인: [
    b('{year} is a year to let others help you.', '{year}년은 도움을 받아도 되는 해예요.'),
    b(
      '{year} is a good year to study, and to say yes to help.',
      '{year}년은 배우고, 도와준다는 말을 받기 좋은 해예요.'
    ),
  ],
}

/** How love starts this year, by the animal of the year and the one of the birthday. Null: nothing to say. */
export const YEAR_LOVE: Readonly<Record<SeatLink | 'same', { single: Bi; with: Bi } | null>> = {
  join: {
    single: b('It comes easily this year.', '올해는 쉽게 풀려요.'),
    with: b('Easy for the two of you this year.', '올해는 둘 사이가 편해요.'),
  },
  half: {
    single: b('It comes easily if you ask first.', '먼저 말을 걸면 쉽게 풀려요.'),
    with: b('Easy, as long as one of you asks first.', '한 사람이 먼저 물어보면 편한 해예요.'),
  },
  clash: {
    single: b('It can start all of a sudden.', '갑자기 시작될 수 있어요.'),
    with: b('Plans for two change fast.', '둘의 계획이 빨리 바뀌어요.'),
  },
  rub: {
    single: b(
      'A slow start, so meet twice before you decide.',
      '시작이 느려요. 두 번은 만나 보고 정하세요.'
    ),
    with: b(
      'Small mix-ups, so ask what the other one meant.',
      '작은 오해가 생겨요. 무슨 뜻인지 물어보세요.'
    ),
  },
  same: {
    single: b(
      'You may meet a type of person you know already.',
      '이미 아는 유형의 사람을 만나기 쉬워요.'
    ),
    with: b('A talk you have had before comes back.', '전에 했던 얘기가 다시 나와요.'),
  },
  apart: null,
  none: null,
}
export const YEAR_LOVE_DAYS = {
  single: b('Good for meeting someone: {when}.', '사람을 만나기 좋은 때는 {when:이에요}.'),
  with: b('Good for the two of you: {when}.', '둘에게 좋은 때는 {when:이에요}.'),
} as const

export const YEAR_WORK: Readonly<Record<'move' | 'look' | 'stay', { adult: Bi; young: Bi }>> = {
  move: {
    adult: b('A year to change something.', '뭔가 바꿔 볼 해예요.'),
    young: b('A year to try new things.', '새로운 걸 해 볼 해예요.'),
  },
  look: {
    adult: b('Look around, and take your time.', '둘러보되 서두르지 마세요.'),
    young: b('Look around, and take your time.', '둘러보되 서두르지 마세요.'),
  },
  stay: {
    adult: b('No big change.', '큰 변화는 없어요.'),
    young: b('Keep what works.', '잘되는 걸 계속하세요.'),
  },
}
export const YEAR_ASK = {
  both: b('Ask for something in {good}, not in {bad}.', '부탁은 {good}에 하고, {bad}은 피하세요.'),
  good: b('Ask for something in {good}.', '부탁은 {good}에 하세요.'),
  bad: b('Ask for nothing big in {bad}.', '{bad}에는 큰 부탁을 하지 마세요.'),
} as const

export const YEAR_MONEY = {
  good: b('Good in {when}.', '{when:이} 좋아요.'),
  careful: b('Lend nothing in {when}.', '{when}에는 빌려주지 마세요.'),
} as const
export const YEAR_LIGHT = b('Keep the days around {when} light.', '{when} 무렵은 가볍게 두세요.')
export const YEAR_LIGHT_NONE = b('No week of the year weighs on you.', '크게 힘든 주는 없어요.')
