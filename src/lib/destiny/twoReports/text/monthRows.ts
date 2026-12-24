/**
 * The twelve orders of the year. One order, the words to say, and one line on how it looks.
 *
 * What a month stands for is old lore: ten roles of the upper letter, five of the lower one. The order,
 * the words and the example are ours. A waiting row speaks about asking at work and never about staying
 * at home, because a meeting day can fall into the same weeks.
 *
 * {to} is the last day of a stretch, {d} "Friday the 15th", {nth} "the 15th".
 */
import type { Bi } from '../types'
import type { RoleGroup, RoleId } from '../facts/months'
import { b } from '../words'

export interface OrderRow {
  order: Bi
  say: Bi | null
  detail: Bi
  /** For readers under 19: only while school is on. */
  inClass?: true
}
const row = (order: Bi, say: Bi, detail: Bi): OrderRow => ({ order, say, detail })

/** Upper letter of the month, seen from the birth day. */
export const ROLE_MEANS: Readonly<Record<RoleId, Bi>> = {
  비견: b('people on your level', '나와 비슷한 위치의 사람'),
  겁재: b('friends who also compete with you', '친구이면서 경쟁하는 사람'),
  식신: b('making things without hurry', '서두르지 않고 뭔가를 만드는 일'),
  상관: b('saying what you think', '생각을 말로 꺼내는 일'),
  편재: b('new contacts and quick chances', '새로 아는 사람과 금방 지나가는 기회'),
  정재: b('steady money and kept promises', '꾸준한 돈과 지킨 약속'),
  편관: b('pressure and hard deadlines', '압박과 빡빡한 마감'),
  정관: b('rules and people in charge', '규칙과 윗사람'),
  편인: b('experts and unusual ideas', '전문가와 색다른 생각'),
  정인: b('people who help and teach you', '도와주고 가르쳐 주는 사람'),
}
/** Lower letter of the month: what it is about. */
export const TOPIC_MEANS: Readonly<Record<RoleGroup, Bi>> = {
  companion: b('friends and sharing', '친구와 나누는 일'),
  output: b('making and showing', '만들고 보여 주는 일'),
  wealth: b('money and practical things', '돈과 생활'),
  officer: b('work and rules', '일과 규칙'),
  resource: b('learning, papers and rest', '배움과 서류, 휴식'),
}

