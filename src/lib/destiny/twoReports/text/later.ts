/**
 * For a reader of 65 and more, who may have stopped working. Nothing here needs a boss, a team or a career:
 * the rules of the chart are the same, the examples are taken from another day.
 */
import type { Bi, PlaceId } from '../types'
import type { RoleGroup, RoleId } from '../facts/months'
import { b } from '../words'
import type { OrderRow } from './monthRows'
import type { WorkText } from './parts'
import { PLACES, type Place } from './places'

export const LATER_AGE = 65

const row = (order: Bi, say: Bi, detail: Bi): OrderRow => ({ order, say, detail })
const both = (order: Bi, line: Bi) => ({ order, line })

/** `order` stands without a full stop: the dates may follow it. */
export const LATER_ASK: Readonly<Record<RoleId, OrderRow>> = {
  비견: row(
    b('Ask a friend to split the cost', '친구에게 비용을 나누자고 하세요'),
    b('"Shall we split it?"', '"반반 할까?"'),
    b('The trip, the tickets, the big order.', '여행이든 표든, 많이 사는 물건이든요.')
  ),
  겁재: row(
    b('Say which part you want to do yourself', '직접 하고 싶은 부분을 먼저 말하세요'),
    b('"I\'d like to do this part myself."', '"이 부분은 내가 하고 싶어."'),
    b(
      'Otherwise somebody kind takes it away from you.',
      '안 그러면 누가 좋은 마음으로 대신해 버려요.'
    )
  ),
  식신: row(
    b('Offer to teach what you do well', '잘하는 걸 가르쳐 주겠다고 하세요'),
    b('"I could show you how. Do you have an hour?"', '"내가 알려 줄까? 한 시간이면 돼."'),
    b(
      'At the library, at the club or in your own kitchen.',
      '도서관이든 모임이든 우리 집 부엌이든요.'
    )
  ),
  상관: row(
    b('Say what you would do differently', '나라면 어떻게 할지 말하세요'),
    b('"May I say what I would change?"', '"나라면 이건 바꾸겠는데, 말해도 될까?"'),
    b(
      'One thing and one reason. Then let them think.',
      '한 가지와 이유 하나만요. 그다음엔 생각하게 두세요.'
    )
  ),
  편재: row(
    b('Ask to come along next time', '다음엔 같이 가자고 하세요'),
    b('"That sounds fun. Is there room for one more?"', '"재미있겠다. 한 명 더 가도 돼?"'),
    b('Ask while they are still planning.', '아직 계획을 짜고 있을 때 말하세요.')
  ),
  정재: row(
    b('Ask for a better price', '값을 조금 깎아 달라고 하세요'),
    b('"Is that your best price?"', '"조금 더 싸게 되나요?"'),
    b(
      'The repair, the phone plan, the insurance. Ask, then wait.',
      '수리비든 통신비든 보험료든요. 묻고 나서 기다리세요.'
    )
  ),
  편관: row(
    b('Ask for help with the hard part', '힘든 부분은 도와 달라고 하세요'),
    b(
      '"I can do most of it. Could you do the heavy part?"',
      '"대부분은 내가 할게. 무거운 것만 도와줄래?"'
    ),
    b('Name the day, too. Then it happens.', '날짜도 같이 말하세요. 그래야 진짜로 와요.')
  ),
  정관: row(
    b('Ask the office to explain the letter', '공문은 전화해서 설명해 달라고 하세요'),
    b('"Could you go through it with me, line by line?"', '"한 줄씩 같이 봐 주실 수 있어요?"'),
    b('Write down who you spoke to, and when.', '누구와 언제 통화했는지 적어 두세요.')
  ),
  편인: row(
    b('Ask the expert your three questions', '전문가에게 궁금한 것 세 가지를 물어보세요'),
    b(
      '"I wrote down three questions. Do we have time?"',
      '"세 가지를 적어 왔는데, 시간 괜찮으세요?"'
    ),
    b('Write the answers next to them, right there.', '대답은 그 자리에서 옆에 적으세요.')
  ),
  정인: row(
    b('Ask your family for a hand', '가족에게 도와 달라고 하세요'),
    b(
      '"I\'d like your help with something. Is Sunday good?"',
      '"도와줄 일이 있는데, 일요일 괜찮아?"'
    ),
    b('Most of them wait to be asked.', '다들 말해 주기를 기다려요.')
  ),
}

