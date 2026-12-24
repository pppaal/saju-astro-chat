/**
 * The sentence people quote, by the rarest kind fact the two have. At most 15 English words with
 * both names in it, true for two women, two men and a married couple. {A} and {B} follow the fact:
 * in a meeting {A} has the first planet.
 *
 * `friends` replaces every line that is about a couple. `young` does the same for under 18.
 */
import type { MeetingPair, RareId, SharedFact } from '../facts/rare'
import type { Row } from './fill'

export interface LeadRows {
  lines: readonly Row[]
  friends?: readonly Row[]
  young?: readonly Row[]
}

const SHARED_LEADS: Readonly<Record<SharedFact, LeadRows>> = {
  'same-date': {
    lines: [
      [
        '{A} and {B} were born on the same day. Somebody always gets the bigger slice.',
        '{A}과 {B}은 같은 날 태어났어요. 큰 조각은 늘 한 사람이 가져가고요.',
      ],
    ],
  },
  'same-birthday': {
    lines: [
      [
        '{A} and {B} have to share the candles. Every year.',
        '{A}과 {B}은 생일 초를 나눠 불어야 해요. 해마다요.',
      ],
    ],
  },
  'both-full-moon': {
    lines: [
      [
        '{A} and {B} can’t hide a mood from each other, or from the dog.',
        '{A}과 {B}은 서로에게 기분을 못 숨겨요. 강아지에게도요.',
      ],
    ],
  },
  'full-and-new-moon': {
    lines: [
      [
        '{A} feels it out loud. {B} feels it a day later.',
        '{A}은 그 자리에서 다 티가 나요. {B}은 하루 뒤에야 느껴요.',
      ],
    ],
  },
  'same-day-sign': {
    lines: [
      [
        '{A} starts the sentence. {B} was going to say the same thing.',
        '{A}이 말을 꺼내면, {B}도 막 같은 말을 하려던 참이에요.',
      ],
      [
        '{A} and {B} reach for the last slice at the same time.',
        '{A}과 {B}은 마지막 한 조각에 동시에 손을 뻗어요.',
      ],
    ],
  },
  'double-match': {
    lines: [
      [
        '{A} and {B} were finishing each other’s fries by the second date.',
        '{A}과 {B}은 두 번째 데이트부터 서로의 감자튀김을 집어 먹었어요.',
      ],
      [
        '{A} and {B} cook in one small kitchen and never bump into each other.',
        '{A}과 {B}은 좁은 부엌에서 같이 요리해도 한 번도 안 부딪혀요.',
      ],
    ],
    friends: [
      [
        '{A} and {B} were finishing each other’s fries by the second lunch.',
        '{A}과 {B}은 두 번째 점심부터 서로의 감자튀김을 집어 먹었어요.',
      ],
      [
        '{A} and {B} cook in one small kitchen and never bump into each other.',
        '{A}과 {B}은 좁은 부엌에서 같이 요리해도 한 번도 안 부딪혀요.',
      ],
    ],
  },
  'push-and-pull': {
    lines: [
      [
        '{A} and {B} disagree about the movie and share the popcorn anyway.',
        '{A}과 {B}은 영화 취향이 달라요. 그래도 팝콘은 같이 먹어요.',
      ],
      [
        '{A} wants the window open, {B} closed. They still sit next to each other.',
        '{A}은 창문을 열고 싶고 {B}은 닫고 싶어요. 그래도 꼭 옆자리에 앉아요.',
      ],
    ],
  },
  'in-each-seat': {
    lines: [
      [
        'Ask {A} who to call first, and it’s {B}. Works both ways.',
        '제일 먼저 누구에게 전화하냐고 물으면 {A}은 {B}이래요. 거꾸로도 그래요.',
      ],
      [
        'Something good happens, and {A} already has {B} on the phone. Same with {B}.',
        '좋은 일이 생기면 {A}은 벌써 {B}에게 전화하고 있어요. {B}도 그래요.',
      ],
    ],
  },
  'match-each-seat': {
    lines: [
      [
        '{A} saves {B} a seat. {B} was already saving one for {A}.',
        '{A}은 {B}의 자리를 맡아 놔요. {B}은 벌써 {A}의 자리를 맡고 있었고요.',
      ],
      [
        '{A} buys two tickets without asking. {B} already bought two.',
        '{A}은 묻지도 않고 표를 두 장 사요. {B}은 벌써 두 장을 샀고요.',
      ],
    ],
  },
  'helper-each': {
    lines: [
      [
        '{A} is locked out. {B} has the spare key. Last week it was {B}.',
        '{A}은 열쇠를 두고 나왔어요. 여분은 {B}에게 있고요. 지난주엔 {B}이 그랬어요.',
      ],
      [
        '{A} forgot to pack a lunch. {B} already packed two.',
        '{A}은 도시락을 깜빡했어요. {B}은 벌써 두 개를 쌌고요.',
      ],
      [
        '{A}’s phone is at two percent. {B} is holding out the charger.',
        '{A}의 휴대폰이 2퍼센트예요. {B}은 벌써 충전기를 내밀고 있어요.',
      ],
      [
        '{A} can’t find the glasses. {B} says, “On your head.” Tomorrow it’s {B}.',
        '{A}이 안경을 찾아요. {B}은 “머리 위에 있어” 해요. 내일은 {B} 차례고요.',
      ],
    ],
  },
  'most-helpful-each': {
    lines: [
      [
        '{A} calls {B} for help. {B} says, “Funny, I was about to call you.”',
        '{A}이 도와 달라고 전화하면, {B}은 “마침 나도 걸려던 참이야” 해요.',
      ],
      [
        '{A} never has a pen. {B} has four. With chargers it’s the other way around.',
        '{A}에게는 늘 펜이 없고, {B}에게는 네 개나 있어요. 충전기는 그 반대고요.',
      ],
      [
        'Alone, {A} eats cereal for dinner. So does {B}. Together there’s a salad.',
        '혼자면 {A}은 저녁에 시리얼을 먹어요. {B}도 그래요. 둘이 있으면 샐러드가 생겨요.',
      ],
      [
        '{A} has the tickets. {B} has the address. Alone, neither one gets there.',
        '표는 {A}에게, 주소는 {B}에게 있어요. 혼자서는 둘 다 못 가요.',
      ],
    ],
  },
  'helpful-day-each': {
    lines: [
      [
        '{A}’s first call before a big day is {B}. {B}’s is {A}.',
        '큰일을 앞두면 {A}은 {B}에게 먼저 전화해요. {B}은 {A}에게 하고요.',
      ],
      [
        '{A} says, “I give up.” {B} says, “Eat something first.” Tomorrow it’s {B}.',
        '{A}이 “나 포기할래” 하면, {B}은 “일단 뭐 좀 먹어” 해요. 내일은 {B} 차례예요.',
      ],
      [
        '{A} panics on Mondays, {B} on Thursdays. The other one puts the kettle on.',
        '{A}은 월요일에, {B}은 목요일에 허둥대요. 그럴 때 찻물은 상대가 올려요.',
      ],
      [
        '{A} stops pacing when {B} walks in. It works the other way, too.',
        '{B}이 들어오면 {A}은 서성이던 걸 멈춰요. 거꾸로도 그래요.',
      ],
    ],
  },
  'missing-each': {
    lines: [
      [
        '{A} makes the phone calls. {B} catches the spiders. Neither would ever trade.',
        '전화는 {A}이 하고, 거미는 {B}이 잡아요. 바꾸자는 말은 아무도 안 해요.',
      ],
      [
        'What {A} can’t stand doing, {B} does for fun. It works both ways.',
        '{A}이 제일 하기 싫어하는 일을 {B}은 재미로 해요. 거꾸로도 그래요.',
      ],
      [
        '{A} and {B} could open a diner. Each one hates the other one’s job.',
        '{A}과 {B}은 식당을 차려도 되겠어요. 서로 하기 싫은 일이 반대거든요.',
      ],
      [
        '{A} reads the map. {B} asks a stranger. You get there either way.',
        '{A}은 지도를 보고, {B}은 길을 물어봐요. 어느 쪽이든 도착은 해요.',
      ],
    ],
  },
  'missing-sky-each': {
    lines: [
      [
        '{A} packs too much. {B} packs nothing. Together it’s exactly one suitcase.',
        '{A}은 짐을 너무 많이 싸고, {B}은 아예 안 싸요. 합치면 딱 가방 하나예요.',
      ],
      [
        '{A} brings the tent. {B} brings the poles. Neither one checked.',
        '{A}은 텐트를, {B}은 폴대를 가져왔어요. 서로 확인한 적은 없고요.',
      ],
      [
        '{A} remembers the tickets, {B} the snacks. Together that’s one organized person.',
        '{A}은 표를, {B}은 간식을 챙겨요. 둘을 합치면 꼼꼼한 한 사람이 돼요.',
      ],
      [
        '{A} has what {B} forgot to pack. {B} has what {A} forgot.',
        '{A}의 가방에는 {B}이 깜빡한 것이, {B}의 가방에는 {A}이 깜빡한 것이 있어요.',
      ],
    ],
  },
  'sun-moon-signs': {
    lines: [
      [
        '{A} had a bad day. {B} brought soup. Next week they trade.',
        '{A}이 힘든 날엔 {B}이 국을 가져와요. 다음번엔 {A}이 가져가고요.',
      ],
      [
        '{A} is what {B} needs on a bad day. It works the other way, too.',
        '힘든 날 {B}에게 필요한 사람이 {A}이에요. 거꾸로도 그래요.',
      ],
    ],
  },
  'moon-venus-signs': {
    lines: [
      [
        '{A} knows what {B} likes before {B} does. And the other way around.',
        '{A}은 {B}이 뭘 좋아하는지 {B}보다 먼저 알아요. 거꾸로도 그래요.',
      ],
    ],
  },
  'venus-mars-signs': {
    lines: [
      [
        '{A} made the first move. {B} says it was {B}.',
        '먼저 다가간 건 {A}이에요. {B}은 자기가 먼저였대요.',
      ],
    ],
  },
  'sun-venus-signs': {
    lines: [
      [
        '{A} likes who {B} is. {B} likes who {A} is. It’s that simple.',
        '{A}은 {B}을 있는 그대로 좋아해요. {B}도 그래요. 그게 다예요.',
      ],
      [
        '{A} brags about {B} when {B} is out of the room. Same the other way.',
        '{A}은 {B}이 자리에 없을 때 {B} 자랑을 해요. 거꾸로도 그래요.',
      ],
    ],
  },
  'three-signs': {
    lines: [
      [
        '{A} and {B} order the same thing and still ask for two menus.',
        '{A}과 {B}은 메뉴판을 두 개 받아 놓고 똑같은 걸 시켜요.',
      ],
      [
        '{A} and {B} show up in the same color. Nobody called ahead.',
        '{A}과 {B}은 같은 색 옷을 입고 나타나요. 미리 말한 사람은 없어요.',
      ],
    ],
  },
  'four-warm': {
    lines: [
      [
        'More things pull {A} and {B} together than either one lets on.',
        '{A}과 {B}을 끌어당기는 건 두 분이 인정하는 것보다 많아요.',
      ],
    ],
  },
  'three-warm': {
    lines: [
      [
        '{A} and {B} keep ending up on the same side of the table.',
        '{A}과 {B}은 어느새 보면 늘 식탁 같은 쪽에 앉아 있어요.',
      ],
      [
        'Other people say bye at the door. {A} and {B} need another twenty minutes.',
        '남들은 문 앞에서 인사하고 가요. {A}과 {B}은 거기서 이십 분을 더 얘기해요.',
      ],
      [
        '{A} and {B} meant to stay for one coffee. That was four coffees ago.',
        '{A}과 {B}은 커피 한 잔만 하려고 했어요. 그게 네 잔 전이에요.',
      ],
    ],
    young: [
      [
        '{A} and {B} keep ending up on the same side of the table.',
        '{A}과 {B}은 어느새 보면 늘 식탁 같은 쪽에 앉아 있어요.',
      ],
      [
        '{A} and {B} said one more round. That was four rounds ago.',
        '{A}과 {B}은 한 판만 더 하자고 했어요. 그게 네 판 전이에요.',
      ],
    ],
  },
}