export const DO_ROWS: Readonly<Record<RoleId, Readonly<Record<RoleGroup, OrderRow>>>> = {
  비견: {
    companion: row(
      b('Split one boring chore with a friend.', '귀찮은 일 하나를 친구와 나누세요.'),
      b(
        '"You drive this week, I drive next week. Deal?"',
        '"이번 주는 네가, 다음 주는 내가 운전하자. 어때?"'
      ),
      b('Pick the chore you both complain about.', '둘 다 투덜대는 일로 고르세요.')
    ),
    output: row(
      b('Show a half-done project to a peer.', '덜 끝난 작업을 동료에게 보여 주세요.'),
      b(
        '"It\'s not finished. What would you fix first?"',
        '"아직 덜 됐어요. 뭐부터 고치면 좋을까요?"'
      ),
      b(
        'Choose someone who does the same kind of thing, not a fan.',
        '내 편보다는 같은 일을 하는 사람이 좋아요.'
      )
    ),
    wealth: row(
      b('Share the cost before you buy it alone.', '혼자 사기 전에 같이 살 사람을 찾으세요.'),
      b('"We both need one. Shall we buy it together?"', '"둘 다 필요한데, 같이 살까요?"'),
      b('Agree on who keeps it before anyone pays.', '돈을 내기 전에 누가 보관할지부터 정하세요.')
    ),
    officer: row(
      b(
        'Compare notes with someone who does your job.',
        '같은 일을 하는 사람과 방법을 비교해 보세요.'
      ),
      b('"How do you handle the Monday report?"', '"월요일 보고는 어떻게 하세요?"'),
      b('One coffee and twenty minutes are enough.', '커피 한 잔, 20분이면 충분해요.')
    ),
    resource: row(
      b('Learn one thing together with a friend.', '친구와 같이 하나를 배우세요.'),
      b(
        '"I want to learn this too. Thursdays at seven?"',
        '"나도 배우고 싶었어. 목요일 7시 어때?"'
      ),
      b('Two people skip fewer classes than one.', '둘이 다니면 덜 빠져요.')
    ),
  },
  겁재: {
    companion: row(
      b('Settle the group bill the same night.', '모임 돈은 그날 밤에 정산하세요.'),
      b('"Let\'s do it now, while we remember."', '"기억날 때 지금 하자."'),
      b('Whoever paid says the number out loud.', '낸 사람이 금액을 먼저 말하면 돼요.')
    ),
    output: row(
      b('Send your version first, with the date on it.', '내 초안을 날짜 적어서 먼저 보내세요.'),
      b(
        '"Here is my draft from today. Add yours below."',
        '"오늘 만든 초안이에요. 아래에 이어서 써 주세요."'
      ),
      b('Somebody else has the same idea this month.', '이번 달엔 같은 생각을 한 사람이 또 있어요.')
    ),
    wealth: row(
      b('Set your limit before you go out.', '나가기 전에 쓸 금액을 정하세요.'),
      b('"I\'m in, up to forty dollars."', '"나도 낄게. 5만 원까지만."'),
      b('Say it at the start, not when the bill comes.', '계산할 때 말고 시작할 때 말하세요.')
    ),
    officer: row(
      b('Put your name on your own work.', '내가 한 일에 내 이름을 남기세요.'),
      b('"I\'ll send the summary, with who did what."', '"누가 뭘 했는지까지 정리해서 보낼게요."'),
      b('One short email right after the meeting does it.', '회의 직후 짧은 메일 하나면 돼요.')
    ),
    resource: row(
      b('Ask your rival how they did it.', '경쟁자에게 어떻게 했는지 물어보세요.'),
      b('"Yours came out better. How did you do it?"', '"그쪽이 더 잘됐네요. 어떻게 하셨어요?"'),
      b(
        'Most people like this question, and they answer it.',
        '이 질문은 다들 좋아해요. 대답도 해 줘요.'
      )
    ),
  },
  식신: {
    companion: row(
      b('Cook for friends, nothing fancy.', '친구들을 불러 밥 한 끼 하세요.'),
      b('"Come at seven. It\'s only soup."', '"7시에 와. 그냥 국이야."'),
      b('Six people at most, one pot.', '많아야 여섯 명, 냄비 하나면 돼요.')
    ),
    output: row(
      b('Finish one small thing you started.', '시작해 둔 작은 일 하나를 끝내세요.'),
      b('"It\'s done. Do you want to see it?"', '"다 했어. 볼래?"'),
      b(
        'Choose the one that needs one evening, not five.',
        '닷새 말고 하룻저녁이면 되는 걸로 고르세요.'
      )
    ),
    wealth: row(
      b("Give away three things you don't use.", '안 쓰는 물건 세 개를 내보내세요.'),
      b('"It works fine. I just never use it."', '"멀쩡해요. 제가 안 써서요."'),
      b('Start with the shelf you walk past every day.', '매일 지나치는 선반부터 보세요.')
    ),
    officer: row(
      b('Write down how you do it, in five steps.', '내가 하는 방법을 다섯 줄로 적으세요.'),
      b('"Here is how I do it. Try it once."', '"저는 이렇게 해요. 한번 해 보세요."'),
      b('Write it once, and people stop asking.', '한 번 적어 두면 더는 안 물어봐요.')
    ),
    resource: row(
      b('Take one real day off, and block it now.', '제대로 쉬는 날 하루를 지금 비워 두세요.'),
      b('"I\'m off that day. Let\'s talk on Monday."', '"그날은 쉬어요. 월요일에 얘기해요."'),
      b('An empty day fills up unless it has a name.', '이름을 적어 두지 않으면 금방 약속이 차요.')
    ),
  },
  상관: {
    companion: row(
      b('Tell a friend the truth, kindly.', '친구에게 솔직한 말을 부드럽게 하세요.'),
      b('"Can I tell you what I really think?"', '"내 진짜 생각 말해도 돼?"'),
      b('In person, and only about one thing.', '만나서, 딱 한 가지만요.')
    ),
    output: row(
      b('Show your idea to five people.', '내 생각을 다섯 사람에게 보여 주세요.'),
      b('"I made this. Where does it get boring?"', '"내가 만든 거야. 어디서 지루해져?"'),
      b("Don't explain it first. Just show it.", '먼저 설명하지 말고 그냥 보여 주세요.')
    ),
    wealth: row(
      b('Say your price, then stop talking.', '금액을 말하고 거기서 멈추세요.'),
      b('"For that, I charge two hundred."', '"그건 20만 원이에요."'),
      b(
        'Most people talk themselves down in the next sentence.',
        '다들 바로 다음 말에서 스스로 깎아요.'
      )
    ),
    officer: row(
      b('Question one rule, politely.', '규칙 하나를 정중하게 물어보세요.'),
      b('"Is there a reason we do it this way?"', '"이렇게 하는 이유가 있을까요?"'),
      b('Ask one person, not the whole meeting.', '회의 때 말고 한 사람에게 물어보세요.')
    ),
    resource: row(
      b('Rewrite the page about you that is out of date.', '오래된 내 소개 글을 새로 쓰세요.'),
      b('"I updated it. Is anything missing?"', '"새로 썼는데 빠진 거 있어요?"'),
      b('Your résumé, a profile, the sign on the door.', '이력서든 프로필이든 가게 안내문이든요.')
    ),
  },
  편재: {
    companion: row(
      b(
        'Introduce two friends who should know each other.',
        '서로 알면 좋을 친구 둘을 소개하세요.'
      ),
      b('"You two need to meet. Lunch, the three of us?"', '"둘이 꼭 알아야 해. 셋이 점심 어때?"'),
      b('It costs you one message.', '메시지 하나면 되는 일이에요.')
    ),
    output: row(
      b('Offer something you make to a new person.', '내가 만드는 걸 새로운 사람에게 권해 보세요.'),
      b('"I make these on weekends. Want to try one?"', '"주말마다 만들어요. 하나 드셔 볼래요?"'),
      b('Choose someone you have never offered it to.', '한 번도 권해 본 적 없는 사람으로요.')
    ),
    wealth: row(
      b('Check every subscription, and cancel two.', '구독을 다 확인하고 두 개는 끊으세요.'),
      b('"I\'d like to cancel, starting today."', '"오늘부로 해지할게요."'),
      b("Read last month's card statement line by line.", '지난달 카드 내역을 한 줄씩 보세요.')
    ),
    officer: row(
      b('Answer job leads the same day.', '일자리 연락은 그날 답하세요.'),
      b(
        '"Thanks, I\'m interested. Can we talk on Thursday?"',
        '"관심 있어요. 목요일에 통화 가능하세요?"'
      ),
      b(
        'A short answer today beats a perfect one next week.',
        '다음 주의 완벽한 답보다 오늘의 짧은 답이 나아요.'
      )
    ),
    resource: row(
      b('Ask for the full price before you sign up.', '등록하기 전에 전체 비용을 물어보세요.'),
      b('"What does it cost in the second year?"', '"2년 차에는 얼마예요?"'),
      b('Read the last page first.', '마지막 장부터 읽으세요.')
    ),
  },
  정재: {
    companion: row(
      b('Pay back the small thing you owe.', '작게 빚진 걸 갚으세요.'),
      b('"I still owe you for the tickets. Here."', '"표 값 아직 안 줬지? 여기."'),
      b('They remember, even if they never say so.', '말을 안 해도 기억하고 있어요.')
    ),
    output: row(
      b('Keep one small promise, to the minute.', '작은 약속 하나를 시간까지 지키세요.'),
      b('"I said six o\'clock. Here I am."', '"6시라고 했잖아. 왔어."'),
      b('Choose a small one. The minute is the point.', '작은 약속이면 돼요. 중요한 건 시간이에요.')
    ),
    wealth: row(
      b('Write down every expense for two weeks.', '2주 동안 쓴 돈을 다 적으세요.'),
      b('"Could I have the receipt, please?"', '"영수증 주세요."'),
      b('Two weeks are enough to see where it goes.', '2주면 어디로 나가는지 보여요.')
    ),
    officer: row(
      b('Do the dull task first, five days in a row.', '지루한 일을 닷새 동안 맨 먼저 하세요.'),
      b('"It\'s done. You can take it off the list."', '"끝냈어요. 목록에서 빼셔도 돼요."'),
      b('Before email, before anything with a screen.', '메일도 열기 전에요.')
    ),
    resource: row(
      b('Put the important papers in one folder.', '중요한 서류를 폴더 하나에 모으세요.'),
      b('"Could you send me a copy of that?"', '"그거 사본 하나 보내 주실 수 있어요?"'),
      b('Lease, insurance, warranty. It takes an hour.', '계약서, 보험, 보증서. 한 시간쯤 걸려요.')
    ),
  },
  편관: {
    companion: row(
      b('Take a friend along to the hard appointment.', '가기 싫은 약속에 친구와 같이 가세요.'),
      b('"Would you come with me? It\'s one hour."', '"같이 가 줄래? 한 시간이면 돼."'),
      b('The one you have already moved twice.', '벌써 두 번 미룬 그 약속이요.')
    ),
    output: row(
      b('Deliver the hard part first.', '어려운 부분부터 넘기세요.'),
      b(
        '"The difficult part is done. The rest comes Friday."',
        '"어려운 건 끝났어요. 나머지는 금요일에 드릴게요."'
      ),
      b('Say it before anybody asks.', '누가 묻기 전에 먼저 말하세요.')
    ),
    wealth: row(
      b('Open the bill you have been avoiding.', '안 열어 본 고지서를 여세요.'),
      b('"Can we agree on a payment date?"', '"납부 날짜를 정할 수 있을까요?"'),
      b(
        'Call in the morning, with the number in front of you.',
        '오전에, 금액을 앞에 두고 전화하세요.'
      )
    ),
    officer: row(
      b('Cut one deadline in two.', '마감 하나를 둘로 나누세요.'),
      b(
        '"Half on Friday, half a week later. Does that work?"',
        '"절반은 금요일, 나머지는 일주일 뒤. 괜찮을까요?"'
      ),
      b(
        'Say it on the day you get the task, not the day before it is due.',
        '마감 전날 말고 일을 받은 날 말하세요.'
      )
    ),
    resource: row(
      b('Read the rule before the meeting.', '회의 전에 규정을 읽고 가세요.'),
      b('"Page four says we have thirty days."', '"4쪽에 한 달이라고 되어 있어요."'),
      b('Ten minutes of reading save an hour of arguing.', '10분 읽으면 한 시간 다툴 일이 없어요.')
    ),
  },
  정관: {
    companion: row(
      b('Keep the date you set with friends.', '친구들과 잡은 날짜를 그대로 지키세요.'),
      b('"Yes, it\'s still on. I\'ll be there."', '"응, 그대로야. 갈게."'),
      b("Don't move it, not even by an hour.", '한 시간도 옮기지 마세요.')
    ),
    output: row(
      b('Ask one person in charge what to improve.', '윗사람 한 명에게 고칠 점을 물어보세요.'),
      b('"What is one thing I should do better?"', '"제가 하나만 고친다면 뭘까요?"'),
      b('One thing. Nobody changes ten.', '하나만요. 열 개는 아무도 못 고쳐요.')
    ),
    wealth: row(
      b('Read the contract before you say yes.', '좋다고 하기 전에 계약서를 읽으세요.'),
      b('"Let me read it tonight and answer tomorrow."', '"오늘 밤 읽어 보고 내일 답할게요."'),
      b('Nobody serious minds one night.', '제대로 된 상대는 하룻밤을 기다려 줘요.')
    ),
    officer: row(
      b('Be ten minutes early all month.', '이번 달은 늘 10분 먼저 가세요.'),
      b('"I\'m early. Can I help set up?"', '"일찍 왔네요. 뭐 좀 도와드릴까요?"'),
      b('It gets noticed before your work does.', '일솜씨보다 먼저 눈에 띄어요.')
    ),
    resource: row(
      b('Renew what runs out this year.', '올해 끝나는 서류를 갱신하세요.'),
      b('"Which papers do you need from me?"', '"제가 뭘 준비하면 되나요?"'),
      b(
        'Passport, license, membership card. Check the dates.',
        '여권, 면허증, 회원증. 날짜를 확인하세요.'
      )
    ),
  },
  편인: {
    companion: row(
      b('Ask an expert one small question.', '잘 아는 사람에게 작은 질문 하나만 하세요.'),
      b('"Could I ask you one quick question?"', '"하나만 여쭤봐도 될까요?"'),
      b('Choose somebody a friend can introduce.', '친구가 소개해 줄 수 있는 사람으로 고르세요.')
    ),
    output: row(
      b('Try the odd idea on a small scale.', '엉뚱한 생각을 작게 시험해 보세요.'),
      b('"It may not work. I\'d like to test it once."', '"안 될 수도 있어요. 한 번만 해 볼게요."'),
      b('One afternoon, no announcement.', '오후 한나절이면 돼요. 미리 알리지 마세요.')
    ),
    wealth: row(
      b('Get a second opinion on a big purchase.', '큰돈 쓰기 전에 다른 의견을 들으세요.'),
      b('"You know about these. Would you buy it?"', '"이거 잘 알죠? 나라면 살 것 같아요?"'),
      b(
        'Ask someone who earns nothing from your answer.',
        '내가 사도 이득이 없는 사람에게 물어보세요.'
      )
    ),
    officer: row(
      b('Find the person who knows the shortcut.', '지름길을 아는 사람을 찾으세요.'),
      b('"Who here has done this before?"', '"이거 전에 해 보신 분 있어요?"'),
      b('It is usually not the one with the title.', '대개 직함이 높은 사람은 아니에요.')
    ),
    resource: row(
      b("Take one class just because you're curious.", '그냥 궁금한 수업을 하나 들어 보세요.'),
      b('"I know nothing about this. Can I still join?"', '"하나도 모르는데 가도 돼요?"'),
      b("One evening. You don't have to be good at it.", '하룻저녁이면 돼요. 잘 못해도 괜찮아요.')
    ),
  },
  정인: {
    companion: row(
      b('Let a friend help you this time.', '이번엔 친구 도움을 받으세요.'),
      b('"Could you give me a hand on Saturday?"', '"토요일에 좀 도와줄 수 있어?"'),
      b(
        'You helped them last time. It is your turn.',
        '지난번엔 내가 도왔잖아요. 이번엔 내 차례예요.'
      )
    ),
    output: row(
      b('Have someone read it before you send it.', '보내기 전에 한 사람에게 읽혀 보세요.'),
      b('"Could you read this? It takes two minutes."', '"이거 좀 읽어 줄래? 2분이면 돼."'),
      b('Pick the friend who finds the typo.', '오타를 잘 찾는 친구로 고르세요.')
    ),
    wealth: row(
      b('Say yes when someone offers you a favor.', '누가 해 주겠다고 하면 받으세요.'),
      b('"Thank you. I\'ll take you up on that."', '"고마워요. 그럼 부탁할게요."'),
      b(
        'A ride, a tool, a spare room. Say thanks with a cake.',
        '차를 태워 주든 공구를 빌려주든요. 케이크로 갚으면 돼요.'
      )
    ),
    officer: row(
      b('Ask for a good word from someone who knows you.', '나를 아는 사람에게 추천을 부탁하세요.'),
      b('"Would you recommend me, in two lines?"', '"두 줄만 추천 글 써 주실 수 있어요?"'),
      b('Give them the two lines to start from.', '시작할 두 줄은 내가 적어 주세요.')
    ),
    resource: row(
      b('Call someone who taught you something.', '나를 가르쳐 준 사람에게 전화하세요.'),
      b('"I used what you taught me this week."', '"이번 주에 가르쳐 주신 걸 써먹었어요."'),
      b('A call, not a text. Ten minutes.', '문자 말고 전화로, 10분이요.')
    ),
  },
}

