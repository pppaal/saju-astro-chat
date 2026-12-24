/**
 * A second set of the ordinary months and of the asking months, in the same shape as in monthRows. Both sets
 * fit the same letters; the birth decides which one a reader gets (see `pickOf`). With one set alone, any
 * two people born under the same day letter would read the same twelve months.
 */
import type { RoleGroup, RoleId } from '../facts/months'
import { b } from '../words'
import type { OrderRow } from './monthRows'

const row = (
  order: OrderRow['order'],
  say: OrderRow['order'],
  detail: OrderRow['detail']
): OrderRow => ({
  order,
  say,
  detail,
})
const job = (...texts: Parameters<typeof row>): OrderRow => ({ ...row(...texts), job: true })

export const DO_ROWS_MORE: Readonly<Record<RoleId, Readonly<Record<RoleGroup, OrderRow>>>> = {
  비견: {
    companion: row(
      b('Ask a friend to join what you do alone.', '혼자 하던 일 하나에 친구를 부르세요.'),
      b('"I go every Tuesday. Want to come along?"', '"나 화요일마다 가. 같이 갈래?"'),
      b('The walk, the gym, the market.', '산책이든 운동이든 장보기든요.')
    ),
    output: job(
      b('Trade work with a peer for one hour.', '동료와 한 시간만 작업을 바꿔 보세요.'),
      b('"I\'ll read yours if you read mine."', '"제 거 봐 주시면 저도 봐 드릴게요."'),
      b(
        'Each of you marks one good line and one weak one.',
        '서로 좋은 줄 하나, 약한 줄 하나씩만 표시하세요.'
      )
    ),
    wealth: job(
      b('Talk about pay with someone in your job.', '같은 일을 하는 사람과 돈 얘기를 해 보세요.'),
      b('"Can I ask what you charge for that?"', '"그 일은 얼마 받으세요?"'),
      b('Say your own number first. Then it is fair.', '내 금액부터 말하세요. 그래야 공평해요.')
    ),
    officer: job(
      b('Swap one task you hate with a co-worker.', '싫은 일 하나를 동료와 바꾸세요.'),
      b(
        '"I\'ll make your calls if you write my reports."',
        '"제가 전화할 테니 보고서 써 주실래요?"'
      ),
      b('Try it for a month, then decide.', '한 달만 해 보고 정하세요.')
    ),
    resource: row(
      b('Read the same book as a friend.', '친구와 같은 책을 읽으세요.'),
      b('"Chapter one by Sunday?"', '"일요일까지 1장, 어때?"'),
      b('Talk about it on a walk, not in a chat.', '채팅 말고 걸으면서 얘기하세요.')
    ),
  },
  겁재: {
    companion: row(
      b('Say no to one group plan.', '단체 약속 하나는 거절하세요.'),
      b('"I\'ll skip this one. Have fun."', '"이번엔 빠질게. 재밌게 놀아."'),
      b('No reason needed. One line is enough.', '이유는 안 적어도 돼요. 한 줄이면 돼요.')
    ),
    output: row(
      b('Show your work before you feel ready.', '준비가 덜 된 것 같아도 먼저 보여 주세요.'),
      b(
        '"This is version one. Version two comes next week."',
        '"이게 첫 번째 버전이에요. 다음 주에 고칠게요."'
      ),
      b('The friend who waits gets there second.', '기다린 친구는 두 번째가 돼요.')
    ),
    wealth: row(
      b('Ask for the money a friend still owes you.', '친구가 아직 안 갚은 돈을 달라고 하세요.'),
      b('"Could you send me the forty from last time?"', '"지난번 4만 원 보내 줄래?"'),
      b('Ask once, kindly, with the amount in it.', '한 번만, 부드럽게, 금액을 넣어서 말하세요.')
    ),
    officer: row(
      b('Agree on who decides before you start.', '시작하기 전에 누가 정할지 합의하세요.'),
      b('"If we disagree, who has the last word?"', '"의견이 다르면 누가 정하죠?"'),
      b(
        'On day one it is a question. On day ten it is a fight.',
        '첫날엔 질문이고, 열흘 뒤엔 싸움이에요.'
      )
    ),
    resource: row(
      b('Keep one plan to yourself this month.', '계획 하나는 이번 달에 혼자만 알고 계세요.'),
      b('"I\'ll tell you when it\'s real."', '"확실해지면 말할게."'),
      b('Friends mean well. They also talk.', '친구들은 좋은 마음이에요. 말도 잘 옮기고요.')
    ),
  },
  식신: {
    companion: row(
      b('Have people over while you make something.', '뭔가 만드는 날 사람을 부르세요.'),
      b(
        '"I\'m baking on Sunday. Come and sit in the kitchen."',
        '"일요일에 빵 구워. 와서 부엌에 앉아 있어."'
      ),
      b('Let them help, even if it takes longer.', '오래 걸려도 같이 하게 두세요.')
    ),
    output: row(
      b('Make the same thing five times.', '같은 걸 다섯 번 만드세요.'),
      b('"This is number three. It\'s getting better."', '"이게 세 번째야. 나아지고 있어."'),
      b('Number five is the one you show.', '남에게 보여 줄 건 다섯 번째예요.')
    ),
    wealth: row(
      b(
        'Sell one thing you made, for a small price.',
        '내가 만든 것 하나를 작은 값에 팔아 보세요.'
      ),
      b('"It\'s ten dollars, and I made it myself."', '"만 원이에요. 제가 만들었어요."'),
      b('One buyer tells you more than ten likes.', '좋아요 열 개보다 손님 한 명이 더 알려 줘요.')
    ),
    officer: job(
      b(
        'Block two hours a day for quiet work.',
        '하루 두 시간은 조용히 일할 시간으로 막아 두세요.'
      ),
      b('"I\'m free after eleven."', '"11시 이후에 괜찮아요."'),
      b('Door closed, messages off.', '문은 닫고, 알림은 끄세요.')
    ),
    resource: row(
      b('Learn one dish by heart.', '요리 하나를 외우세요.'),
      b('"How did your grandmother make it?"', '"할머니는 어떻게 만드셨어요?"'),
      b(
        'Cook it three times this month, without the recipe.',
        '이번 달에 세 번, 레시피 없이 만들어 보세요.'
      )
    ),
  },
  상관: {
    companion: row(
      b('Clear up one old misunderstanding.', '오래된 오해 하나를 푸세요.'),
      b(
        '"I\'ve been wondering. What did you mean that day?"',
        '"계속 궁금했는데, 그날 무슨 뜻이었어?"'
      ),
      b('Ask in person, with a coffee in your hand.', '커피 한 잔 들고, 얼굴 보고 물으세요.')
    ),
    output: row(
      b('Give one short talk.', '짧은 발표를 한 번 하세요.'),
      b('"I have five minutes and one idea."', '"5분 동안 하나만 얘기할게요."'),
      b('Practice it out loud twice, standing up.', '서서, 소리 내어 두 번 연습하세요.')
    ),
    wealth: row(
      b('Say the thing you have been holding back.', '참고 있던 말 하나를 하세요.'),
      b('"I should have said this earlier."', '"진작 말했어야 하는데요."'),
      b('Start with the smallest one.', '제일 작은 것부터요.')
    ),
    officer: job(
      b('Put one complaint in writing, with a fix.', '불편한 점 하나를 해결책과 함께 적으세요.'),
      b(
        '"This costs us an hour a week. Could we try it like this?"',
        '"이것 때문에 일주일에 한 시간이 걸려요. 이렇게 해 보면 어때요?"'
      ),
      b('Leave out the word "always."', '"항상"이라는 말은 빼세요.')
    ),
    resource: row(
      b('Write the email, then cut it in half.', '메일을 쓰고 절반으로 줄이세요.'),
      b('"Short version: yes, by Friday."', '"짧게 말하면, 네, 금요일까지요."'),
      b('What you cut is mostly anger.', '지운 부분은 대부분 화난 말이에요.')
    ),
  },
  편재: {
    companion: row(
      b('Take a friend to something new.', '새로운 곳에 친구를 데려가세요.'),
      b('"I have a second ticket. Are you in?"', '"표가 하나 더 있어. 갈래?"'),
      b('Decide by Wednesday, before it sells out.', '매진되기 전에, 수요일까지 정하세요.')
    ),
    output: row(
      b('Put your work where strangers see it.', '모르는 사람이 보는 곳에 작업을 내놓으세요.'),
      b('"I brought a few. Take a look."', '"몇 개 가져왔어요. 한번 보세요."'),
      b('A market table, a café wall, a page online.', '벼룩시장이든 카페 벽이든 온라인이든요.')
    ),
    wealth: row(
      b('Write to someone you met only once.', '한 번만 만난 사람에게 연락하세요.'),
      b(
        '"We talked at the party. How did it go?"',
        '"그때 파티에서 얘기했죠. 그 일은 어떻게 됐어요?"'
      ),
      b(
        'Ask about the thing they told you. People like that.',
        '그때 들은 얘기를 물어보세요. 다들 반가워해요.'
      )
    ),
    officer: job(
      b('Go to one event in your field.', '내 분야 행사에 한 번 가세요.'),
      b('"What are you working on right now?"', '"요즘 무슨 일 하세요?"'),
      b('Three short talks, and you may go home.', '세 사람과 짧게 얘기했으면 집에 가도 돼요.')
    ),
    resource: row(
      b('Take the trial class before the course.', '등록하기 전에 체험 수업을 들어 보세요.'),
      b('"Can I sit in once, just to see?"', '"한 번만 들어 봐도 될까요?"'),
      b(
        'Bring a notebook. You notice more with a pen.',
        '공책을 가져가세요. 펜이 있으면 더 잘 보여요.'
      )
    ),
  },
  정재: {
    companion: row(
      b('Make one standing date with a friend.', '친구와 정해진 날을 하나 만드세요.'),
      b('"First Sunday of every month, same place?"', '"매달 첫째 일요일, 같은 데서 볼까?"'),
      b('What stands in the calendar happens.', '달력에 적힌 약속은 지켜져요.')
    ),
    output: row(
      b('Fix the thing you promised to fix.', '고쳐 주기로 한 걸 고치세요.'),
      b('"It\'s fixed. I tested it twice."', '"고쳤어. 두 번 확인했어."'),
      b('Start with the one somebody walks past every day.', '누가 매일 보면서 지나가는 것부터요.')
    ),
    wealth: row(
      b(
        'Put the same small amount aside every Friday.',
        '금요일마다 같은 금액을 조금씩 따로 두세요.'
      ),
      b('"That money already has a job."', '"그 돈은 쓸 데가 있어."'),
      b("Small enough that you don't miss it.", '없어도 모를 만큼 작게요.')
    ),
    officer: row(
      b('Answer every message the same day.', '메시지는 그날 안에 다 답하세요.'),
      b('"Got it. You\'ll have it tomorrow by noon."', '"받았어요. 내일 정오까지 드릴게요."'),
      b('A short yes counts as an answer.', '짧은 "네"도 답이에요.')
    ),
    resource: row(
      b('Ask to be shown how it really works.', '실제로 어떻게 하는지 보여 달라고 하세요.'),
      b('"Could you do it once while I watch?"', '"옆에서 볼 테니 한 번만 해 주실래요?"'),
      b('Once with your eyes, once with your own hands.', '한 번은 눈으로, 한 번은 내 손으로요.')
    ),
  },
  편관: {
    companion: row(
      b(
        'Tell one friend how full your month is.',
        '이번 달이 얼마나 바쁜지 친구 한 명에게 말하세요.'
      ),
      b(
        '"This month is a lot. Can I call you on Sundays?"',
        '"이번 달 좀 벅차. 일요일마다 전화해도 돼?"'
      ),
      b("Nobody can help with what they don't know.", '모르는 일은 아무도 못 도와줘요.')
    ),
    output: row(
      b('Send it when it is good enough.', '쓸 만하면 그냥 보내세요.'),
      b(
        '"You can use it like this. I\'ll polish it later."',
        '"이대로 쓰셔도 돼요. 다듬는 건 나중에 할게요."'
      ),
      b('Nobody else sees the part that is missing.', '빠진 부분은 나한테만 보여요.')
    ),
    wealth: row(
      b('Make the phone call about the money.', '돈 때문에 미룬 전화를 거세요.'),
      b('"I\'d like to pay this in three parts."', '"세 번에 나눠 내고 싶어요."'),
      b(
        'It takes ten minutes, with the numbers in front of you.',
        '숫자를 앞에 두고 하면 10분이면 돼요.'
      )
    ),
    officer: row(
      b('Drop one task before you take a new one.', '새 일을 받기 전에 하나를 내려놓으세요.'),
      b('"I can do that. Which of these can wait?"', '"할 수 있어요. 이 중에 뭘 미룰까요?"'),
      b('Show the list, and let them choose.', '목록을 보여 주고 고르게 하세요.')
    ),
    resource: row(
      b('Write the plan on one page.', '계획을 한 장에 적으세요.'),
      b('"Here is the plan. What did I forget?"', '"계획이에요. 빠진 거 있어요?"'),
      b('If it needs two pages, it is two plans.', '두 장이 필요하면 계획이 두 개인 거예요.')
    ),
  },
  정관: {
    companion: row(
      b('Speak up for a friend who needs it.', '필요한 친구를 위해 말 한마디 해 주세요.'),
      b(
        '"I\'ve known them for years. Give them a chance."',
        '"오래 알던 친구예요. 한번 만나 보세요."'
      ),
      b('One call from you saves them ten.', '내 전화 한 통이 그 친구의 열 통을 줄여요.')
    ),
    output: job(
      b('Hand it in a day early.', '하루 먼저 내세요.'),
      b('"It\'s done. You have a day to look at it."', '"다 됐어요. 하루 동안 보실 수 있어요."'),
      b('Early work gets read. Late work gets checked.', '일찍 낸 건 읽고, 늦게 낸 건 검사해요.')
    ),
    wealth: row(
      b('Ask for the offer in writing.', '제안은 글로 받으세요.'),
      b('"Sounds good. Could you email me that?"', '"좋아요. 메일로 보내 주실래요?"'),
      b('No email, no start.', '메일이 오기 전엔 시작하지 마세요.')
    ),
    officer: row(
      b('Learn the name of the person who decides.', '결정하는 사람의 이름을 알아 두세요.'),
      b('"Who signs off on this in the end?"', '"마지막에 누가 결정하세요?"'),
      b('Then write to that person, not to the office.', '그다음엔 부서 말고 그 사람에게 쓰세요.')
    ),
    resource: row(
      b('Book the test you keep putting off.', '미뤄 둔 시험을 신청하세요.'),
      b('"When is the next test date?"', '"다음 시험이 언제예요?"'),
      b(
        'Fix the date first. The studying follows.',
        '날짜부터 잡으세요. 공부는 그다음에 하게 돼요.'
      )
    ),
  },
  편인: {
    companion: row(
      b('Spend an afternoon with your oddest friend.', '제일 엉뚱한 친구와 오후를 보내세요.'),
      b('"Show me the thing you\'re into."', '"요즘 빠진 거 보여 줘."'),
      b("Don't give advice. Just watch.", '조언하지 말고 보기만 하세요.')
    ),
    output: row(
      b('Do the usual job in another order.', '늘 하던 일을 다른 순서로 해 보세요.'),
      b('"Let me start at the end this time."', '"이번엔 끝에서부터 해 볼게요."'),
      b('If it fails, you lost one day.', '안 되면 하루 버린 셈 치면 돼요.')
    ),
    wealth: row(
      b('Follow one odd interest for a month.', '엉뚱한 관심사 하나를 한 달만 따라가 보세요.'),
      b('"I know it\'s strange. Let me tell you about it."', '"좀 이상한 건데, 들어 봐."'),
      b(
        'Clocks, moss, old maps. It has to be useless.',
        '시계든 이끼든 옛 지도든요. 쓸모없는 것일수록 좋아요.'
      )
    ),
    officer: job(
      b(
        'Ask the newest person what looks strange.',
        '제일 새로 온 사람에게 이상한 점을 물어보세요.'
      ),
      b(
        '"You\'re new. What makes no sense to you here?"',
        '"새로 오셨으니까요. 여기서 뭐가 이상해 보여요?"'
      ),
      b("In three months they won't see it anymore.", '석 달 뒤엔 그 사람 눈에도 안 보여요.')
    ),
    resource: row(
      b('Carry a small notebook with you.', '작은 공책을 들고 다니세요.'),
      b('"Hold on, I\'m writing that down."', '"잠깐만요, 적어 둘게요."'),
      b(
        'One line a day. Read them when the month is over.',
        '하루 한 줄이요. 달이 끝나면 읽어 보세요.'
      )
    ),
  },
  정인: {
    companion: row(
      b('Visit the friend who always cooks for you.', '늘 밥해 주는 친구를 찾아가세요.'),
      b('"Don\'t cook today. I brought something."', '"오늘은 요리하지 마. 내가 사 왔어."'),
      b('Bring their bowl back, too.', '빌린 그릇도 돌려주세요.')
    ),
    output: row(
      b('Teach somebody one thing you know well.', '잘 아는 것 하나를 가르쳐 주세요.'),
      b('"Want me to show you? It takes ten minutes."', '"보여 줄까? 10분이면 돼."'),
      b('You find out which part you never understood.', '가르치다 보면 내가 모르던 부분도 보여요.')
    ),
    wealth: row(
      b('Ask your family how they handled it.', '가족은 그때 어떻게 했는지 물어보세요.'),
      b('"How did you manage when money was short?"', '"돈이 모자랄 땐 어떻게 하셨어요?"'),
      b(
        'You get a story, and one trick that still works.',
        '이야기 하나와 아직 쓸 만한 방법 하나를 얻어요.'
      )
    ),
    officer: row(
      b('Thank a boss or a teacher in writing.', '상사나 선생님께 고맙다고 적어 보내세요.'),
      b('"You gave me my first chance. Thank you."', '"처음 기회를 주셔서 고마웠어요."'),
      b('Three lines, and no request in them.', '세 줄이면 돼요. 부탁은 넣지 마세요.')
    ),
    resource: row(
      b('Go to bed early on two weeknights.', '평일 이틀은 일찍 주무세요.'),
      b('"I\'m off at nine tonight."', '"오늘은 9시에 자러 갈래."'),
      b('The phone sleeps in another room.', '휴대폰은 다른 방에 두세요.')
    ),
  },
}