export const LATER_WAIT: readonly OrderRow[] = [
  row(
    b('Sign nothing new until {after}.', '{after}까지 새로 서명하지 마세요.'),
    b('"I\'ll read it at home and call you."', '"집에 가서 읽어 보고 전화할게요."'),
    b('A good offer is still good next month.', '좋은 제안은 다음 달에도 좋아요.')
  ),
  row(
    b('Ask for no big favor until {after}.', '{after}까지 큰 부탁은 미루세요.'),
    b('"It can wait. I\'ll ask you later."', '"급한 건 아니야. 나중에 부탁할게."'),
    b('Write it down now, so that it is ready.', '지금 적어 두면 그때 바로 꺼낼 수 있어요.')
  ),
  row(
    b('Leave the big family talk for after {to}.', '가족과 하는 큰 얘기는 {to} 뒤로 미루세요.'),
    b('"Let\'s do this one next month."', '"이 얘기는 다음 달에 하자."'),
    b(
      'Know the one thing you want from it before you start.',
      '얻고 싶은 것 하나를 먼저 정해 두세요.'
    )
  ),
]

/** Where both sets of ordinary rows need a job. */
export const LATER_DO: Readonly<Partial<Record<RoleId, Partial<Record<RoleGroup, OrderRow>>>>> = {
  비견: {
    officer: row(
      b(
        'Ask a friend how they sorted out the same thing.',
        '같은 일을 겪은 친구에게 어떻게 했는지 물어보세요.'
      ),
      b('"How did you do it in the end?"', '"결국 어떻게 했어?"'),
      b('One coffee saves you three phone calls.', '커피 한 잔이면 전화 세 통이 줄어요.')
    ),
  },
  편재: {
    officer: row(
      b('Go to one event you would normally skip.', '평소라면 안 갈 행사에 한 번 가 보세요.'),
      b('"I\'ve never been. What do you do here?"', '"처음 왔어요. 여긴 뭐 하는 데예요?"'),
      b('Three short talks, and you may go home.', '세 사람과 얘기했으면 집에 가도 돼요.')
    ),
  },
  정관: {
    output: row(
      b('Bring back on time what you borrowed.', '빌린 것을 제때 돌려주세요.'),
      b('"Here it is, a day early."', '"여기요. 하루 먼저 가져왔어요."'),
      b('Put a small thank-you in the bag.', '작은 고마움도 같이 넣으세요.')
    ),
  },
}

export const WORK_LATER: Readonly<Record<'move' | 'look' | 'stay', WorkText>> = {
  move: {
    headline: b(
      'A good year to start something of your own.',
      '내 일을 하나 시작하기 좋은 해예요.'
    ),
    lines: [
      b(
        'A class you teach, a seat on a board, a stall at the market. Call somebody who does it already.',
        '가르치는 수업이든 모임의 자리든 장터의 가게든요. 이미 하는 사람에게 전화해 보세요.'
      ),
    ],
  },
  look: {
    headline: b(
      'Say yes to one new task, and no to the rest.',
      '새 일은 하나만 받고, 나머지는 거절하세요.'
    ),
    lines: [
      b(
        'There is one sign for a change in {year}. One is enough to try something for a month.',
        '{year}년에 변화를 말하는 신호가 하나 있어요. 한 달쯤 해 보기에는 충분해요.'
      ),
    ],
  },
  stay: {
    headline: b(
      'Keep your days as they are. They work.',
      '지금 하던 대로 지내세요. 잘되고 있어요.'
    ),
    lines: [
      b(
        'No big change in what you do in {year}, so small steps count.',
        '{year}년에는 하는 일에 큰 변화가 없어요. 작은 걸 쌓기 좋아요.'
      ),
    ],
  },
}

