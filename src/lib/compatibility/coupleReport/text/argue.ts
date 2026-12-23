/**
 * How somebody argues, by the sign of Mars: what sets it off, what is said, what the other one
 * hears, and the sentence that ends it. All of it is our own rule, and the page says so.
 *
 * What ends it answers what set it off for the same person, so both stand in one row here.
 */
import type { Sign, SkyElement } from '../facts/sky'
import type { Row } from './fill'

interface End {
  any: Row
  young?: Row
}

export interface Temper {
  /**
   * After "It starts when ...". In Korean the first of two needs another ending than the last:
   * [... 거나, ... 때].
   */
  start: { en: string; ko: readonly [or: string, when: string] }
  /** The same when both have Mars in this sign. */
  startBoth: Row
  /** Two ways to say it. What the other one hears fits both. */
  says: readonly [Row, Row]
  /** By the kind of sign the listener's Mars is in. */
  heardBy: Readonly<Record<SkyElement, Row>>
  /** When both have Mars in this sign: what the second one hears, so nobody reads a line twice. */
  heardAgain: Row
  /** Two ways to end it, both said to {N}, whom it set off, and about exactly that. */
  ends: readonly [End, End]
}

export const TEMPER: Readonly<Record<Sign, Temper>> = {
  Aries: {
    start: {
      en: '{N} is at the door and {O} is still looking for shoes',
      ko: [
        '{N}은 문 앞에 서 있는데 {O}은 아직 신발을 찾고 있거나',
        '{N}은 문 앞에 서 있는데 {O}은 아직 신발을 찾고 있을 때',
      ],
    },
    startBoth: [
      'one of you is at the door and the other is still looking for shoes',
      '한 사람은 문 앞에 서 있는데 다른 사람은 아직 신발을 찾고 있을 때',
    ],
    says: [
      ['Can we just decide?', '그냥 좀 정하자.'],
      ['Just pick one.', '그냥 하나 골라.'],
    ],
    heardBy: {
      fire: ['You’re too slow.', '넌 너무 느려.'],
      earth: ['Your opinion is taking too long.', '네 의견은 너무 오래 걸려.'],
      air: ['I don’t want to hear why.', '이유는 듣기 싫어.'],
      water: ['You’re in my way.', '네가 걸리적거려.'],
    },
    heardAgain: ['Hurry up.', '빨리 좀 해.'],
    ends: [
      { any: ['I’m ready now. Let’s go.', '나 준비됐어. 가자.'] },
      {
        any: ['Shoes are on. You drive.', '신발 신었어. 운전은 네가 해.'],
        young: ['Shoes are on. You lead the way.', '신발 신었어. 앞장서.'],
      },
    ],
  },
  Taurus: {
    start: {
      en: '{O} asks {N}, “Is it done yet?”',
      ko: ['{O}이 {N}에게 “아직이야?” 하고 묻거나', '{O}이 {N}에게 “아직이야?” 하고 물을 때'],
    },
    startBoth: ['one of you asks, “Is it done yet?”', '한 사람이 “아직이야?” 하고 물을 때'],
    says: [
      ['I said what I said.', '난 분명히 말했어.'],
      ['I’m not changing my mind.', '난 생각 안 바꿔.'],
    ],
    heardBy: {
      fire: ['I’m not moving on this.', '이건 못 비켜.'],
      earth: ['This will take all week.', '이거 일주일 가겠네.'],
      air: ['There’s nothing to discuss.', '얘기할 것 없어.'],
      water: ['Your feelings don’t change it.', '네 기분이 어떻든 안 바뀌어.'],
    },
    heardAgain: ['Don’t even try.', '설득할 생각도 하지 마.'],
    ends: [
      { any: ['No rush. Tell me when you’re done.', '천천히 해. 다 되면 말해 줘.'] },
      { any: ['Take your time. I’ll bring you a snack.', '시간 걸려도 돼. 간식 가져다줄게.'] },
    ],
  },
  Gemini: {
    start: {
      en: '{N} tells a story and {O} looks at a phone',
      ko: ['{N}이 얘기하는데 {O}이 휴대폰을 보거나', '{N}이 얘기하는데 {O}이 휴대폰을 볼 때'],
    },
    startBoth: [
      'one of you tells a story and the other looks at a phone',
      '한 사람이 얘기하는데 다른 사람이 휴대폰을 볼 때',
    ],
    says: [
      ['That’s not what I said.', '내 말은 그게 아니잖아.'],
      ['Those weren’t my words.', '난 그렇게 말 안 했어.'],
    ],
    heardBy: {
      fire: ['I can do this all night.', '나 이거 밤새 할 수 있어.'],
      earth: ['You got it wrong, word for word.', '네가 한마디 한마디 다 틀렸어.'],
      air: ['Let’s go again from the top.', '처음부터 다시 하자.'],
      water: ['You made that up.', '네가 지어낸 거야.'],
    },
    heardAgain: ['You don’t listen.', '넌 제대로 안 들어.'],
    ends: [
      {
        any: [
          'I wasn’t listening. Say it again, I am now.',
          '아까 제대로 안 들었어. 다시 말해 줘, 이제 들을게.',
        ],
      },
      {
        any: [
          'My phone is in the drawer. How did it end?',
          '휴대폰 서랍에 넣었어. 그래서 어떻게 됐는데?',
        ],
      },
    ],
  },
  Cancer: {
    start: {
      en: '{N} gets a flat “sure” from {O}',
      ko: [
        '{N}에게 {O}의 시큰둥한 “그래”가 돌아오거나',
        '{N}에게 {O}의 시큰둥한 “그래”가 돌아올 때',
      ],
    },
    startBoth: ['one of you gets a flat “sure” back', '한 사람에게 시큰둥한 “그래”가 돌아올 때'],
    says: [
      ['It’s fine.', '괜찮아.'],
      ['Really, it’s fine.', '진짜 괜찮아.'],
    ],
    heardBy: {
      fire: ['You lost.', '네가 졌어.'],
      earth: ['Don’t bother.', '신경 쓰지 마.'],
      air: ['Guess what you did.', '뭘 잘못했는지 맞혀 봐.'],
      water: ['It isn’t, and I’m keeping count.', '안 괜찮고, 다 세고 있어.'],
    },
    heardAgain: ['Ask me again.', '한 번 더 물어봐.'],
    ends: [
      {
        any: [
          'That ‘sure’ came out wrong. Tell me again.',
          '아까 그 ‘그래’, 말이 잘못 나갔어. 다시 얘기해 줘.',
        ],
      },
      {
        any: [
          'I said sure and didn’t really listen. Try me again.',
          '대답만 하고 제대로 안 들었어. 다시 말해 줘.',
        ],
      },
    ],
  },
  Leo: {
    start: {
      en: '{O} corrects {N} in front of people',
      ko: ['사람들 앞에서 {O}이 {N}의 말을 고치거나', '사람들 앞에서 {O}이 {N}의 말을 고칠 때'],
    },
    startBoth: [
      'one of you corrects the other in front of people',
      '사람들 앞에서 한 사람이 다른 사람의 말을 고칠 때',
    ],
    says: [
      ['After everything I did today?', '오늘 내가 한 게 얼만데?'],
      ['Did anybody see what I did today?', '오늘 내가 뭘 했는지 누가 보기는 했어?'],
    ],
    heardBy: {
      fire: ['I did more than you.', '내가 너보다 많이 했어.'],
      earth: ['You didn’t even notice.', '넌 알아채지도 못했네.'],
      air: ['Now clap.', '이제 박수 쳐.'],
      water: ['You don’t care.', '넌 관심도 없구나.'],
    },
    heardAgain: ['A thank-you would be nice.', '고맙다는 말은 어디 갔어?'],
    ends: [
      {
        any: [
          'I should have said that later, just to you.',
          '그 말은 나중에 너한테만 할걸 그랬어.',
        ],
      },
      {
        any: [
          'It was a better story before I opened my mouth.',
          '내가 끼어들기 전이 훨씬 재밌었어.',
        ],
      },
    ],
  },
  Virgo: {
    start: {
      en: 'it was {O}’s turn and {N} had to ask',
      ko: [
        '{O} 차례였는데 {N}이 먼저 말을 꺼내야 했거나',
        '{O} 차례였는데 {N}이 먼저 말을 꺼내야 했을 때',
      ],
    },
    startBoth: [
      'one of you forgets whose turn it is and the other has to ask',
      '한 사람이 자기 차례를 잊고 다른 사람이 먼저 말을 꺼내야 할 때',
    ],
    says: [
      ['I’ll just do it myself.', '내가 그냥 할게.'],
      ['Never mind, I’ll do it.', '됐어, 내가 할게.'],
    ],
    heardBy: {
      fire: ['You’re no help.', '넌 도움이 안 돼.'],
      earth: ['You did it wrong.', '네가 한 건 틀렸어.'],
      air: ['There’s one right way, and it’s mine.', '맞는 방법은 하나, 내 방법이야.'],
      water: ['I don’t need you.', '너 없어도 돼.'],
    },
    heardAgain: ['You’d only make more work.', '네가 하면 일만 늘어.'],
    ends: [
      { any: ['It was my turn. It’s done now.', '내 차례였어. 지금 다 해 놨어.'] },
      {
        any: [
          'You shouldn’t have to ask me. I set an alarm.',
          '네가 말 꺼내게 해서 미안해. 알람 맞춰 놨어.',
        ],
      },
    ],
  },
  Libra: {
    start: {
      en: '{O} plans Sunday without {N}',
      ko: [
        '{O}이 {N}에게 묻지 않고 일요일 약속을 잡거나',
        '{O}이 {N}에게 묻지 않고 일요일 약속을 잡을 때',
      ],
    },
    startBoth: [
      'one of you plans Sunday without the other',
      '한 사람이 묻지 않고 일요일 약속을 잡을 때',
    ],
    says: [
      ['Let’s be fair about this.', '공평하게 얘기해 보자.'],
      ['I’m only trying to be fair.', '난 그냥 공평하려는 거야.'],
    ],
    heardBy: {
      fire: ['You’re wrong, but politely.', '네가 틀렸어, 예의 바르게 말하면.'],
      earth: ['I’m not on anybody’s side. Not even yours.', '난 누구 편도 아니야. 네 편도 아니고.'],
      air: ['I prepared for this.', '나 이거 준비해 왔어.'],
      water: ['You’re being dramatic.', '네가 유난이야.'],
    },
    heardAgain: ['You’re not being fair.', '넌 지금 공평하지 않아.'],
    ends: [
      {
        any: [
          'I should have asked you first. What do you want to do Sunday?',
          '너한테 먼저 물어볼걸 그랬어. 일요일에 뭐 하고 싶어?',
        ],
      },
      {
        any: [
          'I moved it. Sunday is open, and you pick.',
          '약속 옮겼어. 일요일 비었으니까 네가 골라.',
        ],
      },
    ],
  },
  Scorpio: {
    start: {
      en: '{N} hears {O}’s news from somebody else',
      ko: [
        '{N}이 {O}의 소식을 다른 사람에게 먼저 듣거나',
        '{N}이 {O}의 소식을 다른 사람에게 먼저 들을 때',
      ],
    },
    startBoth: [
      'one of you hears the other’s news from somebody else',
      '한 사람이 상대 소식을 다른 사람에게 먼저 들을 때',
    ],
    says: [
      ['Nothing. Why?', '아무것도 아니야. 왜?'],
      ['Nothing’s wrong.', '아무 일 없어.'],
    ],
    heardBy: {
      fire: ['Drop it.', '그만 물어봐.'],
      earth: ['This isn’t over.', '아직 안 끝났어.'],
      air: ['You should have noticed.', '네가 눈치챘어야지.'],
      water: ['You should know.', '네가 알아야지.'],
    },
    heardAgain: ['Guess.', '맞혀 봐.'],
    ends: [
      {
        any: [
          'You should have heard it from me. Here’s all of it.',
          '나한테 먼저 들었어야 했는데. 처음부터 다 얘기할게.',
        ],
      },
      {
        any: [
          'From now on you hear it first. Starting with this.',
          '앞으로는 너한테 제일 먼저 말할게. 이것부터.',
        ],
      },
    ],
  },
  Sagittarius: {
    start: {
      en: '{O} asks {N} the same question twice',
      ko: ['{O}이 {N}에게 같은 걸 두 번 묻거나', '{O}이 {N}에게 같은 걸 두 번 물을 때'],
    },
    startBoth: ['one of you asks the same question twice', '한 사람이 같은 걸 두 번 물을 때'],
    says: [
      ['It was a joke.', '농담이었어.'],
      ['I was kidding.', '장난친 거야.'],
    ],
    heardBy: {
      fire: ['You can’t take a joke.', '넌 농담도 못 받아.'],
      earth: ['I’m not going to fix it.', '난 안 고칠 거야.'],
      air: ['You missed the point.', '넌 핵심을 놓쳤어.'],
      water: ['You’re too serious.', '넌 너무 심각해.'],
    },
    heardAgain: ['Lighten up.', '좀 웃어넘겨.'],
    ends: [
      {
        any: [
          'I won’t ask again. Tell me when you feel like it.',
          '더 안 물을게. 말하고 싶을 때 말해 줘.',
        ],
      },
      { any: ['Okay. I heard you the first time.', '알았어. 처음에 제대로 들었어.'] },
    ],
  },
  Capricorn: {
    start: {
      en: '{N} is on time and {O} isn’t',
      ko: ['{N}은 제때 왔는데 {O}이 늦거나', '{N}은 제때 왔는데 {O}이 늦을 때'],
    },
    startBoth: [
      'one of you is on time and the other isn’t',
      '한 사람은 제때 왔는데 다른 사람이 늦을 때',
    ],
    says: [
      ['We talked about this.', '이거 얘기했잖아.'],
      ['We already settled this.', '그거 벌써 정했잖아.'],
    ],
    heardBy: {
      fire: ['You forgot again.', '또 잊어버렸네.'],
      earth: ['You had one job.', '네 일은 딱 하나였어.'],
      air: ['This conversation is over.', '이 얘기는 끝이야.'],
      water: ['I’m disappointed.', '너한테 실망했어.'],
    },
    heardAgain: ['You weren’t listening.', '넌 그때 안 듣고 있었어.'],
    ends: [
      {
        any: [
          'You were on time and I wasn’t. Dinner’s on me.',
          '넌 제때 왔는데 내가 늦었어. 저녁은 내가 살게.',
        ],
        young: [
          'You were on time and I wasn’t. Snacks are on me.',
          '넌 제때 왔는데 내가 늦었어. 간식은 내가 살게.',
        ],
      },
      { any: ['Next time I’ll be there before you.', '다음엔 내가 먼저 와 있을게.'] },
    ],
  },
  Aquarius: {
    start: {
      en: '{O} shows {N} how to do it',
      ko: ['{O}이 {N}에게 하는 법을 가르치려 들거나', '{O}이 {N}에게 하는 법을 가르치려 들 때'],
    },
    startBoth: [
      'one of you shows the other how to do it',
      '한 사람이 다른 사람에게 하는 법을 가르치려 들 때',
    ],
    says: [
      ['That makes no sense.', '그건 말이 안 돼.'],
      ['That’s not how it works.', '그건 그렇게 하는 게 아니야.'],
    ],
    heardBy: {
      fire: ['You’re loud, so you lose.', '목소리 컸으니까 네가 졌어.'],
      earth: ['I stopped at your first sentence.', '네 첫마디에서 듣기를 멈췄어.'],
      air: ['I stopped listening.', '이제 안 들을래.'],
      water: ['You feel too much.', '넌 감정이 너무 많아.'],
    },
    heardAgain: ['Try again, with facts.', '근거를 대서 다시 말해 봐.'],
    ends: [
      {
        any: [
          'You do it your way. I’ll hold the flashlight.',
          '네 방식대로 해. 난 손전등 들고 있을게.',
        ],
      },
      { any: ['Show me how you do it. I’ll watch.', '네 방식 보여 줘. 난 보고 있을게.'] },
    ],
  },
  Pisces: {
    start: {
      en: '{O} picks without noticing that {N} went quiet',
      ko: [
        '{N}이 말이 없어진 걸 모르고 {O}이 정해 버리거나',
        '{N}이 말이 없어진 걸 모르고 {O}이 정해 버릴 때',
      ],
    },
    startBoth: [
      'one of you picks without noticing that the other went quiet',
      '상대가 말이 없어진 걸 모르고 한 사람이 정해 버릴 때',
    ],
    says: [
      ['Do whatever you want.', '너 하고 싶은 대로 해.'],
      ['Suit yourself.', '마음대로 해.'],
    ],
    heardBy: {
      fire: ['Fine. I’m out.', '됐어, 난 빠질래.'],
      earth: ['I won’t help.', '난 안 도와줄 거야.'],
      air: ['Figure out what I mean.', '무슨 뜻인지 네가 알아내.'],
      water: ['I’ve already left the room.', '난 벌써 이 방에 없어.'],
    },
    heardAgain: ['Wrong answer.', '틀렸어, 다시 골라.'],
    ends: [
      {
        any: [
          'I picked too fast. What did you really want?',
          '내가 너무 빨리 정했어. 진짜로는 뭐가 하고 싶었어?',
        ],
      },
      {
        any: [
          'You went quiet, and I missed it. Let’s start over.',
          '네가 조용해진 걸 못 봤어. 처음부터 다시 하자.',
        ],
      },
    ],
  },
}
