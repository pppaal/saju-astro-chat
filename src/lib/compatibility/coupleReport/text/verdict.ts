/**
 * The answer in one breath, right under the headline: is there a pull, what is easy, what is hard.
 * Every word of it comes from the same three findings as "You two, in short".
 */
import type { Attraction, Everyday, Pairing } from '../facts/easy'
import type { LetterTie } from '../facts/letterTies'
import type { WorkByStart } from './easy'
import type { Row } from './fill'

/** Couples only. {e} is the easy half, {M} the one who flirts the way the other one likes it. */
export const VERDICT_PULL: Readonly<Record<Attraction, Row>> = {
  both: ['There’s a spark on both sides, and {e}.', '서로 끌리고, {e}.'],
  one: ['There’s a spark thanks to {M}, and {e}.', '{M} 덕분에 끌림도 있고, {e}.'],
  slow: ['The spark takes a while, but {e}.', '끌림은 시간이 걸리지만, {e}.'],
}
/** Friends, and couples without four sure signs. */
export const VERDICT_NO_PULL: Row = ['{e}.', '{e}.']

/** By the birth days. {G} looks after {R}. */
export const VERDICT_BY_DAYS: Readonly<Record<LetterTie['kind'], Row>> = {
  feeds: ['{R} is in good hands with {G}', '{R}은 {G}과 있으면 든든해요'],
  holds: ['you two make a good team', '둘이 손발이 잘 맞아요'],
  match: ['you two could spend all day together', '하루 종일 같이 있어도 안 지겨워요'],
  same: ['you two are a lot alike', '둘이 참 비슷해요'],
  family: ['you two agree on what you want', '원하는 건 서로 통해요'],
  push: ['there’s always something going on', '둘이 있으면 늘 무슨 일이 생겨요'],
}

/** What is easy, by the two kinds of signs, so that two pairs with other signs read another line. */
export const VERDICT_EASY: Readonly<Record<Everyday, Readonly<Partial<Record<Pairing, Row>>>>> = {
  Mercury: {
    'fire+fire': ['you both say it straight', '둘 다 할 말은 바로 해요'],
    'earth+earth': ['a short text is all you need', '짧은 문자 하나면 통해요'],
    'air+air': ['you never run out of talk', '얘기가 끊이질 않아요'],
    'water+water': ['you two read each other well', '서로 마음을 잘 읽어요'],
    'fire+air': ['{A} never tires of {F}’s stories', '{A}은 {F}의 얘기를 지겨워하지 않아요'],
    'earth+water': ['{W} gets what {E} means', '{W}은 {E}의 말뜻을 잘 알아요'],
  },
  Venus: {
    'fire+fire': ['you both show love out loud', '둘 다 좋아하는 티를 내요'],
    'earth+earth': ['you both show love by helping', '둘 다 챙겨 주는 걸로 마음을 보여요'],
    'air+air': ['you both say what you feel', '둘 다 마음을 말로 해요'],
    'water+water': ['you both notice a bad day', '힘든 날엔 서로 알아봐요'],
    'fire+air': ['neither of you hides it', '둘 다 마음을 안 숨겨요'],
    'earth+water': ['{W} notices all that {E} does', '{W}은 {E}이 해 준 걸 다 알아봐요'],
  },
  Mars: {
    'fire+fire': ['a fight is over fast', '다퉈도 금방 끝나요'],
    'earth+earth': ['you both cool off before you talk', '다퉈도 둘 다 식힌 다음에 얘기해요'],
    'air+air': ['you talk your way out of a fight', '다퉈도 말로 풀어요'],
    'water+water': ['you both want to make up', '다퉈도 둘 다 화해하고 싶어 해요'],
    'fire+air': ['you laugh off most fights', '다퉈도 웃고 넘겨요'],
    'earth+water': ['you make up without big words', '다퉈도 긴말 없이 화해해요'],
  },
}

