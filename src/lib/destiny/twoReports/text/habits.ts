/**
 * One habit for each of the 60 day pillars: something the reader does and can check today. The meaning
 * follows the pillar texts in src/lib/chart-dictionary/ilju-60.json; the everyday example is ours and is
 * listed as such under "How sure is each part?".
 */
import type { Bi } from '../types'
import { b } from '../words'

export interface Habit {
  headline: Bi
  line: Bi
}
const h = (headline: Bi, line: Bi): Habit => ({ headline, line })

export const HABITS: Readonly<Record<string, Habit>> = {
  甲子: h(
    b('You are good on the first day of anything.', '뭐든 첫날엔 누구보다 잘해요.'),
    b(
      'Around week three it gets quiet, and you tell nobody.',
      '3주쯤 지나면 조용해지는데, 아무에게도 말 안 해요.'
    )
  ),
  乙丑: h(
    b(
      '"Whatever you like," you say. You already know what you want.',
      '"아무거나 좋아"라고 하지만, 이미 정해 뒀어요.'
    ),
    b(
      "People find out weeks later that you didn't like the place.",
      '그 집이 별로였다는 걸 사람들은 몇 주 뒤에 알아요.'
    )
  ),
  丙寅: h(
    b('Your face answers before you do.', '말하기 전에 얼굴이 먼저 대답해요.'),
    b(
      'You are loud and quick in the morning, and by four in the afternoon you need a couch.',
      '아침엔 목소리도 크고 빠른데, 오후 4시쯤엔 소파가 필요해요.'
    )
  ),
  丁卯: h(
    b(
      'You know the mood of a room before you take your coat off.',
      '외투를 벗기도 전에 분위기를 알아채요.'
    ),
    b(
      'At night you replay one sentence somebody said at lunch.',
      '밤에는 점심때 들은 한마디를 다시 떠올려요.'
    )
  ),
  戊辰: h(
    b(
      'When something breaks, your phone rings first.',
      '뭔가 고장 나면 내 전화가 제일 먼저 울려요.'
    ),
    b(
      'You take the same way home even when there is a faster one.',
      '더 빠른 길이 있어도 늘 가던 길로 집에 가요.'
    )
  ),
  己巳: h(
    b('You pack a spare charger, for somebody else.', '남이 쓸 충전기까지 챙겨 와요.'),
    b(
      'You look after ten people, and your own appointment keeps moving.',
      '열 사람을 챙기면서 내 예약은 자꾸 미뤄요.'
    )
  ),
  庚午: h(
    b(
      'You decide in the shop. Others need a week.',
      '남들은 일주일 걸릴 일을 가게에서 바로 정해요.'
    ),
    b(
      'You say it straight, and you only notice in the car that it hurt somebody.',
      '곧장 말해 놓고, 차에 타서야 누가 상처받았다는 걸 알아요.'
    )
  ),
  辛未: h(
    b('You try on six and buy none.', '여섯 벌을 입어 보고 하나도 안 사요.'),
    b('The one thing you do buy, you keep for eleven years.', '그러다 산 하나는 11년을 입어요.')
  ),
  壬申: h(
    b('You learned the basics of eight things.', '여덟 가지를 조금씩 할 줄 알아요.'),
    b(
      'You pick things up in an afternoon, and by the time others start, you are on to the next one.',
      '반나절이면 익히고, 남들이 시작할 때쯤엔 이미 다음 걸 하고 있어요.'
    )
  ),
  癸酉: h(
    b(
      'You hear it when somebody\'s "fine" isn\'t fine.',
      '"괜찮아"가 안 괜찮은 말인 걸 알아들어요.'
    ),
    b(
      'After a long dinner with people you need the next morning alone.',
      '사람들과 길게 저녁을 먹으면 다음 날 아침은 혼자 있어야 해요.'
    )
  ),
  甲戌: h(
    b('If you said Tuesday, it is there on Tuesday.', '화요일이라고 했으면 화요일에 와 있어요.'),
    b(
      'You keep a second plan going on the side, and you tell almost nobody about it.',
      '따로 준비하는 일이 하나 있고, 거의 아무에게도 말 안 해요.'
    )
  ),
  乙亥: h(
    b(
      'You ask three people, then do what you wanted anyway.',
      '세 사람에게 물어보고, 결국 처음 생각대로 해요.'
    ),
    b(
      'You fit in anywhere within a week, and you miss home the whole time.',
      '어디든 일주일이면 적응하는데, 그동안 내내 집이 그리워요.'
    )
  ),
  丙子: h(
    b(
      'You tell the best story at the table and go home early.',
      '제일 재미있게 얘기해 놓고 먼저 집에 가요.'
    ),
    b(
      'One line of praise stays with you for a month. So does one line of doubt.',
      '칭찬 한마디가 한 달을 가요. 의심하는 한마디도요.'
    )
  ),
  丁丑: h(
    b('You remember how everyone takes their coffee.', '다들 커피를 어떻게 마시는지 기억해요.'),
    b(
      'Nobody remembers yours, and you never say so.',
      '내 취향은 아무도 모르는데, 말한 적도 없어요.'
    )
  ),
  戊寅: h(
    b(
      'You carry the heaviest bag without being asked.',
      '아무 말 안 해도 제일 무거운 짐을 들어요.'
    ),
    b(
      'Then you carry a second one, and somebody has to tell you to put it down.',
      '그러고 하나를 더 들어요. 누가 내려놓으라고 해야 내려놔요.'
    )
  ),
  己卯: h(
    b('You find the mistake on page nine.', '9쪽에 있는 실수를 찾아내요.'),
    b(
      'You check the price per ounce, and you lie awake over a text you sent.',
      '100그램당 가격까지 보고, 보낸 문자 하나 때문에 잠을 설쳐요.'
    )
  ),
  庚辰: h(
    b('In a mess you get calmer.', '일이 엉망이 될수록 차분해져요.'),
    b(
      'You hold others to your own standard and forget to tell them what it is.',
      '남에게도 내 기준을 대는데, 그 기준을 말해 주는 건 잊어요.'
    )
  ),
  辛巳: h(
    b("You never forget who didn't say thank you.", '누가 고맙다는 말을 안 했는지 안 잊어요.'),
    b(
      'You get good at things under pressure, and you would rather nobody saw you practice.',
      '몰릴수록 잘하는데, 연습하는 모습은 보이기 싫어해요.'
    )
  ),
  壬午: h(
    b('You plan the trip for eight people by midnight.', '여덟 명 여행 계획을 자정까지 다 짜요.'),
    b(
      'The packing list, the last ten percent, you leave to somebody else.',
      '짐 목록 같은 마지막 10퍼센트는 다른 사람에게 넘겨요.'
    )
  ),
  癸未: h(
    b('People tell you things in the car.', '차 안에서 사람들이 속 얘기를 해요.'),
    b(
      'You say yes, and by the evening you are annoyed about it.',
      '알겠다고 해 놓고, 저녁엔 그게 짜증 나요.'
    )
  ),
  甲申: h(
    b('You move the furniture when you are bored.', '심심하면 가구를 옮겨요.'),
    b(
      'You fix a system that works, because it could work better.',
      '잘 돌아가는 것도 더 나아질 수 있다며 고쳐요.'
    )
  ),
  乙酉: h(
    b('You noticed the haircut before anyone else.', '머리 자른 걸 제일 먼저 알아봐요.'),
    b(
      'You finish things neatly, then list what was wrong with them.',
      '깔끔하게 끝내 놓고, 뭐가 아쉬웠는지 혼자 따져요.'
    )
  ),
  丙戌: h(
    b('You cheer people up while you are tired yourself.', '내가 피곤해도 남부터 웃게 해요.'),
    b(
      'You stay to stack the chairs, and you hope that somebody saw it.',
      '끝까지 남아 의자를 정리하고, 누가 봐 줬으면 해요.'
    )
  ),
  丁亥: h(
    b('You write better than you talk.', '말보다 글이 나아요.'),
    b("A friend's bad day becomes yours by dinner.", '친구의 안 좋은 하루가 저녁이면 내 것이 돼요.')
  ),
  戊子: h(
    b('Nobody saw that you were worried.', '걱정하고 있었다는 걸 아무도 몰랐어요.'),
    b(
      'You answer "all good," sort it out alone, and mention it a month later as a joke.',
      '"별일 없어"라고 하고 혼자 해결한 뒤, 한 달 뒤에 농담처럼 말해요.'
    )
  ),
  己丑: h(
    b(
      'You wait longer than anyone, and then you are done.',
      '누구보다 오래 참다가, 한 번에 끝내요.'
    ),
    b(
      'People are surprised by the end. You had been counting for a year.',
      '사람들은 갑작스럽다고 해요. 나는 1년째 세고 있었는데요.'
    )
  ),
  庚寅: h(
    b('You go first, then read the instructions.', '먼저 하고, 설명서는 나중에 봐요.'),
    b('You sound angry when you are only being quick.', '그냥 급한 건데 화난 것처럼 들려요.')
  ),
  辛卯: h(
    b(
      'You see at once which of two things is the better one.',
      '둘 중에 뭐가 나은지 한눈에 알아봐요.'
    ),
    b(
      'You hold back your opinion, and your eyebrow gives it away.',
      '의견은 아끼는데 눈썹이 다 말해요.'
    )
  ),
  壬辰: h(
    b("Even close friends don't know your plan.", '친한 친구도 내 계획을 몰라요.'),
    b(
      "You know everybody's number and bring the right two people together. You leave out how you feel.",
      '아는 사람이 많아서 맞는 둘을 이어 줘요. 정작 내 마음은 말 안 해요.'
    )
  ),
  癸巳: h(
    b(
      'Two days in a new place, and you know the good bakery.',
      '새 동네에서 이틀이면 맛있는 빵집을 찾아요.'
    ),
    b(
      'A fixed plan for every weekend makes you want to leave town.',
      '주말마다 정해진 약속이 있으면 도망가고 싶어져요.'
    )
  ),
  甲午: h(
    b('The room gets louder when you come in.', '내가 들어가면 자리가 시끄러워져요.'),
    b(
      'You give everything on Friday, and you cancel Sunday.',
      '금요일에 다 쏟아붓고 일요일 약속은 취소해요.'
    )
  ),
  乙未: h(
    b(
      'You keep the peace, then complain to one friend.',
      '다툼은 말리고, 투덜대는 건 한 친구에게만 해요.'
    ),
    b(
      "You take on somebody else's task because the silence is uncomfortable.",
      '조용한 게 불편해서 남의 일을 떠맡아요.'
    )
  ),
  丙申: h(
    b('You answer before they finish asking.', '질문이 끝나기 전에 대답해요.'),
    b(
      'Your coffee is still hot when you get up for the next thing.',
      '커피가 아직 뜨거운데 다음 일로 일어나요.'
    )
  ),
  丁酉: h(
    b('You choose the light in the room before the seat.', '자리보다 조명을 먼저 봐요.'),
    b(
      'You wrap a gift so well that nobody wants to open it, and you wait for them to say so.',
      '선물을 뜯기 아까울 만큼 예쁘게 싸고, 그 말을 기다려요.'
    )
  ),
  戊戌: h(
    b("People lean on you because you don't complain.", '불평을 안 하니까 다들 기대요.'),
    b(
      'The ones close to you are still waiting to hear how you feel.',
      '가까운 사람들은 내 마음을 몰라 아직 기다리고 있어요.'
    )
  ),
  己亥: h(
    b(
      'You compare four options, then ask what others picked.',
      '네 가지를 비교하고, 남들은 뭘 골랐는지 물어봐요.'
    ),
    b(
      'You drive a friend to the airport at five, and take a taxi yourself.',
      '친구는 새벽 다섯 시에도 공항에 데려다주면서, 나는 혼자 택시를 타요.'
    )
  ),
  庚子: h(
    b('Your joke lands a bit harder than you meant.', '농담이 생각보다 세게 들어가요.'),
    b(
      'You care a lot, and you show it by fixing their laptop.',
      '많이 아끼는데, 그걸 노트북 고쳐 주는 걸로 표현해요.'
    )
  ),
  辛丑: h(
    b('You are the best at it, and nobody knows.', '제일 잘하는데 아무도 몰라요.'),
    b(
      'You wait for someone to notice your work. It takes them a year.',
      '누가 알아봐 주길 기다려요. 1년이 걸려요.'
    )
  ),
  壬寅: h(
    b(
      'You always have too many tabs open, and all of them are interesting.',
      '창을 늘 너무 많이 띄워 놓는데, 다 재미있어요.'
    ),
    b(
      'You get others excited about an idea, and next month you have a new one.',
      '남들을 신나게 해 놓고, 다음 달엔 다른 생각을 하고 있어요.'
    )
  ),
  癸卯: h(
    b('One kind sentence can save your whole day.', '다정한 말 한마디면 하루가 괜찮아져요.'),
    b(
      'You pick up the mood of whoever sits next to you, good or bad.',
      '옆 사람 기분을 그대로 옮아요. 좋든 나쁘든요.'
    )
  ),
  甲辰: h(
    b('People bring you their decisions.', '사람들이 결정할 일을 들고 찾아와요.'),
    b(
      'You need three weeks for your own, and you look strict while you think.',
      '내 결정은 3주가 걸려요. 생각하는 동안 엄해 보여요.'
    )
  ),
  乙巳: h(
    b('Strangers start talking to you in line.', '줄을 서면 모르는 사람이 말을 걸어요.'),
    b(
      'You say yes on Monday and wonder by Wednesday why you did.',
      '월요일에 알겠다고 하고, 수요일엔 왜 그랬나 싶어요.'
    )
  ),
  丙午: h(
    b('You send the message, then read it.', '보내고 나서 읽어 봐요.'),
    b(
      'You are angry for ten minutes and over it by lunch. The others need longer.',
      '10분 화내고 점심이면 잊어요. 다른 사람들은 더 걸려요.'
    )
  ),
  丁未: h(
    b('Everyone eats before you sit down.', '다들 먹기 시작해야 나도 앉아요.'),
    b(
      'You are patient for weeks, and then one small thing is too much.',
      '몇 주를 참다가 작은 일 하나에 터져요.'
    )
  ),
  戊申: h(
    b('You solve it, and nobody saw how.', '해결은 했는데, 어떻게 했는지는 아무도 못 봤어요.'),
    b('Asked how you are, you talk about the project.', '잘 지내냐고 물으면 하는 일 얘기를 해요.')
  ),
  己酉: h(
    b('You redo it because one corner was off.', '모서리 하나가 안 맞아서 다시 해요.'),
    b('You undercharge for work you are proud of.', '자랑스러운 일인데도 값을 싸게 불러요.')
  ),
  庚戌: h(
    b('You would drive two hours at night for a friend.', '친구 일이면 밤에 두 시간도 운전해요.'),
    b(
      'You also tell that friend, on the way, exactly what they did wrong.',
      '그리고 가는 길에 뭘 잘못했는지 정확히 말해 줘요.'
    )
  ),
  辛亥: h(
    b('You like people more after the third meeting.', '사람은 세 번째 만남부터 좋아져요.'),
    b(
      'You answer politely and leave out that you are not coming.',
      '예의 바르게 답하면서, 안 간다는 말은 빼놔요.'
    )
  ),
  壬子: h(
    b('One new interest, and it is suddenly 2 a.m.', '새로 빠진 게 생기면 어느새 새벽 2시예요.'),
    b(
      'You go all the way in, then need a week without talking about it.',
      '끝까지 파고들고, 그다음 일주일은 얘기도 하기 싫어해요.'
    )
  ),
  癸丑: h(
    b('"It\'s nothing," you say, and it is something.', '"별거 아니야"라고 할 때, 별거예요.'),
    b('Six months later it all comes out in one evening.', '반년 뒤 어느 저녁에 한꺼번에 나와요.')
  ),
  甲寅: h(
    b(
      'You have picked the next goal before this one is finished.',
      '이번 목표가 끝나기도 전에 다음 목표를 정해요.'
    ),
    b(
      'You walk three steps ahead and look back, surprised that the others are slow.',
      '세 걸음 앞서 걷다가 돌아보고, 왜 안 오나 해요.'
    )
  ),
  乙卯: h(
    b('You nod, and then you do it your way.', '고개를 끄덕이고, 내 방식대로 해요.'),
    b(
      'You hate group work, although groups like you.',
      '모둠은 나를 좋아하는데, 나는 모둠 일이 싫어요.'
    )
  ),
  丙辰: h(
    b(
      'You end up leading the group you only wanted to join.',
      '끼기만 하려던 모임을 어느새 이끌고 있어요.'
    ),
    b(
      "You do the last hour alone because you didn't want to bother anyone.",
      '남에게 폐 끼치기 싫어서 마지막 한 시간은 혼자 해요.'
    )
  ),
  丁巳: h(
    b('You guess the ending of the movie, out loud.', '영화 결말을 맞히고, 소리 내어 말해요.'),
    b(
      "You are all in until the day you are not. Then you don't look back.",
      '푹 빠져 있다가 어느 날 끝이에요. 그다음엔 안 돌아봐요.'
    )
  ),
  戊午: h(
    b('Your short answer sounds like an order.', '짧게 답했는데 명령처럼 들려요.'),
    b('You show love by checking the tires.', '사랑한다는 말 대신 타이어를 봐 줘요.')
  ),
  己未: h(
    b('You defend your people, even when they are wrong.', '내 사람이 틀렸을 때도 편을 들어요.'),
    b('You call "I\'ve got it" before anybody has asked.', '누가 묻기도 전에 "내가 할게"라고 해요.')
  ),
  庚申: h(
    b('Your emails have two lines.', '메일은 두 줄이면 끝나요.'),
    b(
      'You finish by Wednesday what others start on Thursday, and you wonder why they are hurt by your tone.',
      '남들이 목요일에 시작할 일을 수요일에 끝내고, 말투에 왜 서운해하는지 모르겠어요.'
    )
  ),
  辛酉: h(
    b('You own few things, and all of them are good.', '물건이 적은데, 하나하나 좋은 거예요.'),
    b(
      "You straighten the fork, and you wish you hadn't noticed it.",
      '포크를 바로 놓으면서, 안 보였으면 좋겠다고 생각해요.'
    )
  ),
  壬戌: h(
    b(
      'You are the last one to speak, and the meeting ends on it.',
      '제일 늦게 말하고, 회의는 그 말로 끝나요.'
    ),
    b(
      'With you, "I\'m just tired" means "I missed you."',
      '보고 싶었다는 뜻으로 "그냥 피곤해"라고 해요.'
    )
  ),
  癸亥: h(
    b('You know what they are going to say.', '무슨 말을 할지 미리 알아요.'),
    b(
      'You lend money, time and your jacket, and you find it hard to ask for any of them back.',
      '돈도 시간도 겉옷도 빌려주는데, 돌려 달라는 말은 못 해요.'
    )
  ),
}

