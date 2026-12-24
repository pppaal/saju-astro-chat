/** More rows for a reader under 19, so that two friends in one class do not read the same year. */
import type { RoleId } from '../facts/months'
import { b } from '../words'
import type { Bi } from '../types'
import type { OrderRow } from './monthRows'

const row = (order: Bi, say: Bi, detail: Bi): OrderRow => ({ order, say, detail })

/** A row that only makes sense while school is on. */
const inClass = (order: Bi, say: Bi, detail: Bi): OrderRow => ({
  ...row(order, say, detail),
  inClass: true,
})

export const YOUNG_DO_MORE: Readonly<Record<RoleId, readonly [OrderRow, OrderRow]>> = {
  비견: [
    inClass(
      b('Split a big task with one classmate.', '큰 과제를 반 친구 한 명과 나누세요.'),
      b('"You find the pictures, I write the text?"', '"그림은 네가 찾고, 글은 내가 쓸까?"'),
      b('Send each other a photo when your half is done.', '자기 몫이 끝나면 사진을 보내 주세요.')
    ),
    row(
      b('Start a small habit with a friend.', '친구와 작은 습관을 하나 시작하세요.'),
      b('"Ten minutes every day. You in?"', '"매일 10분씩. 같이 할래?"'),
      b(
        'Same time, even if you are not in the same place.',
        '같은 곳이 아니어도 시간은 똑같이 하세요.'
      )
    ),
  ],
  겁재: [
    row(
      b('Cheer for the friend who beat you.', '나를 이긴 친구에게 박수를 보내세요.'),
      b('"You earned that. How did you practice?"', '"잘했다. 어떻게 연습했어?"'),
      b('You get a better tip than any video.', '영상보다 나은 요령을 들을 수 있어요.')
    ),
    row(
      b('Pay your share before anybody asks.', '말하기 전에 내 몫부터 내세요.'),
      b('"Here is mine for the pizza."', '"여기, 피자 값 내 거."'),
      b('Small money is what friends argue about.', '친구끼리는 작은 돈 때문에 다퉈요.')
    ),
  ],
  식신: [
    row(
      b('Make a present instead of buying one.', '선물을 사지 말고 만들어 보세요.'),
      b('"I made it. It took me two evenings."', '"내가 만든 거야. 이틀 걸렸어."'),
      b('Start a week before the birthday.', '생일 일주일 전에 시작하세요.')
    ),
    row(
      b('Fix something that has been broken for months.', '몇 달째 고장 난 걸 고쳐 보세요.'),
      b('"Do we have a small screwdriver?"', '"집에 작은 드라이버 있어요?"'),
      b('A bike light, a zipper, a drawer.', '자전거 등이든 지퍼든 서랍이든요.')
    ),
  ],
  상관: [
    row(
      b(
        'Write down what annoys you, then say one of them.',
        '신경 쓰이는 걸 적고, 하나만 말하세요.'
      ),
      b('"Can we change one thing about this?"', '"이거 하나만 바꿔도 될까요?"'),
      b('Say what you would do instead.', '대신 어떻게 하고 싶은지도 말하세요.')
    ),
    row(
      b('Teach somebody younger one thing.', '동생뻘 되는 아이에게 하나를 가르쳐 주세요.'),
      b('"Watch once, then you try."', '"한 번 보고, 그다음엔 네가 해 봐."'),
      b("You notice what you don't understand yet.", '내가 아직 모르는 게 뭔지도 보여요.')
    ),
  ],
  편재: [
    row(
      b('Go to one event you would normally skip.', '평소라면 안 갈 행사에 하나 가 보세요.'),
      b('"I\'ll go if you go."', '"네가 가면 나도 갈게."'),
      b('Stay for thirty minutes. Then decide.', '30분만 있어 보고 정하세요.')
    ),
    row(
      b("Trade something you don't use anymore.", '안 쓰는 물건을 친구와 바꿔 보세요.'),
      b('"I don\'t need this. Do you have something to swap?"', '"이거 이제 안 써. 바꿀 거 있어?"'),
      b('Ask at home before anything valuable leaves the house.', '비싼 건 집에 먼저 물어보세요.')
    ),
  ],
  정재: [
    inClass(
      b('Pack your things on Sunday evening.', '일요일 저녁에 한 주 준비물을 챙기세요.'),
      b('"What do I need by Wednesday?"', '"수요일까지 뭐가 필요하지?"'),
      b('Look at the whole week, not only at Monday.', '월요일만 말고 한 주를 다 보세요.')
    ),
    row(
      b('Return everything you borrowed.', '빌린 건 다 돌려주세요.'),
      b('"I found this. It\'s yours, right?"', '"이거 네 거 맞지? 찾았어."'),
      b('Books, chargers, a sweater. One afternoon.', '책, 충전기, 옷. 오후 한나절이면 돼요.')
    ),
  ],
  편관: [
    row(
      b(
        'Do the thing you are nervous about in the first week.',
        '떨리는 일은 첫째 주에 해 버리세요.'
      ),
      b('"Can I go first?"', '"제가 먼저 해도 돼요?"'),
      b('The waiting is worse than the thing itself.', '하는 것보다 기다리는 게 더 떨려요.')
    ),
    row(
      b("Say no to one thing you don't have time for.", '시간이 안 되는 일 하나는 거절하세요.'),
      b('"I can\'t this time. Ask me next month."', '"이번엔 안 돼. 다음 달에 물어봐."'),
      b("Short is fine. You don't need an excuse.", '짧게 말해도 돼요. 핑계는 필요 없어요.')
    ),
  ],
  정관: [
    row(
      b('Keep one promise that nobody checks.', '아무도 확인 안 하는 약속 하나를 지키세요.'),
      b('"I said I would, so I did."', '"한다고 했으니까 했어."'),
      b('The dog, the plants, the bins.', '강아지 산책이든 화분이든 분리수거든요.')
    ),
    row(
      b('Ask what the rule is before you break it.', '어기기 전에 규칙이 뭔지 물어보세요.'),
      b(
        '"Is this allowed, or do I need to ask first?"',
        '"이거 해도 돼요, 아니면 먼저 물어봐야 해요?"'
      ),
      b('Two seconds of asking save a long talk.', '2초 물어보면 긴 얘기를 피해요.')
    ),
  ],
  편인: [
    row(
      b('Learn the first ten words of a new language.', '새 언어의 단어 열 개를 외워 보세요.'),
      b('"Guess what this means."', '"이게 무슨 뜻이게?"'),
      b(
        'Pick a language that somebody near you speaks.',
        '주변에 할 줄 아는 사람이 있는 언어로 고르세요.'
      )
    ),
    row(
      b(
        'Spend one afternoon in the library, without a plan.',
        '도서관에서 계획 없이 오후를 보내 보세요.'
      ),
      b('"What\'s the strangest book you have here?"', '"여기서 제일 이상한 책이 뭐예요?"'),
      b('Take the shelf you have never looked at.', '한 번도 안 본 책장부터 보세요.')
    ),
  ],
  정인: [
    inClass(
      b('Thank a teacher for one exact thing.', '선생님께 한 가지를 콕 집어 고맙다고 하세요.'),
      b('"That example with the bridge helped me."', '"그 다리 얘기 덕분에 이해했어요."'),
      b('After class, in one sentence.', '수업이 끝나고 한 문장이면 돼요.')
    ),
    inClass(
      b('Let somebody read your text before you hand it in.', '내기 전에 한 사람에게 읽혀 보세요.'),
      b('"Does this make sense to you?"', '"이거 읽으면 이해돼?"'),
      b('Not your best friend. Someone who tells you.', '제일 친한 친구 말고, 말해 줄 사람으로요.')
    ),
  ],
}

