/**
 * How two people argue, by the signs of Mars: one small scene from the first word to the last. What
 * sets it off, the four lines and the two sentences that end it belong to one row, so every line
 * answers the one before it. All of it is our own rule, and "Where this comes from" says so.
 *
 * What a row must keep to:
 *  - "Hears" is what the other one makes of the words just said, never something about whoever hears it.
 *  - It ends with both of them: {N} says plainly what it was about, {O} says what happens now. Nobody
 *    gives in, least of all the hurt or the quiet one to the loud one.
 *  - The first sentence and what is heard may stand on the picture, where nobody knows the scene.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

/** How it goes on, by the Mars of {O}: a quick sign (fire or air) or a slow one (earth or water). */
export interface Exchange {
  /** What {O} hears instead of the first sentence. */
  hears: Row
  /** What {O} says to that. */
  back: Row
  /** What {N} hears instead. */
  heard: Row
}

/** {N} is the one it sets off, {O} the other one. */
export interface ArgueScene {
  /** After "It starts when ...". The Korean ends in 때, so that 시작돼요 can follow. */
  when: Row
  /** The first thing {N} says about it. */
  says: Row
  quick: Exchange
  slow: Exchange
  /** What {N} says and what {O} says, and then it is over. */
  end: readonly [Row, Row]
  /** Goes ahead or settles it in this scene, while the other one is behind or lets it happen. */
  ahead?: 'N' | 'O'
  /** Doesn't ask, or doesn't notice. */
  careless?: 'O'
  /** Signs of Mars that never do what {O} does here. */
  unlike?: readonly Sign[]
  /** Something two people who live together argue about. A married pair gets one of these. */
  home?: true
  /** Why this sets {N} off, where the words for the sign in MARS_GLOSS don't say it. */
  because?: Row
}

/**
 * Two of them or more say neither who goes ahead nor who doesn't notice. So there is always one that
 * fits the rest of the report. None shows a habit, only one evening: "never keeps a promise" would
 * stand against another line sooner or later.
 */