/** How you show that you like someone: Venus sign. Old rule for the manner, our example. */
export const VENUS_STYLE: Readonly<Record<string, Bi>> = {
  aries: b(
    "When you like someone, you text first, and you don't wait three days.",
    '좋아지면 먼저 연락하고, 며칠씩 재지 않아요.'
  ),
  taurus: b('When you like someone, you feed them.', '좋아지면 맛있는 걸 먹여요.'),
  gemini: b(
    'When you like someone, you send them links all day.',
    '좋아지면 하루 종일 이것저것 보내요.'
  ),
  cancer: b(
    'When you like someone, you ask whether they got home safely.',
    '좋아지면 집에 잘 들어갔는지 물어봐요.'
  ),
  leo: b(
    'When you like someone, everybody at the table hears how good they are.',
    '좋아지면 다른 사람들 앞에서 그 사람 자랑을 해요.'
  ),
  virgo: b(
    'When you like someone, you fix the thing they complained about once.',
    '좋아지면 그 사람이 한 번 투덜댄 걸 고쳐 줘요.'
  ),
  libra: b(
    'When you like someone, you let them choose, and you hope they choose well.',
    '좋아지면 상대가 고르게 하고, 잘 고르길 바라요.'
  ),
  scorpio: b(
    'When you like someone, you remember everything they said, and you say very little.',
    '좋아지면 들은 말은 다 기억하고, 내 말은 아껴요.'
  ),
  sagittarius: b(
    'When you like someone, you suggest a trip on the second evening.',
    '좋아지면 두 번째 만남에 여행 얘기를 꺼내요.'
  ),
  capricorn: b(
    'When you like someone, you put them in the calendar.',
    '좋아지면 그 사람을 달력에 적어요.'
  ),
  aquarius: b(
    "When you like someone, you treat them as a friend, and they can't tell.",
    '좋아져도 친구처럼 대해서 상대가 몰라요.'
  ),
  pisces: b(
    "When you like someone, you say yes to movies you don't like.",
    '좋아지면 안 좋아하는 영화도 같이 봐요.'
  ),
}

