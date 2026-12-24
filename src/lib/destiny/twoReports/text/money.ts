/**
 * Money, by the letter of the year. Which months belong to money is the old rule; the sentences are ours.
 * Habits only: nothing here tells anybody to buy, sell or sign.
 */
import type { Bi } from '../types'
import type { RoleId } from '../facts/months'
import { b } from '../words'

export const MONEY: Readonly<Record<RoleId, { headline: Bi; rule: Bi; say: Bi }>> = {
  비견: {
    headline: b(
      'Money is shared this year. Say who pays.',
      '올해 돈은 나눠 쓰게 돼요. 누가 내는지 먼저 말하세요.'
    ),
    rule: b(
      'Talk about splitting before the bill comes.',
      '나누자는 말은 계산서가 오기 전에 하세요.'
    ),
    say: b('"Half and half?"', '"반반 어때?"'),
  },
  겁재: {
    headline: b(
      'This year people ask you for money. Know your limit.',
      '올해는 돈 얘기를 꺼내는 사람이 있어요. 얼마까지인지 정해 두세요.'
    ),
    rule: b(
      'Above your limit the answer is no, whoever asks.',
      '그보다 많으면 누가 말해도 안 된다고 하세요.'
    ),
    say: b('"I don\'t lend money, but I\'ll buy you lunch."', '"돈은 안 빌려주는데, 점심은 살게."'),
  },
  식신: {
    headline: b(
      'You earn with what you make this year. Put a price on it.',
      '올해는 내가 만든 것으로 벌어요. 값을 정하세요.'
    ),
    rule: b('Say the price first, then stop talking.', '값을 먼저 말하고, 그다음엔 조용히 계세요.'),
    say: b(
      '"It costs this much, and it\'s ready on Friday."',
      '"값은 이만큼이고, 금요일에 드려요."'
    ),
  },
  상관: {
    headline: b(
      "Your ideas are worth money this year. Don't give them away.",
      '올해는 아이디어가 돈이 돼요. 공짜로 주지 마세요.'
    ),
    rule: b(
      'One free tip is friendly. The second one has a price.',
      '한 번은 그냥 알려 줘도 돼요. 두 번째부터는 값을 말하세요.'
    ),
    say: b('"I\'d love to help. This is what I charge."', '"도와드릴게요. 제 비용은 이 정도예요."'),
  },
  편재: {
    headline: b(
      'Money comes in bursts this year. Save on the day it comes.',
      '올해 돈은 몰려서 들어와요. 들어온 날 바로 떼어 두세요.'
    ),
    rule: b('Put a part away before you buy anything.', '뭘 사기 전에 일부를 먼저 옮기세요.'),
    say: b('"Let me sleep on it before I buy."', '"하루만 생각하고 살게요."'),
  },
  정재: {
    headline: b(
      'Money comes in small and often this year. Save on payday.',
      '올해 돈은 조금씩 자주 들어와요. 들어온 날 모으세요.'
    ),
    rule: b('A little every time beats a lot once.', '크게 한 번보다 조금씩 매번이 나아요.'),
    say: b('"What does it cost for a whole year?"', '"1년이면 모두 얼마예요?"'),
  },
  편관: {
    headline: b(
      'Bills can come without warning this year. Keep some money aside.',
      '올해는 갑자기 나갈 돈이 생길 수 있어요. 조금 따로 두세요.'
    ),
    rule: b(
      "Put it where you can't see it on your phone.",
      '휴대폰에서 바로 안 보이는 곳에 두세요.'
    ),
    say: b('"Can I pay this in two parts?"', '"두 번에 나눠 내도 될까요?"'),
  },
  정관: {
    headline: b(
      'Money follows the rules this year. Read the small print.',
      '올해 돈은 규칙대로 움직여요. 작은 글씨를 읽으세요.'
    ),
    rule: b('Write down when each contract ends.', '계약마다 언제 끝나는지 적어 두세요.'),
    say: b('"What happens if I cancel?"', '"중간에 그만두면 어떻게 돼요?"'),
  },
  편인: {
    headline: b(
      'Buy less this year. Every big thing waits a week.',
      '올해는 덜 사세요. 큰 물건은 일주일 뒤에 정해요.'
    ),
    rule: b('Ask somebody who has had one for a year.', '1년쯤 써 본 사람에게 물어보세요.'),
    say: b('"Do you still like yours?"', '"그거 아직도 마음에 들어?"'),
  },
  정인: {
    headline: b(
      'Papers first, money second. Ask for what you are owed.',
      '올해는 서류가 먼저, 돈은 그다음이에요. 받을 돈은 달라고 하세요.'
    ),
    rule: b(
      'A refund, a deposit, an old bill: make a list of three.',
      '환급금, 보증금, 밀린 돈. 셋만 적어 보세요.'
    ),
    say: b('"Has my refund gone out yet?"', '"환급금은 언제 들어오나요?"'),
  },
}
