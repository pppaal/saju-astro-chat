/** A second set of the evenings for two: same animals, other examples. The birth decides which one is read. */
import { b } from '../words'
import type { CoupleWords } from './couple'

export const COUPLES_MORE: Readonly<Record<string, CoupleWords>> = {
  子: {
    headline: b('You two are the loudest table.', '제일 시끄러운 테이블이 우리예요.'),
    text: b(
      'The stories are good, and you have told them all before. Ask for a new one:',
      '재미있는 얘기인데 다 들어 본 거예요. 새 얘기를 청하세요.'
    ),
    say: b(
      '"What happened this week that you haven\'t told me?"',
      '"이번 주에 나한테 안 한 얘기 있어?"'
    ),
    sign: {
      lead: b('Look for the one that starts slowly.', '천천히 시작하는 얘기를 들어 보세요.'),
      rest: b(
        "Funny stories start fast. The important ones don't.",
        '웃긴 얘기는 빨리 시작해요. 중요한 얘기는 안 그래요.'
      ),
    },
    part: b(
      'You talk a lot. Check that you also hear each other.',
      '말은 많이 해요. 서로 듣고 있는지도 보세요.'
    ),
    trips: b(
      'Both talk at once, and both think they said it.',
      '둘 다 동시에 말하고, 둘 다 말했다고 생각해요.'
    ),
    works: b(
      'Repeat the last thing you heard before you answer.',
      '대답하기 전에 방금 들은 말을 한번 되풀이하세요.'
    ),
  },
  丑: {
    headline: b(
      'No surprises tonight, and nobody misses them.',
      '오늘은 놀랄 일이 없고, 그래서 좋아요.'
    ),
    text: b(
      'You eat slowly, and the place is nearly empty. It is the right moment to ask:',
      '천천히 먹다 보니 가게가 거의 비었어요. 이때 물어보세요.'
    ),
    say: b('"What would you like to stay exactly as it is?"', '"지금 이대로였으면 하는 게 뭐야?"'),
    sign: {
      lead: b('Listen to the end without adding anything.', '덧붙이지 말고 끝까지 들으세요.'),
      rest: b('You will hear what they are proud of.', '뭘 뿌듯해하는지 듣게 돼요.'),
    },
    part: b(
      'You two are steady. Say out loud that you like it.',
      '둘은 한결같아요. 그게 좋다고 말로 하세요.'
    ),
    trips: b(
      'One says "everything\'s fine," and the other believes it for a month.',
      '한 사람이 "다 괜찮아" 하면, 다른 사람은 한 달을 믿어요.'
    ),
    works: b(
      'Ask one more time: "Fine, or just tired?"',
      '한 번 더 물어보세요. "괜찮은 거야, 피곤한 거야?"'
    ),
  },
  寅: {
    headline: b('Phones away, and no work stories.', '휴대폰은 넣고, 일 얘기도 없이요.'),
    text: b(
      'One of you came straight from a long day and still talks like a boss. Wait for the food. Then say:',
      '한 사람은 긴 하루를 마치고 바로 와서 아직 일하는 말투예요. 음식이 나오면 말하세요.'
    ),
    say: b(
      '"You\'re off duty now. What do you feel like doing?"',
      '"이제 퇴근이야. 뭐 하고 싶어?"'
    ),
    sign: {
      lead: b(
        'Look for something that is not useful at all.',
        '아무 쓸모 없는 대답이 나오는지 보세요.'
      ),
      rest: b('That is the one to do next weekend.', '다음 주말엔 그걸 하면 돼요.'),
    },
    part: b(
      'One of you never stops working. Give that one an evening off.',
      '한 사람은 쉬질 않아요. 하루 저녁은 쉬게 해 주세요.'
    ),
    trips: b(
      'One fixes things that nobody asked to have fixed.',
      '아무도 부탁 안 한 걸 고쳐 놓아요.'
    ),
    works: b(
      'Say "thanks, I\'ve got this one," and then really do it.',
      '"고마워, 이건 내가 할게" 하고 정말로 하세요.'
    ),
  },
  卯: {
    headline: b('You both look at the menu for too long.', '둘 다 메뉴판을 너무 오래 봐요.'),
    text: b(
      'Nobody wants to pick the wrong thing for the other one. Close the menu and ask:',
      '서로 상대가 싫어할까 봐 못 골라요. 메뉴판을 덮고 물어보세요.'
    ),
    say: b(
      '"What do I always pick that you don\'t like?"',
      '"내가 자주 고르는데 넌 별로인 거 있어?"'
    ),
    sign: {
      lead: b('Look for a laugh before the answer.', '대답 전에 웃는지 보세요.'),
      rest: b(
        'They have known it for a while, and it is smaller than you think.',
        '한참 전부터 알던 거고, 생각보다 작은 일이에요.'
      ),
    },
    part: b(
      'You are careful with each other. A little too careful.',
      '서로 조심해요. 조금 지나치게요.'
    ),
    trips: b(
      'Small dislikes get collected, and nobody says them.',
      '작은 불만이 모이기만 하고 말로는 안 나와요.'
    ),
    works: b(
      'Once a week, each of you may complain about one small thing.',
      '일주일에 한 번, 작은 불평을 하나씩 해도 되는 날을 정하세요.'
    ),
  },
  辰: {
    headline: b('Two people, two ways to get there.', '가는 길도 둘이 달라요.'),
    text: b(
      'One wants to walk, the other has already called a car. Laugh about it, and ask:',
      '한 사람은 걷자고 하고, 한 사람은 벌써 택시를 불렀어요. 웃고 나서 물어보세요.'
    ),
    say: b('"What should we always decide together?"', '"꼭 같이 정할 건 뭘로 할까?"'),
    sign: {
      lead: b('Look for one thing, not a list.', '하나만 나오는지 보세요.'),
      rest: b(
        'One is enough. For everything else, take turns.',
        '하나면 돼요. 나머지는 번갈아 하면 돼요.'
      ),
    },
    part: b(
      'Two strong heads. Agree on who decides what.',
      '둘 다 고집이 있어요. 누가 뭘 정할지 나누세요.'
    ),
    trips: b('You both explain, and nobody asks.', '둘 다 설명만 하고, 묻는 사람이 없어요.'),
    works: b(
      'End one argument with a question instead of a reason.',
      '말다툼을 한 번은 이유 말고 질문으로 끝내세요.'
    ),
  },
  巳: {
    headline: b('The quiet one picked the place.', '말 없는 쪽이 고른 집이에요.'),
    text: b(
      'It is better than anything you would have found. Say so, and then ask:',
      '내가 찾았을 곳보다 좋아요. 그렇다고 말하고 물어보세요.'
    ),
    say: b('"What else have you been planning?"', '"또 뭘 생각해 뒀어?"'),
    sign: {
      lead: b('Look for a small smile.', '슬쩍 웃는지 보세요.'),
      rest: b(
        'There is a plan. Let them tell it when it is ready.',
        '계획이 있는 거예요. 준비되면 말하게 두세요.'
      ),
    },
    part: b(
      'One of you thinks for weeks and says it in one sentence.',
      '한 사람은 몇 주를 생각하고 한 문장으로 말해요.'
    ),
    trips: b('You hear the result, and not the reasons.', '결론만 듣고 이유는 못 들어요.'),
    works: b(
      'Ask to hear it while it is still half-finished.',
      '덜 된 생각일 때 들려 달라고 하세요.'
    ),
  },
  午: {
    headline: b(
      'You meet three people you know on the way.',
      '가는 길에 아는 사람을 셋이나 만나요.'
    ),
    text: b(
      'You say hello, and you keep walking. At the table, ask:',
      '인사만 하고 계속 걸어요. 자리에 앉으면 물어보세요.'
    ),
    say: b('"What do you like best when it\'s just us?"', '"우리 둘만 있을 때 뭐가 제일 좋아?"'),
    sign: {
      lead: b('See if the answer is small.', '작은 대답인지 보세요.'),
      rest: b(
        'Small things are easy to do again on Sunday.',
        '작은 거면 일요일에 또 할 수 있어요.'
      ),
    },
    part: b(
      'You are fun for everyone else. Save some of it.',
      '남들한테 재미있는 사람들이에요. 둘이 쓸 몫도 남기세요.'
    ),
    trips: b(
      'The best stories go to the guests, and the tired face comes home.',
      '재미있는 얘기는 손님한테 하고, 집에는 지친 얼굴로 와요.'
    ),
    works: b(
      'Tell each other first, before anyone else hears it.',
      '재미있는 일은 남보다 먼저 서로에게 말하세요.'
    ),
  },
  未: {
    headline: b('Swap jobs tonight.', '오늘은 역할을 바꿔요.'),
    text: b(
      'At the table one of you always pours, passes and asks if it tastes good. Be faster this time, and say:',
      '식탁에서 늘 한 사람이 따르고 건네고 맛있냐고 물어요. 이번엔 먼저 시작하고 말하세요.'
    ),
    say: b('"Let me do that tonight."', '"오늘은 내가 할게."'),
    sign: {
      lead: b('See how long they stay seated.', '얼마나 앉아 있는지 보세요.'),
      rest: b('Five minutes is a good start.', '5분이면 잘한 거예요.'),
    },
    part: b(
      'One of you gives more. Both of you know it.',
      '한 사람이 더 해 주고 있고, 둘 다 알아요.'
    ),
    trips: b(
      'The one who gives waits to be asked, and nobody asks.',
      '해 주는 쪽은 물어봐 주길 기다리는데 아무도 안 물어요.'
    ),
    works: b(
      'Take over one job at home completely, without a reminder.',
      '집안일 하나는 말 안 해도 내가 다 하세요.'
    ),
  },
  申: {
    headline: b('You both know a better way to do it.', '둘 다 더 좋은 방법을 알고 있어요.'),
    text: b(
      'The waiter explains the menu, and you two are already improving it. When you are alone again, ask:',
      '직원이 메뉴를 설명하는데 둘 다 벌써 더 나은 조합을 찾아요. 둘만 남으면 물어보세요.'
    ),
    say: b('"What did you figure out this week?"', '"이번 주에 새로 알아낸 거 있어?"'),
    sign: {
      lead: b('Listen without a better idea.', '더 좋은 생각을 꺼내지 말고 들으세요.'),
      rest: b(
        'That is hard for both of you, so it gets noticed.',
        '둘 다 어려워하는 일이라 바로 티가 나요.'
      ),
    },
    part: b(
      'Two quick minds, and a lot of half-finished projects.',
      '머리 빠른 두 사람에, 벌여 놓은 일이 많아요.'
    ),
    trips: b(
      'A new idea comes before the old one is done.',
      '하던 일이 끝나기 전에 새 생각이 나와요.'
    ),
    works: b(
      'Finish one thing together before you start the next.',
      '다음 걸 시작하기 전에 하나를 같이 끝내세요.'
    ),
  },
  酉: {
    headline: b('You both notice that the fork is bent.', '포크가 휜 걸 둘 다 알아봐요.'),
    text: b(
      'Nothing gets past the two of you, and that includes each other. Use it the nice way and say:',
      '둘 다 눈이 밝아서 서로의 것도 다 보여요. 오늘은 좋은 쪽으로 써서 말하세요.'
    ),
    say: b('"I saw what you did for me on Monday."', '"월요일에 날 위해 해 준 거, 봤어."'),
    sign: {
      lead: b('Look for surprise.', '놀라는지 보세요.'),
      rest: b('They thought that nobody had noticed.', '아무도 모르는 줄 알았을 거예요.'),
    },
    part: b(
      'You see every mistake. Say what was right, too.',
      '실수는 다 보여요. 잘한 것도 말하세요.'
    ),
    trips: b(
      'You agree on what is wrong, and forget what works.',
      '뭐가 잘못됐는지는 잘 맞는데, 잘되는 건 잊어요.'
    ),
    works: b(
      'Before you fix something, say one thing that is good about it.',
      '고치기 전에 좋은 점 하나를 먼저 말하세요.'
    ),
  },
  戌: {
    headline: b('The food comes before you order it.', '시키기도 전에 음식이 나와요.'),
    text: b(
      'They know you two here. Stay a little longer than usual, and ask:',
      '여기선 둘을 알아봐요. 평소보다 조금 더 앉아 있다가 물어보세요.'
    ),
    say: b('"What are you looking forward to?"', '"요즘 기다려지는 게 뭐야?"'),
    sign: {
      lead: b(
        'Look for something that is not on the calendar yet.',
        '아직 달력에 없는 얘기인지 보세요.'
      ),
      rest: b('Put it there before you get home.', '집에 가기 전에 달력에 적으세요.'),
    },
    part: b(
      "You can rely on each other. Don't rely on guessing.",
      '서로 믿을 수 있어요. 짐작만 믿지는 마세요.'
    ),
    trips: b(
      'Both assume the other one knows, and nobody says it.',
      '둘 다 상대가 안다고 생각하고 아무도 말을 안 해요.'
    ),
    works: b('Say the obvious thing once a day.', '당연한 말을 하루에 한 번은 하세요.'),
  },
  亥: {
    headline: b('The best table is the one near the door.', '문 가까운 자리가 제일 좋아요.'),
    text: b(
      'One of you has already checked how long this will take. Be nice about it, and ask:',
      '한 사람은 벌써 언제 끝나는지 봐 뒀어요. 다정하게 물어보세요.'
    ),
    say: b('"What shall we have for breakfast tomorrow?"', '"내일 아침은 뭐 먹을까?"'),
    sign: {
      lead: b('See the face light up.', '얼굴이 밝아지는지 보세요.'),
      rest: b(
        'For one of you, the best part of going out is coming home.',
        '한 사람에게 외출의 제일 좋은 부분은 집에 오는 거예요.'
      ),
    },
    part: b(
      'You both rest well. Go out before you forget how.',
      '둘 다 잘 쉬어요. 나가는 법을 잊기 전에 나가세요.'
    ),
    trips: b(
      'Staying in turns from a choice into a habit.',
      '집에 있는 게 선택이 아니라 버릇이 돼요.'
    ),
    works: b('One evening out for every three at home.', '집에서 세 번이면 밖에서 한 번이요.'),
  },
}