const MEETING_LEADS: Readonly<Record<MeetingPair, LeadRows>> = {
  'Sun-Moon': {
    lines: [
      ['{A} walks in, and {B}’s day gets quieter.', '{A}이 들어오면 {B}의 하루가 조용해져요.'],
      [
        '{B} finally breathes out when {A} sits down.',
        '{A}이 옆에 앉으면 {B}은 그제야 숨을 돌려요.',
      ],
      [
        '{A} says, “Tell me,” and {B} does. Nobody else gets the long version.',
        '{A}이 “말해 봐” 하면 {B}은 말해요. 다른 사람은 긴 얘기를 못 들어요.',
      ],
    ],
  },
  'Moon-Venus': {
    lines: [
      [
        'Bad day for {A}? {B} already bought the ice cream.',
        '{A}에게 힘든 날이었어요. {B}은 벌써 아이스크림을 사 뒀어요.',
      ],
      [
        '{B} knows {A}’s snack for good days, and the one for bad days.',
        '{B}은 {A}이 좋은 날 먹는 간식도, 힘든 날 먹는 간식도 알아요.',
      ],
      [
        '{B} saved {A} the corner piece. {A} never had to ask.',
        '{B}은 {A}에게 제일 맛있는 귀퉁이를 남겨 뒀어요. 부탁한 적도 없는데요.',
      ],
    ],
  },
  'Venus-Mars': {
    lines: [
      [
        '{B} would cross the whole room to stand next to {A}.',
        '{B}은 {A} 옆에 서려고 방 끝에서 끝까지 걸어올 사람이에요.',
      ],
      [
        '{B} forgot the question when {A} walked in.',
        '{A}이 들어오자 {B}은 하려던 질문을 잊어버렸어요.',
      ],
      [
        '{A} smiled once. {B} has been humming ever since.',
        '{A}이 한 번 웃었어요. 그 뒤로 {B}은 콧노래를 불러요.',
      ],
    ],
  },
  'Sun-Venus': {
    lines: [
      ['{B} has a type, and it’s {A}.', '{B}에게는 취향이 있어요. {A}이에요.'],
      [
        'Everybody knows {B}’s favorite story. It’s the one about meeting {A}.',
        '{B}이 제일 좋아하는 얘기는 다들 알아요. {A}을 만난 얘기예요.',
      ],
      [
        '{B} laughs at {A}’s jokes before the punch line.',
        '{B}은 {A}의 농담이 끝나기도 전에 웃어요.',
      ],
    ],
    friends: [
      ['{A} is {B}’s favorite kind of person.', '{A}은 {B}이 제일 좋아하는 종류의 사람이에요.'],
      [
        '{B} tells everybody about {A}. {A} has no idea.',
        '{B}은 만나는 사람마다 {A} 얘기를 해요. {A}만 몰라요.',
      ],
      [
        '{B} laughs at {A}’s jokes before the punch line.',
        '{B}은 {A}의 농담이 끝나기도 전에 웃어요.',
      ],
    ],
  },
  'Venus-Venus': {
    lines: [
      [
        '{A} and {B} would pick the same table, the same song and the same dessert.',
        '{A}과 {B}은 따로 골라도 같은 자리, 같은 노래, 같은 디저트예요.',
      ],
      [
        '{A} and {B} like the same chair. They take turns.',
        '{A}과 {B}은 같은 의자를 좋아해요. 그래서 번갈아 앉아요.',
      ],
    ],
  },
  'Moon-Moon': {
    lines: [
      [
        '{A} and {B} can say nothing for an hour, and it’s a good hour.',
        '{A}과 {B}은 한 시간 동안 말이 없어도 좋은 한 시간이에요.',
      ],
      ['{A} and {B} get hungry at the same minute.', '{A}과 {B}은 똑같은 때에 배가 고파져요.'],
    ],
  },
  'Mercury-Mercury': {
    lines: [
      [
        '{A} and {B} have been in the same conversation since the day they met.',
        '{A}과 {B}은 처음 만난 날 시작한 대화를 아직도 하고 있어요.',
      ],
      [
        '{A} and {B} have three jokes nobody else gets.',
        '{A}과 {B}에게는 둘만 웃는 농담이 세 개 있어요.',
      ],
    ],
    friends: [
      [
        '{A} and {B} have been in the same conversation for years.',
        '{A}과 {B}은 몇 년째 같은 대화를 하고 있어요.',
      ],
      [
        '{A} and {B} have three jokes nobody else gets.',
        '{A}과 {B}에게는 둘만 웃는 농담이 세 개 있어요.',
      ],
    ],
  },
  'Moon-Mercury': {
    lines: [
      [
        '{B} says out loud what {A} has been feeling since Tuesday.',
        '{A}이 화요일부터 느끼던 걸 {B}이 소리 내어 말해요.',
      ],
      [
        '{A} sighs. {B} knows which of the four sighs it is.',
        '{A}이 한숨을 쉬어요. 네 가지 한숨 중에 어떤 건지 {B}은 알아요.',
      ],
      [
        '{A} says, “I don’t know.” {B} says the rest of the sentence.',
        '{A}은 “나도 모르겠어” 해요. 나머지 문장은 {B}이 말해 줘요.',
      ],
    ],
  },
  'Sun-Mercury': {
    lines: [
      ['{B} explains {A} better than {A} does.', '{A}에 대해서는 {A}보다 {B}이 더 잘 설명해요.'],
      [
        '{B} tells {A}’s story better than {A}, and {A} lets it happen.',
        '{A}의 이야기는 {B}이 더 재밌게 해요. {A}도 그냥 둬요.',
      ],
      [
        'Ask {B} what {A} would say. You’ll save yourself a call.',
        '{A}이 뭐라고 할지는 {B}에게 물어보세요. 전화 한 통 아껴요.',
      ],
    ],
  },
  'Mercury-Venus': {
    lines: [
      [
        '{A} could read {B} the parking rules and {B} would listen to the end.',
        '{A}이 주차 안내문을 읽어 줘도 {B}은 끝까지 들을 거예요.',
      ],
      ['{B} has never deleted a message from {A}.', '{B}은 {A}이 보낸 메시지를 지운 적이 없어요.'],
      [
        '{A} explains how the dishwasher works. {B} asks for one more chapter.',
        '{A}이 식기세척기 쓰는 법을 설명해요. {B}은 한 장 더 듣고 싶대요.',
      ],
    ],
  },
  'Sun-Mars': {
    lines: [
      [
        '{A} talks about it. With {B} around, it happens by Friday.',
        '{A}이 말만 하던 일도 {B}이 곁에 있으면 금요일까지 끝나요.',
      ],
      [
        '{A} says, “One day.” {B} says, “Saturday.”',
        '{A}은 “언젠가”라고 해요. {B}은 “토요일”이라고 해요.',
      ],
      [
        '{A} had the idea. {B} was already carrying the ladder.',
        '생각은 {A}이 했어요. {B}은 벌써 사다리를 들고 있었고요.',
      ],
    ],
  },
  'Mars-Mars': {
    lines: [
      [
        '{A} and {B} could move apartments together and still like each other by dinner.',
        '{A}과 {B}은 같이 이사를 해도 저녁이면 여전히 사이가 좋아요.',
      ],
      [
        '{A} and {B} put the tent up in ten minutes. It even stands.',
        '{A}과 {B}은 텐트를 십 분 만에 쳐요. 게다가 안 쓰러져요.',
      ],
    ],
    friends: [
      [
        '{A} and {B} could carry a couch up four floors and still be friends.',
        '{A}과 {B}은 소파를 들고 네 층을 올라가도 여전히 친구예요.',
      ],
      [
        '{A} and {B} put the tent up in ten minutes. It even stands.',
        '{A}과 {B}은 텐트를 십 분 만에 쳐요. 게다가 안 쓰러져요.',
      ],
    ],
  },
  'Venus-Jupiter': {
    lines: [
      ['{B} makes {A} order the second dessert.', '{B}과 있으면 {A}은 디저트를 하나 더 시켜요.'],
      [
        '{A} wanted one slice of cake. {B} ordered the whole thing.',
        '{A}은 케이크 한 조각을 원했어요. {B}은 통째로 시켰고요.',
      ],
      [
        'Everything tastes better to {A} when {B} picked it.',
        '{B}이 고른 건 {A}에게 뭐든 더 맛있어요.',
      ],
    ],
  },
  'Moon-Jupiter': {
    lines: [
      [
        '{A} can’t stay in a bad mood next to {B}. It’s been tried.',
        '{A}은 {B} 옆에서 시무룩할 수가 없어요. 해 봤는데 안 돼요.',
      ],
      [
        '{A} came to complain and left laughing. {B} does that.',
        '{A}은 투덜대러 왔다가 웃으며 갔어요. {B}이 그렇게 만들어요.',
      ],
      [
        '{A}’s worst Monday is half as long with {B} on the phone.',
        '{B}과 통화하면 {A}의 제일 힘든 월요일도 반으로 줄어요.',
      ],
    ],
  },
  'Sun-Jupiter': {
    lines: [
      ['{B} thinks {A} can do it before {A} does.', '{A}이 할 수 있다는 걸 {B}이 먼저 알아요.'],
      [
        '{A} wasn’t going to apply. {B} had already found the form.',
        '{A}은 지원 안 하려고 했어요. {B}은 벌써 신청서를 찾아 놨고요.',
      ],
      [
        '{B} claps before {A} is finished, and means it.',
        '{A}이 끝내기도 전에 {B}은 박수를 쳐요. 진심으로요.',
      ],
    ],
  },
}