/** Places of the chart that would name a workplace. */
export const LATER_PLACES: Readonly<Partial<Record<PlaceId, Place>>> = {
  h10: {
    at: b('at an event where you lend a hand', '일손을 보태러 간 행사에서'),
    means: b('career and public life', '직업과 바깥 활동'),
    scene: {
      weekday: {
        headline: PLACES.h10.scene.weekday.headline,
        text: b(
          'An evening you helped to set up, and now it is over. The one who stays to help you is {who}.',
          '내가 준비를 도운 저녁 행사가 막 끝났어요. 남아서 같이 치우는 사람은 {who:이에요}.'
        ),
      },
      weekend: PLACES.h10.scene.weekend,
      holiday: {
        headline: PLACES.h10.scene.holiday.headline,
        text: b(
          'A friend has people over between the holidays. The last two at the table are you and {who}.',
          '연말에 친구 집에 모였어요. 식탁에 끝까지 남은 둘은 나와 {who:이에요}.'
        ),
      },
    },
    rows: {
      weekday: [
        both(
          b('Help at an evening event on {d}.', '{d}, 저녁 행사에 일손을 보태러 가세요.'),
          b('An evening that needs one more pair of hands.', '손이 하나 모자란 저녁 행사요.')
        ),
        both(
          b('Go to the town meeting on {d}.', '{d}, 동네 회의에 가 보세요.'),
          b('A meeting in your town. Sit in the second row.', '동네 회의요. 두 번째 줄에 앉으세요.')
        ),
        both(
          b('Go to an opening on {d}.', '{d}, 새로 여는 곳의 개관 행사에 가세요.'),
          b('An opening, or an evening with a prize.', '개관 행사나 시상식이 있는 저녁이요.')
        ),
      ],
      weekend: [
        both(
          b('Go to a fair on {d}.', '{d}, 박람회나 장터에 가세요.'),
          b('A fair. The last hour is the best one.', '박람회요. 끝나기 한 시간 전이 제일 좋아요.')
        ),
        both(
          b('Help out at a weekend event on {d}.', '{d}, 주말 행사를 도우러 가세요.'),
          b('A charity sale or a school fair.', '자선 장터나 학교 행사요.')
        ),
        both(
          b(
            'Meet people from your old line of work on {d}.',
            '{d}, 예전에 같은 일을 하던 사람들을 만나세요.'
          ),
          b('Lunch with people you once worked with.', '예전에 같이 일한 사람들과 점심이요.')
        ),
      ],
      holiday: [
        both(
          b("Go to a friend's evening on {d}.", '{d}, 친구 집 연말 모임에 가세요.'),
          b(
            "An evening at a friend's. Leave with the last ones.",
            '친구 집 저녁이요. 마지막에 같이 일어나세요.'
          )
        ),
      ],
    },
  },
  newer: {
    at: b(
      'through a younger neighbor or a grown-up nephew',
      '젊은 이웃이나 다 큰 조카가 이어 줘서'
    ),
    means: PLACES.newer.means,
    top: b('Have lunch with a younger neighbor {on}.', '{on}, 젊은 이웃과 점심을 드세요.'),
    scene: {
      weekday: {
        headline: PLACES.newer.scene.weekday.headline,
        text: b(
          'A young neighbor said it last week, over the fence. At lunch today you meet {who}.',
          '옆집 젊은 이웃이 지난주에 한 말이에요. 오늘 점심에 {who:을} 만나요.'
        ),
      },
      weekend: {
        headline: b('Your nephew picked the seats.', '자리는 조카가 골랐어요.'),
        text: b(
          'Your nephew, all grown up, takes you to a game. In the seat next to yours is {who}.',
          '다 큰 조카가 경기를 보러 가자고 해요. 옆자리에 앉은 사람은 {who:이에요}.'
        ),
      },
      holiday: PLACES.newer.scene.holiday,
    },
    rows: {
      weekday: [
        both(
          b('Have lunch with a younger neighbor on {d}.', '{d}, 젊은 이웃과 점심을 드세요.'),
          b('Lunch with the people who just moved in.', '새로 이사 온 사람들과 먹는 점심이요.')
        ),
        both(
          b('Help a younger neighbor on {d}.', '{d}, 젊은 이웃을 도와주세요.'),
          b('An hour of help for somebody next door.', '옆집을 한 시간 도와주기요.')
        ),
        both(
          b(
            'Go where the younger people in your club go on {d}.',
            '{d}, 모임의 젊은 사람들을 따라가 보세요.'
          ),
          b('An evening the younger half of the club planned.', '모임의 젊은 쪽이 짠 저녁이요.')
        ),
      ],
      weekend: PLACES.newer.rows.weekend,
      holiday: PLACES.newer.rows.holiday,
    },
  },
}

/** Who makes the introduction, for the list of facts. */
export const LATER_NEWER = b(
  'A younger neighbor or a grown-up nephew.',
  '젊은 이웃이나 다 큰 조카.'
)