/** Asking at work. `order` stands without a full stop: the dates may follow it. */
export const ASK_ROWS: Readonly<Record<RoleId, OrderRow>> = {
  비견: row(
    b('Team up, with the split in writing', '같이 하되, 나눈 일을 글로 남기세요'),
    b(
      '"Let\'s do it together. I take the first half, you take the second."',
      '"같이 해요. 앞은 제가, 뒤는 그쪽이 맡고요."'
    ),
    b(
      'The message with who does what goes out before you start.',
      '시작하기 전에 누가 뭘 하는지 메시지로 보내 두세요.'
    )
  ),
  겁재: row(
    b('Ask to present your part yourself', '내가 한 부분은 내가 발표하겠다고 하세요'),
    b(
      '"This part was mine. I\'d like to present it."',
      '"이 부분은 제가 했어요. 제가 발표하고 싶어요."'
    ),
    b('Otherwise somebody else tells it as theirs.', '안 그러면 다른 사람이 자기 일처럼 말해요.')
  ),
  식신: row(
    b('Show what you finished, then ask for more', '끝낸 일을 보여 주고 더 달라고 하세요'),
    b(
      '"Here is what I finished. I\'d like to do more of this."',
      '"이거 끝냈어요. 이런 일을 더 하고 싶어요."'
    ),
    b('One finished thing says more than a plan.', '계획보다 끝낸 것 하나가 더 잘 말해 줘요.')
  ),
  상관: row(
    b('Pitch your idea in five minutes', '내 생각을 5분 안에 제안하세요'),
    b(
      '"Can I show you an idea? It takes five minutes."',
      '"생각이 하나 있는데 5분만 봐 주실래요?"'
    ),
    b(
      'Say what gets better first, how it works second.',
      '뭐가 좋아지는지 먼저, 방법은 그다음에 말하세요.'
    )
  ),
  편재: row(
    b('Ask to join the new project', '새 프로젝트에 넣어 달라고 하세요'),
    b(
      '"I heard about the new project. I\'d like to be on it."',
      '"새 프로젝트 얘기 들었어요. 저도 하고 싶어요."'
    ),
    b('Ask while the list of names is still short.', '명단이 아직 짧을 때 말하세요.')
  ),
  정재: row(
    b('Ask what it pays before you say yes', '하겠다고 하기 전에 얼마인지 물어보세요'),
    b('"What is the budget for this?"', '"이 일은 예산이 어떻게 돼요?"'),
    b(
      'The question is normal. Most people just skip it.',
      '당연한 질문이에요. 다들 안 물어볼 뿐이에요.'
    )
  ),
  편관: row(
    b('Ask for what you need', '필요한 걸 말하세요'),
    b(
      '"I can have this part by Friday and the rest a week later. Here is what I would need."',
      '"이 부분은 금요일까지, 나머지는 일주일 뒤에 할 수 있어요. 그러려면 이게 필요해요."'
    ),
    b(
      'Say what you need before you say yes, not after.',
      '하겠다고 한 뒤가 아니라, 하기 전에 필요한 걸 말하세요.'
    )
  ),
  정관: row(
    b('Ask for the raise or the title', '연봉이나 직함을 올려 달라고 하세요'),
    b(
      '"I\'d like to talk about my pay. When is a good day?"',
      '"제 연봉 얘기를 하고 싶은데, 언제가 좋으세요?"'
    ),
    b('Bring three results, each with a number.', '숫자가 있는 결과 세 가지를 들고 가세요.')
  ),
  편인: row(
    b('Ask the expert for one hour', '전문가에게 한 시간만 달라고 하세요'),
    b(
      '"I\'m stuck on one thing. Could I have an hour of your time?"',
      '"하나가 안 풀려요. 한 시간만 내 주실 수 있을까요?"'
    ),
    b('Bring the one page that shows the problem.', '문제가 보이는 종이 한 장을 가져가세요.')
  ),
  정인: row(
    b('Ask someone who trusts you to speak for you', '나를 믿는 사람에게 말 좀 해 달라고 하세요'),
    b('"Would you put in a word for me?"', '"저 좀 추천해 주실 수 있어요?"'),
    b('Tell them exactly for what, and by when.', '무슨 일에, 언제까지인지 정확히 말하세요.')
  ),
}

