/**
 * How somebody argues, by the sign of Mars: what sets it off, what ends it, what is said, and what
 * the other one hears. All of it is our own rule, and "How we know" says so.
 */
import type { Sign, SkyElement } from '../facts/sky'
import type { Row } from './fill'

export interface End {
  any: Row
  young?: Row
}

/** One way it begins. {N} is the one it sets off, {O} the other one. */
export interface Beginning {
  /** After "It starts when ...". The Korean ends in 때, so that 시작돼요 or 도요 can follow. */
  when: Row
  /** Goes ahead or settles it in this scene, while the other one is behind or lets it happen. */
  ahead?: 'N' | 'O'
  /** Doesn't ask, or doesn't notice. */
  careless?: 'O'
  /** Somebody jokes here. One joke a report is enough. */
  about?: 'joke'
  /** Said by {O} to {N}, about exactly this scene. */
  ends: readonly End[]
}

export interface Temper {
  /**
   * Two of them or more say neither who goes ahead nor who doesn't ask. So there is always one that
   * fits the rest of the report, even when both people have Mars in this sign.
   */
  beginnings: readonly Beginning[]
  /** Several ways to say it. What the other one hears fits each of them. */
  says: readonly Row[]
  /** By the kind of sign the listener's Mars is in: three things to hear in the same sentence. */
  heardBy: Readonly<Record<SkyElement, readonly [Row, Row, Row]>>
}

/**
 * Whose sentence goes on the picture, by the sign of Mars of the one who says it. Everybody has said
 * "It's fine" and "I'll just do it myself". "It was a joke" needs the joke.
 */
export const CLEAR_TO_STRANGERS: readonly Sign[] = [
  'Virgo',
  'Cancer',
  'Scorpio',
  'Pisces',
  'Capricorn',
  'Leo',
  'Libra',
  'Taurus',
  'Aries',
  'Aquarius',
  'Gemini',
  'Sagittarius',
]