/** The same sign for somebody who has a partner already. */
export const VENUS_STYLE_WITH: typeof VENUS_STYLE = {
  aries: b('You make up first. Waiting is not for you.', '화해도 먼저 해요. 기다리는 건 못 해요.'),
  taurus: b('Dinner is how you say "I love you."', '사랑한다는 말을 저녁밥으로 해요.'),
  gemini: b('You still send them links all day.', '지금도 하루 종일 이것저것 보내요.'),
  cancer: b("You can't sleep until they are home.", '그 사람이 들어와야 잠이 와요.'),
  leo: b(
    'You praise them in front of others. Say it at home, too.',
    '남들 앞에서 자랑해요. 집에서도 말해 주세요.'
  ),
  virgo: b(
    'You fix what they complained about. They may not notice, so tell them.',
    '투덜댄 걸 고쳐 놔요. 모를 수 있으니 말해 주세요.'
  ),
  libra: b(
    "You let them choose, and you say it was fine even when it wasn't.",
    '고르라고 해 놓고, 별로였어도 괜찮았다고 해요.'
  ),
  scorpio: b(
    'You remember what they said years ago, and you bring it up at the wrong time.',
    '몇 년 전 말까지 기억하고, 꼭 안 좋을 때 꺼내요.'
  ),
  sagittarius: b(
    'You are the one who suggests the trip. Suggest one again.',
    '여행 가자는 말은 내가 꺼내요. 또 한 번 꺼내 보세요.'
  ),
  capricorn: b(
    'You put the evenings with them in the calendar, and you keep them.',
    '둘의 저녁을 달력에 적고, 꼭 지켜요.'
  ),
  aquarius: b(
    'You treat them like your best friend. Sometimes they want more than that.',
    '제일 친한 친구처럼 대해요. 상대는 가끔 그 이상을 바라요.'
  ),
  pisces: b(
    'You watch their movies and leave out that you were bored.',
    '그 사람이 고른 영화를 보고, 지루했다는 말은 빼놔요.'
  ),
}

