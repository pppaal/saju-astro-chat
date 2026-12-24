/**
 * How two people argue, by the signs of Mars: one small scene from the first word to the last. What
 * sets it off, what is said and what ends it belong to one row, so that every line answers the one
 * before it. All of it is our own rule, and "Where this comes from" says so.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

/** What the other one hears: by a quick sign of Mars (fire or air) or a slow one (earth or water). */
export interface Heard {
  quick: Row
  slow: Row
}

/** {N} is the one it sets off, {O} the other one. */
export interface ArgueScene {
  /** After "It starts when ...". The Korean ends in 때, so that 시작돼요 can follow. */
  when: Row
  /** The first thing {N} says about it. */
  says: Row
  /** What {O} hears instead. */
  hears: Heard
  /** What {O} can say instead of the reply. It answers this very scene. */
  end: Row
  /** For somebody under 18. */
  endYoung?: Row
  /** A stranger gets the first sentence without having been there: it may stand on the picture. */
  alone?: true
  /** Goes ahead or settles it in this scene, while the other one is behind or lets it happen. */
  ahead?: 'N' | 'O'
  /** Doesn't ask, or doesn't notice. */
  careless?: 'O'
  /** Signs of Mars whose own words, in the reason below, say the opposite of what {O} does here. */
  unlike?: readonly Sign[]
}