export const ARGUE_SCENES: Readonly<Record<Sign, readonly ArgueScene[]>> = {
  Aries: [
    {
      when: [
        '{N} is at the door and {O} is still looking for a shoe',
        '{N}은 문 앞에 서 있는데 {O}은 아직 신발 한 짝을 찾고 있을 때',
      ],
      unlike: ['Aries'],
      ahead: 'N',
      home: true,
      says: ['Are you coming or not?', '갈 거야, 말 거야?'],
      quick: {
        hears: ['I’m leaving without you.', '나 혼자 간다.'],
        back: ['Then go.', '그럼 먼저 가.'],
        heard: ['I’d rather stay home.', '난 집에 있는 게 더 좋아.'],
      },
      slow: {
        hears: ['You’re too slow for me.', '넌 나한테 너무 느려.'],
        back: ['Go ahead without me.', '나 빼고 가.'],
        heard: ['I never wanted to come.', '처음부터 가기 싫었어.'],
      },
      end: [
        [
          'I’m not mad. I just want to get there with you.',
          '화난 거 아냐. 너랑 같이 가고 싶어서 그래.',
        ],
        ['One minute, one shoe. Then we go.', '일 분만, 신발 한 짝만. 그럼 가자.'],
      ],
    },
    {
      when: [
        '{N} asks, “Pizza?” and {O} says, “Let me think.”',
        '{N}이 “피자?” 하고 묻는데 {O}이 “생각 좀 해 보고” 할 때',
      ],
      unlike: ['Aries'],
      home: true,
      says: ['It’s pizza, not a tattoo.', '피자잖아. 문신이 아니라.'],
      quick: {
        hears: ['You make everything hard.', '넌 뭐든 어렵게 만들어.'],
        back: ['Fine, then you pick.', '그럼 네가 정해.'],
        heard: ['I don’t care what we eat.', '뭘 먹든 상관없어.'],
      },
      slow: {
        hears: ['Your opinion takes too long.', '네 의견은 너무 오래 걸려.'],
        back: ['Get whatever you want.', '너 먹고 싶은 걸로 시켜.'],
        heard: ['Eating with you is no fun.', '너랑 먹는 거 재미없어.'],
      },
      end: [
        ['I’m hungry, that’s all. You get a vote.', '배고파서 그래. 너도 한 표 있어.'],
        ['Then I vote for pizza.', '그럼 내 한 표도 피자.'],
      ],
    },
    {
      when: [
        '{O} says, “I’ll call you right back,” and an hour goes by',
        '{O}이 “바로 다시 전화할게” 하고 한 시간이 지났을 때',
      ],
      unlike: ['Capricorn'],
      says: ['I was sitting next to the phone.', '나 전화기 옆에 앉아 있었어.'],
      quick: {
        hears: ['You’re in trouble.', '너 이제 큰일 났어.'],
        back: ['It was one hour.', '한 시간밖에 안 됐잖아.'],
        heard: ['You had nothing better to do.', '넌 어차피 할 일도 없잖아.'],
      },
      slow: {
        hears: ['I can’t count on you.', '널 못 믿겠어.'],
        back: ['I’m calling now, aren’t I?', '지금 전화했잖아.'],
        heard: ['Be glad I called at all.', '전화한 걸 고맙게 생각해.'],
      },
      end: [
        ['I wanted to talk to you, that’s why I waited.', '너랑 얘기하고 싶어서 기다린 거야.'],
        ['Next time I’ll say how long it really takes.', '다음엔 얼마나 걸릴지 제대로 말할게.'],
      ],
    },
    {
      when: ['{O} tells {N} to calm down', '{O}이 {N}에게 “진정해” 할 때'],
      because: ['heats up fast', '금방 뜨거워지는'],
      says: ['I’m perfectly calm.', '나 완전 차분한데.'],
      quick: {
        hears: ['And this is your fault.', '그리고 이건 네 탓이야.'],
        back: ['You don’t sound calm.', '전혀 안 차분해 보여.'],
        heard: ['You’re too much for me.', '넌 감당이 안 돼.'],
      },
      slow: {
        hears: ['Now I’m mad at you, too.', '이제 너한테도 화났어.'],
        back: ['I’ll wait in the kitchen.', '나 부엌에 가 있을게.'],
        heard: ['Come back when you’re nicer.', '착해지면 다시 와.'],
      },
      end: [
        [
          'I got loud because this matters to me. I’ll sit down.',
          '중요한 일이라 목소리가 커졌어. 일단 앉을게.',
        ],
        [
          'And I won’t tell you to calm down. What happened?',
          '나도 진정하란 말 안 할게. 무슨 일이었어?',
        ],
      ],
    },
  ],
  Taurus: [
    {
      when: [
        '{O} asks {N}, “Is it done yet?” for the third time',
        '{O}이 {N}에게 “아직이야?”를 세 번째 물을 때',
      ],
      unlike: ['Taurus'],
      ahead: 'O',
      home: true,
      says: ['It’s done when it’s done.', '다 되면 다 되는 거야.'],
      quick: {
        hears: ['Now it takes twice as long.', '이제 두 배로 걸릴 거야.'],
        back: ['I only asked.', '그냥 물어본 거야.'],
        heard: ['You’re slow.', '너 진짜 느리다.'],
      },
      slow: {
        hears: ['Leave me alone.', '나 좀 내버려 둬.'],
        back: ['Okay, I won’t ask again.', '알았어, 다신 안 물을게.'],
        heard: ['I’ll do it without you.', '너 없이 할게.'],
      },
      end: [
        ['Twenty more minutes. I want it to be good.', '이십 분만 더. 제대로 하고 싶어서 그래.'],
        ['Then I’ll stop asking. Call me when it’s ready.', '그럼 그만 물을게. 다 되면 불러 줘.'],
      ],
    },
    {
      when: [
        '{N} saved the last slice and {O} ate it',
        '{N}이 남겨 둔 마지막 한 조각을 {O}이 먹었을 때',
      ],
      careless: 'O',
      home: true,
      because: ['is serious about food', '먹는 일에 진심인'],
      says: ['I was saving that.', '그거 내가 아껴 둔 거야.'],
      quick: {
        hears: ['You thief.', '이 도둑아.'],
        back: ['Your name wasn’t on it.', '이름이라도 써 놓든가.'],
        heard: ['Too bad for you.', '네 사정이지.'],
      },
      slow: {
        hears: ['You only think of yourself.', '넌 너만 생각해.'],
        back: ['I didn’t know that.', '몰랐어.'],
        heard: ['You should have said so.', '미리 말을 했어야지.'],
      },
      end: [
        [
          'I’d been thinking about that slice since lunch.',
          '점심때부터 그거 먹을 생각만 했단 말이야.',
        ],
        [
          'Next time I’ll ask first. The next one is yours.',
          '다음엔 먼저 물어볼게. 다음 건 네 거야.',
        ],
      ],
    },
    {
      when: ['{O} changes the plan an hour before', '{O}이 한 시간 전에 계획을 바꾸자고 할 때'],
      unlike: ['Capricorn'],
      home: true,
      says: ['But we had a plan.', '우리 계획 있었잖아.'],
      quick: {
        hears: ['You just spoiled my day.', '너 때문에 하루 망쳤어.'],
        back: ['This one is better.', '이게 더 나아.'],
        heard: ['Your plan was boring.', '네 계획은 지루했어.'],
      },
      slow: {
        hears: ['You don’t mean what you say.', '넌 말만 해.'],
        back: ['Forget it, we’ll stay in.', '됐어, 그냥 집에 있자.'],
        heard: ['Now nobody gets anything.', '이제 둘 다 못 가.'],
      },
      end: [
        [
          'I was looking forward to it. An hour is too short for me.',
          '기대하고 있었단 말이야. 한 시간 전은 나한테 너무 급해.',
        ],
        ['Then your plan now, and mine next time.', '그럼 오늘은 네 계획, 다음엔 내 계획.'],
      ],
    },
    {
      when: [
        '{O} says, “Just try it,” and moves the plate closer',
        '{O}이 “한 입만 먹어 봐” 하면서 접시를 들이밀 때',
      ],
      because: ['doesn’t like to be pushed', '떠미는 걸 싫어하는'],
      says: ['I know what I like.', '난 내가 뭘 좋아하는지 알아.'],
      quick: {
        hears: ['Stop telling me what to eat.', '먹는 걸로 이래라저래라 하지 마.'],
        back: ['It’s one bite.', '딱 한 입이잖아.'],
        heard: ['You’re boring.', '너 참 재미없다.'],
      },
      slow: {
        hears: ['I don’t trust your taste.', '네 입맛은 못 믿겠어.'],
        back: ['More for me, then.', '그럼 내가 다 먹지 뭐.'],
        heard: ['You’re hard to please.', '너는 참 까다로워.'],
      },
      end: [
        [
          'I try things when I want to, not when I’m pushed.',
          '먹고 싶으면 내가 먹을게. 떠밀면 더 싫어.',
        ],
        ['Fair. It’s right here if you want it.', '알았어. 여기 둘게, 마음 내키면 먹어.'],
      ],
    },
  ],
  Gemini: [
    {
      when: ['{N} tells a story and {O} looks at a phone', '{N}이 얘기하는데 {O}이 휴대폰을 볼 때'],
      careless: 'O',
      home: true,
      says: ['So what did I just say?', '내가 방금 뭐라고 했게?'],
      quick: {
        hears: ['This is a test.', '이건 시험이야.'],
        back: ['Something about your day.', '오늘 있었던 일 뭐 그런 거.'],
        heard: ['It all sounds the same to me.', '나한텐 다 똑같이 들려.'],
      },
      slow: {
        hears: ['You’re a bad listener.', '넌 남의 말을 안 들어.'],
        back: ['Sorry, say it again.', '미안, 다시 말해 줘.'],
        heard: ['But make it short.', '대신 짧게 해.'],
      },
      end: [
        ['I saved that story for you all day.', '너한테 얘기하려고 하루 종일 아껴 뒀어.'],
        [
          'The phone is in my bag. From the beginning, please.',
          '휴대폰은 가방에 넣었어. 처음부터 얘기해 줘.',
        ],
      ],
    },
    {
      when: ['{N} asks why and {O} says, “Because.”', '{N}이 왜냐고 묻는데 {O}이 “그냥” 할 때'],
      because: ['wants to know why', '이유가 궁금한'],
      says: ['That’s not an answer.', '그건 대답이 아니야.'],
      quick: {
        hears: ['You’re hiding something.', '너 뭐 숨기지.'],
        back: ['It’s the only one I have.', '진짜 그것밖에 없어.'],
        heard: ['Stop asking.', '그만 좀 물어봐.'],
      },
      slow: {
        hears: ['Explain yourself.', '똑바로 설명해.'],
        back: ['I don’t want to talk about it.', '그 얘긴 하기 싫어.'],
        heard: ['It’s none of your business.', '네가 알 바 아니야.'],
      },
      end: [
        ['I’m not checking up on you. I’m curious.', '따지는 거 아냐. 궁금해서 그래.'],
        [
          'Then the long answer. I was tired and didn’t feel like it.',
          '그럼 길게 말할게. 피곤해서 그럴 마음이 안 났어.',
        ],
      ],
    },
    {
      when: [
        '{O} gives away the end of {N}’s story',
        '{N}이 하는 얘기의 결말을 {O}이 먼저 말해 버릴 때',
      ],
      says: ['Do you want to tell it?', '그럼 네가 얘기할래?'],
      quick: {
        hears: ['You ruined it.', '네가 다 망쳤어.'],
        back: ['I just got excited.', '신나서 그랬지.'],
        heard: ['You were taking too long.', '네가 너무 오래 끌었어.'],
      },
      slow: {
        hears: ['Be quiet from now on.', '이제부터 조용히 해.'],
        back: ['No, you go on.', '아냐, 네가 계속해.'],
        heard: ['Let’s get this over with.', '빨리 끝내자.'],
      },
      end: [
        [
          'The end is my favorite part. Let me have it.',
          '결말이 제일 좋단 말이야. 그건 내가 할래.',
        ],
        ['Tell it again. I’ll keep quiet until the end.', '다시 얘기해 줘. 끝까지 가만히 있을게.'],
      ],
    },
    {
      when: [
        '{N} is telling a story and {O} says, “I know this one.”',
        '{N}이 한창 얘기하는데 {O}이 “그거 들었어” 할 때',
      ],
      says: ['You don’t know the good part.', '제일 재밌는 데는 모르잖아.'],
      quick: {
        hears: ['You have to hear it again.', '너 이거 또 들어야 돼.'],
        back: ['The one with the parking ticket?', '그 주차 딱지 얘기잖아?'],
        heard: ['You only have one story.', '넌 할 얘기가 그것뿐이야.'],
      },
      slow: {
        hears: ['You didn’t let me finish.', '넌 내 말을 끝까지 안 들어.'],
        back: ['Okay, go ahead.', '알았어, 해 봐.'],
        heard: ['I’ll wait until it’s over.', '끝날 때까지 참을게.'],
      },
      end: [
        ['It has a new ending. Give me two minutes.', '결말이 새로 생겼어. 이 분만 줘.'],
        ['Two minutes. I’m all ears.', '이 분 좋아. 듣고 있어.'],
      ],
    },
  ],
  Cancer: [
    {
      when: [
        '{N} cooks and {O} says, “I already ate.”',
        '{N}이 밥을 해 놨는데 {O}이 “나 먹고 왔어” 할 때',
      ],
      home: true,
      says: ['It’s fine. I’ll eat alone.', '괜찮아. 혼자 먹으면 돼.'],
      quick: {
        hears: ['You did this on purpose.', '너 일부러 그랬지.'],
        back: ['You could have told me.', '미리 말하지 그랬어.'],
        heard: ['It’s your own fault.', '네 탓이야.'],
      },
      slow: {
        hears: ['You forgot about me.', '넌 날 잊었어.'],
        back: ['I didn’t know you were cooking.', '밥하는 줄 몰랐어.'],
        heard: ['Nobody asked you to.', '누가 하랬어?'],
      },
      end: [
        ['I wanted to eat with you.', '너랑 같이 먹고 싶었어.'],
        [
          'I’ll sit with you. And next time I’ll text before I eat.',
          '옆에 앉아 있을게. 다음엔 먹기 전에 문자할게.',
        ],
      ],
    },
    {
      when: [
        '{N} saves a seat and {O} sits somewhere else',
        '{N}이 자리를 맡아 놨는데 {O}이 다른 데 앉을 때',
      ],
      careless: 'O',
      says: ['No, no, sit where you want.', '아냐, 앉고 싶은 데 앉아.'],
      quick: {
        hears: ['Fine, stay over there.', '그래, 거기 있든가.'],
        back: ['Great, I can see better here.', '좋아, 여기가 더 잘 보여.'],
        heard: ['I don’t want to sit with you.', '너랑 앉기 싫어.'],
      },
      slow: {
        hears: ['You picked them over me.', '나보다 저 사람들이 좋구나.'],
        back: ['I can move.', '옮길 순 있어.'],
        heard: ['If I really have to.', '꼭 그래야 한다면.'],
      },
      end: [
        ['I saved this one for you.', '여기 네 자리로 맡아 둔 거야.'],
        ['I didn’t see that. I’m coming over.', '못 봤어. 지금 그리로 갈게.'],
      ],
    },
    {
      when: [
        '{N} asks how it was and {O} says, “Long.”',
        '{N}이 어땠냐고 묻는데 {O}이 “길었어” 하고 말 때',
      ],
      unlike: ['Gemini'],
      home: true,
      says: ['Okay. I won’t ask.', '알았어. 안 물어볼게.'],
      quick: {
        hears: ['You’re being rude.', '너 참 무뚝뚝하다.'],
        back: ['There’s nothing to tell.', '얘기할 게 없어.'],
        heard: ['You wouldn’t get it.', '넌 말해도 몰라.'],
      },
      slow: {
        hears: ['I give up on you.', '너랑은 말을 말아야지.'],
        back: ['I’m just tired.', '그냥 피곤해.'],
        heard: ['Talking to you is work.', '너랑 말하는 것도 일이야.'],
      },
      end: [
        [
          'I don’t need the whole day. One thing is enough.',
          '하루를 다 말할 필요 없어. 하나만 얘기해 줘.',
        ],
        [
          'Give me ten minutes, and you get the funny part.',
          '십 분만 쉬고 웃긴 얘기 하나 해 줄게.',
        ],
      ],
    },
    {
      when: [
        '{N} had a big day and {O} doesn’t ask how it went',
        '{N}에게 중요한 날이었는데 {O}이 어땠냐고 안 물을 때',
      ],
      careless: 'O',
      home: true,
      says: ['Never mind. It wasn’t important.', '됐어. 별일 아니었어.'],
      quick: {
        hears: ['There’s nothing to tell you.', '너한테 할 얘기 없어.'],
        back: ['Okay, good.', '그래? 다행이네.'],
        heard: ['I wasn’t going to ask.', '물어볼 생각도 없었어.'],
      },
      slow: {
        hears: ['You should know what you did.', '네가 뭘 했는지 알 텐데.'],
        back: ['What did I do now?', '내가 또 뭘 했는데?'],
        heard: ['You get upset about everything.', '넌 별걸로 다 서운해해.'],
      },
      end: [
        ['It was a big day, and I wanted you to ask.', '중요한 날이었어. 네가 물어봐 주길 바랐고.'],
        ['I forgot. How did it go? I want all of it.', '깜빡했어. 어땠어? 처음부터 다 듣고 싶어.'],
      ],
    },
  ],
  Leo: [
    {
      when: [
        '{N} has a new haircut and {O} says nothing',
        '{N}이 머리를 새로 했는데 {O}이 아무 말도 안 할 때',
      ],
      careless: 'O',
      says: ['Notice anything?', '뭐 달라진 거 없어?'],
      quick: {
        hears: ['You have three seconds.', '삼 초 준다.'],
        back: ['New shoes?', '신발 새로 샀어?'],
        heard: ['You look the same as ever.', '넌 늘 똑같아.'],
      },
      slow: {
        hears: ['You did something wrong.', '너 뭐 잘못한 거 있어.'],
        back: ['Is something wrong?', '무슨 일 있어?'],
        heard: ['It doesn’t look good.', '별로 안 어울려.'],
      },
      end: [
        ['I got a haircut, and I like it.', '머리 새로 했어. 난 마음에 들어.'],
        ['It looks great. Turn around once.', '진짜 잘됐다. 한 바퀴 돌아 봐.'],
      ],
    },
    {
      when: [
        '{N} cooks for everybody and {O} reaches for the salt',
        '{N}이 다 같이 먹을 걸 만들었는데 {O}이 소금부터 찾을 때',
      ],
      home: true,
      because: ['likes a compliment', '칭찬을 좋아하는'],
      says: ['You haven’t even tried it.', '아직 먹어 보지도 않았잖아.'],
      quick: {
        hears: ['You have no manners.', '넌 예의가 없어.'],
        back: ['I put salt on everything.', '난 뭐든 소금 쳐서 먹어.'],
        heard: ['I knew it would be bad.', '맛없을 줄 알았어.'],
      },
      slow: {
        hears: ['You’re ungrateful.', '넌 고마운 줄 몰라.'],
        back: ['It’s only salt.', '소금 좀 치는 거야.'],
        heard: ['Your food needs help.', '네 음식은 뭔가 모자라.'],
      },
      end: [
        [
          'I cooked all afternoon. One bite first, then the salt.',
          '오후 내내 만든 거야. 한 입만 먹어 보고 소금 쳐.',
        ],
        ['One bite first. What did you put in it?', '한 입 먼저. 뭐 넣고 만들었어?'],
      ],
    },
    {
      when: [
        '{O} tells the story and leaves out {N}',
        '{O}이 사람들한테 얘기하면서 {N} 얘기만 쏙 뺄 때',
      ],
      unlike: ['Libra'],
      says: ['And whose idea was that?', '그거 누구 생각이었더라?'],
      quick: {
        hears: ['Give me all the credit.', '다 내 덕이라고 해.'],
        back: ['Does it matter?', '그게 중요해?'],
        heard: ['You had nothing to do with it.', '넌 한 게 없잖아.'],
      },
      slow: {
        hears: ['You stole my idea.', '내 생각을 훔쳤네.'],
        back: ['I was just telling a story.', '그냥 얘기한 건데.'],
        heard: ['You’re not in it.', '넌 거기 안 나와.'],
      },
      end: [
        [
          'I was proud of that one. Just say my name once.',
          '그거 자랑스러웠단 말이야. 내 이름 한 번만 말해 줘.',
        ],
        ['It was your idea. I’ll tell them right now.', '네 생각이었지. 지금 가서 말할게.'],
      ],
    },
    {
      when: [
        '{N} cleaned up after the party and {O} walked right past it',
        '파티가 끝나고 {N}이 다 치웠는데 {O}이 그냥 지나갈 때',
      ],
      careless: 'O',
      home: true,
      says: ['And who did all of this?', '이거 다 누가 했는데?'],
      quick: {
        hears: ['You’re lazy.', '넌 게을러.'],
        back: ['I was about to.', '나도 막 하려고 했어.'],
        heard: ['You could have left it.', '그냥 두지 그랬어.'],
      },
      slow: {
        hears: ['You did nothing all day.', '넌 하루 종일 아무것도 안 했어.'],
        back: ['I would have helped.', '말했으면 도왔지.'],
        heard: ['You did it to show off.', '생색내려고 했네.'],
      },
      end: [
        ['I’d like a thank-you, that’s all.', '고맙다는 말 한마디면 돼.'],
        ['Thank you. The rest is mine, sit down.', '고마워. 나머지는 내가 할게, 좀 앉아.'],
      ],
    },
  ],
  Virgo: [
    {
      when: [
        'it was {O}’s turn and {N} had to ask',
        '{O} 차례였는데 {N}이 먼저 말을 꺼내야 했을 때',
      ],
      unlike: ['Capricorn'],
      home: true,
      because: ['keeps track of what’s left to do', '남은 일이 눈에 보이는'],
      says: ['I’ll just do it myself.', '그냥 내가 할게.'],
      quick: {
        hears: ['You can’t do anything right.', '넌 제대로 하는 게 없어.'],
        back: ['I said I’d do it.', '한다고 했잖아.'],
        heard: ['Stop nagging.', '잔소리 좀 그만해.'],
      },
      slow: {
        hears: ['I don’t need you.', '너 없어도 돼.'],
        back: ['Then do it.', '그럼 네가 해.'],
        heard: ['That was my plan all along.', '처음부터 그럴 생각이었어.'],
      },
      end: [
        [
          'I don’t want to do it. I want to stop asking.',
          '내가 하고 싶은 게 아냐. 그만 묻고 싶은 거야.',
        ],
        [
          'I’ll do it now. And next week you won’t have to ask.',
          '지금 할게. 다음 주엔 말 안 해도 해 놓을게.',
        ],
      ],
    },
    {
      when: [
        '{O} hangs a picture, says, “Good enough,” and {N} sees that it isn’t',
        '{O}은 액자를 걸고 “이 정도면 됐어” 하는데 {N}이 보기엔 아닐 때',
      ],
      unlike: ['Virgo'],
      home: true,
      says: ['It’s crooked.', '삐뚤어졌잖아.'],
      quick: {
        hears: ['You did a bad job.', '넌 대충 했어.'],
        back: ['Nobody will see it.', '아무도 몰라.'],
        heard: ['You’re the only one who cares.', '너만 신경 써.'],
      },
      slow: {
        hears: ['Do it all over again.', '처음부터 다시 해.'],
        back: ['Then hang it yourself.', '그럼 네가 걸어.'],
        heard: ['I’m done helping you.', '이제 안 도와줄래.'],
      },
      end: [
        ['Thanks for hanging it. Can we fix one corner?', '걸어 줘서 고마워. 한쪽만 좀 맞춰 볼까?'],
        ['One corner. Tell me when it’s straight.', '한쪽만이야. 맞으면 말해 줘.'],
      ],
    },
    {
      when: [
        '{N} writes a list and {O} asks what’s on it',
        '{N}이 목록을 써 줬는데 {O}이 뭐라고 적었냐고 물을 때',
      ],
      home: true,
      says: ['Did you read it?', '읽어 보긴 했어?'],
      quick: {
        hears: ['You weren’t paying attention.', '넌 신경도 안 썼지.'],
        back: ['I read the first line.', '첫 줄은 읽었어.'],
        heard: ['Your list is too long.', '네 목록은 너무 길어.'],
      },
      slow: {
        hears: ['You can’t even read a list.', '목록 하나도 못 읽어?'],
        back: ['I wanted to be sure.', '확실히 하려고 그랬지.'],
        heard: ['Your handwriting is awful.', '네 글씨는 못 알아보겠어.'],
      },
      end: [
        ['I wrote it down so nobody has to remember it.', '아무도 안 외워도 되게 적은 거야.'],
        ['Good idea. I’ll read all of it, even the back.', '좋은 생각이네. 뒷면까지 다 읽을게.'],
      ],
    },
    {
      when: ['{O} tells {N}, “You worry too much.”', '{O}이 {N}에게 “걱정도 많다” 할 때'],
      home: true,
      because: ['sees what could go wrong', '잘못될 일부터 보이는'],
      says: ['Somebody has to.', '누군가는 해야지.'],
      quick: {
        hears: ['You’re careless.', '넌 너무 태평해.'],
        back: ['Nothing will happen.', '아무 일도 안 생겨.'],
        heard: ['You’re wasting your time.', '쓸데없는 걱정이야.'],
      },
      slow: {
        hears: ['You leave it all to me.', '넌 다 나한테 맡겨.'],
        back: ['I didn’t say that.', '그런 말 안 했어.'],
        heard: ['You’re making it worse.', '네가 일을 키우는 거야.'],
      },
      end: [
        ['I worry less when two of us look.', '둘이 같이 보면 걱정이 줄어.'],
        [
          'Then I check the door, and you check the stove.',
          '그럼 난 문 볼게, 넌 가스레인지 봐 줘.',
        ],
      ],
    },
  ],
  Libra: [
    {
      when: ['{O} plans Sunday without {N}', '{O}이 {N}에게 묻지 않고 일요일 약속을 잡을 때'],
      ahead: 'O',
      careless: 'O',
      unlike: ['Libra'],
      home: true,
      says: ['Did anybody ask me?', '나한테 물어본 사람 있어?'],
      quick: {
        hears: ['You’re bossy.', '넌 네 마음대로야.'],
        back: ['I thought you’d be happy.', '좋아할 줄 알았지.'],
        heard: ['You should thank me.', '고마워해야지.'],
      },
      slow: {
        hears: ['Cancel everything.', '다 취소해.'],
        back: ['I can call it off.', '취소하면 되잖아.'],
        heard: ['You spoiled my plan.', '네가 내 계획을 망쳤어.'],
      },
      end: [
        [
          'I might have said yes. I just want to be asked.',
          '좋다고 했을지도 몰라. 물어봐 주기만 하면 돼.',
        ],
        [
          'What would you like to do Sunday? We can still change it.',
          '일요일에 뭐 하고 싶어? 아직 바꿀 수 있어.',
        ],
      ],
    },
    {
      when: [
        '{O} cuts the cake and takes the bigger half',
        '{O}이 케이크를 자르더니 큰 쪽을 집을 때',
      ],
      unlike: ['Libra'],
      says: ['Is that the bigger half?', '그거 큰 쪽 아니야?'],
      quick: {
        hears: ['You’re being selfish.', '넌 욕심쟁이야.'],
        back: ['I cut it, so I pick.', '내가 잘랐으니까 내가 골라.'],
        heard: ['My knife, my rules.', '칼 든 사람 마음이지.'],
      },
      slow: {
        hears: ['You took mine.', '내 거 가져갔네.'],
        back: ['You can have it.', '그럼 네가 먹어.'],
        heard: ['It’s only cake. Grow up.', '케이크 가지고 유치하게.'],
      },
      end: [
        [
          'I don’t need the big one. I just like it even.',
          '큰 쪽이 필요한 건 아냐. 똑같은 게 좋을 뿐이야.',
        ],
        [
          'Then one of us cuts, and the other one picks.',
          '그럼 한 사람이 자르고, 다른 사람이 고르자.',
        ],
      ],
    },
    {
      when: ['{O} cuts {N} off for the second time', '{O}이 {N}의 말을 두 번째로 자를 때'],
      unlike: ['Taurus', 'Gemini', 'Libra'],
      says: ['Can I finish?', '나 끝까지 말해도 돼?'],
      quick: {
        hears: ['You talk too much.', '넌 말이 너무 많아.'],
        back: ['I know where this is going.', '무슨 말 할지 알아.'],
        heard: ['You’re not telling me anything new.', '새로운 얘기도 아니잖아.'],
      },
      slow: {
        hears: ['Don’t talk to me.', '나한테 말 걸지 마.'],
        back: ['I just wanted to help.', '도와주려고 그랬지.'],
        heard: ['You can’t explain it yourself.', '넌 설명을 못해.'],
      },
      end: [
        ['I lose my point when you jump in.', '중간에 들어오면 하려던 말을 잊어버려.'],
        ['Finish yours. I’ll hold mine until then.', '끝까지 해. 내 말은 그때까지 들고 있을게.'],
      ],
    },
    {
      when: [
        '{N} asks, “Which shirt?” and {O} says, “Both.”',
        '{N}이 “어느 셔츠?” 하고 묻는데 {O}이 “둘 다” 할 때',
      ],
      home: true,
      because: ['has a hard time choosing', '고르는 게 어려운'],
      says: ['I can’t wear both.', '둘 다 입을 순 없잖아.'],
      quick: {
        hears: ['You’re no help at all.', '넌 도움이 안 돼.'],
        back: ['They’re both nice.', '둘 다 괜찮아.'],
        heard: ['I didn’t look.', '안 봤어.'],
      },
      slow: {
        hears: ['You’re not taking this seriously.', '넌 내 말을 가볍게 들어.'],
        back: ['You look fine.', '괜찮아 보여.'],
        heard: ['Nobody will notice you.', '아무도 너 안 봐.'],
      },
      end: [
        ['I’m a little nervous. Just tell me one.', '좀 떨려서 그래. 하나만 골라 줘.'],
        ['The blue one. This time I really looked.', '파란 거. 이번엔 제대로 봤어.'],
      ],
    },
  ],
  Scorpio: [
    {
      when: [
        '{N} hears {O}’s news from somebody else',
        '{N}이 {O}의 소식을 다른 사람에게 먼저 들을 때',
      ],
      unlike: ['Scorpio'],
      home: true,
      says: ['When were you going to tell me?', '나한텐 언제 말하려고 했어?'],
      quick: {
        hears: ['You went behind my back.', '나 몰래 그랬지.'],
        back: ['It’s not that big a deal.', '별일도 아닌데 뭐.'],
        heard: ['You’re the last to know.', '네가 제일 늦게 알았네.'],
      },
      slow: {
        hears: ['I don’t trust you anymore.', '이제 널 못 믿어.'],
        back: ['I was waiting for a good moment.', '말할 때를 보고 있었어.'],
        heard: ['I hoped you wouldn’t find out.', '모르고 넘어가길 바랐어.'],
      },
      end: [
        [
          'I don’t mind the news. I wanted to hear it from you.',
          '소식이 싫은 게 아냐. 너한테 듣고 싶었어.',
        ],
        [
          'Next time you hear it first. Here’s all of it.',
          '다음엔 너한테 제일 먼저 말할게. 처음부터 얘기해 줄게.',
        ],
      ],
    },
    {
      when: [
        '{O} laughs at a message and says, “It’s nothing.”',
        '{O}이 메시지를 보고 웃더니 “아무것도 아냐” 할 때',
      ],
      says: ['What’s so funny?', '뭐가 그렇게 웃겨?'],
      quick: {
        hears: ['Show me your phone.', '휴대폰 내놔 봐.'],
        back: ['You had to be there.', '설명하면 안 웃겨.'],
        heard: ['This isn’t for you.', '넌 몰라도 돼.'],
      },
      slow: {
        hears: ['You’re laughing at me.', '너 나 보고 웃었지.'],
        back: ['Nothing, really.', '진짜 별거 아냐.'],
        heard: ['Don’t be so nosy.', '뭘 그렇게 캐물어.'],
      },
      end: [
        [
          'I don’t need to see your phone. I’d like to laugh, too.',
          '휴대폰 보자는 거 아냐. 나도 같이 웃고 싶어서.',
        ],
        ['It’s a dog in a sweater. Come here, look.', '스웨터 입은 강아지야. 이리 와서 봐.'],
      ],
    },
    {
      when: [
        '{O} says, “I’ll tell you later,” and doesn’t',
        '{O}이 “이따 말해 줄게” 하고는 말을 안 할 때',
      ],
      unlike: ['Scorpio'],
      home: true,
      says: ['It’s later now.', '지금이 그 “이따”야.'],
      quick: {
        hears: ['You broke a promise.', '너 약속 어겼어.'],
        back: ['I’m in the middle of something.', '나 지금 뭐 하는 중이야.'],
        heard: ['I hoped you’d forget.', '잊어버렸길 바랐는데.'],
      },
      slow: {
        hears: ['You’re avoiding me.', '너 나 피하지.'],
        back: ['It wasn’t important.', '별거 아니었어.'],
        heard: ['I changed my mind about telling you.', '말 안 하기로 했어.'],
      },
      end: [
        ['I thought about it all day. Is it something bad?', '하루 종일 생각했어. 안 좋은 일이야?'],
        [
          'No, nothing bad. Sit down, I’ll tell you now.',
          '아냐, 나쁜 일 아냐. 앉아 봐, 지금 말해 줄게.',
        ],
      ],
    },
    {
      when: [
        '{O} asks, “Are you mad?” and doesn’t believe the answer',
        '{O}이 “화났어?” 하고 묻고는 대답을 안 믿을 때',
      ],
      home: true,
      because: ['goes quiet when it’s mad', '화나면 말이 없어지는'],
      says: ['I’m not mad.', '나 화 안 났어.'],
      quick: {
        hears: ['Ask me again. I dare you.', '한 번만 더 물어봐.'],
        back: ['You look mad.', '화난 얼굴인데.'],
        heard: ['You’re lying.', '거짓말하네.'],
      },
      slow: {
        hears: ['You should know why.', '왜 그런지 네가 알 텐데.'],
        back: ['If you say so.', '그렇다면 그런 거지.'],
        heard: ['Be mad by yourself, then.', '그럼 혼자 화내든가.'],
      },
      end: [
        [
          'Okay, I am. Give me ten minutes, and I’ll tell you why.',
          '그래, 났어. 십 분만 주면 왜 그런지 말할게.',
        ],
        ['Take your ten minutes. I’ll be right here.', '십 분 쉬어. 나 여기 있을게.'],
      ],
    },
  ],
  Sagittarius: [
    {
      when: ['{O} tells {N} to take a jacket', '{O}이 {N}에게 겉옷 챙기라고 할 때'],
      home: true,
      says: ['I’m not cold.', '나 안 추워.'],
      quick: {
        hears: ['Don’t treat me like a kid.', '나 애 아니거든.'],
        back: ['You’ll be cold later.', '이따 추울걸.'],
        heard: ['I know better than you.', '내가 너보다 잘 알아.'],
      },
      slow: {
        hears: ['Keep your advice.', '네 조언은 필요 없어.'],
        back: ['Suit yourself.', '마음대로 해.'],
        heard: ['Don’t come crying to me.', '나중에 딴소리하지 마.'],
      },
      end: [
        ['You pick your jacket, and I pick mine.', '네 옷은 네가, 내 옷은 내가 정하자.'],
        ['Okay. I’ll say it once and drop it.', '그래. 한 번만 말하고 그만할게.'],
      ],
    },
    {
      when: ['{O} asks {N} the same question twice', '{O}이 {N}에게 같은 걸 두 번 물을 때'],
      because: ['hates to be checked up on', '확인받는 걸 싫어하는'],
      says: ['You just asked me that.', '방금 물어봤잖아.'],
      quick: {
        hears: ['You’re annoying.', '너 귀찮아.'],
        back: ['And you didn’t answer.', '대답을 안 했으니까.'],
        heard: ['You owe me an answer.', '당장 대답해.'],
      },
      slow: {
        hears: ['You weren’t listening.', '너 안 들었지.'],
        back: ['I like to be sure.', '확실한 게 좋아서.'],
        heard: ['I don’t believe you.', '네 말은 못 믿겠어.'],
      },
      end: [
        ['It’s still a yes. What are you worried about?', '아까 말한 그대로야. 뭐가 걱정돼?'],
        ['That we’ll be late. I won’t ask a third time.', '늦을까 봐. 세 번은 안 물을게.'],
      ],
    },
    {
      when: [
        '{O} wants to know exactly when {N} will be back',
        '{O}이 {N}에게 정확히 몇 시에 오냐고 할 때',
      ],
      home: true,
      because: ['hates to be checked up on', '확인받는 걸 싫어하는'],
      says: ['When it’s over.', '끝나면 오지.'],
      quick: {
        hears: ['Mind your own business.', '네 일이나 신경 써.'],
        back: ['I was only asking.', '그냥 물어본 건데.'],
        heard: ['Report to me.', '나한테 보고해.'],
      },
      slow: {
        hears: ['Don’t wait for me.', '나 기다리지 마.'],
        back: ['Then I’ll see you when I see you.', '그래, 오면 오나 보다 할게.'],
        heard: ['I don’t care if you come back.', '안 와도 상관없어.'],
      },
      end: [
        ['I don’t know yet. I’ll text you when I leave.', '아직 몰라. 출발할 때 문자할게.'],
        ['That’s all I need. Have fun.', '그거면 돼. 재밌게 놀아.'],
      ],
    },
    {
      when: [
        '{N} says, “Let’s just walk,” and {O} opens the map',
        '{N}은 그냥 걷자는데 {O}이 지도를 켤 때',
      ],
      unlike: ['Sagittarius'],
      because: ['likes to go without a plan', '계획 없이 가는 걸 좋아하는'],
      says: ['We don’t need a map to walk.', '걷는 데 지도까지 필요해?'],
      quick: {
        hears: ['You take the fun out of it.', '넌 재미를 다 깨.'],
        back: ['I want to know where we are.', '여기가 어딘지는 알아야지.'],
        heard: ['You’ll get us lost.', '너 때문에 길 잃겠어.'],
      },
      slow: {
        hears: ['You’re scared of everything.', '넌 겁이 너무 많아.'],
        back: ['And if we get lost?', '길 잃으면 어떡해?'],
        heard: ['I don’t trust you to find the way.', '네가 길을 찾을 리 없지.'],
      },
      end: [
        ['Twenty minutes without it. Then you can look.', '이십 분만 지도 없이. 그다음엔 봐도 돼.'],
        [
          'Okay. For twenty minutes you pick left or right.',
          '좋아. 이십 분 동안은 네가 왼쪽, 오른쪽 정해.',
        ],
      ],
    },
  ],
  Capricorn: [
    {
      when: ['{O} shows up ten minutes late', '{O}이 십 분 늦게 나타날 때'],
      unlike: ['Capricorn'],
      ahead: 'N',
      home: true,
      says: ['We said seven.', '일곱 시라고 했잖아.'],
      quick: {
        hears: ['You ruined the evening.', '네가 저녁을 다 망쳤어.'],
        back: ['It’s only ten minutes.', '십 분밖에 안 늦었어.'],
        heard: ['Your time is worth nothing.', '네 시간은 별거 아니잖아.'],
      },
      slow: {
        hears: ['I can’t rely on you.', '넌 믿을 수가 없어.'],
        back: ['There was traffic.', '차가 막혔어.'],
        heard: ['It’s not my fault that you’re early.', '네가 일찍 온 걸 어쩌라고.'],
      },
      end: [
        [
          'I hurried so we’d have the whole evening.',
          '너랑 저녁 내내 있으려고 서둘러 왔단 말이야.',
        ],
        [
          'Next time I’ll text you before I’m late. Dessert’s on me.',
          '다음엔 늦기 전에 문자할게. 후식은 내가 살게.',
        ],
      ],
    },
    {
      when: [
        '{N} says you agreed on Thursday and {O} is sure it was Friday',
        '{N}은 목요일로 정했다는데 {O}은 분명히 금요일이었다고 할 때',
      ],
      home: true,
      says: ['I wrote it down.', '내가 적어 놨어.'],
      quick: {
        hears: ['You’re wrong, and I have proof.', '네가 틀렸어. 증거도 있어.'],
        back: ['I know what I heard.', '난 분명히 들었어.'],
        heard: ['You wrote it down wrong.', '네가 잘못 적었네.'],
      },
      slow: {
        hears: ['Your memory is bad.', '넌 기억력이 나빠.'],
        back: ['Then I must be wrong.', '그럼 내가 틀렸나 보지.'],
        heard: ['You always have to be right.', '넌 꼭 이겨야 하지.'],
      },
      end: [
        [
          'One of us got it wrong. Which day works for you?',
          '둘 중 하나가 헷갈린 거야. 넌 언제가 좋아?',
        ],
        ['Both do. This time we’ll write it down together.', '둘 다 돼. 이번엔 같이 적어 놓자.'],
      ],
    },
    {
      when: [
        '{N} carries all the bags and {O} carries the keys',
        '{N}이 짐을 다 들었는데 {O}은 열쇠만 들고 있을 때',
      ],
      home: true,
      because: ['would rather do it alone than ask', '부탁하느니 혼자 하는'],
      says: ['No, no, I’ve got it.', '됐어, 내가 들게.'],
      quick: {
        hears: ['You just stand around.', '넌 서 있기만 하네.'],
        back: ['Okay, great.', '그래, 고마워.'],
        heard: ['I wasn’t going to help.', '도울 생각 없었어.'],
      },
      slow: {
        hears: ['I don’t need your help.', '네 도움 필요 없어.'],
        back: ['I’ll get the door.', '문은 내가 열게.'],
        heard: ['The door is hard enough.', '문 여는 것도 힘들어.'],
      },
      end: [
        [
          'Actually, this one is heavy. Could you take it?',
          '사실 이거 무거워. 이거 하나 들어 줄래?',
        ],
        ['Give me two. You take the keys.', '두 개 줘. 열쇠는 네가 들어.'],
      ],
    },
    {
      when: ['{O} laughs at {N}’s calendar', '{O}이 {N}의 달력을 보고 웃을 때'],
      unlike: ['Capricorn'],
      says: ['At least one of us has one.', '둘 중 하나는 있어야지.'],
      quick: {
        hears: ['You’re a mess.', '넌 엉망이야.'],
        back: ['Is there a line for naps?', '낮잠 칸도 있어?'],
        heard: ['You’re no fun.', '넌 재미가 없어.'],
      },
      slow: {
        hears: ['You forget everything.', '넌 다 까먹어.'],
        back: ['I remember what’s important.', '중요한 건 나도 기억해.'],
        heard: ['Your plans aren’t important.', '네 계획은 안 중요해.'],
      },
      end: [
        [
          'It helps me sleep. So please don’t laugh at it.',
          '이게 있어야 잠이 와. 그러니까 웃지 말아 줘.',
        ],
        ['Then put me in it. In pen.', '그럼 나도 거기 적어 줘. 볼펜으로.'],
      ],
    },
  ],
  Aquarius: [
    {
      when: ['{O} shows {N} how to hang a shelf', '{O}이 {N}에게 선반 다는 법을 가르치려 들 때'],
      home: true,
      says: ['I have my own way.', '난 내 방식이 있어.'],
      quick: {
        hears: ['Your way is wrong.', '네 방식은 틀렸어.'],
        back: ['Mine is faster.', '내 방식이 더 빨라.'],
        heard: ['You’re doing it wrong.', '너 잘못하고 있어.'],
      },
      slow: {
        hears: ['Go away.', '저리 가.'],
        back: ['I wanted to save you some time.', '시간 아껴 주려고 그랬지.'],
        heard: ['You can’t do it alone.', '너 혼자선 못 해.'],
      },
      end: [
        [
          'Let me try it my way. If it falls over, I’ll call you.',
          '내 방식대로 해 볼게. 넘어지면 부를게.',
        ],
        ['Good. I’ll hold the flashlight and say nothing.', '좋아. 난 손전등 들고 가만히 있을게.'],
      ],
    },
    {
      when: ['{O} says, “Everybody does it that way.”', '{O}이 “다들 그렇게 해” 할 때'],
      unlike: ['Aquarius'],
      says: ['That’s not a reason.', '그건 이유가 안 돼.'],
      quick: {
        hears: ['You can’t think for yourself.', '넌 네 생각이 없어.'],
        back: ['It works for everybody else.', '다른 사람들은 잘만 하던데.'],
        heard: ['You’re the strange one.', '이상한 건 너야.'],
      },
      slow: {
        hears: ['You have no imagination.', '넌 상상력이 없어.'],
        back: ['Do what you want, then.', '그럼 네 마음대로 해.'],
        heard: ['Don’t ask me again.', '다신 나한테 묻지 마.'],
      },
      end: [
        [
          'I’ll try the usual way if you try mine once.',
          '너도 내 방식 한 번 해 보면, 나도 남들처럼 해 볼게.',
        ],
        ['Okay. Yours first.', '좋아. 네 방식부터.'],
      ],
    },
    {
      when: ['{O} tells {N}, “You always say that.”', '{O}이 {N}에게 “넌 맨날 그 소리야” 할 때'],
      because: ['hates to be predictable', '뻔하다는 말을 싫어하는'],
      says: ['I have never said that before.', '나 그 말 처음 하는데.'],
      quick: {
        hears: ['You make things up.', '넌 지어내기만 해.'],
        back: ['You said it last week.', '지난주에도 했거든.'],
        heard: ['You’re boring me.', '네 얘기 지루해.'],
      },
      slow: {
        hears: ['You don’t know me at all.', '넌 날 하나도 몰라.'],
        back: ['Maybe I mixed it up.', '내가 헷갈렸나 보지.'],
        heard: ['It all sounds alike to me.', '뭐, 다 비슷비슷하잖아.'],
      },
      end: [
        ['Maybe I have. This time I mean it.', '했을 수도 있어. 근데 이번엔 진심이야.'],
        [
          'Then start over. I’ll listen like it’s new.',
          '그럼 처음부터 해 봐. 처음 듣는 것처럼 들을게.',
        ],
      ],
    },
    {
      when: ['{O} tells {N}, “Be serious.”', '{O}이 {N}에게 “진지하게 좀 해” 할 때'],
      because: ['jokes when it gets serious', '심각해지면 농담하는'],
      says: ['I am serious.', '나 진지한데.'],
      quick: {
        hears: ['You don’t get me.', '넌 날 이해 못 해.'],
        back: ['Then stop joking.', '그럼 농담 좀 그만해.'],
        heard: ['You’re not funny.', '너 하나도 안 웃겨.'],
      },
      slow: {
        hears: ['You’re the one with the problem.', '문제는 너한테 있어.'],
        back: ['I can’t tell.', '난 잘 모르겠는데.'],
        heard: ['Nobody takes you seriously.', '네 말은 아무도 진지하게 안 들어.'],
      },
      end: [
        ['I joke when I’m nervous. But I do mean it.', '난 떨리면 농담을 해. 그래도 진심이야.'],
        [
          'Good to know. Say it again, and I’ll listen for that.',
          '알려 줘서 고마워. 다시 말해 봐, 이번엔 잘 들을게.',
        ],
      ],
    },
  ],
  Pisces: [
    {
      when: [
        '{O} picks without noticing that {N} went quiet',
        '{N}이 말이 없어진 걸 모르고 {O}이 정해 버릴 때',
      ],
      ahead: 'O',
      careless: 'O',
      home: true,
      says: ['No, whatever you like.', '아냐, 너 좋은 걸로 해.'],
      quick: {
        hears: ['Perfect, you decide.', '좋아, 네가 정해.'],
        back: ['Great, then it’s settled.', '좋아, 그럼 정해졌네.'],
        heard: ['What you want doesn’t count.', '네 생각은 안 중요해.'],
      },
      slow: {
        hears: ['I’ll be quiet all evening now.', '이제 저녁 내내 말 안 할 거야.'],
        back: ['Are you sure?', '정말이지?'],
        heard: ['Don’t make this difficult.', '피곤하게 하지 마.'],
      },
      end: [
        ['I wanted the other one. Can we talk about it?', '난 다른 게 좋았어. 같이 얘기해 볼까?'],
        [
          'I picked too fast. You go first this time.',
          '내가 너무 빨리 정했어. 이번엔 너부터 말해 줘.',
        ],
      ],
    },
    {
      when: [
        '{O} asks, “Are you okay?” with one hand on the door',
        '{O}이 “괜찮아?” 하고 묻는데 손은 벌써 문고리에 가 있을 때',
      ],
      home: true,
      says: ['Sure. Go ahead.', '응. 가 봐.'],
      quick: {
        hears: ['I’m fine, bye.', '난 괜찮아, 잘 가.'],
        back: ['Great, see you later.', '다행이다, 이따 봐.'],
        heard: ['I only asked to be polite.', '그냥 예의상 물어봤어.'],
      },
      slow: {
        hears: ['You don’t really want to know.', '너 별로 안 궁금하잖아.'],
        back: ['You don’t look okay.', '안 괜찮아 보이는데.'],
        heard: ['You’re holding me up.', '너 때문에 늦겠어.'],
      },
      end: [
        ['I’m not okay. Do you have a minute?', '안 괜찮아. 잠깐 시간 돼?'],
        [
          'Five now, and the whole evening when I’m back.',
          '지금 오 분 돼. 갔다 와선 저녁 내내 있을게.',
        ],
      ],
    },
    {
      when: [
        '{O} talks through the sad part of {N}’s movie',
        '{N}이 보던 영화의 슬픈 장면에서 {O}이 말을 걸 때',
      ],
      home: true,
      says: ['It’s okay, I wasn’t really watching.', '괜찮아, 제대로 안 보고 있었어.'],
      quick: {
        hears: ['The movie is boring.', '이 영화 지루해.'],
        back: ['Good, then listen to this.', '잘됐다, 그럼 이것 좀 들어 봐.'],
        heard: ['Your movie is silly.', '네 영화는 유치해.'],
      },
      slow: {
        hears: ['You ruined the best part.', '제일 좋은 데를 네가 망쳤어.'],
        back: ['Should I go back a minute?', '좀 앞으로 돌릴까?'],
        heard: ['It’s only a movie.', '영화 가지고 뭘 그래.'],
      },
      end: [
        [
          'That was my favorite scene. I want to see it again.',
          '그거 내가 제일 좋아하는 장면이야. 다시 볼래.',
        ],
        ['Play it from the start. My story can wait.', '처음부터 틀어. 내 얘긴 이따 해도 돼.'],
      ],
    },
    {
      when: [
        '{O} asks, “What are you thinking?” and looks at the TV',
        '{O}이 “무슨 생각 해?” 하고는 텔레비전을 볼 때',
      ],
      home: true,
      says: ['Nothing.', '아무 생각 안 해.'],
      quick: {
        hears: ['I’m bored.', '나 심심해.'],
        back: ['Okay. Look at this.', '그래? 이것 좀 봐.'],
        heard: ['The show is more interesting.', '텔레비전이 더 재밌어.'],
      },
      slow: {
        hears: ['You can’t help me.', '넌 나한테 도움이 안 돼.'],
        back: ['You can tell me later.', '나중에 얘기해도 돼.'],
        heard: ['Not during my show.', '이거 볼 땐 말 걸지 마.'],
      },
      end: [
        ['There is something. Turn that off for a minute.', '사실 할 말 있어. 잠깐만 꺼 줘.'],
        ['It’s off. Take your time.', '껐어. 천천히 말해.'],
      ],
    },
  ],
}