/** What the ten day stems are compared to in the old books. */
export const STEM_IMAGE: Readonly<Record<string, Bi>> = {
  甲: b('a tall tree that does not bend easily', '잘 휘지 않는 큰 나무'),
  乙: b('a vine that finds its way around things', '무엇이든 돌아서 올라가는 덩굴'),
  丙: b('the sun, which everybody can see', '누구에게나 보이는 해'),
  丁: b('a candle, which lights what is close', '가까운 곳을 비추는 촛불'),
  戊: b('a mountain, which nobody moves', '아무도 못 옮기는 산'),
  己: b('a field, which takes in a lot and gives back slowly', '많이 받아 두고 천천히 돌려주는 밭'),
  庚: b('raw iron, hard until it gets hot', '달궈지기 전엔 단단한 쇠'),
  辛: b('a cut gem, fine and easy to scratch', '곱지만 긁히기 쉬운 보석'),
  壬: b('a wide river that is always on the move', '늘 움직이는 큰 강'),
  癸: b('rain, which gets in everywhere without noise', '소리 없이 어디든 스며드는 비'),
}

/** The rising sign: what people notice in the first minute. The rule is old, the scene is our example. */
export const FIRST_LOOK: Readonly<Record<string, Bi>> = {
  aries: b(
    'You speak first, and people think you are in a hurry.',
    '먼저 말을 꺼내서, 급한 사람인 줄 알아요.'
  ),
  taurus: b(
    "You take your time. People think you are calm, even when you aren't.",
    '서두르지 않아서, 속이 탈 때도 느긋한 줄 알아요.'
  ),
  gemini: b(
    'You ask three questions in the first minute, so people start talking.',
    '만나자마자 세 가지를 물어봐서 상대가 말을 하게 돼요.'
  ),
  cancer: b(
    'You watch before you talk. People take it for shyness.',
    '말하기 전에 지켜봐서 낯을 가리는 줄 알아요.'
  ),
  leo: b(
    "People notice when you come in, also when you didn't plan it.",
    '그럴 생각이 없어도 들어오면 사람들이 알아봐요.'
  ),
  virgo: b(
    'You look careful, so strangers ask you how things work.',
    '꼼꼼해 보여서 모르는 사람도 이건 어떻게 하느냐고 물어요.'
  ),
  libra: b(
    'You smile and nod. People learn later that you have an opinion.',
    '웃으면서 끄덕여요. 생각이 따로 있다는 건 나중에 알아요.'
  ),
  scorpio: b(
    'You say little and look closely. Some people get nervous.',
    '말은 적고 유심히 봐서 긴장하는 사람도 있어요.'
  ),
  sagittarius: b(
    'You joke with strangers as if you had known them for years.',
    '처음 본 사람과도 오래 안 사이처럼 농담해요.'
  ),
  capricorn: b(
    'You seem strict at first. The jokes come on the second day.',
    '처음엔 엄해 보여요. 농담은 두 번째 만날 때부터예요.'
  ),
  aquarius: b(
    "You seem friendly and a little far away. People can't place you at once.",
    '친절한데 조금 멀어 보여요. 어떤 사람인지 바로는 몰라요.'
  ),
  pisces: b(
    'You seem gentle, so strangers tell you their problems.',
    '순해 보여서 모르는 사람도 고민을 털어놔요.'
  ),
}
/** The Moon sign: what somebody does when they are upset. */
export const UPSET: Readonly<Record<string, Bi>> = {
  aries: b(
    'You say it at once, and ten minutes later it is over.',
    '바로 말하고, 10분 뒤엔 잊어요.'
  ),
  taurus: b(
    'You go quiet and eat something good. Nobody should rush you.',
    '조용히 맛있는 걸 먹어요. 재촉은 금물이에요.'
  ),
  gemini: b(
    'You tell three people before you know what bothers you.',
    '뭐가 속상한지 알기도 전에 세 사람에게 말해요.'
  ),
  cancer: b(
    'You go home, close the door and want one person to ask.',
    '집에 가서 문을 닫고, 한 사람만 물어봐 주길 바라요.'
  ),
  leo: b(
    'You act as if nothing happened and hope somebody notices.',
    '아무 일 없는 척하면서 누가 알아주길 바라요.'
  ),
  virgo: b('You start cleaning, or you write a list.', '청소를 시작하거나 목록을 써요.'),
  libra: b(
    'You say you are fine and think about it for two days.',
    '괜찮다고 해 놓고 이틀을 생각해요.'
  ),
  scorpio: b(
    'You tell nobody, and you remember the exact words.',
    '아무에게도 말하지 않고, 들은 말을 그대로 기억해요.'
  ),
  sagittarius: b('You go out for a long walk and come back joking.', '한참 걷고 와서 농담을 해요.'),
  capricorn: b(
    'You do more, not less. People find out weeks later.',
    '오히려 일을 더 해요. 사람들은 몇 주 뒤에야 알아요.'
  ),
  aquarius: b("You explain it as if it were somebody else's problem.", '남의 일처럼 설명해요.'),
  pisces: b('You say nothing and cry at a movie instead.', '말은 안 하고 영화를 보다가 울어요.'),
}

