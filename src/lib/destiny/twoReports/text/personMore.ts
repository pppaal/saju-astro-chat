/**
 * A second set of the texts about the person: the same twelve manners, other examples. The birth decides
 * which set a reader gets (see `pickOf`), so two readers with the same animal do not read the same scene.
 * What the person does fits every place of the tables: indoors, outdoors, a crowd or an empty room.
 */
import { b } from '../words'
import type { SeatWords } from './person'

export type SeatScene = Pick<
  SeatWords,
  'enter' | 'cue' | 'say' | 'sign' | 'headline' | 'trips' | 'works'
>

export const SEATS_MORE: Readonly<Record<string, SeatScene>> = {
  子: {
    enter: b(
      'They have a quick answer for everything, and the second joke is about themselves.',
      '뭐든 바로 받아치고, 두 번째 농담은 자기 얘기예요.'
    ),
    cue: b('Laugh, then ask:', '웃고 나서 물어보세요.'),
    say: b('"Okay, and what do you really do all day?"', '"그럼 진짜로는 하루 종일 뭐 하세요?"'),
    sign: {
      lead: b('Count the seconds before they answer.', '대답하기까지 몇 초인지 세어 보세요.'),
      rest: b(
        'Two seconds without a joke mean that they like the question.',
        '농담 없이 2초면 질문이 마음에 든 거예요.'
      ),
    },
    headline: b(
      'Funny in a group, different when it is just you.',
      '여럿일 땐 웃기고, 둘일 땐 달라요.'
    ),
    trips: b(
      'You both keep it light, and after five meetings you know nothing about each other.',
      '둘 다 가볍게만 얘기해서, 다섯 번을 만나도 서로를 몰라요.'
    ),
    works: b(
      'Go first: tell them one true thing about your week.',
      '먼저 내 한 주 얘기를 솔직하게 하나 하세요.'
    ),
  },
  丑: {
    enter: b(
      'They let you talk, and they remember what you said.',
      '내 말을 끝까지 듣고, 한 말을 기억해요.'
    ),
    cue: b('Then hand the turn over:', '그다음엔 차례를 넘기세요.'),
    say: b('"I\'ve talked enough. How was your week?"', '"제 얘기만 했네요. 이번 주 어땠어요?"'),
    sign: {
      lead: b('Look for one exact detail.', '구체적인 얘기가 하나 나오는지 보세요.'),
      rest: b(
        "They don't say much. One detail is already a lot.",
        '원래 말이 적은 사람이에요. 하나면 많이 말한 거예요.'
      ),
    },
    headline: b('Says little, and means it.', '말은 적어도 빈말은 없어요.'),
    trips: b(
      'You fill every silence, and they never get their turn.',
      '조용할 때마다 내가 말을 채워서, 그 사람 차례가 안 와요.'
    ),
    works: b(
      'Do something with your hands together: cook, build, carry.',
      '요리든 조립이든, 손을 쓰는 일을 같이 하세요.'
    ),
  },
  寅: {
    enter: b(
      'They tell you how things work here before you have asked.',
      '묻기도 전에 여기선 어떻게 하면 되는지 알려 줘요.'
    ),
    cue: b('Listen, then ask:', '듣고 나서 물어보세요.'),
    say: b('"What do you do when nobody needs you?"', '"아무도 안 찾는 날엔 뭐 하세요?"'),
    sign: {
      lead: b('See if they have to think about it.', '한참 생각하는지 보세요.'),
      rest: b(
        'If nothing comes to mind, offer them an afternoon without a plan.',
        '안 떠오른다고 하면, 계획 없는 오후를 같이 보내자고 하세요.'
      ),
    },
    headline: b(
      'Takes care of everybody, rarely of themselves.',
      '모두를 챙기면서 자기는 잘 안 챙겨요.'
    ),
    trips: b(
      'They solve your problem when you only wanted to tell somebody.',
      '그냥 들어 주길 바랐는데 해결책부터 말해요.'
    ),
    works: b(
      'Say first whether you want help or just somebody to listen.',
      '도와주면 좋겠는지, 들어만 주면 되는지 먼저 말하세요.'
    ),
  },
  卯: {
    enter: b(
      'They remember your name, and use it in the next sentence.',
      '이름을 한 번에 외우고, 다음 말에 바로 불러요.'
    ),
    cue: b('Give something back:', '나도 하나 돌려주세요.'),
    say: b(
      '"That was kind of you. Who does that for you?"',
      '"고마워요. 그쪽은 누가 그렇게 챙겨 줘요?"'
    ),
    sign: {
      lead: b('Look for a smile that takes a moment.', '조금 늦게 웃는지 보세요.'),
      rest: b(
        "They don't hear that question often. Let them take their time.",
        '자주 듣는 질문이 아니에요. 천천히 대답하게 두세요.'
      ),
    },
    headline: b(
      "So polite that you can't tell if they like you.",
      '너무 예의 발라서 좋아하는지 알 수가 없어요.'
    ),
    trips: b(
      'They say yes to everything, and you never learn what they want.',
      '뭐든 좋다고 해서 정작 뭘 원하는지 몰라요.'
    ),
    works: b(
      'Name two places and ask which one they would pick alone.',
      '두 곳을 말하고, 혼자라면 어디로 갈지 물어보세요.'
    ),
  },
  辰: {
    enter: b(
      'They ask you why, and they want a real reason.',
      '왜 그런지 묻고, 진짜 이유를 듣고 싶어 해요.'
    ),
    cue: b('Give them one, then ask:', '하나 말해 주고, 되물어 보세요.'),
    say: b('"And what would change your mind?"', '"그럼 어떤 말이면 생각이 바뀔까요?"'),
    sign: {
      lead: b('See if they take the question seriously.', '진지하게 생각하는지 보세요.'),
      rest: b(
        'Somebody who can change their mind is worth a second evening.',
        '생각을 바꿀 줄 아는 사람이면 한 번 더 만나 볼 만해요.'
      ),
    },
    headline: b(
      'Has an opinion, and wants to hear yours.',
      '자기 생각이 있고, 내 생각도 듣고 싶어 해요.'
    ),
    trips: b(
      'You give in to keep the peace, and the talk gets boring for them.',
      '싸우기 싫어 맞춰 주면, 그 사람은 얘기가 재미없어져요.'
    ),
    works: b(
      'Disagree once, kindly, on the first evening.',
      '첫날 저녁에 한 번은 부드럽게 반대해 보세요.'
    ),
  },
  巳: {
    enter: b(
      'They watch first. Then they say one thing, and it is exactly right.',
      '먼저 보기만 해요. 그러다 한마디 하는데, 딱 맞는 말이에요.'
    ),
    cue: b('Pick that up:', '그 말을 이어받으세요.'),
    say: b('"How did you know that?"', '"그건 어떻게 알았어요?"'),
    sign: {
      lead: b('Look for a short story.', '짧은 이야기가 나오는지 보세요.'),
      rest: b(
        'If you get one, they have decided that you are all right.',
        '나오면, 괜찮은 사람이라고 생각한 거예요.'
      ),
    },
    headline: b('Sees a lot, says it late.', '많이 보고, 늦게 말해요.'),
    trips: b(
      'You ask three questions in a row, and they stop talking.',
      '질문을 세 개 연달아 하면 입을 닫아요.'
    ),
    works: b('Ask one thing, then tell them one thing.', '하나 물었으면, 하나는 내 얘기를 하세요.'),
  },
  午: {
    enter: b(
      "Five minutes later you know each other's first name and one funny story.",
      '5분 만에 서로 이름과 웃긴 이야기 하나를 알게 돼요.'
    ),
    cue: b('Then slow it down:', '그다음엔 조금 천천히 가세요.'),
    say: b('"What was your best day this year?"', '"올해 제일 좋았던 날은 언제예요?"'),
    sign: {
      lead: b('Listen for a place.', '장소가 나오는지 들어 보세요.'),
      rest: b('If they offer to show it to you, say yes.', '같이 가 보자고 하면 그러자고 하세요.'),
    },
    headline: b(
      'Knows everybody, so say that you mean them.',
      '아는 사람이 많으니, 그 사람이 궁금하다고 말하세요.'
    ),
    trips: b(
      "You think they are like this with everyone, and you don't ask.",
      '누구에게나 이런 줄 알고 안 물어봐요.'
    ),
    works: b(
      'Name one day and one place. "Sometime" gets lost.',
      '날짜 하나, 장소 하나를 말하세요. "언제 한번"은 잊혀요.'
    ),
  },
  未: {
    enter: b(
      'They speak quietly, and they look at you when you answer.',
      '조용히 말하고, 내가 대답할 때 나를 봐요.'
    ),
    cue: b('Ask what they would like:', '뭘 좋아하는지 물어보세요.'),
    say: b(
      '"What would you do today if it were all up to you?"',
      '"오늘을 마음대로 쓸 수 있으면 뭐 하실래요?"'
    ),
    sign: {
      lead: b('Wait for an answer that is only about them.', '그 사람만의 대답을 기다리세요.'),
      rest: b(
        '"Whatever you like" doesn\'t count. Ask once more.',
        '"아무거나요"는 빼고, 한 번 더 물어보세요.'
      ),
    },
    headline: b(
      'Thinks of everyone else first, so think of them.',
      '늘 남을 먼저 생각하니, 나는 그 사람을 먼저 생각하세요.'
    ),
    trips: b(
      'You get used to being looked after, and you stop asking.',
      '챙김받는 데 익숙해져서 안 물어보게 돼요.'
    ),
    works: b(
      'Remember one small thing they like, and bring it next time.',
      '좋아한다던 작은 걸 기억했다가 다음에 가져가세요.'
    ),
  },
  申: {
    enter: b(
      "They know a trick for this, and they can't keep it to themselves.",
      '이럴 때 쓰는 요령을 알고 있고, 말을 안 하고는 못 배겨요.'
    ),
    cue: b('Try it, then say:', '해 보고 나서 말하세요.'),
    say: b('"That works. What else should I know?"', '"진짜 되네요. 또 알아 둘 거 있어요?"'),
    sign: {
      lead: b('See if they ask you something back.', '나한테도 되묻는지 보세요.'),
      rest: b(
        'If they want to learn one from you, you two have something to do.',
        '나한테도 하나 배우고 싶어 하면, 둘이 할 일이 생긴 거예요.'
      ),
    },
    headline: b('Learns fast, gets bored fast.', '빨리 배우고, 빨리 지루해해요.'),
    trips: b(
      'You plan the same dinner three times, and they start to look at the clock.',
      '같은 저녁을 세 번 하면 시계를 보기 시작해요.'
    ),
    works: b(
      'Do something that neither of you can do yet.',
      '둘 다 아직 못하는 걸 같이 해 보세요.'
    ),
  },
  酉: {
    enter: b(
      'They say exactly what they think, and a second later they smile.',
      '생각한 대로 딱 말하고, 1초 뒤에 웃어요.'
    ),
    cue: b('Take it well, and ask:', '기분 좋게 받고 물어보세요.'),
    say: b('"What do people get wrong about you?"', '"사람들이 어떤 점을 오해해요?"'),
    sign: {
      lead: b('Look for the softer answer.', '조금 부드러운 대답이 나오는지 보세요.'),
      rest: b(
        'They sound strict. If they laugh about it, that is the real one.',
        '말투는 딱딱해도, 그 얘기에 웃으면 그게 진짜 모습이에요.'
      ),
    },
    headline: b(
      'Strict about small things, warm about big ones.',
      '작은 일엔 깐깐하고, 큰일엔 따뜻해요.'
    ),
    trips: b('You hear the tone and miss what they meant.', '말투만 듣고 무슨 뜻인지 놓쳐요.'),
    works: b(
      'Ask "do you mean it like that?" before you are hurt.',
      '서운해하기 전에 "그런 뜻이에요?" 하고 물어보세요.'
    ),
  },
  戌: {
    enter: b(
      "You are still digging in your bag for your keys. They wait, and they don't sigh.",
      '가방에서 열쇠를 한참 찾는데, 한숨 한 번 안 쉬고 기다려요.'
    ),
    cue: b('Tell them that you noticed:', '알아챘다고 말하세요.'),
    say: b('"You didn\'t have to wait. Thank you."', '"안 기다려도 됐는데, 고마워요."'),
    sign: {
      lead: b('See if they wave it away.', '별거 아니라고 하는지 보세요.'),
      rest: b(
        'That is how they say they liked doing it. Ask them along next time.',
        '좋아서 했다는 뜻이에요. 다음엔 같이 가자고 하세요.'
      ),
    },
    headline: b('Shows up every time, and never mentions it.', '매번 와 주면서 생색은 안 내요.'),
    trips: b(
      'You notice how much they did only when they stop.',
      '그만두고 나서야 얼마나 해 줬는지 알게 돼요.'
    ),
    works: b(
      'Thank them for one exact thing, every time.',
      '볼 때마다 한 가지를 콕 집어 고맙다고 하세요.'
    ),
  },
  亥: {
    enter: b('Two minutes in, you are talking about food.', '2분 만에 먹는 얘기를 하고 있어요.'),
    cue: b('Go along with it:', '맞장구치면서 물어보세요.'),
    say: b(
      '"What\'s the one dish you make better than anyone?"',
      '"남들보다 잘하는 요리 하나가 뭐예요?"'
    ),
    sign: {
      lead: b('Look for an invitation inside the answer.', '대답 속에 초대가 있는지 보세요.'),
      rest: b(
        '"I\'d have to cook it for you" is one. Take it.',
        '"한번 해 드려야 하는데"가 초대예요. 받으세요.'
      ),
    },
    headline: b(
      'Shy in a crowd, generous at a small table.',
      '사람이 많으면 수줍고, 작은 식탁에선 후해요.'
    ),
    trips: b(
      'You invite them to something loud, and they cancel.',
      '시끄러운 데로 부르면 취소해요.'
    ),
    works: b(
      'Ask what they like to eat, and go there early.',
      '뭘 좋아하는지 물어보고, 사람이 없는 이른 시간에 가세요.'
    ),
  },
}