export const leadRowsOf = (id: RareId): LeadRows =>
  id.includes('.') ? MEETING_LEADS[id.split('.')[0] as MeetingPair] : SHARED_LEADS[id as SharedFact]

/**
 * Only for "Married", when nothing rarer is there: both argue the same way, by the element of Mars.
 * Never one against the other, because nobody sends that.
 */
export const ARGUE_ALIKE: Readonly<Record<'fire' | 'earth' | 'air' | 'water', readonly Row[]>> = {
  fire: [
    [
      '{A} and {B} can have a fight and a pizza in the same half hour.',
      '{A}과 {B}은 삼십 분 안에 싸움도 하고 피자도 먹어요.',
    ],
    [
      '{A} and {B} get loud, and by dessert you’re both laughing.',
      '{A}도 {B}도 목소리가 커져요. 디저트가 나올 때면 둘 다 웃고 있고요.',
    ],
    [
      'Nobody wins a fight between {A} and {B}. It’s over too fast.',
      '{A}과 {B}의 싸움에는 이긴 사람이 없어요. 너무 빨리 끝나거든요.',
    ],
  ],
  earth: [
    [
      '{A} knows where the couch goes. So does {B}. It’s still in the hallway.',
      '소파를 어디 놓을지 {A}도 알고 {B}도 알아요. 그래서 소파는 아직 복도에 있어요.',
    ],
    [
      '{A} and {B} have one argument. They just keep having it.',
      '{A}과 {B}의 다툼은 딱 하나예요. 그 하나를 계속해요.',
    ],
    [
      '{A} is right. {B} is right. Dinner is on the table anyway.',
      '{A}도 맞고 {B}도 맞아요. 어쨌든 저녁은 차려져 있어요.',
    ],
  ],
  air: [
    [
      '{A} and {B} can argue for an hour about who said “fine” first.',
      '{A}과 {B}은 누가 먼저 “됐어”라고 했는지로 한 시간을 다퉈요.',
    ],
    [
      '{A} and {B} don’t fight. They debate, with examples.',
      '{A}과 {B}은 싸우지 않아요. 예시를 들어 토론해요.',
    ],
    [
      'Nobody talks {A} into anything. Except {B}, before lunch.',
      '아무도 {A}을 설득 못 해요. {B}만 빼고요, 그것도 점심 전에.',
    ],
  ],
  water: [
    [
      '{A} says nothing. {B} says nothing. Both remember everything.',
      '{A}도 말이 없고, {B}도 말이 없어요. 그런데 둘 다 전부 기억해요.',
    ],
    [
      '{A} and {B} don’t fight. They get extremely polite.',
      '{A}과 {B}은 싸우지 않아요. 아주 공손해져요.',
    ],
    [
      '{A} knows {B} is upset from the way the keys hit the table.',
      '{A}은 열쇠 내려놓는 소리만 듣고도 {B}의 기분을 알아요.',
    ],
  ],
}