/**
 * The habit of the birth day and the Moon sign come from two traditions, and they can say opposite things
 * about the same person. Then one line joins the two; a reader never gets both halves side by side.
 */
export const KEEPS_IN: ReadonlySet<string> = new Set([
  '甲子',
  '乙丑',
  '丁丑',
  '戊子',
  '己丑',
  '甲戌',
  '辛卯',
  '壬辰',
  '戊戌',
  '辛丑',
  '丁未',
  '辛亥',
  '癸丑',
  '癸未',
  '壬戌',
  '癸亥',
])
export const SAYS_IT: ReadonlySet<string> = new Set([
  '丙寅',
  '庚午',
  '乙亥',
  '庚寅',
  '乙未',
  '丙申',
  '庚子',
  '丙午',
  '庚戌',
  '戊午',
  '庚申',
])
/** Somebody who keeps things in, with a Moon sign that says them at once. */
export const UPSET_KEEPS_IN: Readonly<Record<string, Bi>> = {
  aries: b(
    'It bursts out once, and ten minutes later you act as if nothing had happened.',
    '한 번 확 터지고, 10분 뒤엔 아무 일 없던 것처럼 굴어요.'
  ),
  gemini: b(
    'You tell three friends, and never the person it is about.',
    '친구 셋에게는 말하면서, 정작 그 사람에게는 안 해요.'
  ),
}