/** For the three roles whose rows of both tables need a teacher or a class. */
export const YOUNG_ASK_BREAK: Partial<Readonly<Record<RoleId, OrderRow>>> = {
  식신: row(
    b('Ask for a place to work on your project', '만들 자리를 하나 달라고 하세요'),
    b('"Could I use the kitchen table this week?"', '"이번 주에 식탁 좀 써도 돼요?"'),
    b('Say how long you need it, and clear it after.', '얼마나 쓸지 말하고, 다 쓰면 치우세요.')
  ),
  상관: row(
    b('Say which plan you would like better', '더 하고 싶은 계획이 있다고 말하세요'),
    b('"Could we do it this way instead?"', '"이렇게 하면 어때요?"'),
    b('One idea works better than five complaints.', '불평 다섯 개보다 생각 하나가 나아요.')
  ),
  편관: row(
    b('Ask someone to practice the hard thing with you', '어려운 걸 같이 연습해 달라고 하세요'),
    b('"Can we do it three times, slowly?"', '"천천히 세 번만 같이 해 줄래요?"'),
    b('Three slow rounds are better than ten fast ones.', '빨리 열 번보다 천천히 세 번이 나아요.')
  ),
}

export const YOUNG_ASK_MORE: Readonly<Record<RoleId, OrderRow>> = {
  비견: row(
    b('Ask a friend to go to the sign-up with you', '신청하러 같이 가자고 친구에게 말하세요'),
    b('"I\'m putting my name down. Come with me?"', '"나 이름 적으러 가. 같이 갈래?"'),
    b('Two names on a list look better than one.', '명단에는 혼자보다 둘이 나아요.')
  ),
  겁재: row(
    b('Say that you want the part, too', '나도 하고 싶다고 말하세요'),
    b('"I\'d like to try for it as well."', '"저도 해 보고 싶어요."'),
    b(
      'Say it to the person who decides, not to your friends.',
      '친구들 말고 정하는 사람에게 말하세요.'
    )
  ),
  식신: inClass(
    b('Ask for time to do it properly', '제대로 할 시간을 더 달라고 하세요'),
    b(
      '"Can I have two more days? I want to finish it well."',
      '"이틀만 더 주실 수 있어요? 잘 끝내고 싶어요."'
    ),
    b('Show how far you are when you ask.', '어디까지 했는지 보여 주면서 말하세요.')
  ),
  상관: inClass(
    b('Suggest one change to your class', '반에 한 가지를 바꾸자고 제안하세요'),
    b('"What if we did it this way for a week?"', '"일주일만 이렇게 해 보면 어때요?"'),
    b('A test week is easier to say yes to.', '한 주만 해 보자고 하면 받아 주기 쉬워요.')
  ),
  편재: row(
    b('Ask who still needs one more person', '한 명 더 필요한 데가 있는지 물어보세요'),
    b('"Do you need one more?"', '"한 명 더 필요해?"'),
    b('Teams, bands, carpools. Somebody always drops out.', '팀이든 밴드든, 꼭 누가 빠져요.')
  ),
  정재: row(
    b('Ask for a small paid job at home', '집에서 용돈 받는 일을 하나 달라고 하세요'),
    b('"What would you pay me to do every week?"', '"매주 하면 용돈 주실 일 있어요?"'),
    b('Agree on the day and the amount before you start.', '시작하기 전에 요일과 금액을 정하세요.')
  ),
  편관: inClass(
    b('Ask for one deadline to be moved', '마감 하나를 옮겨 달라고 하세요'),
    b(
      '"I have two tests that day. Could I hand it in on Monday?"',
      '"그날 시험이 두 개예요. 월요일에 내도 될까요?"'
    ),
    b('Ask a week before, not the evening before.', '전날 저녁 말고 일주일 전에 말하세요.')
  ),
  정관: row(
    b('Ask for the job nobody has taken', '아무도 안 맡은 일을 하겠다고 하세요'),
    b('"Is somebody doing that already?"', '"그거 하는 사람 있어요?"'),
    b('You get it, and people remember.', '바로 맡게 되고, 다들 기억해요.')
  ),
  편인: row(
    b('Ask someone who does it for real', '실제로 그 일을 하는 사람에게 물어보세요'),
    b('"What did you study to do this?"', '"이 일을 하려면 뭘 공부했어요?"'),
    b("Take a parent along if you don't know the person.", '모르는 사람이면 부모님과 같이 가세요.')
  ),
  정인: row(
    b('Ask an adult to back you up', '어른에게 편을 들어 달라고 하세요'),
    b(
      '"Could you tell them that I practiced for this?"',
      '"제가 연습했다고 말씀해 주실 수 있어요?"'
    ),
    b('Tell them first what you want to reach.', '뭘 하고 싶은지 먼저 말하세요.')
  ),
}
