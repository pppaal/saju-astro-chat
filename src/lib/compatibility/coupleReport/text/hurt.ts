/**
 * "Where it can hurt": how somebody is when something hurts, and one sentence that helps. How they
 * are mad comes from Mars, how they say so from Mercury. That is an old rule, the scenes are ours.
 */
import type { SkyElement } from '../facts/sky'
import type { Row } from './fill'

/** {N} is the one it is about, {O} the other one. */
export interface Hurt {
  text: Row
  /** What {N} can say to {O}. */
  say: Row
  /** {O} doesn't see it here. */
  careless?: true
}

/**
 * `even`: Mars and Mercury are both in a quick sign (fire or air) or both in a slow one. `mixed`: one
 * is quick and the other one slow, and that is what the scene shows: a person who is up at once and
 * finds the words much later is one person, not two.
 */
export const HURT: Readonly<
  Record<SkyElement, Readonly<Record<'even' | 'mixed', readonly Hurt[]>>>
> = {
  fire: {
    even: [
      {
        text: [
          '{N} gets loud, and five minutes later it’s over. {N} just forgets to say so.',
          '{N}은 목소리가 커졌다가 오 분이면 풀려요. 풀렸다는 말만 깜빡해요.',
        ],
        say: ['I was loud. I’m done being mad. Are you?', '아까 목소리가 컸지. 난 다 풀렸어. 넌?'],
      },
      {
        text: [
          '{N} says the sharp thing first and the nice thing an hour later.',
          '{N}은 센 말을 먼저 하고, 다정한 말은 한 시간 뒤에 해요.',
        ],
        say: ['That came out too hard. Can I try again?', '말이 너무 셌어. 다시 말해도 돼?'],
      },
      {
        text: [
          '{N} says it all in one breath and hums in the shower ten minutes later.',
          '{N}은 한 번에 다 쏟아 놓고, 십 분 뒤에 콧노래를 불러요.',
        ],
        say: ['I moved on too fast. Are you okay?', '내가 너무 빨리 넘어갔지. 너는 괜찮아?'],
      },
    ],
    mixed: [
      {
        text: [
          '{N} drives over in ten minutes and needs an hour to say why.',
          '{N}은 십 분 만에 달려와 놓고, 왜 왔는지는 한 시간 뒤에 말해요.',
        ],
        say: ['I’m here. The words take a minute.', '나 왔어. 말은 조금만 기다려 줘.'],
      },
      {
        text: [
          '{N} leaves the room fast and finds the right words an hour later.',
          '{N}은 방을 휙 나가 놓고, 할 말은 한 시간 뒤에 찾아요.',
        ],
        say: ['I couldn’t say it before. Now I can.', '아까는 말이 안 나왔어. 이제 할 수 있어.'],
      },
      {
        text: [
          '{N} says, “I need some air,” and knows the reason three blocks later.',
          '{N}은 “바람 좀 쐬고 올게” 하고 나가서, 골목을 세 개나 지나서야 이유를 알아요.',
        ],
        say: ['I’m back. Now I know what it was.', '나 왔어. 뭐 때문이었는지 이제 알겠어.'],
      },
    ],
  },
  earth: {
    even: [
      {
        text: [
          '{N} gets very short and very busy. The kitchen has never been so clean.',
          '{N}은 말이 짧아지고 갑자기 바빠져요. 부엌이 그렇게 깨끗할 수가 없어요.',
        ],
        say: [
          'I’m still a little mad. Give me until tonight.',
          '아직 조금 화났어. 저녁까지만 시간 줘.',
        ],
      },
      {
        text: [
          '{N} says, “Doesn’t matter,” and still knows the date in spring.',
          '{N}은 “됐어” 해 놓고, 봄이 돼도 그 날짜를 기억해요.',
        ],
        say: [
          'Something small still bothers me. Can I tell you?',
          '작은 일 하나가 아직 걸려. 얘기해도 돼?',
        ],
      },
      {
        text: [
          '{N} says it’s fine and eats the leftovers standing up.',
          '{N}은 괜찮다면서 남은 밥을 부엌에 서서 먹어요.',
        ],
        say: ['It’s not fine. Sit with me?', '안 괜찮아. 옆에 좀 앉아 줘.'],
      },
    ],
    mixed: [
      {
        text: [
          '{N} says it right away and is still chewing on it two days later.',
          '{N}은 바로 말해 놓고도, 이틀 뒤까지 그 일을 곱씹어요.',
        ],
        say: ['We talked about it, and I’m not over it yet.', '얘기는 했는데, 나 아직 덜 풀렸어.'],
      },
      {
        text: [
          '{N} talks it all through and stays mad until after the weekend.',
          '{N}은 말로는 다 풀어 놓고, 마음은 주말이 지나야 풀려요.',
        ],
        say: [
          'You did nothing new. I’m just slow at this.',
          '네가 또 뭘 한 건 아니야. 난 푸는 게 느려.',
        ],
      },
      {
        text: [
          '{N} says, “We’re good,” and puts the mug down a little too hard.',
          '{N}은 “이제 다 풀렸어” 하면서 컵을 조금 세게 내려놔요.',
        ],
        say: [
          'We’re done talking. I’m not done being mad.',
          '얘기는 끝났는데, 화는 아직 안 끝났어.',
        ],
      },
    ],
  },
  air: {
    even: [
      {
        text: [
          '{N} gives five good reasons. That it hurt isn’t one of them.',
          '{N}은 이유를 다섯 가지 대요. 서운했다는 말은 거기 없어요.',
        ],
        say: ['Forget the reasons. It hurt.', '이유는 다 됐고, 서운했어.'],
      },
      {
        text: [
          '{N} makes a joke, then a point, then another point. It was never about that.',
          '{N}은 농담하고, 따지고, 또 따져요. 사실은 그 얘기가 아니에요.',
        ],
        say: [
          'I don’t want to be right. I want us to be good.',
          '이기려는 거 아니야. 잘 지내고 싶어.',
        ],
      },
      {
        text: [
          '{N} wants to talk about it now, before anybody’s coat is off.',
          '{N}은 외투도 벗기 전에 지금 얘기하자고 해요.',
        ],
        say: [
          'It can wait until we sit down. Just not until next week.',
          '앉아서 얘기해도 돼. 다음 주로 미루지만 말자.',
        ],
      },
    ],
    mixed: [
      {
        text: [
          '{N} argues every point, and the one that hurt comes last, at the door.',
          '{N}은 하나하나 다 따지고, 정작 서운한 건 나가면서 말해요.',
        ],
        say: ['Wait, I left out the real one.', '잠깐, 진짜 하고 싶은 말을 빼먹었어.'],
      },
      {
        text: [
          '{N} has an answer to everything, except to “What’s wrong?”',
          '{N}은 뭐든 바로 대답해요. “왜 그래?”만 빼고요.',
        ],
        say: ['I don’t know yet. Ask me after dinner.', '아직 모르겠어. 저녁 먹고 물어봐 줘.'],
      },
      {
        text: [
          '{N} wins the argument and then can’t sleep, because nobody said sorry.',
          '{N}은 말싸움에서 이겨 놓고 잠을 못 자요. 미안하다는 말을 아무도 안 했거든요.',
        ],
        say: ['I won, and it doesn’t feel good. I’m sorry.', '이겼는데 기분이 별로야. 미안해.'],
      },
    ],
  },
  water: {
    even: [
      {
        text: [
          '{N} goes quiet and thinks {O} can tell. {O} can’t.',
          '{N}은 말이 없어지고, {O}이 알 거라고 생각해요. {O}은 몰라요.',
        ],
        say: ['I need an hour, and then I’ll tell you.', '한 시간만 줘. 그다음에 말할게.'],
        careless: true,
      },
      {
        text: [
          '{N} says it’s okay and waits for somebody to ask again.',
          '{N}은 괜찮다고 해 놓고, 누가 한 번 더 물어봐 주길 기다려요.',
        ],
        say: ['It wasn’t okay. Ask me again?', '사실 안 괜찮았어. 다시 물어봐 줄래?'],
      },
      {
        text: [
          '{N} says, “I’m just tired.” It isn’t that.',
          '{N}은 “그냥 피곤해서 그래” 해요. 피곤해서가 아니에요.',
        ],
        say: ['I’m not tired. I’m hurt.', '피곤한 거 아니야. 서운한 거야.'],
      },
    ],
    mixed: [
      {
        text: [
          '{N} talks about everything, except the thing that hurt.',
          '{N}은 이 얘기 저 얘기 다 해요. 서운한 얘기만 빼고요.',
        ],
        say: ['I left something out. I was hurt.', '하나 빼먹었어. 나 서운했어.'],
      },
      {
        text: [
          '{N} says, “All good,” a little too fast, and means it on Friday.',
          '{N}은 “다 괜찮아”를 너무 빨리 말해요. 진짜 괜찮은 건 금요일쯤이고요.',
        ],
        say: ['I said that too fast. It did hurt.', '너무 빨리 대답했어. 사실 서운했어.'],
      },
      {
        text: [
          '{N} laughs along at dinner and says on Sunday that it wasn’t funny.',
          '{N}은 저녁 자리에서는 같이 웃고, 일요일에야 하나도 안 웃겼다고 해요.',
        ],
        say: ['I laughed, but it got to me.', '웃기는 했는데, 계속 마음에 걸렸어.'],
      },
    ],
  },
}