/** The range or a full stop follows. */
export const ASK_ROWS_MORE: Readonly<Record<RoleId, OrderRow>> = {
  비견: row(
    b('Go and ask together with a co-worker', '동료와 같이 가서 말하세요'),
    b('"There are two of us, and we have one request."', '"저희 둘이 부탁 하나를 가져왔어요."'),
    b('Agree first on the one sentence you both say.', '둘이 똑같이 할 말 한 문장을 먼저 정하세요.')
  ),
  겁재: row(
    b('Ask to go first', '먼저 하겠다고 하세요'),
    b('"Could I take the first slot?"', '"제가 첫 번째로 해도 될까요?"'),
    b('The second one gets compared with you.', '두 번째 사람이 나와 비교돼요.')
  ),
  식신: row(
    b('Ask for one more week to do it well', '제대로 할 시간을 일주일 더 달라고 하세요'),
    b(
      '"Give me one more week, and it will be really good."',
      '"일주일만 더 주시면 정말 잘 만들게요."'
    ),
    b('Show the half that is done already.', '이미 된 절반을 보여 주세요.')
  ),
  상관: row(
    b('Say which rule you would change', '바꾸고 싶은 규칙을 말하세요'),
    b('"Could we do it another way, just for two weeks?"', '"2주만 다르게 해 볼 수 있을까요?"'),
    b('A test is easier to allow than a change.', '바꾸자는 말보다 시험해 보자는 말이 쉬워요.')
  ),
  편재: row(
    b('Call the contact you never called', '받아만 둔 연락처로 전화하세요'),
    b('"We met last year. Do you have ten minutes?"', '"작년에 뵀어요. 10분만 시간 되세요?"'),
    b('Say in the first sentence where you met.', '첫 문장에서 어디서 만났는지 말하세요.')
  ),
  정재: row(
    b('Ask for a fixed amount', '정해진 금액으로 받자고 하세요'),
    b(
      '"I\'d like to plan ahead. Can we agree on one number?"',
      '"미리 계획하고 싶어요. 금액을 하나로 정할까요?"'
    ),
    b('The same number every month, in writing.', '매달 같은 숫자로, 글로 남기세요.')
  ),
  편관: row(
    b('Ask for a helper on the hardest part', '제일 어려운 부분에 사람을 붙여 달라고 하세요'),
    b(
      '"I can do this, but not alone. Who can join me?"',
      '"할 수 있지만 혼자는 어려워요. 누가 같이 할 수 있을까요?"'
    ),
    b('Say the name you have in mind. It is quicker.', '생각해 둔 사람 이름을 말하면 더 빨라요.')
  ),
  정관: row(
    b('Ask what the next step up takes', '한 단계 올라가려면 뭐가 필요한지 물어보세요'),
    b('"What would I need to show for that job?"', '"그 자리로 가려면 뭘 보여 드려야 하나요?"'),
    b('Write the answer down. It is your list now.', '대답을 적어 두세요. 이제 그게 내 목록이에요.')
  ),
  편인: row(
    b('Ask to test your odd idea for one day', '엉뚱한 생각을 하루만 시험해 보자고 하세요'),
    b('"One day, one test. If it fails, we drop it."', '"하루만 해 봐요. 안 되면 접을게요."'),
    b('Small and cheap gets a yes faster.', '작고 싸면 허락이 빨라요.')
  ),
  정인: row(
    b('Ask for the class or the training', '교육이나 수업을 보내 달라고 하세요'),
    b(
      '"This class would help me with the work. Could you support it?"',
      '"이 수업이 일에 도움이 될 것 같아요. 지원해 주실 수 있을까요?"'
    ),
    b('Bring the date and the price.', '날짜와 가격을 적어 가세요.')
  ),
}