/** A waiting stretch at work. It never forbids going out, meeting people or saying yes to a dinner. */
export const WAIT_ROWS: readonly OrderRow[] = [
  row(
    b('Ask for nothing at work until {after}.', '{after}까지 회사에 부탁하지 마세요.'),
    b('"Let me think about it and come back to you."', '"생각해 보고 다시 말씀드릴게요."'),
    b('Write the request now and send it later.', '부탁은 지금 써 두고 나중에 보내세요.')
  ),
  row(
    b('Work on your own project until {to}.', '{to}까지는 내 일만 하세요.'),
    b('"I\'d like to finish this first."', '"이것부터 끝내고 싶어요."'),
    b('Big requests get a slow answer in these weeks.', '큰 부탁은 이때 답이 늦어요.')
  ),
  row(
    b(
      'Collect your numbers until {to}. Ask later.',
      '{to}까지는 자료만 모으고, 부탁은 나중에 하세요.'
    ),
    b('"What would you need to see from me?"', '"제가 뭘 보여 드리면 될까요?"'),
    b('Three results, each with a number, on one page.', '한 장에 결과 세 가지, 숫자와 함께요.')
  ),
  row(
    b('At work, let others go first until {to}.', '{to}까지 회사에선 남이 먼저 말하게 하세요.'),
    b('"I\'d like to hear your view first."', '"먼저 의견을 듣고 싶어요."'),
    b('You learn what they want before you ask.', '부탁하기 전에 상대가 원하는 걸 알게 돼요.')
  ),
  row(
    b('Take on nothing new at work until {after}.', '{after}까지 새 일은 맡지 마세요.'),
    b(
      '"I\'m full until then. Can you ask me again after that?"',
      '"그때까지는 꽉 찼어요. 그 뒤에 다시 물어봐 주세요."'
    ),
    b(
      'Count your open jobs first. The number is your answer.',
      '지금 맡은 일이 몇 개인지 먼저 세어 보세요. 그 숫자가 대답이에요.'
    )
  ),
  row(
    b("Don't change your contract before {after}.", '{after} 전에는 계약을 바꾸지 마세요.'),
    b('"Can I have a few days to read this?"', '"읽어 볼 시간을 며칠 주시겠어요?"'),
    b('Read it twice, once out loud.', '두 번 읽고, 한 번은 소리 내서 읽으세요.')
  ),
  row(
    b('Until {to}, write things down instead of asking.', '{to}까지는 부탁하는 대신 적어 두세요.'),
    b('"Can you send me that in an email?"', '"그건 메일로 보내 주실래요?"'),
    b('You need the dates when it is your turn.', '내 차례가 오면 날짜가 필요해요.')
  ),
  row(
    b('Help one person at work before {to}.', '{to} 전에 회사 사람 하나를 도와주세요.'),
    b('"Give me the boring part."', '"지루한 부분은 저 주세요."'),
    b('People remember it when you ask later.', '나중에 부탁할 때 다들 기억해요.')
  ),
]
/** Behind a day on which to meet somebody: what to say, and one thing that helps. */
export interface GoRow {
  say: Bi
  detail: Bi
}
const go = (say: Bi, detail: Bi): GoRow => ({ say, detail })
/** For the day of the scene: the sentence with which you leave. */
export const GO_SCENE: readonly GoRow[] = [
  go(
    b(
      '"I\'d like to hear the rest. Coffee next week?"',
      '"나머지 얘기도 듣고 싶어요. 다음 주에 커피 어때요?"'
    ),
    b(
      'Say it before you leave, not in a text later.',
      '나중에 문자로 말고, 일어나기 전에 말하세요.'
    )
  ),
  go(
    b('"I\'m glad I came. Are you free next week?"', '"오길 잘했네요. 다음 주에 시간 돼요?"'),
    b(
      'Go alone or with one friend, not with five.',
      '혼자 가거나 친구 한 명과 가세요. 다섯 명은 말고요.'
    )
  ),
  go(
    b('"I\'ll send you that. What\'s your number?"', '"그거 보내 드릴게요. 번호가 어떻게 돼요?"'),
    b(
      'Send it the same evening, while they still remember you.',
      '기억이 생생한 그날 저녁에 보내세요.'
    )
  ),
  go(
    b('"I have to go. I\'d like to do this again."', '"가 봐야 해요. 또 보고 싶어요."'),
    b('Leave while it is still good.', '아직 재미있을 때 일어나세요.')
  ),
  go(
    b('"I had a good time. Which day is good for you?"', '"재미있었어요. 무슨 요일이 좋아요?"'),
    b('Short and clear is better than clever.', '재치보다 짧고 분명한 게 나아요.')
  ),
  go(
    b('"I don\'t want to lose touch. Can I write to you?"', '"연락 끊기기 싫은데, 문자해도 돼요?"'),
    b('Most people are glad when somebody asks.', '물어봐 주면 대부분 반가워해요.')
  ),
]
/** For the other days: one way to begin. Fits every place of the tables. */
export const GO_OPEN: readonly GoRow[] = [
  go(
    b('"Have you done this before?"', '"이런 거 해 보셨어요?"'),
    b('Get there a little early, while it is still quiet.', '아직 조용할 때 조금 일찍 가세요.')
  ),
  go(
    b('"What would you recommend?"', '"뭐가 좋아요?"'),
    b('Ask a person, not your phone.', '휴대폰 말고 사람에게 물어보세요.')
  ),
  go(
    b('"I\'m bad with names. Tell me yours again?"', '"이름을 잘 못 외워요. 다시 한번만요?"'),
    b('Use the name once in the next five minutes.', '5분 안에 그 이름을 한 번 불러 보세요.')
  ),
  go(
    b('"What are you doing after this?"', '"이거 끝나고 뭐 하세요?"'),
    b('Keep the hour after it free.', '끝난 다음 한 시간은 비워 두세요.')
  ),
  go(
    b('"How did you end up here?"', '"여긴 어떻게 오셨어요?"'),
    b('Something small and true is easy to answer.', '작고 솔직한 말에는 대답하기 쉬워요.')
  ),
  go(
    b('"What was the best part of your week?"', '"이번 주에 제일 좋았던 일이 뭐예요?"'),
    b('Leave your phone in your bag until you are home.', '집에 올 때까지 휴대폰은 가방에 두세요.')
  ),
  go(
    b('"You look like you know how this works."', '"이거 잘 아실 것 같은데요."'),
    b('People like to explain things.', '사람들은 설명해 주는 걸 좋아해요.')
  ),
  go(
    b('"Thanks, that helped me a lot."', '"덕분에 살았어요."'),
    b('Say it out loud, even for something small.', '작은 일이라도 소리 내어 말하세요.')
  ),
  go(
    b('"I almost stayed home today."', '"오늘 집에 있을 뻔했어요."'),
    b('Go even if you are tired. Thirty minutes count.', '피곤해도 가세요. 30분이면 돼요.')
  ),
  go(
    b('"Are you from around here?"', '"이 근처 분이세요?"'),
    b('Ask once, then listen to the whole answer.', '한 번 묻고, 끝까지 들으세요.')
  ),
  go(
    b('"I don\'t know anybody here yet."', '"아직 아는 사람이 없어요."'),
    b(
      'Stand where people walk past, not in the corner.',
      '구석 말고 사람들이 지나가는 데 서 있으세요.'
    )
  ),
  go(
    b('"Would you do it again?"', '"또 하실 거예요?"'),
    b('Stay until the end. That is when people talk.', '끝까지 남으세요. 얘기는 그때 나와요.')
  ),
]
/** The night out of two people: the order belongs to the scene above. */
export const NIGHT_OUT: ReadonlyArray<OrderRow & GoRow> = [
  {
    order: b('Book the table for {d} today.', '{d} 저녁 자리를 오늘 예약하세요.'),
    ...go(
      b('"Keep the evening free. It\'s just us."', '"그날 저녁 비워 둬. 우리 둘만이야."'),
      b('Two seats, nobody else invited.', '두 자리만요. 다른 사람은 부르지 마세요.')
    ),
  },
  {
    order: b('Keep {d} free for dinner, both of you.', '{d} 저녁은 둘 다 비워 두세요.'),
    ...go(
      b('"I took the evening off. You too?"', '"나 그날 저녁 뺐어. 너도 될까?"'),
      b('If work calls, the answer is tomorrow.', '회사에서 연락이 오면 답은 내일이에요.')
    ),
  },
  {
    order: b(
      'Write dinner on {d} into both calendars.',
      '{d} 저녁 약속을 두 사람 달력에 적으세요.'
    ),
    ...go(
      b('"Don\'t plan anything. That one is ours."', '"다른 약속 잡지 마. 그날은 우리 거야."'),
      b('What is not written down gets moved.', '안 적어 두면 밀려요.')
    ),
  },
  {
    order: b('Go out for dinner on {d}, just you two.', '{d}, 둘이서만 저녁을 먹으러 나가세요.'),
    ...go(
      b('"I\'ve been looking forward to this all week."', '"일주일 내내 기다렸어."'),
      b(
        'No errands on the way, no phone on the table.',
        '가는 길에 볼일 보지 말고, 휴대폰은 올려 두지 마세요.'
      )
    ),
  },
]
/** The other days of two people. */
export const GO_TOGETHER: readonly GoRow[] = [
  go(
    b('"You pick, I pay."', '"네가 골라, 내가 살게."'),
    b('Swap it next time.', '다음엔 바꿔서 하세요.')
  ),
  go(
    b('"No phones until we\'re home."', '"집에 갈 때까지 휴대폰 금지."'),
    b('Put both of them in one bag.', '두 대 다 한 가방에 넣으세요.')
  ),
  go(
    b('"Let\'s not talk about work today."', '"오늘은 일 얘기 하지 말자."'),
    b('The first hour is the hardest.', '처음 한 시간이 제일 어려워요.')
  ),
  go(
    b('"Do you remember the first time we did this?"', '"우리 이거 처음 한 날 기억나?"'),
    b('Take one photo, then put the camera away.', '사진은 한 장만 찍고 넣어 두세요.')
  ),
  go(
    b('"I\'m not in a hurry today."', '"나 오늘 안 바빠."'),
    b('Plan nothing for the evening after it.', '그날 저녁엔 다른 일을 잡지 마세요.')
  ),
  go(
    b('"What was your favorite part?"', '"뭐가 제일 좋았어?"'),
    b('Ask on the way home, not the next day.', '다음 날 말고 집에 오는 길에 물어보세요.')
  ),
  go(
    b('"We should do this more often."', '"우리 이거 더 자주 하자."'),
    b('Then name the next day, right away.', '그리고 바로 다음 날짜를 정하세요.')
  ),
  go(
    b('"Thanks for coming along."', '"같이 와 줘서 고마워."'),
    b('A small sentence that people remember.', '작은 말인데 오래 기억해요.')
  ),
]
/** The same stretch in its second calendar month. */
export const WAIT_AGAIN: readonly OrderRow[] = [
  row(
    b('Still no requests at work, until {to}.', '회사 부탁은 {to}까지 조금 더 미루세요.'),
    b('"Can we look at this again next month?"', '"이건 다음 달에 다시 볼까요?"'),
    b(
      'What you wrote last month gets better with one more week.',
      '지난달에 쓴 부탁은 일주일 더 두면 나아져요.'
    )
  ),
  row(
    b('Finish what is on your desk by {to}.', '{to}까지 책상 위의 일을 끝내세요.'),
    b('"One thing at a time. This one first."', '"하나씩 할게요. 이것부터요."'),
    b('A clear desk is the best start for asking.', '책상이 비면 부탁을 꺼내기도 쉬워요.')
  ),
  row(
    b('Leave the big talk for after {to}.', '큰 얘기는 {to} 뒤로 남겨 두세요.'),
    b('"Let\'s keep today short."', '"오늘은 짧게 해요."'),
    b('Write down the one thing you want from it.', '거기서 얻고 싶은 것 하나를 적어 두세요.')
  ),
  row(
    b('Find out by {to} who decides.', '{to}까지 누가 정하는지 알아보세요.'),
    b('"Who else should hear about this?"', '"이 얘기를 누가 더 들어야 할까요?"'),
    b('That is the person to ask first, later.', '나중에 제일 먼저 부탁할 사람이에요.')
  ),
]