/** The same in the visitor's own words, for the question to the counselor. */
export const HARD_PART: Readonly<Record<Everyday | WorkByStart, Row>> = {
  Mercury: ['talking', '대화'],
  Venus: ['showing we care', '마음 표현'],
  Mars: ['arguing', '다투는 거'],
  bothGo: ['waiting', '기다리는 거'],
  nobodyMoves: ['getting off the couch', '소파에서 일어나는 거'],
  nobodyAsks: ['going first', '먼저 나서는 거'],
  oneGoes: ['getting out the door on time', '제때 나가는 거'],
}

/** When the headline has just shown it as a scene. */
export const VERDICT_WORK: Readonly<Record<Everyday | WorkByStart, Row>> = {
  Mercury: ['Talking is the hard part.', '어려운 건 대화예요.'],
  Venus: ['Showing you care is the hard part.', '어려운 건 마음 표현이에요.'],
  Mars: ['Arguing is the hard part.', '어려운 건 다툴 때예요.'],
  bothGo: ['Waiting is the hard part.', '어려운 건 기다리는 거예요.'],
  nobodyMoves: ['Getting off the couch is the hard part.', '어려운 건 소파에서 일어나는 거예요.'],
  nobodyAsks: ['Going first is the hard part.', '어려운 건 먼저 나서는 거예요.'],
  oneGoes: ['Getting out the door is the hard part.', '어려운 건 제때 나가는 거예요.'],
}

/** {d} is what the two do differently. */
export const VERDICT_HARD: Row = ['The hard part: {d}.', '다만 {d}.']

/**
 * The same by the two kinds of signs. {F} is the one with the fire sign, {E} earth, {A} air, {W}
 * water. Three wordings each: of two pairs that differ in one sign no two read the same one.
 */
export const VERDICT_DIFFERENT: Readonly<
  Record<Everyday, Readonly<Partial<Record<Pairing, readonly Row[]>>>>