/** Somebody who says things straight, with a Moon sign that goes quiet. */
export const UPSET_SAYS_IT: Readonly<Record<string, Bi>> = {
  taurus: b(
    'This is the one time you go quiet. You eat something good and wait.',
    '이럴 때만 조용해져요. 맛있는 걸 먹으면서 기다려요.'
  ),
  cancer: b(
    'You say everything straight, except when it hurts. Then you go home and close the door.',
    '뭐든 바로 말하는데, 속상한 것만 빼고요. 그땐 집에 가서 문을 닫아요.'
  ),
  leo: b(
    'You laugh louder than usual and hope that somebody notices.',
    '평소보다 더 크게 웃고, 누가 알아주길 바라요.'
  ),
  libra: b(
    'About everything else you say what you think. About this you say you are fine.',
    '다른 건 다 말하면서, 이건 괜찮다고 해요.'
  ),
  scorpio: b(
    'Small things you say at once. What really hurts, you tell nobody.',
    '작은 건 바로 말하면서, 진짜 아픈 건 아무에게도 말 안 해요.'
  ),
  capricorn: b(
    'You talk about work and leave out that you are hurt. You just do more.',
    '일 얘기만 하고, 속상하다는 말은 빼놔요. 그러면서 일을 더 해요.'
  ),
  pisces: b(
    'You talk about everything but this, and then you cry at a movie.',
    '이것만 빼고 다 얘기하다가, 영화를 보면서 울어요.'
  ),
}