/** What {O} answers, whatever it was about, and what {N} hears. */
export interface Reply {
  says: Row
  hears: Heard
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
      alone: true,
      says: ['Are you coming or not?', '갈 거야, 말 거야?'],
      hears: {
        quick: ['I’m leaving without you.', '나 혼자 간다.'],
        slow: ['You’re too slow for me.', '넌 나한테 너무 느려.'],
      },
      end: ['Found it. Let’s go, I’ll tie it on the way.', '찾았어. 가자, 끈은 가면서 묶을게.'],
    },
    {
      when: [
        '{N} asks, “Pizza?” and {O} says, “Let me think.”',
        '{N}이 “피자?” 하고 묻는데 {O}이 “생각 좀 해 보고” 할 때',
      ],
      unlike: ['Aries'],
      alone: true,
      says: ['It’s pizza, not a tattoo.', '피자잖아. 문신이 아니라.'],
      hears: {
        quick: ['You make everything hard.', '넌 뭐든 어렵게 만들어.'],
        slow: ['Your opinion takes too long.', '네 의견은 너무 오래 걸려.'],
      },
      end: ['Pizza. That was a yes all along.', '피자 좋아. 처음부터 좋았어.'],
    },
    {
      when: [
        '{O} says, “I’ll call you right back,” and an hour goes by',
        '{O}이 “바로 다시 전화할게” 하고 한 시간이 지났을 때',
      ],
      alone: true,
      says: ['I was sitting next to the phone.', '나 전화기 옆에 앉아 있었어.'],
      hears: {
        quick: ['You’re in trouble.', '너 이제 큰일 났어.'],
        slow: ['I can’t count on you.', '널 못 믿겠어.'],
      },
      end: [
        'I said right back, and it was an hour. I’m here now.',
        '바로 한다고 해 놓고 한 시간 걸렸네. 이제 얘기하자.',
      ],
    },
    {
      when: ['{O} tells {N} to calm down', '{O}이 {N}에게 “진정해” 할 때'],
      alone: true,
      says: ['I’m perfectly calm.', '나 완전 차분한데.'],
      hears: {
        quick: ['You started it.', '네가 먼저 시작했잖아.'],
        slow: ['Now I’m mad at you, too.', '이제 너한테도 화났어.'],
      },
      end: [
        'Okay, that never helps. Go on, I’m listening.',
        '그래, 그 말은 도움이 안 되지. 계속 말해, 듣고 있어.',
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
      alone: true,
      says: ['It’s done when it’s done.', '다 되면 다 되는 거야.'],
      hears: {
        quick: ['Now it takes twice as long.', '이제 두 배로 걸릴 거야.'],
        slow: ['Leave me alone.', '나 좀 내버려 둬.'],
      },
      end: ['No rush. Call me when it’s ready.', '천천히 해. 다 되면 불러 줘.'],
    },
    {
      when: [
        '{N} saved the last slice and {O} ate it',
        '{N}이 남겨 둔 마지막 한 조각을 {O}이 먹었을 때',
      ],
      careless: 'O',
      alone: true,
      says: ['I was saving that.', '그거 내가 아껴 둔 거야.'],
      hears: {
        quick: ['You thief.', '이 도둑아.'],
        slow: ['You didn’t think of me.', '넌 내 생각을 안 했어.'],
      },
      end: ['It was me. I got you a whole new one.', '내가 먹었어. 새로 한 판 사 왔어.'],
    },
    {
      when: ['{O} changes the plan an hour before', '{O}이 한 시간 전에 계획을 바꾸자고 할 때'],
      unlike: ['Capricorn'],
      alone: true,
      says: ['But we had a plan.', '우리 계획 있었잖아.'],
      hears: {
        quick: ['You ruined the day.', '네가 하루를 망쳤어.'],
        slow: ['With you I never know.', '너랑은 뭘 정할 수가 없어.'],
      },
      end: [
        'You were looking forward to it. Let’s do the old plan.',
        '기대하고 있었구나. 원래 계획대로 하자.',
      ],
    },
    {
      when: [
        '{O} says, “Just try it,” and moves the plate closer',
        '{O}이 “한 입만 먹어 봐” 하면서 접시를 들이밀 때',
      ],
      alone: true,
      says: ['I know what I like.', '난 내가 뭘 좋아하는지 알아.'],
      hears: {
        quick: ['Stop pushing.', '그만 좀 밀어붙여.'],
        slow: ['You don’t know me.', '넌 날 몰라.'],
      },
      end: ['You don’t have to. More for me.', '안 먹어도 돼. 내가 다 먹을게.'],
    },
  ],
  Gemini: [
    {
      when: ['{N} tells a story and {O} looks at a phone', '{N}이 얘기하는데 {O}이 휴대폰을 볼 때'],
      careless: 'O',
      alone: true,
      says: ['So what did I just say?', '내가 방금 뭐라고 했게?'],
      hears: {
        quick: ['Repeat it. Word for word.', '따라 해 봐. 한 글자도 빼지 말고.'],
        slow: ['You don’t care what I say.', '넌 내 말에 관심이 없어.'],
      },
      end: [
        'I missed it. The phone is in my bag. Tell me again.',
        '못 들었어. 휴대폰 가방에 넣었어. 다시 말해 줘.',
      ],
    },
    {
      when: ['{N} asks why and {O} says, “Because.”', '{N}이 왜냐고 묻는데 {O}이 “그냥” 할 때'],
      alone: true,
      says: ['“Because” isn’t an answer.', '“그냥”은 대답이 아니야.'],
      hears: {
        quick: ['You don’t know why, either.', '너도 이유를 모르는구나.'],
        slow: ['You’re hiding something.', '너 뭐 숨기고 있지.'],
      },
      end: ['You’re right. Here’s the real reason.', '네 말이 맞아. 진짜 이유 말해 줄게.'],
    },
    {
      when: [
        '{O} gives away the end of {N}’s story',
        '{N}이 하는 얘기의 결말을 {O}이 먼저 말해 버릴 때',
      ],
      alone: true,
      says: ['Do you want to tell it?', '그럼 네가 얘기할래?'],
      hears: {
        quick: ['Stop talking. Now.', '말 좀 그만해.'],
        slow: ['You always ruin it.', '넌 꼭 다 망쳐.'],
      },
      end: [
        'I took your ending. Tell me another one.',
        '내가 결말을 뺏었네. 다른 얘기 하나 해 줘.',
      ],
    },
    {
      when: [
        '{N} is telling a story and {O} says, “I know this one.”',
        '{N}이 한창 얘기하는데 {O}이 “그거 들었어” 할 때',
      ],
      says: ['You don’t know the good part.', '제일 재밌는 데는 모르잖아.'],
      hears: {
        quick: ['Sit down and listen.', '앉아서 들어.'],
        slow: ['You’re bored with me.', '넌 내가 지루하구나.'],
      },
      end: ['Then tell me the good part. I’m all ears.', '그럼 재밌는 데 얘기해 줘. 듣고 있어.'],
    },
  ],
  Cancer: [
    {
      when: [
        '{N} cooks and {O} says, “I already ate.”',
        '{N}이 밥을 해 놨는데 {O}이 “나 먹고 왔어” 할 때',
      ],
      alone: true,
      says: ['It’s fine. I’ll eat alone.', '괜찮아. 혼자 먹으면 돼.'],
      hears: {
        quick: ['You ruined dinner.', '네가 저녁을 망쳤어.'],
        slow: ['I did all this for nothing.', '괜히 했네.'],
      },
      end: ['I’m hungry again. Is there any left?', '다시 배고파졌어. 남은 거 있어?'],
    },
    {
      when: [
        '{N} saves a seat and {O} sits somewhere else',
        '{N}이 자리를 맡아 놨는데 {O}이 다른 데 앉을 때',
      ],
      careless: 'O',
      alone: true,
      says: ['No, no, sit where you want.', '아냐, 앉고 싶은 데 앉아.'],
      hears: {
        quick: ['Go sit with your new friends.', '새 친구들이랑 앉든가.'],
        slow: ['I’ll remember this.', '이거 기억해 둘게.'],
      },
      end: [
        'I didn’t see that you saved it. Is it still free?',
        '맡아 놓은 줄 몰랐어. 아직 비어 있어?',
      ],
    },
    {
      when: [
        '{N} asks how it was and {O} says, “Long.”',
        '{N}이 어땠냐고 묻는데 {O}이 “길었어” 하고 말 때',
      ],
      alone: true,
      says: ['Okay. I won’t ask.', '알았어. 안 물어볼게.'],
      hears: {
        quick: ['Talk to me. Now.', '얘기해. 지금.'],
        slow: ['You shut the door on me.', '넌 나한테 문을 닫아 버려.'],
      },
      end: [
        'It was long, and then it got funny. Sit down.',
        '길었는데, 나중엔 웃겼어. 앉아 봐, 얘기해 줄게.',
      ],
    },
    {
      when: [
        '{N} had a big day and {O} doesn’t ask how it went',
        '{N}에게 중요한 날이었는데 {O}이 어땠냐고 안 물을 때',
      ],
      careless: 'O',
      alone: true,
      says: ['Never mind. It wasn’t important.', '됐어. 별일 아니었어.'],
      hears: {
        quick: ['Guess what you forgot.', '네가 뭘 잊었는지 맞혀 봐.'],
        slow: ['You forgot about me.', '넌 날 잊었어.'],
      },
      end: [
        'I forgot to ask. How did it go? I want all of it.',
        '물어보는 걸 깜빡했어. 어땠어? 처음부터 다 듣고 싶어.',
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
      alone: true,
      says: ['Notice anything?', '뭐 달라진 거 없어?'],
      hears: {
        quick: ['There’s one right answer. You have ten seconds.', '정답은 하나야. 십 초 줄게.'],
        slow: ['You don’t even look at me.', '넌 날 보지도 않아.'],
      },
      end: [
        'Your hair looks great. I should have said it at the door.',
        '머리 진짜 잘됐다. 보자마자 말할걸 그랬어.',
      ],
    },
    {
      when: [
        '{N} cooks for everybody and {O} reaches for the salt',
        '{N}이 다 같이 먹을 걸 만들었는데 {O}이 소금부터 찾을 때',
      ],
      alone: true,
      says: ['You haven’t even tried it.', '아직 먹어 보지도 않았잖아.'],
      hears: {
        quick: ['Put that salt down. Slowly.', '그 소금 내려놔. 천천히.'],
        slow: ['Nothing I do is good enough.', '내가 하는 건 다 별로지.'],
      },
      end: ['I put the salt away. Can I have seconds?', '소금 치웠어. 한 그릇 더 먹어도 돼?'],
    },
    {
      when: [
        '{O} tells the story and leaves out {N}',
        '{O}이 사람들한테 얘기하면서 {N} 얘기만 쏙 뺄 때',
      ],
      unlike: ['Libra'],
      alone: true,
      says: ['And whose idea was that?', '그거 누구 생각이었더라?'],
      hears: {
        quick: ['You stole it.', '네가 가로챘어.'],
        slow: ['You left me out.', '나는 왜 빼.'],
      },
      end: [
        'It was yours. I went back and told them.',
        '네 생각이었지. 다시 가서 다들한테 말했어.',
      ],
    },
    {
      when: [
        '{N} cleaned up after the party and {O} walked right past it',
        '파티가 끝나고 {N}이 다 치웠는데 {O}이 그냥 지나갈 때',
      ],
      careless: 'O',
      alone: true,
      says: ['And who did all of this?', '이거 다 누가 했는데?'],
      hears: {
        quick: ['Say thank you. Now.', '고맙다고 해. 지금 당장.'],
        slow: ['You didn’t lift a finger.', '넌 손 하나 까딱 안 했어.'],
      },
      end: ['I saw it. Thank you. I should have said so.', '봤어. 고마워. 바로 말할걸 그랬어.'],
    },
  ],
  Virgo: [
    {
      when: [
        'it was {O}’s turn and {N} had to ask',
        '{O} 차례였는데 {N}이 먼저 말을 꺼내야 했을 때',
      ],
      alone: true,
      says: ['I’ll just do it myself.', '그냥 내가 할게.'],
      hears: {
        quick: ['You’re no help.', '넌 도움이 안 돼.'],
        slow: ['I knew you’d forget.', '잊어버릴 줄 알았어.'],
      },
      end: ['It was my turn. It’s done now.', '내 차례였어. 지금 다 해 놨어.'],
    },
    {
      when: [
        '{O} says, “Good enough,” and {N} can see that it isn’t',
        '{O}은 “이 정도면 됐어” 하는데 {N}이 보기엔 아닐 때',
      ],
      unlike: ['Virgo'],
      alone: true,
      says: ['It’s crooked.', '삐뚤어졌잖아.'],
      hears: {
        quick: ['Start over.', '처음부터 다시 해.'],
        slow: ['You can’t do anything right.', '넌 제대로 하는 게 없어.'],
      },
      end: [
        'You’re right, it’s crooked. Hold this end for me.',
        '네 말이 맞아, 삐뚤어졌네. 이쪽 좀 잡아 줘.',
      ],
    },
    {
      when: [
        '{N} writes a list and {O} asks what’s on it',
        '{N}이 목록을 써 줬는데 {O}이 뭐라고 적었냐고 물을 때',
      ],
      alone: true,
      says: ['Did you read it?', '읽어 보긴 했어?'],
      hears: {
        quick: ['There will be a test.', '이따 시험 볼 거야.'],
        slow: ['You don’t take me seriously.', '넌 내 말을 가볍게 여겨.'],
      },
      end: ['Now I did. All of it, even the back.', '지금 다 읽었어. 뒷면까지 전부.'],
    },
    {
      when: ['{O} tells {N}, “You worry too much.”', '{O}이 {N}에게 “걱정도 많다” 할 때'],
      alone: true,
      says: ['Somebody has to.', '누군가는 해야지.'],
      hears: {
        quick: ['You’re careless.', '넌 너무 덜렁대.'],
        slow: ['I’m doing this all alone.', '나 혼자 다 챙기고 있어.'],
      },
      end: [
        'You were right to check. The window was open.',
        '확인하길 잘했어. 창문이 열려 있더라.',
      ],
    },
  ],
  Libra: [
    {
      when: ['{O} plans Sunday without {N}', '{O}이 {N}에게 묻지 않고 일요일 약속을 잡을 때'],
      unlike: ['Libra'],
      ahead: 'O',
      careless: 'O',
      alone: true,
      says: ['Did anybody ask me?', '나한테 물어본 사람 있어?'],
      hears: {
        quick: ['Cancel it. All of it.', '취소해. 전부 다.'],
        slow: ['You don’t need me there.', '난 없어도 되는구나.'],
      },
      end: [
        'I should have asked you first. What do you want to do Sunday?',
        '너한테 먼저 물어볼걸 그랬어. 일요일에 뭐 하고 싶어?',
      ],
    },
    {
      when: [
        '{O} cuts the cake and takes the bigger half',
        '{O}이 케이크를 자르더니 큰 쪽을 집을 때',
      ],
      unlike: ['Libra'],
      alone: true,
      says: ['Is that the bigger half?', '그거 큰 쪽 아니야?'],
      hears: {
        quick: ['I measured it.', '내가 재 봤어.'],
        slow: ['You only think of yourself.', '넌 너만 생각해.'],
      },
      end: ['Let’s trade. Yours is smaller.', '바꾸자. 네 게 더 작아.'],
    },
    {
      when: ['{O} cuts {N} off for the second time', '{O}이 {N}의 말을 두 번째로 자를 때'],
      alone: true,
      says: ['Can I finish?', '나 끝까지 말해도 돼?'],
      hears: {
        quick: ['You talk too much.', '넌 말이 너무 많아.'],
        slow: ['You don’t respect me.', '넌 날 무시해.'],
      },
      end: ['I cut you off. Go on, I’ll wait.', '내가 말을 잘랐네. 계속해, 기다릴게.'],
    },
    {
      when: [
        '{N} asks, “Which shirt?” and {O} says, “Both.”',
        '{N}이 “어느 셔츠?” 하고 묻는데 {O}이 “둘 다” 할 때',
      ],
      alone: true,
      says: ['I can’t wear both.', '둘 다 입을 순 없잖아.'],
      hears: {
        quick: ['Try again. Look this time.', '다시 봐. 이번엔 제대로.'],
        slow: ['You don’t care how I look.', '내가 뭘 입든 상관없구나.'],
      },
      end: ['The blue one. This time I really looked.', '파란 거. 이번엔 제대로 봤어.'],
    },
  ],
  Scorpio: [
    {
      when: [
        '{N} hears {O}’s news from somebody else',
        '{N}이 {O}의 소식을 다른 사람에게 먼저 들을 때',
      ],
      alone: true,
      says: ['When were you going to tell me?', '나한텐 언제 말하려고 했어?'],
      hears: {
        quick: ['You have some explaining to do.', '너 해명할 게 많아.'],
        slow: ['You don’t trust me.', '넌 날 안 믿는구나.'],
      },
      end: [
        'You should have heard it from me. Here’s all of it.',
        '나한테 먼저 들었어야 했는데. 처음부터 다 얘기할게.',
      ],
    },
    {
      when: [
        '{O} laughs at a message and says, “It’s nothing.”',
        '{O}이 메시지를 보고 웃더니 “아무것도 아냐” 할 때',
      ],
      alone: true,
      says: ['What’s so funny?', '뭐가 그렇게 웃겨?'],
      hears: {
        quick: ['Give me your phone.', '휴대폰 이리 내.'],
        slow: ['You’re laughing at me.', '나 보고 웃는 거지.'],
      },
      end: ['Here, read it. It’s the dog video.', '자, 봐. 그 강아지 영상이야.'],
    },
    {
      when: [
        '{O} says, “I’ll tell you later,” and doesn’t',
        '{O}이 “이따 말해 줄게” 하고는 말을 안 할 때',
      ],
      alone: true,
      says: ['It’s later now.', '지금이 그 “이따”야.'],
      hears: {
        quick: ['Talk. I’m counting to three.', '말해. 셋 센다.'],
        slow: ['You’re keeping something from me.', '너 나한테 숨기는 거 있지.'],
      },
      end: [
        'You’re right, it’s later. Here’s what happened.',
        '맞아, 이따가 됐네. 무슨 일이었냐면.',
      ],
    },
    {
      when: [
        '{O} asks, “Are you mad?” and doesn’t believe the answer',
        '{O}이 “화났어?” 하고 묻고는 대답을 안 믿을 때',
      ],
      alone: true,
      says: ['I’m not mad.', '나 화 안 났어.'],
      hears: {
        quick: ['Ask me again. I dare you.', '어디 한 번 더 물어봐.'],
        slow: ['You should know why.', '왜인지 네가 알아야지.'],
      },
      end: [
        'Okay. If you are, I’d like to hear it.',
        '알았어. 혹시 그런 거면 얘기해 줘. 듣고 싶어.',
      ],
    },
  ],
  Sagittarius: [
    {
      when: ['{O} tells {N} to take a jacket', '{O}이 {N}에게 겉옷 챙기라고 할 때'],
      alone: true,
      says: ['I’m not cold.', '나 안 추워.'],
      hears: {
        quick: ['You’re not my mother.', '네가 우리 엄마야?'],
        slow: ['I don’t need you.', '네 도움은 필요 없어.'],
      },
      end: [
        'You’re right, it’s warm. I’ll carry the jackets.',
        '네 말이 맞네, 따뜻해. 겉옷은 내가 들게.',
      ],
    },
    {
      when: ['{O} asks {N} the same question twice', '{O}이 {N}에게 같은 걸 두 번 물을 때'],
      alone: true,
      says: ['You just asked me that.', '방금 물어봤잖아.'],
      hears: {
        quick: ['You don’t listen.', '넌 제대로 안 들어.'],
        slow: ['You’re getting on my nerves.', '너 때문에 짜증 나.'],
      },
      end: [
        'I heard you the first time. I was just worried.',
        '처음에 들었어. 그냥 걱정돼서 그랬어.',
      ],
    },
    {
      when: [
        '{O} wants to know exactly when {N} will be back',
        '{O}이 {N}에게 정확히 몇 시에 오냐고 할 때',
      ],
      alone: true,
      says: ['When it’s over.', '끝나면 오지.'],
      hears: {
        quick: ['Stop checking on me.', '나 좀 감시하지 마.'],
        slow: ['Don’t wait for me.', '기다리지 마.'],
      },
      end: ['Have fun. Just text me when you leave.', '재밌게 놀아. 출발할 때 문자만 해 줘.'],
    },
    {
      when: [
        '{N} says, “Let’s just walk,” and {O} opens the map',
        '{N}은 그냥 걷자는데 {O}이 지도를 켤 때',
      ],
      alone: true,
      says: ['We don’t need a map to walk.', '걷는 데 지도까지 필요해?'],
      hears: {
        quick: ['You’re no fun.', '넌 재미가 없어.'],
        slow: ['You do it all wrong.', '넌 다 틀렸어.'],
      },
      end: ['Map’s off. Left or right, you say.', '지도 껐어. 왼쪽, 오른쪽? 네가 말해.'],
    },
  ],
  Capricorn: [
    {
      when: ['{O} shows up ten minutes late', '{O}이 십 분 늦게 나타날 때'],
      unlike: ['Capricorn'],
      ahead: 'N',
      alone: true,
      says: ['We said seven.', '일곱 시라고 했잖아.'],
      hears: {
        quick: ['You owe me ten minutes.', '넌 나한테 십 분 빚졌어.'],
        slow: ['My time means nothing to you.', '내 시간은 안 중요하구나.'],
      },
      end: [
        'You were on time and I wasn’t. Dinner’s on me.',
        '넌 제때 왔는데 내가 늦었어. 저녁은 내가 살게.',
      ],
      endYoung: [
        'You were on time and I wasn’t. Snacks are on me.',
        '넌 제때 왔는데 내가 늦었어. 간식은 내가 살게.',
      ],
    },
    {
      when: [
        '{N} says you agreed on Thursday and {O} is sure it was Friday',
        '{N}은 목요일로 정했다는데 {O}은 분명히 금요일이었다고 할 때',
      ],
      alone: true,
      says: ['I wrote it down.', '내가 적어 놨어.'],
      hears: {
        quick: ['You’re wrong, and I can prove it.', '네가 틀렸고, 증거도 있어.'],
        slow: ['You weren’t listening.', '넌 그때 안 듣고 있었어.'],
      },
      end: [
        'You’re right, we said Thursday. Thursday it is.',
        '맞아, 목요일이라고 했지. 목요일로 하자.',
      ],
    },
    {
      when: [
        '{N} carries all the bags and {O} carries the keys',
        '{N}이 짐을 다 들었는데 {O}은 열쇠만 들고 있을 때',
      ],
      alone: true,
      says: ['No, no, I’ve got it.', '됐어, 내가 들게.'],
      hears: {
        quick: ['You’re lazy.', '넌 게을러.'],
        slow: ['I do everything by myself.', '나 혼자 다 하네.'],
      },
      end: ['Give me the heavy one. And then sit down.', '무거운 거 이리 줘. 그리고 좀 앉아 있어.'],
    },
    {
      when: ['{O} laughs at {N}’s calendar', '{O}이 {N}의 달력을 보고 웃을 때'],
      unlike: ['Capricorn'],
      says: ['At least one of us has one.', '둘 중 하나는 있어야지.'],
      hears: {
        quick: ['You’re a mess.', '넌 엉망이야.'],
        slow: ['You think this is a joke.', '넌 이게 우습구나.'],
      },
      end: ['Put me in it. In pen.', '나도 거기 적어 줘. 볼펜으로.'],
    },
  ],
  Aquarius: [
    {
      when: ['{O} shows {N} how to do it', '{O}이 {N}에게 하는 법을 가르치려 들 때'],
      alone: true,
      says: ['I have my own way.', '난 내 방식이 있어.'],
      hears: {
        quick: ['Your way is wrong.', '네 방식은 틀렸어.'],
        slow: ['I don’t need you here.', '넌 없어도 돼.'],
      },
      end: [
        'You do it your way. I’ll hold the flashlight.',
        '네 방식대로 해. 난 손전등 들고 있을게.',
      ],
    },
    {
      when: ['{O} says, “Everybody does it that way.”', '{O}이 “다들 그렇게 해” 할 때'],
      unlike: ['Aquarius'],
      alone: true,
      says: ['That’s not a reason.', '그건 이유가 안 돼.'],
      hears: {
        quick: ['Try again, with facts.', '근거를 대서 다시 말해 봐.'],
        slow: ['You’re boring.', '넌 재미없어.'],
      },
      end: ['Forget everybody. How would you do it?', '다들 그러든 말든. 너라면 어떻게 할래?'],
    },
    {
      when: ['{O} tells {N}, “You always say that.”', '{O}이 {N}에게 “넌 맨날 그 소리야” 할 때'],
      alone: true,
      says: ['I have never said that before.', '나 그 말 처음 하는데.'],
      hears: {
        quick: ['Check your facts.', '제대로 알고 말해.'],
        slow: ['You weren’t listening to me.', '넌 내 말을 안 듣고 있었어.'],
      },
      end: ['You’re right, this one is new. Go on.', '맞네, 이번 건 처음 들어. 계속해 봐.'],
    },
    {
      when: ['{O} tells {N}, “Be serious.”', '{O}이 {N}에게 “진지하게 좀 해” 할 때'],
      alone: true,
      says: ['I am serious.', '나 진지한데.'],
      hears: {
        quick: ['You don’t get it.', '넌 이해를 못 해.'],
        slow: ['You think I’m weird.', '넌 날 이상하게 보는구나.'],
      },
      end: [
        'Okay, seriously then. I want to hear all of it.',
        '알았어, 진지하게 들을게. 끝까지 다 말해 줘.',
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
      alone: true,
      says: ['No, whatever you like.', '아냐, 너 좋은 걸로 해.'],
      hears: {
        quick: ['Wrong. Guess again.', '틀렸어. 다시 골라.'],
        slow: ['You never ask me.', '나한테는 묻지도 않네.'],
      },
      end: [
        'I picked too fast. What did you really want?',
        '내가 너무 빨리 정했어. 진짜로는 뭐가 하고 싶었어?',
      ],
    },
    {
      when: [
        '{O} asks, “Are you okay?” with one hand on the door',
        '{O}이 “괜찮아?” 하고 묻는데 손은 벌써 문고리에 가 있을 때',
      ],
      alone: true,
      says: ['Sure. Go ahead.', '응. 가 봐.'],
      hears: {
        quick: ['Go, and see what happens.', '어디 가 봐.'],
        slow: ['You don’t really want to know.', '진짜 궁금한 건 아니구나.'],
      },
      end: ['I closed the door again. Are you really okay?', '문 다시 닫았어. 진짜 괜찮은 거야?'],
    },
    {
      when: [
        '{O} talks through the sad part of {N}’s movie',
        '{N}이 보던 영화의 슬픈 장면에서 {O}이 말을 걸 때',
      ],
      says: ['It’s okay, I wasn’t really watching.', '괜찮아, 제대로 안 보고 있었어.'],
      hears: {
        quick: ['Be quiet.', '조용히 해.'],
        slow: ['You don’t get me at all.', '넌 날 하나도 몰라.'],
      },
      end: [
        'Play it again from the start. I’ll be quiet this time.',
        '처음부터 다시 보자. 이번엔 조용히 있을게.',
      ],
    },
    {
      when: [
        '{O} asks, “What are you thinking?” and looks at the TV',
        '{O}이 “무슨 생각 해?” 하고는 텔레비전을 볼 때',
      ],
      alone: true,
      says: ['Nothing.', '아무 생각 안 해.'],
      hears: {
        quick: ['Turn that thing off.', '그것 좀 꺼.'],
        slow: ['You didn’t really ask.', '진짜로 물은 것도 아니잖아.'],
      },
      end: ['The TV’s off. Now I’m really asking.', '텔레비전 껐어. 이제 진짜로 묻는 거야.'],
    },
  ],
}

/** Two for each sign, so that two people with one sign still answer in their own way. */
export const ARGUE_REPLIES: Readonly<Record<Sign, readonly [Reply, Reply]>> = {
  Aries: [
    {
      says: ['What now?', '또 뭔데?'],
      hears: {
        quick: ['You’re always complaining.', '넌 맨날 불평이야.'],
        slow: ['You’re annoying me.', '너 귀찮아.'],
      },
    },
    {
      says: ['Okay, just tell me what to do.', '그래서 내가 뭘 하면 되는데?'],
      hears: {
        quick: ['Skip to the end.', '결론만 말해.'],
        slow: ['I don’t have time for you.', '너한테 쓸 시간 없어.'],
      },
    },
  ],
  Taurus: [
    {
      says: ['I’m not doing this now.', '지금은 이 얘기 안 할래.'],
      hears: {
        quick: ['You can wait.', '넌 기다려.'],
        slow: ['You’re not important.', '넌 안 중요해.'],
      },
    },
    {
      says: ['What’s the big deal?', '그게 그렇게 큰일이야?'],
      hears: {
        quick: ['You’re overreacting.', '네가 유난이야.'],
        slow: ['Your feelings don’t count.', '네 기분은 상관없어.'],
      },
    },
  ],
  Gemini: [
    {
      says: ['Wait, what is this about?', '잠깐, 지금 무슨 얘기야?'],
      hears: {
        quick: ['I wasn’t listening.', '안 듣고 있었어.'],
        slow: ['I didn’t even notice.', '난 알아채지도 못했어.'],
      },
    },
    {
      says: ['Why are you saying it like that?', '말을 왜 그렇게 해?'],
      hears: {
        quick: ['You said it wrong.', '네가 말을 잘못했어.'],
        slow: ['You’re the problem.', '문제는 너야.'],
      },
    },
  ],
  Cancer: [
    {
      says: ['Why are you mad at me?', '왜 나한테 화를 내?'],
      hears: {
        quick: ['You’re being mean.', '너 못됐다.'],
        slow: ['Now you have to say sorry.', '이제 네가 사과해.'],
      },
    },
    {
      says: ['Okay. I won’t say anything.', '알았어. 나 아무 말도 안 할게.'],
      hears: {
        quick: ['You’re too loud.', '너 목소리가 너무 커.'],
        slow: ['You hurt me.', '너 때문에 속상해.'],
      },
    },
  ],
  Leo: [
    {
      says: ['After everything I did today?', '오늘 내가 얼마나 애썼는데?'],
      hears: {
        quick: ['Clap first.', '박수부터 쳐.'],
        slow: ['You owe me.', '넌 나한테 빚졌어.'],
      },
    },
    {
      says: ['Why am I the bad guy now?', '왜 갑자기 내가 나쁜 사람이야?'],
      hears: {
        quick: ['Let’s talk about me.', '이제부터 내 얘기를 하자.'],
        slow: ['This is all your fault.', '이건 다 네 탓이야.'],
      },
    },
  ],
  Virgo: [
    {
      says: ['What exactly did I do wrong?', '내가 정확히 뭘 잘못했는데?'],
      hears: {
        quick: ['Prove it.', '증거를 대.'],
        slow: ['I did nothing wrong.', '난 잘못한 거 없어.'],
      },
    },
    {
      says: ['Let’s go through this step by step.', '하나씩 따져 보자.'],
      hears: {
        quick: ['This will take all night.', '이거 밤새 걸리겠네.'],
        slow: ['I kept a list of your mistakes.', '네 잘못을 다 적어 놨어.'],
      },
    },
  ],
  Libra: [
    {
      says: ['Let’s not fight about this.', '이런 걸로 싸우지 말자.'],
      hears: {
        quick: ['I don’t want to hear it.', '듣고 싶지 않아.'],
        slow: ['It’s not worth my time.', '얘기할 가치도 없어.'],
      },
    },
    {
      says: ['Let’s hear both sides.', '양쪽 얘기를 다 들어 보자.'],
      hears: {
        quick: ['You’re wrong, but politely.', '네가 틀렸어, 예의 바르게 말하면.'],
        slow: ['I’m not on your side.', '난 네 편이 아니야.'],
      },
    },
  ],
  Scorpio: [
    {
      says: ['What do you really want to say?', '진짜 하고 싶은 말이 뭐야?'],
      hears: {
        quick: ['I don’t believe you.', '난 네 말 안 믿어.'],
        slow: ['You’re not telling me everything.', '너 다 말 안 했지.'],
      },
    },
    {
      says: ['Is that what this is about?', '지금 그것 때문에 그래?'],
      hears: {
        quick: ['That’s silly.', '유치하다.'],
        slow: ['You made that up.', '네가 지어낸 거지.'],
      },
    },
  ],
  Sagittarius: [
    {
      says: ['Relax, it’s not a big deal.', '왜 그래, 별일 아니잖아.'],
      hears: {
        quick: ['Calm down.', '진정해.'],
        slow: ['It doesn’t matter to me.', '난 아무 상관 없어.'],
      },
    },
    {
      says: ['Come on, that’s a little funny.', '에이, 그래도 좀 웃기잖아.'],
      hears: {
        quick: ['You can’t take a joke.', '넌 농담도 못 받아.'],
        slow: ['I’m laughing at you.', '널 보고 웃는 거야.'],
      },
    },
  ],
  Capricorn: [
    {
      says: ['Can we do this later? I’m busy.', '나중에 하면 안 돼? 나 바빠.'],
      hears: {
        quick: ['Get in line.', '줄 서.'],
        slow: ['Work comes first.', '일이 너보다 먼저야.'],
      },
    },
    {
      says: ['I’ve had a long day.', '나 오늘 힘들었어.'],
      hears: {
        quick: ['Not my problem.', '내 알 바 아니야.'],
        slow: ['My day was worse than yours.', '네 하루보다 내 하루가 더 힘들었어.'],
      },
    },
  ],
  Aquarius: [
    {
      says: ['Let’s be logical about this.', '우리 논리적으로 얘기하자.'],
      hears: {
        quick: ['I win.', '내가 이겼어.'],
        slow: ['You’re too emotional.', '넌 너무 감정적이야.'],
      },
    },
    {
      says: ['I don’t see the problem.', '뭐가 문제인지 모르겠는데.'],
      hears: {
        quick: ['There is no problem. Next topic.', '문제없어. 다음 얘기.'],
        slow: ['You’re too sensitive.', '네가 예민한 거야.'],
      },
    },
  ],
  Pisces: [
    {
      says: ['Okay.', '응.'],
      hears: {
        quick: ['I stopped listening.', '이제 안 들을래.'],
        slow: ['I’m sad, and you missed it.', '나 속상한데 넌 몰랐지.'],
      },
    },
    {
      says: ['I didn’t say anything.', '나 아무 말도 안 했는데.'],
      hears: {
        quick: ['Leave me out of this.', '난 빼 줘.'],
        slow: ['Nobody noticed that I’m hurt.', '내가 서운한 건 아무도 모르네.'],
      },
    },
  ],
}