> = {
  Mercury: {
    'fire+earth': [
      ['{F} gets excited, {E} asks for details', '{F}은 신나서 말하고, {E}은 꼼꼼히 물어요'],
      ['{F} talks fast, {E} thinks first', '{F}은 말이 빠르고, {E}은 생각부터 해요'],
      ['{F} jumps ahead, {E} goes step by step', '{F}은 앞서가고, {E}은 하나씩 짚어요'],
    ],
    'fire+water': [
      ['{F} says it straight, {W} takes it to heart', '{F}은 바로 말하고, {W}은 마음에 담아 둬요'],
      ['{F} wants it plain, {W} only hints', '{F}은 딱 잘라 듣고 싶고, {W}은 돌려 말해요'],
      ['{F} says it all, {W} says half of it', '{F}은 다 말하고, {W}은 반만 말해요'],
    ],
    'earth+air': [
      ['{E} wants one answer, {A} has five', '{E}은 답 하나를 원하고, {A}은 다섯 개를 말해요'],
      [
        '{E} sticks to one topic, {A} jumps around',
        '{E}은 한 얘기를 끝까지 하고, {A}은 이 얘기 저 얘기 해요',
      ],
      ['{E} wants a plan, {A} keeps it open', '{E}은 미리 정하고 싶고, {A}은 그때 가서 정해요'],
    ],
    'air+water': [
      ['{A} says everything, {W} says half of it', '{A}은 다 말하고, {W}은 반만 말해요'],
      ['{A} talks a lot, {W} leaves things out', '{A}은 말이 많고, {W}은 할 말을 남겨 둬요'],
      ['{A} says it and forgets it, {W} doesn’t', '{A}은 말하고 잊는데, {W}은 안 잊어요'],
    ],
  },
  Venus: {
    'fire+earth': [
      [
        '{F} wants sweet words, {E} gives useful help',
        '{F}은 다정한 말을 듣고 싶고, {E}은 필요한 걸 챙겨 줘요',
      ],
      [
        '{F} wants to be told, {E} would rather do something',
        '{F}은 말로 듣고 싶고, {E}은 일로 보여 줘요',
      ],
      [
        '{F} loves a surprise, {E} loves something useful',
        '{F}은 깜짝 선물이 좋고, {E}은 쓸모 있는 게 좋아요',
      ],
    ],
    'fire+water': [
      [
        '{F} shows love out loud, {W} keeps it private',
        '{F}은 좋아하는 티를 내고, {W}은 둘이 있을 때만 표현해요',
      ],
      [
        '{F} shows love in big ways, {W} in small ones',
        '{F}은 요란하게 챙겨 주고, {W}은 조용한 게 좋아요',
      ],
      [
        '{F} tells everybody about you two, {W} tells nobody',
        '{F}은 둘 얘기를 다 하고 다니고, {W}은 아무한테도 안 해요',
      ],
    ],
    'earth+air': [
      [
        '{A} says nice things, {E} would rather have help',
        '{A}은 듣기 좋은 말을 하고, {E}은 도와주는 게 더 좋아요',
      ],
      [
        '{A} says sweet things, {E} does useful ones',
        '{A}은 다정한 말을 하고, {E}은 필요한 일을 해 줘요',
      ],
      ['{A} wants a kind word, {E} lends a hand', '{A}은 말 한마디를 바라고, {E}은 일을 도와줘요'],
    ],
    'air+water': [
      [
        '{A} puts love into words, {W} stays quiet about it',
        '{A}은 말로 표현하고, {W}은 말을 아껴요',
      ],
      [
        '{A} waits for sweet words, {W} does something sweet',
        '{A}은 다정한 말을 기다리고, {W}은 말없이 챙겨 줘요',
      ],
      [
        '{A} wants love in words, {W} thinks it shows',
        '{A}은 말로 듣고 싶고, {W}은 티가 났다고 생각해요',
      ],
    ],
  },
  Mars: {
    'fire+earth': [
      ['in a fight {F} pushes, {E} digs in', '다툴 때 {F}은 몰아붙이고, {E}은 버텨요'],
      ['in a fight {F} blows up, {E} won’t budge', '다툴 때 {F}은 욱하고, {E}은 꿈쩍도 안 해요'],
      [
        'after a fight {F} is fine fast, {E} needs time',
        '다투고 나면 {F}은 금방 풀리고, {E}은 시간이 걸려요',
      ],
    ],
    'fire+water': [
      ['{W} stays hurt longer than {F} stays mad', '{F}이 화를 푼 뒤에도 {W}은 한참 서운해요'],
      [
        'after a fight {F} moves on, {W} can’t yet',
        '다투고 나면 {F}은 바로 잊고, {W}은 아직 못 잊어요',
      ],
      [
        'in a fight {F} gets loud, {W} gets hurt',
        '다툴 때 {F}은 목소리가 커지고, {W}은 상처받아요',
      ],
    ],
    'earth+air': [
      [
        'in a fight {A} keeps talking, {E} says no more',
        '다툴 때 {A}은 계속 말하고, {E}은 입을 닫아요',
      ],
      [
        'in a fight {A} tries everything, {E} won’t budge',
        '다툴 때 {A}은 별말을 다 해 보는데, {E}은 꿈쩍도 안 해요',
      ],
      [
        'in a fight {A} wants to talk it over, {E} wants it over',
        '다툴 때 {A}은 더 얘기하고 싶고, {E}은 그만하고 싶어요',
      ],
    ],
    'air+water': [
      [
        'in a fight {A} wants words, {W} wants space',
        '다툴 때 {A}은 말로 풀고 싶고, {W}은 혼자 있고 싶어요',
      ],
      [
        'after a fight {A} is fine first, {W} needs longer',
        '다투고 나면 {A}은 먼저 풀리고, {W}은 더 오래 걸려요',
      ],
      [
        'after a fight {W} needs a while alone, {A} doesn’t',
        '다투고 나면 {W}은 한동안 혼자 있고 싶고, {A}은 아니에요',
      ],
    ],
  },
}

export const VERDICT_START: Readonly<Record<WorkByStart, Row>> = {
  bothGo: ['neither of you can wait', '둘 다 기다리는 건 못해요'],
  nobodyMoves: ['neither of you gets up first', '아무도 먼저 안 일어나요'],
  nobodyAsks: ['neither of you asks first', '아무도 먼저 안 나서요'],
  oneGoes: ['{G} is ready long before {W}', '{G}은 나갈 준비가 {W}보다 훨씬 빨라요'],
}