/** A month in which the heavy planet is exact, with one good evening in it. */
export const LESS_SINGLE: readonly OrderRow[] = [
  row(
    b('Say no to tonight, and yes to {d}.', '오늘은 거절하고, {d}에 보자고 하세요.'),
    b('"Not tonight. How about {d}, at seven?"', '"오늘은 말고 {d} 7시 어때요?"'),
    b('One good evening instead of three tired ones.', '피곤한 저녁 세 번보다 좋은 저녁 한 번이요.')
  ),
  row(
    b('Make one plan, for {d}. Skip the rest.', '약속은 {d} 하나만 잡으세요.'),
    b(
      '"I\'m only doing one thing this month, and it\'s you."',
      '"이번 달 약속은 하나인데, 그게 너야."'
    ),
    b('Say no to the others the same day they ask.', '다른 약속은 물어본 그날 거절하세요.')
  ),
  row(
    b('Keep {d} free for somebody new.', '{d}은 새로운 사람 몫으로 비워 두세요.'),
    b('"That evening I\'m free. Coffee?"', '"그날 저녁 비어요. 커피 할래요?"'),
    b('Everything else this month can be short.', '이번 달 다른 일은 짧게 해도 돼요.')
  ),
  row(
    b('Go out once this month, on {d}.', '이번 달은 {d}에 한 번만 나가세요.'),
    b('"I\'ll come, but I\'m leaving at ten."', '"갈게. 대신 10시엔 일어날게."'),
    b('Eat before you go, and sit down when you can.', '미리 먹고 가고, 앉을 수 있으면 앉으세요.')
  ),
]
export const LESS_WITH: readonly OrderRow[] = [
  row(
    b('Keep {d} for the two of you.', '{d}은 둘만의 날로 비워 두세요.'),
    b('"That evening is ours. Phones in the drawer."', '"그날 저녁은 우리 거야. 휴대폰은 서랍에."'),
    b('Write it in both calendars today.', '오늘 두 사람 달력에 다 적으세요.')
  ),
  row(
    b('One evening together this month: {nth}.', '이번 달 둘이 볼 저녁은 {nth:이에요}.'),
    b(
      '"I\'m tired this month. I don\'t want to skip us."',
      '"이번 달은 피곤해. 그래도 우리 시간은 안 빼고 싶어."'
    ),
    b('Order in. Nobody has to cook or drive.', '시켜 드세요. 요리도 운전도 하지 말고요.')
  ),
  row(
    b('Cancel one thing so that {d} stays free.', '약속 하나를 빼서 {d}을 비우세요.'),
    b('"I said no to them. I\'d rather be here."', '"거긴 안 간다고 했어. 여기 있고 싶어서."'),
    b('Let the other one choose what you watch.', '뭘 볼지는 상대가 고르게 하세요.')
  ),
  row(
    b('Go for a long walk together on {d}.', '{d}, 둘이서 오래 걸으세요.'),
    b('"You talk first. I\'ll just listen."', '"먼저 말해. 난 들을게."'),
    b('Side by side is easier than face to face.', '마주 앉는 것보다 나란히 걷는 게 말하기 쉬워요.')
  ),
]
/** The same month without a date. Good for every reader. */
export const LESS_PLAIN: readonly OrderRow[] = [
  row(
    b('Say yes to one thing this month, not three.', '이번 달은 셋 말고 하나만 하겠다고 하세요.'),
    b('"I can do one of these. Which one matters most?"', '"하나만 할 수 있어. 뭐가 제일 중요해?"'),
    b('Decide before noon, when you are still fresh.', '덜 피곤한 오전에 정하세요.')
  ),
  row(
    b('Keep two evenings a week empty.', '일주일에 이틀 저녁은 비워 두세요.'),
    b(
      '"I have plans that night." The plan is nothing.',
      '"그날은 일이 있어." 그 일은 쉬는 거예요.'
    ),
    b('Mark them in the calendar like an appointment.', '약속처럼 달력에 표시하세요.')
  ),
  row(
    b('Drop one regular thing until the month ends.', '늘 하던 일 하나를 이번 달만 쉬세요.'),
    b('"I\'m skipping this month. See you after."', '"이번 달은 쉴게. 다음에 봐."'),
    b(
      'The one you would not miss if it were canceled today.',
      '오늘 취소돼도 안 아쉬운 걸로 고르세요.'
    )
  ),
  row(
    b('Sleep on every message that makes you angry.', '화나는 메시지는 하룻밤 자고 답하세요.'),
    b('"Got it. I\'ll answer tomorrow."', '"봤어요. 내일 답할게요."'),
    b('Type it, save it, read it again at breakfast.', '써서 저장해 두고 아침에 다시 읽으세요.')
  ),
  row(
    b('Hand one job over to somebody else.', '일 하나를 다른 사람에게 맡기세요.'),
    b(
      '"Could you take this one? I\'ll do yours next time."',
      '"이거 맡아 줄래? 다음엔 내가 할게."'
    ),
    b('Not the biggest one. The one that annoys you.', '제일 큰 일 말고 제일 귀찮은 일이요.')
  ),
  row(
    b('Do three things a day, then stop.', '하루에 세 가지만 하고 멈추세요.'),
    b('"That\'s it for today. The rest is tomorrow\'s."', '"오늘은 여기까지. 나머지는 내일 할래."'),
    b('Write the three down before you open your phone.', '휴대폰을 보기 전에 세 가지를 적으세요.')
  ),
]