/** A third set, so that two people out of three do not read the same request. */
export const ASK_ROWS_THIRD: Readonly<Record<RoleId, OrderRow>> = {
  비견: row(
    b('Suggest a swap: your strong point for theirs', '서로 잘하는 걸 바꿔 하자고 하세요'),
    b(
      '"You do the numbers, I do the talking. Deal?"',
      '"숫자는 그쪽이, 말은 제가 할게요. 어때요?"'
    ),
    b(
      'Each of you does what takes the other one all day.',
      '상대에겐 하루 걸리는 일을 내가 하는 거예요.'
    )
  ),
  겁재: row(
    b('Ask for the share you agreed on', '약속한 내 몫을 달라고 하세요'),
    b('"We said half each. Can we settle that now?"', '"반씩 하기로 했죠. 지금 정리할까요?"'),
    b('Find the message in which you agreed.', '그렇게 약속한 메시지를 찾아 두세요.')
  ),
  식신: row(
    b('Show a small sample, then ask for the job', '작은 견본을 보여 주고 일을 달라고 하세요'),
    b(
      '"This is how I would do it. Shall I do the rest?"',
      '"저라면 이렇게 해요. 나머지도 할까요?"'
    ),
    b('One evening of work is enough for a sample.', '견본은 하룻저녁이면 만들어요.')
  ),
  상관: row(
    b('Ask to lead the next meeting', '다음 회의는 내가 진행하겠다고 하세요'),
    b('"Can I run the next one?"', '"다음 회의는 제가 진행해도 될까요?"'),
    b('Three points in thirty minutes. Everybody thanks you.', '안건 셋, 30분이면 다들 고마워해요.')
  ),
  편재: row(
    b('Ask who else needs what you do', '이 일이 필요한 사람이 또 있는지 물어보세요'),
    b('"Who else should I talk to?"', '"또 누구와 얘기해 보면 좋을까요?"'),
    b('One name is enough. Write to them the same day.', '이름 하나면 돼요. 그날 바로 연락하세요.')
  ),
  정재: row(
    b('Ask for a fixed day for the money', '돈 받을 날짜를 정해 달라고 하세요'),
    b('"Which day does it arrive?"', '"며칠에 들어오나요?"'),
    b('The day goes into the email, not only the amount.', '금액만 말고 날짜도 메일에 남기세요.')
  ),
  편관: row(
    b('Ask for more time before it gets late', '늦기 전에 시간을 더 달라고 하세요'),
    b('"I need until Thursday to do it right."', '"제대로 하려면 목요일까지 필요해요."'),
    b('Early, it is a plan. Late, it is an excuse.', '일찍 말하면 계획이고, 늦게 말하면 핑계예요.')
  ),
  정관: row(
    b('Ask for a title that fits what you do', '하는 일에 맞는 직함을 달라고 하세요'),
    b(
      '"This is what I do every week. What would you call it?"',
      '"제가 매주 하는 일이에요. 이걸 뭐라고 부르면 될까요?"'
    ),
    b('Write down one normal week, hour by hour.', '평범한 한 주를 시간별로 적어 가세요.')
  ),
  편인: row(
    b('Ask somebody from another field', '다른 분야 사람에게 물어보세요'),
    b('"You see this for the first time. What looks odd?"', '"처음 보시죠? 어디가 이상해 보여요?"'),
    b('They see what you stopped seeing.', '내 눈엔 안 보이게 된 게 그 사람 눈엔 보여요.')
  ),
  정인: row(
    b('Ask someone older to look over your plan', '선배에게 계획을 한번 봐 달라고 하세요'),
    b('"What would you do differently?"', '"선배라면 뭘 다르게 하시겠어요?"'),
    b('Print it. People write more on paper.', '종이로 뽑아 가세요. 종이엔 더 많이 적어 줘요.')
  ),
}