/** {K} and {L}: the kind of sign Mars stands in, from SIGN_KIND. The signs themselves are one tap away. */
export const WHY_HURT = {
  two: [
    'Why: Mars, the planet of temper, is in {K} for {A} and in {L} for {B}.',
    '근거: 욱하는 마음의 별 화성이 {A}은 {K}, {B}은 {L}에 있어요.',
  ],
  same: [
    'Why: Mars, the planet of temper, is in {K} for both of you.',
    '근거: 욱하는 마음의 별 화성이 두 사람 다 {K}에 있어요.',
  ],
} as const satisfies Record<string, Row>

export const SIGN_KIND: Readonly<Record<SkyElement, Row>> = {
  fire: ['a fire sign', '불의 별자리'],
  earth: ['an earth sign', '흙의 별자리'],
  air: ['an air sign', '공기의 별자리'],
  water: ['a water sign', '물의 별자리'],
}

export const HOW_HURT = {
  /** {S} and {T}: Mars and Mercury of {A}. {U} and {V}: of {B}. */
  both: [
    'Mars is how somebody gets mad, Mercury is how they say it. {A} has Mars in {S} and Mercury in {T}. {B} has Mars in {U} and Mercury in {V}. Fire and air signs are quick, earth and water signs take longer.',
    '화성은 화내는 법, 수성은 말하는 법이에요. {A}은 화성이 {S}, 수성이 {T}예요. {B}은 화성이 {U}, 수성이 {V}예요. 불과 공기의 별자리는 빠르고, 흙과 물의 별자리는 오래 걸려요.',
  ],
  /** Mercury changed signs on one of the birthdays. */
  mars: [
    'Mars is how somebody gets mad. {A} has Mars in {S}. {B} has Mars in {U}. Fire and air signs are quick, earth and water signs take longer.',
    '화성은 화내는 법이에요. {A}은 화성이 {S}, {B}은 화성이 {U}예요. 불과 공기의 별자리는 빠르고, 흙과 물의 별자리는 오래 걸려요.',
  ],
} as const satisfies Record<string, Row>