type SlowArea = 'year' | 'month' | 'day' | 'time'
/** A month that presses on one part of the chart. Two rows for each case: two such months a year. */
export const SLOW_ROWS: Readonly<
  Record<SlowArea, Record<'clash' | 'rub', readonly [OrderRow, OrderRow]>>
> = {
  year: {
    clash: [
      row(
        b('Let the family argument pass.', '가족 말다툼은 그냥 넘기세요.'),
        b('"Let\'s not do this now. Let\'s eat."', '"지금은 그만하고 밥 먹자."'),
        b('Go home while it is still nice.', '분위기가 좋을 때 일어나세요.')
      ),
      row(
        b('Book only what you can change.', '바꿀 수 있는 것만 예약하세요.'),
        b('"Can I cancel this without paying?"', '"무료로 취소돼요?"'),
        b(
          'A family plan moves this month, and yours moves with it.',
          '가족 일정이 바뀌면서 내 일정도 같이 바뀌기 쉬워요.'
        )
      ),
    ],
    rub: [
      row(
        b('Check the family plan twice.', '가족 약속은 두 번 확인하세요.'),
        b('"Is it at five or at six?"', '"5시야, 6시야?"'),
        b('Somebody still has the old time in their head.', '누군가는 예전 시간으로 알고 있어요.')
      ),
      row(
        b('Answer relatives in one line.', '친척에게는 한 줄로 답하세요.'),
        b('"Thanks for asking. We\'re fine."', '"물어봐 주셔서 고마워요. 잘 지내요."'),
        b('Long answers start long talks this month.', '길게 답하면 이번 달엔 얘기가 길어져요.')
      ),
    ],
  },
  month: {
    clash: [
      row(
        b('Leave room for changes at work.', '일정에 바뀔 여유를 두세요.'),
        b('"Is this final, or could it still move?"', '"확정인가요, 바뀔 수 있나요?"'),
        b('Put nothing fixed right after a big meeting.', '큰 회의 바로 뒤에는 약속을 넣지 마세요.')
      ),
      row(
        b('Save every file twice this month.', '이번 달엔 파일을 두 번 저장하세요.'),
        b('"Could you send me that in writing?"', '"그거 글로 보내 주실 수 있어요?"'),
        b(
          'Plans at work turn around, and you need the old version.',
          '계획이 뒤집혀서 예전 파일이 필요해져요.'
        )
      ),
    ],
    rub: [
      row(
        b('Repeat the task back before you start.', '시작하기 전에 할 일을 되물어 보세요.'),
        b(
          '"So you need the short version by Thursday, right?"',
          '"목요일까지 짧은 걸로 드리면 되는 거죠?"'
        ),
        b('Two people mean two different things by it.', '두 사람이 서로 다른 걸 생각하고 있어요.')
      ),
      row(
        b("Don't reply to everyone. Reply to one.", '전체 답장 말고 한 사람에게 답하세요.'),
        b('"Quick question, just between us."', '"이건 둘만 얘기해요."'),
        b('Small remarks grow in a big group.', '여럿이 보는 데선 작은 말도 커져요.')
      ),
    ],
  },
  day: {
    clash: [
      row(
        b('Have a plan B for every date.', '약속마다 두 번째 안을 준비하세요.'),
        b('"If it doesn\'t work out, let\'s do Thursday."', '"안 되면 목요일로 하자."'),
        b(
          'Evenings get moved a lot this month. It is not about you.',
          '이번 달은 약속이 자주 밀려요. 내 탓은 아니에요.'
        )
      ),
      row(
        b('Meet in the daytime this month.', '이번 달은 낮에 만나세요.'),
        b('"Lunch instead of dinner?"', '"저녁 말고 점심 어때요?"'),
        b('Late evenings end in misunderstandings.', '늦은 저녁엔 말이 꼬이기 쉬워요.')
      ),
    ],
    rub: [
      row(
        b('Ask before you assume.', '넘겨짚지 말고 물어보세요.'),
        b('"Did you mean tonight or tomorrow?"', '"오늘 말이야, 내일 말이야?"'),
        b('Short texts sound colder than they are.', '짧은 문자는 실제보다 차갑게 들려요.')
      ),
      row(
        b('Call instead of texting.', '문자 말고 전화하세요.'),
        b('"It\'s easier if I just tell you."', '"그냥 말로 할게. 그게 쉬워."'),
        b(
          'Two minutes on the phone save an evening of texts.',
          '2분 통화면 저녁 내내 문자 안 해도 돼요.'
        )
      ),
    ],
  },
  time: {
    clash: [
      row(
        b('Keep the side project to yourself for now.', '따로 하는 일은 아직 혼자만 알고 계세요.'),
        b('"It\'s not ready. I\'ll show you soon."', '"아직 덜 됐어. 곧 보여 줄게."'),
        b('It changes twice before it settles.', '두 번은 바뀌고 나서 자리를 잡아요.')
      ),
      row(
        b("Don't promise a finish date.", '끝나는 날짜를 약속하지 마세요.'),
        b('"I\'ll tell you when it\'s done."', '"다 되면 말할게."'),
        b(
          'What you do in the evenings takes longer this month.',
          '저녁에 따로 하는 일이 이번 달엔 더 걸려요.'
        )
      ),
    ],
    rub: [
      row(
        b('Leave one free hour in every plan.', '계획마다 한 시간씩 비워 두세요.'),
        b('"Let\'s say eight, so nobody has to run."', '"뛰지 않게 8시로 하자."'),
        b('The small delays add up this month.', '작은 지연이 쌓이는 달이에요.')
      ),
      row(
        b('Test it once before you count on it.', '믿고 쓰기 전에 한 번 시험해 보세요.'),
        b('"Can we try it the day before?"', '"전날 한번 해 볼까요?"'),
        b(
          'A cable, a key, a booking. Something small is missing.',
          '케이블이든 열쇠든 예약이든, 작은 게 하나 빠져요.'
        )
      ),
    ],
  },
}
/** The touchy month of two people. */
export const SLOW_TOGETHER: Readonly<Record<'clash' | 'rub', readonly [OrderRow, OrderRow]>> = {
  clash: [
    row(
      b('Plan one evening each this month.', '이번 달은 저녁을 하나씩 맡아 정하세요.'),
      b('"Tonight is yours. Friday is mine."', '"오늘은 네가 골라. 금요일은 내가."'),
      b(
        'One of you picks the food, the other the movie.',
        '한 사람은 음식, 한 사람은 영화를 고르세요.'
      )
    ),
    row(
      b('Talk about the hard thing after lunch.', '어려운 얘기는 점심 먹고 하세요.'),
      b('"Ten minutes, then we go for a walk."', '"10분만 얘기하고 산책 가자."'),
      b(
        'Set a timer. It sounds silly, and it works.',
        '타이머를 맞추세요. 우스워 보여도 도움이 돼요.'
      )
    ),
  ],
  rub: [
    row(
      b('Say it in person, not in a text.', '문자 말고 얼굴 보고 말하세요.'),
      b('"I\'d rather tell you tonight than type it."', '"문자로 쓰는 것보다 이따 말로 할게."'),
      b(
        'Half of the trouble this month is missing tone.',
        '이번 달 다툼의 절반은 말투가 안 보여서예요.'
      )
    ),
    row(
      b('Say thanks for one small thing a day.', '하루에 하나씩 작은 고마움을 말하세요.'),
      b('"Thanks for taking the trash out."', '"쓰레기 버려 줘서 고마워."'),
      b(
        'The small jobs nobody mentions are the sore spot.',
        '아무도 말 안 하는 작은 집안일이 서운한 자리예요.'
      )
    ),
  ],
}