export const TEMPER: Readonly<Record<Sign, Temper>> = {
  Aries: {
    beginnings: [
      {
        when: [
          '{N} is at the door and {O} is still looking for shoes',
          '{N}은 문 앞에 서 있는데 {O}은 아직 신발을 찾고 있을 때',
        ],
        ahead: 'N',
        ends: [
          { any: ['I’m ready now. Let’s go.', '나 준비됐어. 가자.'] },
          {
            any: ['Shoes are on. You drive.', '신발 신었어. 운전은 네가 해.'],
            young: ['Shoes are on. You lead the way.', '신발 신었어. 앞장서.'],
          },
        ],
      },
      {
        when: [
          '{N} is in the middle of it and {O} says, “Can we do this later?”',
          '{N}이 한창 얘기하는데 {O}이 “나중에 하면 안 돼?” 할 때',
        ],
        ends: [{ any: ['Not later. Now. I’m listening.', '나중 말고 지금 하자. 듣고 있어.'] }],
      },
      {
        when: ['{O} tells {N} to calm down', '{O}이 {N}에게 “진정해” 할 때'],
        ends: [
          {
            any: [
              'Okay, that never helps. I’m all ears.',
              '그래, 그 말은 도움이 안 되지. 이제 듣기만 할게.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} is starving and {O} reads the whole menu out loud',
          '{N}은 배가 고픈데 {O}이 메뉴판을 처음부터 끝까지 읽을 때',
        ],
        ends: [
          {
            any: ['Order now. I’ll have what you’re having.', '지금 시켜. 난 너랑 같은 거 먹을게.'],
          },
        ],
      },
      {
        when: [
          '{O} said, “I’ll call you,” and the phone stays quiet',
          '{O}이 “전화할게” 해 놓고 전화가 없을 때',
        ],
        ends: [
          {
            any: ['I said I’d call. This is me, calling.', '전화한다고 했잖아. 그래서 지금 했어.'],
          },
        ],
      },
    ],
    says: [
      ['Can we just decide?', '그냥 좀 정하자.'],
      ['Just pick one.', '그냥 하나 골라.'],
      ['We’ve been at this for an hour.', '벌써 한 시간째야.'],
      ['Okay, so what’s it going to be?', '그래서 뭘로 할 건데?'],
      ['Let’s just go with the first one.', '그냥 첫 번째 걸로 하자.'],
    ],
    heardBy: {
      fire: [
        ['You’re too slow.', '넌 너무 느려.'],
        ['Hurry up.', '빨리 좀 해.'],
        ['Then I’ll pick.', '그럼 내가 고른다.'],
      ],
      earth: [
        ['Your opinion is taking too long.', '네 의견은 너무 오래 걸려.'],
        ['You think too much.', '넌 생각이 너무 많아.'],
        ['Nobody asked for the details.', '자세한 건 아무도 안 물어봤어.'],
      ],
      air: [
        ['I don’t want to hear why.', '이유는 듣기 싫어.'],
        ['Stop asking questions.', '질문 좀 그만해.'],
        ['Skip to the end.', '결론만 말해.'],
      ],
      water: [
        ['You’re in my way.', '네가 걸리적거려.'],
        ['I’m tired of waiting for you.', '너 기다리기 지쳤어.'],
        ['It doesn’t matter what you want.', '네가 뭘 원하는지는 안 중요해.'],
      ],
    },
  },
  Taurus: {
    beginnings: [
      {
        when: ['{O} asks {N}, “Is it done yet?”', '{O}이 {N}에게 “아직이야?” 하고 물을 때'],
        ahead: 'O',
        ends: [
          { any: ['No rush. Tell me when you’re done.', '천천히 해. 다 되면 말해 줘.'] },
          { any: ['Take your time. I’ll bring you a snack.', '시간 걸려도 돼. 간식 가져다줄게.'] },
        ],
      },
      {
        when: [
          '{N} saved the last slice and {O} ate it',
          '{N}이 남겨 둔 마지막 한 조각을 {O}이 먹었을 때',
        ],
        ends: [
          { any: ['It was me. I got you a whole new one.', '내가 먹었어. 새로 한 판 사 왔어.'] },
        ],
      },
      {
        when: ['{O} calls {N} stubborn', '{O}이 {N}에게 고집이 세다고 할 때'],
        ends: [
          {
            any: [
              'You’re not stubborn. You’re sure. I take it back.',
              '고집이 아니라 확신이지. 그 말 취소할게.',
            ],
          },
        ],
      },
      {
        when: ['{O} moves {N}’s chair', '{O}이 {N}의 의자를 옮겨 놨을 때'],
        ends: [
          {
            any: [
              'Your chair is back where it was. I won’t touch it again.',
              '의자 원래 자리에 갖다 놨어. 이제 안 건드릴게.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} says, “Just try it,” for the third time',
          '{O}이 “한 번만 먹어 봐”를 세 번째 할 때',
        ],
        ends: [
          { any: ['You don’t have to try it. More for me.', '안 먹어도 돼. 내가 다 먹을게.'] },
        ],
      },
    ],
    says: [
      ['I said what I said.', '난 분명히 말했어.'],
      ['I’m not changing my mind.', '난 생각 안 바꿔.'],
      ['The answer is still no.', '안 된다니까.'],
      ['Ask me again. Same answer.', '또 물어봐. 대답은 똑같아.'],
      ['I gave you my answer.', '대답은 이미 했어.'],
    ],
    heardBy: {
      fire: [
        ['I’m not moving on this.', '이건 못 비켜.'],
        ['Go ahead and push. Nothing happens.', '어디 밀어 봐. 꿈쩍도 안 해.'],
        ['You’ll get tired before I do.', '나보다 네가 먼저 지칠걸.'],
      ],
      earth: [
        ['This will take all week.', '이거 일주일 가겠네.'],
        ['Don’t even try.', '설득할 생각도 하지 마.'],
        ['Then we do it my way.', '그럼 내 방식대로 하는 거야.'],
      ],
      air: [
        ['There’s nothing to discuss.', '얘기할 것 없어.'],
        ['Your reasons don’t count.', '네 이유는 소용없어.'],
        ['Talk all you want.', '실컷 떠들어 봐.'],
      ],
      water: [
        ['Your feelings don’t change it.', '네 기분이 어떻든 안 바뀌어.'],
        ['Don’t make this about you.', '네 얘기로 만들지 마.'],
        ['You’re on your own.', '네 일은 네가 알아서 해.'],
      ],
    },
  },
  Gemini: {
    beginnings: [
      {
        when: [
          '{N} tells a story and {O} looks at a phone',
          '{N}이 얘기하는데 {O}이 휴대폰을 볼 때',
        ],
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
      {
        when: ['{N} asks why and {O} says, “Because.”', '{N}이 왜냐고 묻는데 {O}이 “그냥” 할 때'],
        ends: [
          {
            any: [
              'That wasn’t an answer. Here’s the real one.',
              '그건 대답이 아니었어. 진짜 이유 말해 줄게.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} gives away the end of {N}’s story',
          '{N}이 하는 얘기의 결말을 {O}이 먼저 말해 버릴 때',
        ],
        ends: [
          {
            any: [
              'I ruined your ending. Tell me another one.',
              '내가 결말을 망쳤네. 다른 얘기 하나 해 줘.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} has big news and {O} says, “You told me.”',
          '{N}이 신나서 얘기하는데 {O}이 “그거 들었어” 할 때',
        ],
        ends: [
          {
            any: [
              'Tell it again anyway. I like the middle part.',
              '그래도 또 해 줘. 난 중간이 제일 좋더라.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} says, “It’s a long story,” and stops there',
          '{O}이 “얘기하자면 길어” 하고는 입을 닫을 때',
        ],
        ends: [
          {
            any: [
              'Okay, the long story. Do you have an hour?',
              '알았어, 긴 얘기 해 줄게. 한 시간 있어?',
            ],
          },
        ],
      },
    ],
    says: [
      ['That’s not what I said.', '내 말은 그게 아니잖아.'],
      ['Those weren’t my words.', '난 그렇게 말 안 했어.'],
      ['I never said that.', '내가 언제 그랬어?'],
      ['You’re mixing up two things.', '너 지금 두 가지를 섞고 있어.'],
      ['Read it again. I didn’t write that.', '다시 읽어 봐. 그렇게 안 썼어.'],
    ],
    heardBy: {
      fire: [
        ['I can do this all night.', '나 이거 밤새 할 수 있어.'],
        ['You don’t listen.', '넌 제대로 안 들어.'],
        ['You can’t win this with words.', '말로는 나 못 이겨.'],
      ],
      earth: [
        ['You got it wrong, word for word.', '네가 한마디 한마디 다 틀렸어.'],
        ['I’ll say it differently tomorrow, too.', '내일은 또 다르게 말할 거야.'],
        ['Next time, write it down.', '다음엔 적어 놔.'],
      ],
      air: [
        ['Let’s go again from the top.', '처음부터 다시 하자.'],
        ['One of us has a bad memory.', '둘 중 한 명은 기억력이 나빠.'],
        ['You’re twisting it.', '네가 말을 비틀고 있어.'],
      ],
      water: [
        ['You made that up.', '네가 지어낸 거야.'],
        ['You’re too sensitive.', '네가 예민한 거야.'],
        ['You heard what you wanted to hear.', '네가 듣고 싶은 대로 들었네.'],
      ],
    },
  },
  Cancer: {
    beginnings: [
      {
        when: ['{N} gets a flat “sure” from {O}', '{N}에게 {O}의 시큰둥한 “그래”가 돌아올 때'],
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
      {
        when: [
          '{N} cooks and {O} says, “I already ate.”',
          '{N}이 밥을 해 놨는데 {O}이 “나 먹고 왔어” 할 때',
        ],
        ends: [{ any: ['I’m hungry again. Is there any left?', '다시 배고파졌어. 남은 거 있어?'] }],
      },
      {
        when: [
          '{N} saves a seat and {O} sits somewhere else',
          '{N}이 자리를 맡아 놨는데 {O}이 다른 데 앉을 때',
        ],
        ends: [
          {
            any: [
              'I didn’t see that you saved it. Is it still free?',
              '맡아 놓은 줄 몰랐어. 아직 비어 있어?',
            ],
          },
        ],
      },
      {
        when: [
          '{N} asks how it was and {O} says, “Long.”',
          '{N}이 어땠냐고 묻는데 {O}이 “길었어” 하고 말 때',
        ],
        ends: [
          {
            any: [
              'It was long, and then it got funny. Sit down.',
              '길었는데, 나중엔 웃겼어. 앉아 봐, 얘기해 줄게.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} throws out the leftovers {N} was saving',
          '{N}이 아껴 둔 음식을 {O}이 버렸을 때',
        ],
        ends: [
          {
            any: [
              'I threw out your soup. A new pot is on the stove.',
              '네 국을 내가 버렸어. 지금 새로 끓이는 중이야.',
            ],
          },
        ],
      },
    ],
    says: [
      ['It’s fine.', '괜찮아.'],
      ['Really, it’s fine.', '진짜 괜찮아.'],
      ['It’s fine, go have fun.', '괜찮으니까 가서 놀아.'],
      ['No, no, I’m okay.', '아니야, 나 괜찮아.'],
      ['Don’t worry about me.', '내 걱정은 하지 마.'],
    ],
    heardBy: {
      fire: [
        ['You lost.', '네가 졌어.'],
        ['Too late now.', '이제 늦었어.'],
        ['Come back when you’re sorry.', '미안해지면 그때 와.'],
      ],
      earth: [
        ['Don’t bother.', '신경 쓰지 마.'],
        ['I’ll remember this.', '이거 기억해 둘게.'],
        ['I’ll do it alone, like always.', '늘 그랬듯이 혼자 할게.'],
      ],
      air: [
        ['Guess what you did.', '뭘 잘못했는지 맞혀 봐.'],
        ['Ask me again.', '한 번 더 물어봐.'],
        ['I’m not going to explain it.', '설명은 안 할 거야.'],
      ],
      water: [
        ['I’m not fine, and I’m keeping count.', '안 괜찮고, 다 세고 있어.'],
        ['That hurt, and I won’t say so.', '서운했는데 말은 안 할래.'],
        ['You should feel bad, too.', '너도 마음 좀 불편해 봐.'],
      ],
    },
  },
  Leo: {
    beginnings: [
      {
        when: ['{O} corrects {N} in front of people', '사람들 앞에서 {O}이 {N}의 말을 고칠 때'],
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
      {
        about: 'joke',
        when: ['{N} tells a joke and {O} explains it', '{N}이 농담했는데 {O}이 진지하게 설명할 때'],
        ends: [
          { any: ['It was funny. Next time I’ll just laugh.', '재밌었어. 다음엔 그냥 웃을게.'] },
        ],
      },
      {
        when: [
          '{N} has a new haircut and {O} says nothing',
          '{N}이 머리를 새로 했는데 {O}이 아무 말도 안 할 때',
        ],
        careless: 'O',
        ends: [
          {
            any: [
              'Your hair looks great. I should have said it at the door.',
              '머리 진짜 잘됐다. 보자마자 말할걸 그랬어.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} cooks for everybody and {O} reaches for the salt',
          '{N}이 다 같이 먹을 걸 만들었는데 {O}이 소금부터 찾을 때',
        ],
        ends: [
          {
            any: ['I put the salt away. Can I have seconds?', '소금 치웠어. 한 그릇 더 먹어도 돼?'],
          },
        ],
      },
      {
        when: [
          '{O} tells the story and leaves out {N}',
          '{O}이 그 얘기를 하면서 {N}을 쏙 빼놓을 때',
        ],
        ends: [
          {
            any: [
              'It was your idea. I went back and told them.',
              '그거 네 생각이었잖아. 다시 가서 다들한테 말했어.',
            ],
          },
        ],
      },
    ],
    says: [
      ['After everything I did today?', '오늘 내가 한 게 얼만데?'],
      ['Did anybody see what I did today?', '오늘 내가 뭘 했는지 누가 보기는 했어?'],
      ['And who did all of this?', '이거 다 누가 했는데?'],
      ['Do you know how long that took me?', '그거 하는 데 얼마나 걸렸는지 알아?'],
      ['I’ve been on my feet all day.', '나 하루 종일 서 있었어.'],
    ],
    heardBy: {
      fire: [
        ['I did more than you.', '내가 너보다 많이 했어.'],
        ['Look at me, not at you.', '너 말고 나 좀 봐.'],
        ['A thank-you would be nice.', '고맙다는 말은 어디 갔어?'],
      ],
      earth: [
        ['You didn’t even notice.', '넌 알아채지도 못했네.'],
        ['You owe me.', '넌 나한테 빚졌어.'],
        ['What did you do, exactly?', '넌 정확히 뭘 했는데?'],
      ],
      air: [
        ['Now clap.', '이제 박수 쳐.'],
        ['Let’s talk about me now.', '이제부터 내 얘기를 하자.'],
        ['Say something nice. Right now.', '칭찬 하나 해 봐. 지금 당장.'],
      ],
      water: [
        ['You don’t care.', '넌 관심도 없구나.'],
        ['You let me down.', '너한테 서운해.'],
        ['I’m doing this all by myself.', '나만 애쓰고 있어.'],
      ],
    },
  },
  Virgo: {
    beginnings: [
      {
        when: [
          'it was {O}’s turn and {N} had to ask',
          '{O} 차례였는데 {N}이 먼저 말을 꺼내야 했을 때',
        ],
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
      {
        when: [
          '{O} says, “Good enough,” and {N} can see that it isn’t',
          '{O}은 “이 정도면 됐어” 하는데 {N}이 보기엔 아닐 때',
        ],
        ends: [
          {
            any: [
              'You’re right, it’s crooked. Hold this end for me.',
              '네 말이 맞아, 삐뚤어졌네. 이쪽 좀 잡아 줘.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} writes a list and {O} asks what’s on it',
          '{N}이 목록을 써 줬는데 {O}이 뭐라고 적었냐고 물을 때',
        ],
        ends: [
          { any: ['I read the list. All of it, even the back.', '목록 다 읽었어. 뒷면까지 전부.'] },
        ],
      },
      {
        when: ['{O} puts the good knife in the dishwasher', '{O}이 좋은 칼을 식기세척기에 넣을 때'],
        ends: [
          {
            any: [
              'I washed the good knife by hand. It’s back in its place.',
              '좋은 칼은 손으로 씻었어. 제자리에 뒀고.',
            ],
          },
        ],
      },
      {
        when: ['{O} tells {N}, “You worry too much.”', '{O}이 {N}에게 “걱정도 많다” 할 때'],
        ends: [
          {
            any: [
              'You were right to check. The window was open.',
              '확인하길 잘했어. 창문이 열려 있더라.',
            ],
          },
        ],
      },
    ],
    says: [
      ['I’ll just do it myself.', '내가 그냥 할게.'],
      ['Never mind, I’ll do it.', '됐어, 내가 할게.'],
      ['It’s quicker if I do it.', '내가 하는 게 빨라.'],
      ['Give it here, I’ll do it.', '이리 줘, 내가 할게.'],
      ['Too late, I already did it.', '늦었어, 내가 벌써 했어.'],
    ],
    heardBy: {
      fire: [
        ['You’re no help.', '넌 도움이 안 돼.'],
        ['You’d only break it.', '네가 하면 망가뜨려.'],
        ['Get out of the way.', '저리 비켜 봐.'],
      ],
      earth: [
        ['You did it wrong.', '네가 한 건 틀렸어.'],
        ['You’d only make more work.', '네가 하면 일만 늘어.'],
        ['I knew you’d forget.', '잊어버릴 줄 알았어.'],
      ],
      air: [
        ['There’s one right way, and it’s mine.', '맞는 방법은 하나, 내 방법이야.'],
        ['Don’t ask. Just watch.', '묻지 말고 보기만 해.'],
        ['Explaining it to you takes longer.', '너한테 설명하는 게 더 오래 걸려.'],
      ],
      water: [
        ['I don’t need you.', '너 없어도 돼.'],
        ['I can’t count on you.', '넌 못 믿겠어.'],
        ['You’re one more thing on my list.', '너까지 내 할 일이야.'],
      ],
    },
  },
  Libra: {
    beginnings: [
      {
        when: ['{O} plans Sunday without {N}', '{O}이 {N}에게 묻지 않고 일요일 약속을 잡을 때'],
        ahead: 'O',
        careless: 'O',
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
      {
        when: [
          '{N} asks, “Thai or pizza?” and {O} says, “I don’t care.”',
          '{N}이 “태국 음식? 피자?” 하고 묻는데 {O}이 “아무거나” 할 때',
        ],
        ahead: 'N',
        ends: [
          {
            any: [
              'I do care. Thai. Thanks for asking.',
              '아무거나 아니야. 태국 음식. 물어봐 줘서 고마워.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} says sorry first and {O} only says, “Okay.”',
          '{N}이 먼저 사과했는데 {O}이 “알았어”라고만 할 때',
        ],
        ends: [{ any: ['Half of it was me. I’m sorry, too.', '반은 내 잘못이었어. 나도 미안해.'] }],
      },
      {
        when: ['{O} takes the bigger half', '둘로 나눈 것 중에 큰 쪽을 {O}이 집을 때'],
        ends: [{ any: ['Let’s trade. Yours is smaller.', '바꾸자. 네 게 더 작아.'] }],
      },
      {
        when: ['{O} cuts {N} off for the second time', '{O}이 {N}의 말을 두 번째로 자를 때'],
        ends: [
          { any: ['I cut you off. Go on, I’ll wait.', '내가 말을 잘랐네. 계속해, 기다릴게.'] },
        ],
      },
      {
        when: [
          '{N} asks, “Which shirt?” and {O} says, “Both.”',
          '{N}이 “어느 셔츠?” 하고 묻는데 {O}이 “둘 다” 할 때',
        ],
        ends: [
          { any: ['The blue one. This time I really looked.', '파란 거. 이번엔 제대로 봤어.'] },
        ],
      },
    ],
    says: [
      ['Let’s be fair about this.', '공평하게 얘기해 보자.'],
      ['I’m only trying to be fair.', '난 그냥 공평하려는 거야.'],
      ['Let’s hear both sides.', '양쪽 얘기 다 들어 보자.'],
      ['That’s not really fair, is it?', '그건 좀 불공평하지 않아?'],
      ['I can see both sides here.', '난 양쪽 다 이해가 가.'],
    ],
    heardBy: {
      fire: [
        ['You’re wrong, but politely.', '네가 틀렸어, 예의 바르게 말하면.'],
        ['Lower your voice.', '목소리 좀 낮춰.'],
        ['You went too far.', '네가 너무 나갔어.'],
      ],
      earth: [
        ['I’m not on anybody’s side. Not even yours.', '난 누구 편도 아니야. 네 편도 아니고.'],
        ['I won’t tell you what I think.', '내 생각은 말 안 할래.'],
        ['You’re not being fair.', '넌 지금 공평하지 않아.'],
      ],
      air: [
        ['I prepared for this.', '나 이거 준비해 왔어.'],
        ['Let me correct you.', '내가 바로잡아 줄게.'],
        ['I’m winning on points.', '점수로는 내가 이기고 있어.'],
      ],
      water: [
        ['You’re being dramatic.', '네가 유난이야.'],
        ['Your feelings don’t count here.', '네 기분은 지금 상관없어.'],
        ['Calm down first.', '일단 진정해.'],
      ],
    },
  },
  Scorpio: {
    beginnings: [
      {
        when: [
          '{N} hears {O}’s news from somebody else',
          '{N}이 {O}의 소식을 다른 사람에게 먼저 들을 때',
        ],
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
      {
        when: [
          '{O} laughs at a message and says, “Never mind.”',
          '{O}이 메시지를 보고 웃더니 “아무것도 아냐” 할 때',
        ],
        ends: [{ any: ['Here, read it. It’s the dog video.', '자, 봐. 그 강아지 영상이야.'] }],
      },
      {
        when: [
          '{O} repeats something {N} only told {O}',
          '{N}이 {O}에게만 한 말을 {O}이 남에게 할 때',
        ],
        ends: [
          {
            any: [
              'That was yours to tell, not mine. It won’t happen again.',
              '그건 네가 할 얘기였어. 다시는 안 그럴게.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} says, “I’ll tell you later,” and doesn’t',
          '{O}이 “이따 말해 줄게” 하고는 말을 안 할 때',
        ],
        ends: [
          {
            any: ['It’s later now. Here’s what happened.', '지금이 그 이따야. 무슨 일이 있었냐면.'],
          },
        ],
      },
      {
        when: [
          '{N} remembers what {O} promised and {O} doesn’t',
          '{O}이 한 약속을 {N}만 기억하고 있을 때',
        ],
        ends: [
          {
            any: [
              'I promised you that in May. I’m doing it now.',
              '그거 오월에 약속했지. 지금 할게.',
            ],
          },
        ],
      },
    ],
    says: [
      ['Nothing. Why?', '아무것도 아니야. 왜?'],
      ['Nothing’s wrong.', '아무 일 없어.'],
      ['I’m not mad.', '나 화 안 났어.'],
      ['It’s nothing.', '별거 아니야.'],
      ['Forget I said anything.', '내가 한 말 잊어버려.'],
    ],
    heardBy: {
      fire: [
        ['Drop it.', '그만 물어봐.'],
        ['You’ll find out soon enough.', '곧 알게 될 거야.'],
        ['I’m not telling you.', '너한텐 말 안 해.'],
      ],
      earth: [
        ['This isn’t over.', '아직 안 끝났어.'],
        ['I’m saving this for later.', '나중에 쓰려고 아껴 둘게.'],
        ['I wrote down the date.', '날짜 적어 놨어.'],
      ],
      air: [
        ['You should have noticed.', '네가 눈치챘어야지.'],
        ['Guess.', '맞혀 봐.'],
        ['Read my mind.', '내 마음 좀 읽어 봐.'],
      ],
      water: [
        ['You should know.', '네가 알아야지.'],
        ['I don’t trust you with it.', '너한테는 못 털어놓겠어.'],
        ['It’s something you did.', '네가 한 일 때문이야.'],
      ],
    },
  },
  Sagittarius: {
    beginnings: [
      {
        when: ['{O} asks {N} the same question twice', '{O}이 {N}에게 같은 걸 두 번 물을 때'],
        ends: [
          {
            any: [
              'I asked twice because I was worried, not to check on you.',
              '걱정돼서 두 번 물은 거야. 확인하려던 거 아니고.',
            ],
          },
          {
            any: [
              'I heard you the first time. Take your time.',
              '처음에 제대로 들었어. 천천히 해.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} says, “We need to talk,” and not about what',
          '{O}이 “얘기 좀 하자” 하고는 무슨 얘긴지 말 안 할 때',
        ],
        ends: [
          {
            any: [
              'It’s small, I promise. Want to walk while we talk?',
              '별거 아니야, 진짜. 걸으면서 얘기할래?',
            ],
          },
        ],
      },
      {
        when: ['{O} tells {N} to take a coat', '{O}이 {N}에게 외투 챙기라고 잔소리할 때'],
        ends: [
          {
            any: [
              'You were right, it’s warm. I’ll carry the coats.',
              '네 말이 맞네, 따뜻해. 외투는 내가 다 들게.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} wants to know exactly when {N} will be back',
          '{O}이 {N}에게 정확히 몇 시에 오냐고 할 때',
        ],
        ends: [
          { any: ['Come back when it’s over. The light will be on.', '끝나면 와. 불 켜 놓을게.'] },
        ],
      },
      {
        when: [
          '{N} says, “Let’s just walk,” and {O} makes it a plan',
          '{N}은 그냥 걷자는데 {O}이 계획을 세울 때',
        ],
        ends: [
          { any: ['No plan. Left or right, you say.', '계획 없어. 왼쪽, 오른쪽? 네가 말해.'] },
        ],
      },
    ],
    says: [
      ['It was a joke.', '농담이었어.'],
      ['I was kidding.', '장난친 거야.'],
      ['It was funny, though.', '그래도 웃기긴 했잖아.'],
      ['Relax, I’m joking.', '왜 그래, 농담인데.'],
      ['Come on, that was a little funny.', '에이, 조금은 웃겼잖아.'],
    ],
    heardBy: {
      fire: [
        ['You can’t take a joke.', '넌 농담도 못 받아.'],
        ['Lighten up.', '좀 웃어넘겨.'],
        ['I’d say it again.', '또 말하라면 또 할 거야.'],
      ],
      earth: [
        ['You should have laughed.', '네가 웃었어야지.'],
        ['I’m not sorry.', '난 안 미안해.'],
        ['I didn’t think before I said it.', '생각 안 하고 말했어.'],
      ],
      air: [
        ['You missed the point.', '넌 핵심을 놓쳤어.'],
        ['You take every word at face value.', '넌 뭐든 곧이곧대로 들어.'],
        ['I meant every word.', '사실 다 진심이었어.'],
      ],
      water: [
        ['You’re too serious.', '넌 너무 심각해.'],
        ['You get hurt too easily.', '넌 너무 쉽게 서운해해.'],
        ['I was laughing at you.', '너를 보고 웃은 거야.'],
      ],
    },
  },
  Capricorn: {
    beginnings: [
      {
        when: ['{N} is on time and {O} isn’t', '{N}은 제때 왔는데 {O}이 늦을 때'],
        ahead: 'N',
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
      {
        when: ['{O} forgets what you two agreed on', '둘이 정해 놓은 걸 {O}이 잊어버렸을 때'],
        ends: [
          {
            any: [
              'You’re right, we said Thursday. Thursday it is.',
              '맞아, 목요일이라고 했지. 목요일로 하자.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} carries all the bags and {O} carries the keys',
          '{N}이 짐을 다 들었는데 {O}은 열쇠만 들고 있을 때',
        ],
        ends: [
          {
            any: [
              'Give me the heavy one. And then sit down.',
              '무거운 거 이리 줘. 그리고 좀 앉아 있어.',
            ],
          },
        ],
      },
      {
        when: [
          '{O} says, “Tomorrow,” and it was tomorrow yesterday, too',
          '{O}이 “내일 할게”를 어제도 하고 오늘도 할 때',
        ],
        ends: [{ any: ['It’s done. Go and look.', '다 했어. 가서 봐.'] }],
      },
      {
        when: ['{O} laughs at {N}’s calendar', '{O}이 {N}의 달력을 보고 웃을 때'],
        ends: [{ any: ['Put me in the calendar. In pen.', '나도 네 달력에 적어 줘. 볼펜으로.'] }],
      },
    ],
    says: [
      ['We talked about this.', '이거 얘기했잖아.'],
      ['We already settled this.', '그거 벌써 정했잖아.'],
      ['I told you last week.', '지난주에 말했잖아.'],
      ['It’s been on the calendar for weeks.', '몇 주 전부터 달력에 적혀 있잖아.'],
      ['We agreed on this.', '그러기로 했잖아.'],
    ],
    heardBy: {
      fire: [
        ['You forgot again.', '또 잊어버렸네.'],
        ['You don’t get a vote anymore.', '이제 네 의견은 안 들어.'],
        ['You’re wasting my time.', '너 지금 내 시간 낭비하고 있어.'],
      ],
      earth: [
        ['You had one job.', '네 일은 딱 하나였어.'],
        ['You weren’t listening.', '넌 그때 안 듣고 있었어.'],
        ['I have it in writing.', '나 그거 적어 놨어.'],
      ],
      air: [
        ['This conversation is over.', '이 얘기는 끝이야.'],
        ['No new ideas, please.', '새 아이디어는 이제 그만.'],
        ['I’m in charge here.', '여기선 내가 대장이야.'],
      ],
      water: [
        ['I’m disappointed.', '너한테 실망했어.'],
        ['You make me tired.', '너 때문에 피곤해.'],
        ['I’m not saying it twice.', '두 번 말 안 해.'],
      ],
    },
  },
  Aquarius: {
    beginnings: [
      {
        when: ['{O} shows {N} how to do it', '{O}이 {N}에게 하는 법을 가르치려 들 때'],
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
      {
        when: ['{O} says, “Everybody does it that way.”', '{O}이 “다들 그렇게 해” 할 때'],
        ends: [
          {
            any: [
              'Forget everybody. How would you do it?',
              '다들 그러든 말든. 너라면 어떻게 할래?',
            ],
          },
        ],
      },
      {
        when: ['{O} tells {N}, “You always say that.”', '{O}이 {N}에게 “넌 맨날 그 소리야” 할 때'],
        ends: [{ any: ['Not always. This one was new.', '맨날은 아니지. 이번 건 처음 들었어.'] }],
      },
      {
        when: ['{O} tells {N}, “Be serious.”', '{O}이 {N}에게 “진지하게 좀 해” 할 때'],
        ends: [
          {
            any: [
              'Okay, the strange version. I want all of it.',
              '좋아, 그 이상한 버전으로. 끝까지 들을래.',
            ],
          },
        ],
      },
      {
        when: ['{O} tidies {N}’s desk', '{O}이 {N}의 책상을 정리해 놨을 때'],
        ends: [
          {
            any: [
              'I put it all back, even the thing with the wires.',
              '다 원래대로 해 놨어. 전선 달린 그것도.',
            ],
          },
        ],
      },
    ],
    says: [
      ['That makes no sense.', '그건 말이 안 돼.'],
      ['That’s not how it works.', '그건 그렇게 하는 게 아니야.'],
      ['Actually, that’s wrong.', '사실 그건 틀렸어.'],
      ['There’s a better way to do this.', '더 나은 방법이 있어.'],
      ['Why would anybody do it like that?', '누가 그걸 그렇게 해?'],
    ],
    heardBy: {
      fire: [
        ['You’re loud, so you lose.', '목소리 컸으니까 네가 졌어.'],
        ['You didn’t think.', '넌 생각을 안 했어.'],
        ['I’m smarter than you.', '내가 너보다 똑똑해.'],
      ],
      earth: [
        ['I stopped at your first sentence.', '네 첫마디에서 듣기를 멈췄어.'],
        ['Your way is from last century.', '네 방식은 지난 세기 거야.'],
        ['I’ll explain it slowly.', '내가 천천히 설명해 줄게.'],
      ],
      air: [
        ['I stopped listening.', '이제 안 들을래.'],
        ['Try again, with facts.', '근거를 대서 다시 말해 봐.'],
        ['My argument is better.', '내 논리가 더 좋아.'],
      ],
      water: [
        ['You feel too much.', '넌 감정이 너무 많아.'],
        ['I don’t get you at all.', '널 도무지 모르겠어.'],
        ['Feelings aren’t a reason.', '기분은 이유가 안 돼.'],
      ],
    },
  },
  Pisces: {
    beginnings: [
      {
        when: [
          '{O} picks without noticing that {N} went quiet',
          '{N}이 말이 없어진 걸 모르고 {O}이 정해 버릴 때',
        ],
        ahead: 'O',
        careless: 'O',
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
      {
        when: [
          '{N} says, “It’s fine,” and {O} believes it',
          '{N}이 “괜찮아” 했는데 {O}이 그 말을 믿을 때',
        ],
        careless: 'O',
        ends: [{ any: ['You said it’s fine. Is it?', '괜찮다고 했잖아. 진짜 괜찮아?'] }],
      },
      {
        about: 'joke',
        when: [
          '{O} makes a joke of it and {N} doesn’t laugh',
          '{O}은 농담으로 넘기는데 {N}은 안 웃을 때',
        ],
        ends: [
          {
            any: [
              'Bad joke. I’m sorry. What happened?',
              '농담할 때가 아니었네. 미안해. 무슨 일이야?',
            ],
          },
        ],
      },
      {
        when: [
          '{O} talks through the sad part of {N}’s movie',
          '{N}이 보던 영화의 슬픈 장면에서 {O}이 말을 걸 때',
        ],
        ends: [
          {
            any: [
              'Play it again from the start. I’ll be quiet this time.',
              '처음부터 다시 보자. 이번엔 조용히 있을게.',
            ],
          },
        ],
      },
      {
        when: [
          '{N} is lying down and {O} turns on the big light',
          '{N}은 누워 있는데 {O}이 큰 불을 켤 때',
        ],
        ends: [{ any: ['The light’s off. Scoot over.', '불 껐어. 옆으로 좀 가 봐.'] }],
      },
      {
        when: [
          '{O} asks, “What are you thinking?” and looks at the TV',
          '{O}이 “무슨 생각 해?” 하고는 텔레비전을 볼 때',
        ],
        ends: [
          {
            any: ['The TV’s off. Now I’m really asking.', '텔레비전 껐어. 이제 진짜로 묻는 거야.'],
          },
        ],
      },
    ],
    says: [
      ['Do whatever you want.', '너 하고 싶은 대로 해.'],
      ['Suit yourself.', '마음대로 해.'],
      ['Go ahead, I don’t care.', '해, 난 상관없어.'],
      ['It doesn’t matter.', '아무래도 좋아.'],
      ['Whatever you think is best.', '네 생각대로 해.'],
    ],
    heardBy: {
      fire: [
        ['Fine. I’m out.', '됐어, 난 빠질래.'],
        ['Go, then.', '그럼 가.'],
        ['You’ll be sorry.', '후회할 거야.'],
      ],
      earth: [
        ['I won’t help.', '난 안 도와줄 거야.'],
        ['Don’t come to me when it breaks.', '망가져도 나한테 오지 마.'],
        ['Wrong answer.', '틀렸어, 다시 골라.'],
      ],
      air: [
        ['Figure out what I mean.', '무슨 뜻인지 네가 알아내.'],
        ['There was a right answer, and you missed it.', '정답이 있었는데 네가 못 맞혔어.'],
        ['Don’t do it.', '하지 마.'],
      ],
      water: [
        ['I’ve already left the room.', '난 벌써 이 방에 없어.'],
        ['You never ask what I want.', '내가 뭘 원하는지는 안 묻네.'],
        ['I’m sad, and you missed it.', '나 속상한데 넌 몰랐지.'],
      ],
    },
  },
}
