/**
 * "You two, in short": the pull, what is easy and what takes work. {F} is the one with the fire sign,
 * {E} earth, {A} air, {W} water. Several wordings each, so that two pairs of friends seldom read the
 * same.
 */
import type { Attraction, Everyday, Pairing } from '../facts/easy'
import type { LetterTie } from '../facts/letterTies'
import type { SkyElement } from '../facts/sky'
import type { Row } from './fill'

/** One small scene, and what it shows, so that no other part says the opposite. */
export interface EasyScene {
  any: Row
  married?: Row
  /** Hole of the one who is quicker here than the other one. */
  ahead?: string
  /** Holes of everybody who asks or notices. */
  looks?: readonly string[]
  /** Hole of the one who doesn't ask or doesn't notice. */
  careless?: string
  /** Nobody has to say it here. Doesn't stand next to a scene in which somebody has to guess. */
  unsaid?: 'understood' | 'guessing'
  /** Hole of the one who wants to be asked. */
  hopes?: string
  /** Somebody jokes or laughs here. One joke a report is enough. */
  about?: 'joke'
  /** Somebody is left waiting here. Fine under "Takes work", but it doesn't open a report. */
  inside?: true
}
/** At least one of them says neither who is quicker nor who notices, so that one always fits. */
export type Scenes = readonly EasyScene[]

export const EASY_TITLE: Readonly<Record<Everyday, Row>> = {
  Mercury: ['Easy: talking', '쉬운 것: 대화'],
  Venus: ['Easy: showing you care', '쉬운 것: 마음 표현'],
  Mars: ['Easy: making up', '쉬운 것: 화해'],
}
export const WORK_TITLE: Readonly<Record<Everyday, Row>> = {
  Mercury: ['Takes work: talking', '노력이 필요한 것: 대화'],
  Venus: ['Takes work: showing you care', '노력이 필요한 것: 마음 표현'],
  Mars: ['Takes work: arguing', '노력이 필요한 것: 다툼'],
}

export const EASY_SCENES: Readonly<Record<Everyday, Readonly<Record<Pairing, Scenes>>>> = {
  Mercury: {
    'fire+fire': [
      {
        any: [
          'You both start talking before the car door closes.',
          '차 문이 닫히기도 전에 둘 다 말을 시작해요.',
        ],
      },
      {
        any: [
          'You both talk at once, and you both hear all of it.',
          '둘이 동시에 말하는데, 둘 다 다 알아들어요.',
        ],
      },
      {
        any: [
          'One of you starts the sentence, and you both finish it, louder.',
          '한 사람이 말을 시작하면 둘이 같이 끝내요. 더 크게요.',
        ],
      },
    ],
    'earth+earth': [
      {
        any: [
          'Where, when, who brings what. It’s settled before the toast is done.',
          '어디서, 언제, 누가 뭘 가져올지. 토스트가 구워지기도 전에 다 정해요.',
        ],
      },
      {
        any: [
          '“Seven, same place?” “Yes.” That was the whole phone call.',
          '“일곱 시, 거기서?” “응.” 통화는 이게 다였어요.',
        ],
      },
      {
        any: [
          'Your whole shopping list is one text, four words long.',
          '두 분의 장보기 목록은 문자 한 통, 네 단어예요.',
        ],
      },
    ],
    'air+air': [
      {
        any: [
          '“One quick thing.” An hour later you’re still on the phone.',
          '“하나만 물어볼게.” 한 시간 뒤에도 통화 중이에요.',
        ],
      },
      {
        any: [
          'You finish one topic, and three new ones are already open.',
          '얘기 하나가 끝나면 벌써 새 얘기 세 개가 시작돼 있어요.',
        ],
      },
      {
        any: [
          'The movie is over. You two are still talking about the first scene.',
          '영화는 끝났는데 둘이 아직 첫 장면 얘기를 하고 있어요.',
        ],
      },
    ],
    'water+water': [
      {
        any: [
          'Half a sentence is enough. The other one knows the rest.',
          '반만 말해도 돼요. 나머지는 상대가 알아요.',
        ],
        looks: ['A', 'B'],
        unsaid: 'understood',
      },
      {
        any: [
          'One of you sighs. The other one says, “I know.”',
          '한 사람이 한숨을 쉬면, 다른 사람이 “내 말이” 해요.',
        ],
        looks: ['A', 'B'],
        unsaid: 'understood',
      },
      {
        any: [
          'One of you types three dots. The other one calls.',
          '한 사람이 말줄임표만 보내도, 다른 사람이 전화를 걸어요.',
        ],
        looks: ['A', 'B'],
        unsaid: 'understood',
      },
      {
        any: [
          '“No big deal.” An hour later you’re still talking about it, both of you.',
          '“별일은 아닌데.” 한 시간 뒤에도 둘이 그 얘기를 하고 있어요.',
        ],
      },
    ],
    'fire+air': [
      {
        any: [
          '{F} starts a story. {A} keeps asking, “And then?”',
          '{F}이 얘기를 꺼내요. {A}은 계속 “그래서?” 하고 물어요.',
        ],
        looks: ['A'],
      },
      {
        any: [
          '{F} says something crazy. {A} says, “Wait, that could work.”',
          '{F}이 엉뚱한 소리를 해요. {A}은 “잠깐, 그거 되겠는데?” 해요.',
        ],
      },
      {
        any: [
          '{F} starts, {A} adds, and ten minutes later it’s a whole plan.',
          '{F}이 말을 꺼내고 {A}이 덧붙이면, 십 분 뒤에는 계획이 다 서 있어요.',
        ],
      },
    ],
    'earth+water': [
      {
        any: [
          '{E} says, “Fine,” and {W} knows which kind of fine.',
          '{E}이 “괜찮아” 하면, {W}은 어떤 괜찮아인지 알아요.',
        ],
        looks: ['W'],
        unsaid: 'understood',
      },
      {
        any: [
          '{E} says, “Long day.” {W} knows the rest.',
          '{E}이 “오늘 힘들었어” 하면, {W}은 나머지를 다 알아요.',
        ],
        looks: ['W'],
        unsaid: 'understood',
      },
      {
        any: [
          '{W} tells it from the very beginning. {E} listens to the end.',
          '{W}은 맨 처음부터 다 얘기해요. {E}은 끝까지 들어요.',
        ],
        looks: ['E'],
      },
    ],
    'fire+earth': [
      {
        any: [
          '{F} wants an answer tonight. {E} says, “Let me think about it.”',
          '{F}은 오늘 밤 답을 원해요. {E}은 “생각해 볼게”라고 해요.',
        ],
        ahead: 'F',
      },
      {
        any: [
          '{F} says, “It’ll be great.” {E} asks, “When exactly?”',
          '{F}은 “진짜 재밌을 거야” 해요. {E}은 “정확히 몇 시?” 하고 물어요.',
        ],
      },
      {
        any: [
          '{F} is on to dessert. {E} is still answering the question from the soup.',
          '{F}은 벌써 후식 얘기예요. {E}은 아직 국 먹을 때 나온 질문에 답하는 중이고요.',
        ],
      },
    ],
    'fire+water': [
      {
        any: [
          '{F} says one blunt thing on Monday. {W} is still thinking about it on Thursday.',
          '{F}은 월요일에 툭 한마디 해요. {W}은 목요일까지 그 말을 생각해요.',
        ],
      },
      {
        any: [
          '{F} says, “Just say it.” {W} says, “I just did.”',
          '{F}은 “그냥 말로 해” 해요. {W}은 “방금 했는데” 해요.',
        ],
      },
      {
        any: [
          '{F} asks, “What’s wrong?” {W} says, “Nothing,” and means a whole list.',
          '{F}이 “왜 그래?” 하고 물어요. {W}은 “아무것도 아냐” 하는데, 사실은 한가득이에요.',
        ],
        looks: ['F'],
        unsaid: 'guessing',
      },
    ],
    'earth+air': [
      {
        any: [
          '{E} asks one thing: what time? {A} sends three ideas and no time.',
          '{E}은 몇 시냐고만 물어요. {A}은 아이디어 세 개를 보내고 시간은 빼먹어요.',
        ],
      },
      {
        any: [
          '{A} has changed the subject twice. {E} still wants an answer to the first question.',
          '{A}은 그새 화제를 두 번 바꿨어요. {E}은 아직 첫 질문의 답을 듣고 싶어요.',
        ],
      },
      {
        any: [
          '{A} says, “We’ll see.” {E} has already written down Thursday.',
          '{A}은 “봐서” 해요. {E}은 벌써 목요일이라고 적었고요.',
        ],
      },
    ],
    'air+water': [
      {
        any: [
          '{A} asks what happened. {W} says, “Nothing,” and hopes for a second question.',
          '{A}이 무슨 일이냐고 물어요. {W}은 “아무것도 아냐”라고 하고, 한 번 더 물어 주길 기다려요.',
        ],
        looks: ['A'],
        unsaid: 'guessing',
        hopes: 'W',
        inside: true,
      },
      {
        any: [
          '{A} is on to the next topic. {W} had one more thing to say.',
          '{A}은 벌써 다음 얘기예요. {W}은 아직 할 말이 하나 남았고요.',
        ],
        careless: 'A',
        unsaid: 'guessing',
        hopes: 'W',
        inside: true,
      },
      {
        any: [
          '{A} says, “Not bad.” {W} spends the evening wondering what that meant.',
          '{A}은 “나쁘지 않네” 해요. {W}은 그게 무슨 뜻인지 저녁 내내 생각해요.',
        ],
      },
      {
        any: [
          '{A} asks what time it happened. {W} is still telling how it felt.',
          '{A}은 그게 몇 시였냐고 물어요. {W}은 아직 그때 기분을 말하는 중이고요.',
        ],
      },
      {
        any: [
          '{A} asks, “And then?” {W} thought that was the end of the story.',
          '{A}은 “그래서?” 하고 물어요. {W}은 얘기를 다 했다고 생각했고요.',
        ],
        looks: ['A'],
      },
    ],
  },
  Venus: {
    'fire+fire': [
      {
        any: [
          'Neither of you has to ask, “Do you miss me?” You both say it first.',
          '“보고 싶어?” 하고 물을 필요가 없어요. 둘 다 먼저 말하니까요.',
        ],
        married: [
          'Neither of you has to ask, “Do you still love me?” You both say it first.',
          '“아직도 나 사랑해?” 하고 물을 필요가 없어요. 둘 다 먼저 말하니까요.',
        ],
      },
      {
        any: [
          'When one of you wins something, the other one claps the loudest.',
          '한 사람이 뭔가 해내면, 다른 사람이 제일 크게 박수를 쳐요.',
        ],
      },
      {
        any: [
          'You both plan the birthday for weeks, and neither of you can keep it secret.',
          '둘 다 몇 주 전부터 생일을 준비하는데, 둘 다 비밀을 못 지켜요.',
        ],
      },
    ],
    'earth+earth': [
      {
        any: [
          'A full tank, a packed lunch. You both know what that means.',
          '채워 둔 기름, 싸 준 도시락. 무슨 뜻인지 둘 다 알아요.',
        ],
      },
      {
        any: [
          'No big words. One of you just takes the heavy bag.',
          '거창한 말은 없어요. 그냥 무거운 가방을 들어 줘요.',
        ],
        married: [
          'No big words. Somebody already took out the trash.',
          '거창한 말은 없어요. 쓰레기가 벌써 버려져 있을 뿐이에요.',
        ],
      },
      {
        any: [
          'The phone is charged and the coat is dry. You both know who did that.',
          '휴대폰은 충전돼 있고 외투는 말라 있어요. 누가 그랬는지 둘 다 알아요.',
        ],
      },
    ],
    'air+air': [
      {
        any: [
          'You still tell each other everything, even the boring part.',
          '아직도 서로 다 얘기해요. 재미없는 부분까지요.',
        ],
      },
      {
        any: [
          'One of you reads something funny, and the other one hears it within a minute.',
          '한 사람이 웃긴 걸 읽으면, 일 분 안에 다른 사람도 듣게 돼요.',
        ],
      },
      {
        any: [
          'You two have your own words for things. Nobody else knows them.',
          '둘만 쓰는 말이 잔뜩 있어요. 남들은 하나도 못 알아듣고요.',
        ],
      },
    ],
    'water+water': [
      {
        any: [
          'After a bad day nobody has to explain. One look at the door is enough.',
          '힘든 날엔 설명이 필요 없어요. 문 앞에서 얼굴만 봐도 알아요.',
        ],
        married: [
          'After a bad day nobody has to explain. The good end of the couch is already free.',
          '힘든 날엔 설명이 필요 없어요. 소파의 좋은 자리가 벌써 비어 있어요.',
        ],
        looks: ['A', 'B'],
        unsaid: 'understood',
      },
      {
        any: [
          'You both cry at the same part of the movie, and neither of you brings it up.',
          '영화의 같은 장면에서 둘 다 울어요. 그 얘기는 아무도 안 꺼내고요.',
        ],
      },
      {
        any: [
          'You both still know what the other one wore on the first day.',
          '처음 만난 날 상대가 뭘 입었는지 둘 다 아직 알아요.',
        ],
      },
    ],
    'fire+air': [
      {
        any: [
          '{F} says, “Let’s go.” {A} already has the tickets open.',
          '{F}이 “가자” 하면, {A}은 벌써 표를 보고 있어요.',
        ],
        ahead: 'F',
      },
      {
        any: [
          '{F} says it out loud. {A} fills both sides of the birthday card.',
          '{F}은 소리 내서 말해요. {A}은 생일 카드 양면을 꽉 채워요.',
        ],
      },
      {
        any: [
          '{F} runs over to say hello. {A} has been saving up a story since lunch.',
          '{F}은 반갑다고 달려와요. {A}은 점심때부터 얘기를 모아 놨고요.',
        ],
      },
    ],
    'earth+water': [
      {
        any: [
          '{E} fixes the lamp. {W} notices the same evening.',
          '{E}이 전등을 고쳐요. {W}은 그날 저녁에 바로 알아봐요.',
        ],
        looks: ['W'],
      },
      {
        any: [
          '{E} warms up the car. {W} says thank you before the seat belt clicks.',
          '{E}이 차를 미리 데워 놔요. {W}은 안전벨트를 매기도 전에 고맙다고 해요.',
        ],
        looks: ['W'],
      },
      {
        any: [
          'A bad day for {W}. {E} says little and does the dishes.',
          '{W}이 힘든 하루를 보냈어요. {E}은 별말 없이 설거지를 해 놔요.',
        ],
        looks: ['E'],
      },
    ],
    'fire+earth': [
      {
        any: [
          '{F} wants to hear, “I missed you.” {E} filled up {F}’s car.',
          '{F}은 “보고 싶었어”가 듣고 싶어요. {E}은 {F}의 차에 기름을 채워 놨고요.',
        ],
      },
      {
        any: [
          '{F} would love a love letter. {E} had the brakes checked.',
          '{F}은 편지를 받고 싶어요. {E}은 브레이크를 점검받아 놨어요.',
        ],
      },
      {
        any: [
          '{F} asks, “Do you like it?” {E} says, “It’s useful.”',
          '{F}이 “마음에 들어?” 하고 물어요. {E}은 “쓸모 있네” 해요.',
        ],
        looks: ['F'],
      },
    ],
    'fire+water': [
      {
        any: [
          '{F} says the sweet thing in front of everybody. {W} wanted to hear it alone.',
          '{F}은 다정한 말을 다들 있는 데서 해요. {W}은 둘이 있을 때 듣고 싶었어요.',
        ],
      },
      {
        any: [
          '{F} throws a surprise party. {W} would have liked dinner for two.',
          '{F}은 깜짝 파티를 열어요. {W}은 둘이서 저녁을 먹고 싶었어요.',
        ],
      },
      {
        any: [
          '{F} posts the photo. {W} wanted to keep it for the two of you.',
          '{F}은 그 사진을 올려요. {W}은 둘만 갖고 싶었고요.',
        ],
      },
    ],
    'earth+air': [
      {
        any: [
          '{A} says something sweet. {E} would rather have a ride to the airport.',
          '{A}은 다정한 말을 해요. {E}은 공항까지 태워다 주는 게 더 좋아요.',
        ],
        married: [
          '{A} says something sweet. {E} would rather have the dishes done.',
          '{A}은 다정한 말을 해요. {E}은 설거지가 돼 있는 게 더 좋아요.',
        ],
      },
      {
        any: [
          '{A} tells everybody how great {E} is. {E} hears it from the neighbors.',
          '{A}은 남들에게 {E} 자랑을 해요. {E}은 그걸 이웃에게 전해 들어요.',
        ],
      },
      {
        any: [
          '{A} waits for a compliment. {E} fixes {A}’s bike.',
          '{A}은 칭찬 한마디를 기다려요. {E}은 {A}의 자전거를 고쳐 줘요.',
        ],
      },
    ],
    'air+water': [
      {
        any: [
          '{W} wants to sit close and say nothing. {A} has a question about the movie.',
          '{W}은 말없이 붙어 앉아 있고 싶어요. {A}은 영화에 대해 물어볼 게 있어요.',
        ],
      },
      {
        any: [
          '{A} waits to hear, “I missed you.” {W} makes tea instead.',
          '{A}은 “보고 싶었어”를 기다려요. {W}은 말 대신 차를 끓여요.',
        ],
      },
      {
        any: [
          '{A} asks, “Are you happy?” {W} nods and thinks that was a whole answer.',
          '{A}이 “좋아?” 하고 물어요. {W}은 고개를 끄덕이고, 그걸로 대답이 됐다고 생각해요.',
        ],
        looks: ['A'],
      },
      {
        any: [
          '{A} says something sweet three times a day. {W} says nothing and brings a blanket.',
          '{A}은 하루에 세 번 다정한 말을 해요. {W}은 말없이 담요를 덮어 줘요.',
        ],
      },
    ],
  },
  Mars: {
    'fire+fire': [
      {
        any: [
          'Loud for ten minutes, then lunch.',
          '십 분 동안 시끄럽다가, 그다음엔 점심을 먹어요.',
        ],
      },
      {
        any: [
          'You both yell, “Forget it,” and then you split a pizza.',
          '둘 다 “됐어” 하고 소리치고는 피자를 나눠 먹어요.',
        ],
      },
      {
        any: [
          'One door slams. Two minutes later somebody yells, “Want fries?”',
          '문이 쾅 닫혀요. 이 분 뒤에 누가 “감자튀김 먹을래?” 하고 소리쳐요.',
        ],
      },
    ],
    'earth+earth': [
      {
        any: [
          'Nobody yells, and nobody leaves. It can wait until after dinner.',
          '아무도 소리치지 않고, 아무도 안 나가요. 저녁부터 먹고 얘기해요.',
        ],
      },
      {
        any: [
          '“Still mad?” “A little.” “Toast?” “Yes.”',
          '“아직 화났어?” “조금.” “토스트 먹을래?” “응.”',
        ],
      },
      {
        any: [
          'You both sleep on it, and by breakfast it’s a small thing.',
          '둘 다 하룻밤 자고 나면, 아침에는 작은 일이 돼 있어요.',
        ],
      },
    ],
    'air+air': [
      {
        about: 'joke',
        any: [
          'Halfway through somebody makes a joke, and that’s the end of it.',
          '중간에 누가 농담을 하면, 그걸로 끝이에요.',
        ],
      },
      {
        any: [
          '“What was this about?” Neither of you knows anymore, so it’s over.',
          '“근데 우리 왜 싸웠지?” 둘 다 기억이 안 나서, 그걸로 끝이에요.',
        ],
      },
      {
        any: [
          'You argue both sides, and halfway through you switch.',
          '둘이 편을 갈라 다투다가, 중간에 편을 바꿔요.',
        ],
      },
    ],
    'water+water': [
      {
        any: ['You both send “sorry” at the same time.', '“미안해”를 둘이 동시에 보내요.'],
      },
      {
        any: [
          'After five minutes you both feel bad, and one of you brings snacks.',
          '오 분이면 둘 다 마음이 불편해져요. 그러면 한 사람이 간식을 들고 와요.',
        ],
      },
      {
        any: [
          'Nobody says sorry out loud. One of you peels the other one an orange.',
          '미안하다는 말은 없어요. 한 사람이 사과를 깎아서 건넬 뿐이에요.',
        ],
      },
    ],
    'fire+air': [
      {
        about: 'joke',
        any: [
          '{F} gets loud, {A} gets funny. By dinner it’s over.',
          '{F}은 목소리가 커지고, {A}은 농담을 해요. 저녁이면 끝나 있어요.',
        ],
      },
      {
        about: 'joke',
        any: [
          '{F} is still complaining when {A} starts to laugh. Then you both do.',
          '{F}은 아직 투덜대는데 {A}이 웃기 시작해요. 그러면 둘 다 웃어요.',
        ],
      },
      {
        any: [
          '{F} says too much. {A} says, “I’ll pretend I didn’t hear that.”',
          '{F}이 말을 너무 세게 해요. {A}은 “못 들은 걸로 할게” 해요.',
        ],
      },
    ],
    'earth+water': [
      {
        any: [
          '{E} is still sitting there. {W} comes back with two ice creams.',
          '{E}은 아직 그 자리에 앉아 있어요. {W}이 아이스크림 두 개를 들고 돌아와요.',
        ],
      },
      {
        any: [
          '{W} says sorry first. {E} has already put the kettle on.',
          '{W}이 먼저 미안하다고 해요. {E}은 벌써 찻물을 올려놨고요.',
        ],
      },
      {
        any: [
          '{E} just fixes the thing you argued about. {W} holds the flashlight.',
          '{E}은 다툰 원인을 그냥 고쳐 버려요. {W}은 옆에서 손전등을 들고 있고요.',
        ],
      },
    ],
    'fire+earth': [
      {
        any: [
          '{F} wants it settled now. {E} won’t be rushed.',
          '{F}은 지금 끝내고 싶어요. {E}은 재촉하면 더 안 움직여요.',
        ],
        ahead: 'F',
      },
      {
        any: [
          '{F} gets louder. {E} says the same thing again, word for word.',
          '{F}은 목소리가 커져요. {E}은 똑같은 말을 한 번 더 해요.',
        ],
      },
      {
        any: [
          '{F} said sorry and wants lunch. {E} isn’t done being mad.',
          '{F}은 사과했으니 점심을 먹자고 해요. {E}은 아직 화가 덜 풀렸고요.',
        ],
      },
    ],
    'fire+water': [
      {
        any: [
          '{F} is over it in ten minutes. {W} isn’t.',
          '{F}은 십 분이면 풀려요. {W}은 아니에요.',
        ],
      },
      {
        any: [
          '{F} asks what’s for dinner. {W} is still in the argument.',
          '{F}은 저녁 뭐 먹냐고 물어요. {W}은 아직 다투는 중이에요.',
        ],
      },
      {
        any: [
          '{F} yells once and forgets it. {W} is still hurt on Thursday.',
          '{F}은 한 번 소리치고 잊어버려요. {W}은 목요일까지 서운해요.',
        ],
      },
    ],
    'earth+air': [
      {
        any: [
          '{A} asks why for the third time. {E} already said why.',
          '{A}은 왜냐고 세 번째 물어요. {E}은 벌써 말했고요.',
        ],
      },
      {
        any: [
          '{A} has a new reason every five minutes. {E} has had the same one all along.',
          '{A}은 오 분마다 새 이유를 대요. {E}의 이유는 처음부터 하나예요.',
        ],
      },
      {
        any: [
          '{A} would like to discuss it. {E} would like to eat.',
          '{A}은 토론을 하고 싶어요. {E}은 밥을 먹고 싶고요.',
        ],
      },
    ],
    'air+water': [
      {
        any: [
          '{A} wants to talk it out now. {W} goes quiet.',
          '{A}은 지금 얘기하고 싶어 해요. {W}은 조용해져요.',
        ],
      },
      {
        about: 'joke',
        any: [
          '{A} makes a joke too early. {W} isn’t laughing yet.',
          '{A}은 너무 일찍 농담을 해요. {W}은 아직 웃을 때가 아니에요.',
        ],
      },
      {
        any: [
          '{A} asks, “Are we good?” {W} says yes, from the other room.',
          '{A}이 “우리 괜찮은 거지?” 하고 물어요. {W}은 옆방에서 그렇다고 해요.',
        ],
        looks: ['A'],
      },
    ],
  },
}

/* ----------------------------------------------------------- the pull -- */

/**
 * Only for dating and married. {M} is the one whose Mars gets along with the Venus of {V}. It says
 * how the two flirt, never how much one of them feels, and never that there is no pull.
 */
export const PULL_TITLE: Readonly<Record<Attraction, Row>> = {
  both: ['The pull: from both sides', '끌림: 둘 다 똑같이'],
  one: ['The pull: {M} flirts better', '끌림: {M}이 한 수 위예요'],
  slow: ['The pull: it takes a while', '끌림: 시간이 좀 걸려요'],
}

/** `one` stands in PULL_BY_MARS. */
export const PULL_SCENES: Readonly<Record<Exclude<Attraction, 'one'>, Scenes>> = {
  both: [
    {
      any: [
        'You both picked the movie. Neither of you can say how it ended.',
        '영화는 둘이 같이 골랐어요. 어떻게 끝났는지는 둘 다 몰라요.',
      ],
    },
    {
      any: [
        'You said good night a while ago. You’re both still at the door.',
        '잘 가라고 한 지가 한참 됐는데, 둘 다 아직 문 앞에 있어요.',
      ],
      married: [
        'Half the couch is empty. You two are both on the other half.',
        '소파의 반이 비어 있어요. 둘 다 나머지 반에 붙어 앉아 있고요.',
      ],
    },
    {
      any: [
        'Ten people at the table, and you two are only talking to each other.',
        '열 명이 앉은 자리에서, 둘은 서로하고만 얘기해요.',
      ],
    },
    {
      any: [
        'You both dressed up for a trip to the hardware store.',
        '철물점에 가는데 둘 다 멋을 부리고 나왔어요.',
      ],
    },
    {
      any: [
        'You meant to stay for one coffee. The waiter is putting the chairs up.',
        '커피 한 잔만 하려고 했어요. 지금 직원이 의자를 올리고 있어요.',
      ],
    },
    {
      any: [
        'Somebody asked how you two met, and you both blushed.',
        '누가 어떻게 만났냐고 물었는데, 둘 다 얼굴이 빨개졌어요.',
      ],
    },
  ],
  slow: [
    {
      any: [
        'One of you flirts with a joke. The other one laughs and thinks it was just a joke.',
        '한 사람은 농담으로 다가가요. 다른 사람은 웃고 나서 그냥 농담인 줄 알아요.',
      ],
    },
    {
      any: [
        '“Wait, was that flirting?” One of you always asks on the way home.',
        '“잠깐, 아까 그거 나 꼬신 거야?” 꼭 집에 가는 길에 한 사람이 물어요.',
      ],
    },
    {
      any: [
        'One of you winks. The other one turns around to see who it was for.',
        '한 사람이 윙크를 해요. 다른 사람은 누구한테 한 건지 뒤를 돌아봐요.',
      ],
    },
    {
      any: [
        'One of you brings flowers. The other one would have been happier with soup.',
        '한 사람이 꽃을 사 와요. 다른 사람은 따뜻한 국이 더 좋았을 거예요.',
      ],
    },
    {
      any: [
        'The candles are a little much. The old sweatpants work every time.',
        '촛불까지 켜는 건 좀 어색해요. 낡은 운동복 차림일 때가 제일 좋고요.',
      ],
    },
    {
      any: [
        'Something always goes wrong at the fancy dinner. Doing the dishes together never does.',
        '근사한 저녁은 꼭 뭐가 하나 꼬여요. 같이 하는 설거지는 한 번도 안 그래요.',
      ],
    },
  ],
}

/** When only one of them flirts the way the other one likes it: by the Mars of that one. */
export const PULL_BY_MARS: Readonly<Record<SkyElement, Scenes>> = {
  /** Goes for it. */
  fire: [
    {
      any: [
        '{M} winks, and it works. {V} winks, and {M} asks, “Something in your eye?”',
        '{M}이 윙크하면 통해요. {V}이 윙크하면 {M}은 “눈에 뭐 들어갔어?” 해요.',
      ],
    },
    {
      any: [
        '{M} takes {V}’s hand, and it’s smooth. {V} tries it and knocks over a glass.',
        '{M}은 자연스럽게 {V}의 손을 잡아요. {V}이 따라 하다가 컵을 엎어요.',
      ],
    },
    {
      any: [
        '{M} leans on the doorframe, and {V} forgets the question. {V} leans on it and misses.',
        '{M}이 문틀에 기대면 {V}은 하려던 말을 잊어요. {V}이 기대다가는 문틀을 놓쳐요.',
      ],
    },
  ],
  /** Lets things speak: clothes, a favor. */
  earth: [
    {
      any: [
        '{M} says, “Nice jacket,” and {V} beams all day. {V} says it, and {M} looks for a stain.',
        '{M}이 “그 옷 예쁘다” 하면 {V}은 하루 종일 웃어요. {V}이 그러면 {M}은 뭐 묻었나 봐요.',
      ],
    },
    {
      any: [
        '{V} wore the good sweater. {M} wore any old one, and {V} stared all evening.',
        '{V}은 제일 좋은 스웨터를 입었어요. {M}은 아무거나 입었는데, {V}이 저녁 내내 쳐다봤어요.',
      ],
    },
    {
      any: [
        '{M} carries the groceries, and {V} blushes. {V} carries them, and the bag rips.',
        '{M}이 장바구니를 들어 주면 {V}은 얼굴이 빨개져요. {V}이 들면 봉투가 찢어져요.',
      ],
    },
  ],
  /** Does it with words. Their Venus is in a fire or an air sign, so they like to tell others. */
  air: [
    {
      any: [
        '{M}’s compliments land. {V}’s come out like a weather report.',
        '{M}의 칭찬은 딱 꽂혀요. {V}의 칭찬은 날씨 예보처럼 들려요.',
      ],
    },
    {
      any: [
        '{M} sends a heart, and {V} shows three friends. {V} sends one, and {M} asks, “Wrong person?”',
        '{M}이 하트를 보내면 {V}은 친구 셋에게 자랑해요. {V}이 보내면 {M}은 “잘못 보냈어?” 해요.',
      ],
    },
    {
      any: [
        '{M} makes one joke, and {V} blushes. {V} practices one all day and forgets the ending.',
        '{M}이 농담 한마디 하면 {V}은 얼굴이 빨개져요. {V}은 온종일 연습하고도 끝을 까먹어요.',
      ],
    },
  ],
  /** Hardly moves. */
  water: [
    {
      any: [
        '{M} looks up from the menu, and {V} orders the wrong soup. {V} looks up, and {M} asks, “What?”',
        '{M}이 메뉴판 너머로 쳐다보면 {V}은 엉뚱한 걸 시켜요. {V}이 쳐다보면 {M}은 “왜?” 해요.',
      ],
    },
    {
      any: [
        '{M} sits a little closer, and {V} loses track of the movie. {V} does it, and {M} asks, “Cold?”',
        '{M}이 조금 붙어 앉으면 {V}은 영화 내용을 놓쳐요. {V}이 그러면 {M}은 “추워?” 해요.',
      ],
    },
    {
      any: [
        '{M} whispers something, and {V} blushes. {V} whispers, and {M} says, “Louder, please.”',
        '{M}이 귓속말을 하면 {V}은 얼굴이 빨개져요. {V}이 하면 {M}은 “크게 말해 줘” 해요.',
      ],
    },
  ],
}

/* ------------------------------ when no planet says it: the birth days -- */

export interface EasyByDays {
  title: Row
  scenes: Scenes
  /** First half of the reason. */
  why: Row
}

/** {G} gives or holds, {R} receives. {L} has the big one of two days of one kind, {M} the small one. */
export const EASY_BY_DAYS: Readonly<Record<LetterTie['kind'], EasyByDays>> = {
  feeds: {
    title: ['Easy: {G} looks after {R}', '쉬운 것: {G}이 챙겨 주기'],
    scenes: [
      {
        any: [
          '{G} brought two snacks. {R} ate both.',
          '{G}이 간식을 두 개 챙겨 왔어요. {R}이 둘 다 먹었고요.',
        ],
      },
      {
        any: [
          'When {R} has had a bad day, {G} sees it first.',
          '{R}이 힘든 날이면, {G}이 제일 먼저 알아채요.',
        ],
        looks: ['G'],
      },
      {
        any: [
          '{G} holds the umbrella. {R} is the dry one.',
          '우산은 {G}이 들어요. 안 젖는 건 {R}이고요.',
        ],
      },
    ],
    why: [
      'Why: in saju {G}’s birth day feeds {R}’s.',
      '근거: 사주에서 {G}의 날이 {R}의 날을 키워 줘요.',
    ],
  },
  holds: {
    title: ['Easy: getting things done', '쉬운 것: 일 끝내기'],
    scenes: [
      {
        any: [
          'What you two start on Saturday is finished by Sunday.',
          '둘이 토요일에 시작한 일은 일요일이면 끝나 있어요.',
        ],
      },
      {
        any: [
          'The list on the fridge gets shorter when you’re both around.',
          '둘이 같이 있으면 할 일 목록이 줄어들어요.',
        ],
      },
      {
        any: [
          '{G} says, “One more box,” and {R} carries it down.',
          '{G}이 “상자 하나만 더” 하면, {R}이 그걸 들고 내려가요.',
        ],
      },
    ],
    why: [
      'Why: in saju {G}’s birth day keeps {R}’s in shape.',
      '근거: 사주에서 {G}의 날이 {R}의 날을 다잡아 줘요.',
    ],
  },
  match: {
    title: ['Easy: being together', '쉬운 것: 같이 있기'],
    scenes: [
      {
        any: [
          'Errands take you two twice as long, and neither of you minds.',
          '둘이 장을 보면 남들 두 배로 걸려요. 그런데 둘 다 싫지 않아요.',
        ],
      },
      {
        any: [
          'Four hours in one car, and nobody turned on the radio.',
          '네 시간을 같이 차를 탔는데, 아무도 라디오를 안 켰어요.',
        ],
      },
      {
        any: [
          'You meet for half an hour. They’re stacking the chairs when you go.',
          '삼십 분만 보기로 했는데, 나올 때는 가게가 의자를 올리고 있어요.',
        ],
      },
    ],
    why: [
      'Why: in saju your birth days are one of the five classic matches.',
      '근거: 두 분의 태어난 날은 사주에서 말하는 다섯 짝 가운데 하나예요.',
    ],
  },
  same: {
    title: ['Easy: thinking alike', '쉬운 것: 같은 생각 하기'],
    scenes: [
      {
        any: [
          'One of you explains. The other one would have done the exact same thing.',
          '한 사람이 설명하면, 다른 사람은 “나라도 그랬어” 해요.',
        ],
      },
      {
        any: [
          'You both brought chips. Nobody brought the dip.',
          '둘 다 감자칩을 사 왔어요. 소스는 아무도 안 샀고요.',
        ],
      },
      {
        any: [
          'You both brought the same present. It’s not the first time.',
          '둘이 똑같은 선물을 사 왔어요. 처음도 아니에요.',
        ],
      },
    ],
    why: [
      'Why: in saju you were both born on the same kind of day.',
      '근거: 사주에서 두 분은 같은 종류의 날에 태어났어요.',
    ],
  },
  family: {
    title: ['Easy: wanting the same thing', '쉬운 것: 같은 걸 원하기'],
    scenes: [
      {
        any: [
          'You both want a party. {L} means forty people, {M} means four.',
          '둘 다 파티를 하고 싶어요. {L}은 마흔 명, {M}은 네 명을 생각해요.',
        ],
      },
      {
        any: [
          'You both want to get away. {L} means a month, {M} means a weekend.',
          '둘 다 여행을 가고 싶어요. {L}은 한 달, {M}은 주말을 생각해요.',
        ],
      },
      {
        any: [
          'You both want a dog. {L} means a huge one, {M} means a tiny one.',
          '둘 다 강아지를 키우고 싶어요. {L}은 아주 큰 개, {M}은 아주 작은 개요.',
        ],
      },
    ],
    why: [
      'Why: in saju your birth days are two of a kind, big ({P}) and small ({Q}).',
      '근거: 사주에서 두 분은 같은 종류의 날에 태어났어요. {P|이} 큰 쪽, {Q|이} 작은 쪽이에요.',
    ],
  },
  push: {
    title: ['Easy: never being bored', '쉬운 것: 심심하지 않기'],
    scenes: [
      {
        any: ['One movie, two opinions, every time.', '영화는 한 편인데, 의견은 늘 두 개예요.'],
      },
      {
        any: [
          'You two can spend an hour on the right way to cut a sandwich.',
          '샌드위치를 어떻게 자를지로도 한 시간을 얘기할 수 있어요.',
        ],
      },
      {
        any: [
          'You two have been debating the best pizza in town since spring.',
          '동네에서 어느 피자집이 제일 맛있는지, 둘이 봄부터 얘기하고 있어요.',
        ],
      },
    ],
    why: [
      'Why: in saju your birth days push each other.',
      '근거: 사주에서 두 분의 태어난 날은 서로 밀어요.',
    ],
  },
}

/** `nobodyMoves` only when "Who decides" doesn't show one of them up and ready. */
export type WorkByStart = 'bothGo' | 'nobodyMoves' | 'nobodyAsks' | 'oneGoes'

/** When no planet makes it hard: who goes first. {G} goes before {W}. */
export const WORK_BY_START: Readonly<Record<WorkByStart, { title: Row; scenes: Scenes }>> = {
  bothGo: {
    title: ['Takes work: waiting', '노력이 필요한 것: 기다리기'],
    scenes: [
      {
        any: ['Neither of you reads the instructions first.', '둘 다 설명서를 안 읽고 시작해요.'],
      },
      {
        any: [
          'You both press the elevator button again. It doesn’t help.',
          '둘 다 엘리베이터 버튼을 한 번 더 눌러요. 그런다고 빨리 오진 않아요.',
        ],
      },
      {
        any: [
          'The present is open before anybody finds the camera.',
          '누가 카메라를 찾기도 전에 둘이 벌써 선물을 다 뜯었어요.',
        ],
      },
    ],
  },
  nobodyMoves: {
    title: ['Takes work: getting off the couch', '노력이 필요한 것: 소파에서 일어나기'],
    scenes: [
      {
        any: [
          '“Shall we go?” “In a minute.” That was an hour ago.',
          '“나갈까?” “조금만 있다가.” 그게 한 시간 전이에요.',
        ],
      },
      {
        any: [
          'You’ve both been about to get up since lunch.',
          '둘 다 점심때부터 이제 막 일어나려던 참이에요.',
        ],
      },
      {
        any: [
          'The blanket is warm, and the remote is over there.',
          '담요는 따뜻하고, 리모컨은 저기 있어요.',
        ],
      },
    ],
  },
  nobodyAsks: {
    title: ['Takes work: going first', '노력이 필요한 것: 먼저 나서기'],
    scenes: [
      {
        any: [
          '“Who’s going to ask?” You look at each other.',
          '“누가 물어볼래?” 하고 서로 얼굴만 봐요.',
        ],
      },
      {
        any: [
          'The dance floor is still empty. You’re each waiting for the other one.',
          '춤추는 자리는 아직 비어 있어요. 서로 상대가 먼저 나가기를 기다려요.',
        ],
      },
      {
        any: [
          'You both know the answer. Neither of you raises a hand.',
          '둘 다 답을 알아요. 그런데 아무도 손을 안 들어요.',
        ],
      },
    ],
  },
  oneGoes: {
    title: ['Takes work: getting out the door', '노력이 필요한 것: 제때 나가기'],
    scenes: [
      {
        any: ['{G} has shoes on. {W} doesn’t.', '{G}은 신발을 신었어요. {W}은 아직이에요.'],
        ahead: 'G',
      },
      {
        any: [
          '{G} is holding the elevator. {W} went back for something.',
          '{G}은 엘리베이터를 잡고 있어요. {W}은 뭘 두고 왔다며 다시 들어갔고요.',
        ],
        ahead: 'G',
      },
      {
        any: [
          '{G} is downstairs. {W} is still choosing a jacket.',
          '{G}은 벌써 내려갔어요. {W}은 아직 겉옷을 고르는 중이고요.',
        ],
        ahead: 'G',
      },
    ],
  },
}

/* --------------------------------------------------------- the reasons -- */

/** Every line has its own reason. {A} is whoever the scene names first, {S} and {T} are the signs. */
export const WHY_EASY = {
  /** {r} is what the two do alike with this planet, from EASY_RULE. */
  same: [
    'Why: {X}, {x}, is in {S} for both of you. Two {E} signs {r}.',
    '근거: {x} {X|이} 두 분 다 {S}에 있어요. {E}의 별자리끼리는 {r}.',
  ],
  alike: [
    'Why: {A}’s {X}, {x}, is in {S}, {B}’s in {T}. Two {E} signs {r}.',
    '근거: {x} {X|이} {A}은 {S}, {B}은 {T}에 있어요. {E}의 별자리끼리는 {r}.',
  ],
  friendly: [
    'Why: {A}’s {X}, {x}, is in {S}, {B}’s in {T}. {E} and {F} signs {r}.',
    '근거: {x} {X|이} {A}은 {S}, {B}은 {T}에 있어요. {E|과} {F}의 별자리는 {r}.',
  ],
} as const satisfies Record<string, Row>

/** {G} goes first, {W} waits. */
export const WHY_WORK = {
  planet: [
    'Why: {A}’s {X}, {x}, is in {S}, {B}’s in {T}. {E} signs {r}, {F} signs {s}.',
    '근거: {x} {X|이} {A}은 {S}, {B}은 {T}에 있어요. {E}의 별자리는 {r}, {F}의 별자리는 {s}.',
  ],
  bothGo: [
    'Why: Mars is in a quick sign for both of you.',
    '근거: 화성이 두 분 다 빠른 별자리에 있어요.',
  ],
  bothWait: [
    'Why: Mars is in a slow sign for both of you.',
    '근거: 화성이 두 분 다 느린 별자리에 있어요.',
  ],
  bothHalf: [
    'Why: each of you is half quick, half slow, by Mars and by the birth day.',
    '근거: 화성과 태어난 날로 보면, 두 분 다 반은 빠르고 반은 느려요.',
  ],
  quickSign: [
    'Why: Mars is in a quick sign for {G} and in a slow one for {W}.',
    '근거: 화성이 {G}은 빠른 별자리, {W}은 느린 별자리에 있어요.',
  ],
  bigDay: [
    'Why: in saju {G}’s birth day, {P}, is an outgoing one. {W}’s, {Q}, is a quiet one.',
    '근거: 사주에서 {G}은 나서는 날({P}), {W}은 조용한 날({Q})에 태어났어요.',
  ],
} as const satisfies Record<string, Row>

/** That Venus of the one and Mars of the other speak of attraction is an old rule. The signs: a tap away. */
export const WHY_ATTRACTION: Readonly<Record<Attraction, Row>> = {
  both: [
    'Why: each of you flirts (Mars) the way the other one likes it (Venus).',
    '근거: 다가가는 방식(화성)이 서로 상대가 끌리는 쪽(금성)과 맞아요.',
  ],
  one: [
    'Why: {M} flirts (Mars) the way {V} likes it (Venus). The other way around takes longer.',
    '근거: {M}이 다가가는 방식(화성)이 {V}이 끌리는 쪽(금성)과 맞아요. 반대쪽은 시간이 더 걸려요.',
  ],
  slow: [
    'Why: neither of you flirts (Mars) quite the way the other one likes it (Venus).',
    '근거: 다가가는 방식(화성)이 둘 다 상대가 끌리는 쪽(금성)과 조금 달라요.',
  ],
}
/** {S} and {T}: Venus of {A} and {B}. {P} and {Q}: their Mars. */
export const HOW_ATTRACTION: Row = [
  'Venus is in {S} for {A} and in {T} for {B}. Mars is in {P} for {A} and in {Q} for {B}. Two signs of one kind get along, and so do fire and air, and earth and water.',
  '금성은 {A} 쪽이 {S}, {B} 쪽이 {T}예요. 화성은 {A} 쪽이 {P}, {B} 쪽이 {Q}예요. 같은 종류의 별자리, 불과 공기, 흙과 물의 별자리는 서로 잘 맞아요.',
]

/** "the planet of messages" */
export const PLANET_JOB: Readonly<Record<Everyday, Row>> = {
  Mercury: ['the planet of messages', '연락의 별'],
  Venus: ['the planet of affection', '애정의 별'],
  Mars: ['the planet of temper', '욱하는 마음의 별'],
}

/**
 * Why it is easy: what the two do alike, after "Two fire signs ..." or "Fire and air signs ...".
 * Never a wording of KIND_RULE, because one fact can't explain what is easy for one pair and hard
 * for another.
 */
export const EASY_RULE: Readonly<Record<Everyday, Readonly<Partial<Record<Pairing, Row>>>>> = {
  Mercury: {
    'fire+fire': ['both talk fast', '둘 다 말이 빨라요'],
    'earth+earth': ['both say only what’s needed', '둘 다 필요한 말만 해요'],
    'air+air': ['both love to talk', '둘 다 얘기하는 걸 좋아해요'],
    'water+water': ['both hear what isn’t said', '둘 다 말하지 않은 것도 알아들어요'],
    'fire+air': ['both think out loud', '둘 다 생각을 바로 말로 해요'],
    'earth+water': ['both listen closely', '둘 다 귀 기울여 들어요'],
  },
  Venus: {
    'fire+fire': ['both say it first', '둘 다 먼저 표현해요'],
    'earth+earth': ['both know what a favor means', '둘 다 챙겨 주는 뜻을 알아요'],
    'air+air': ['both like to hear it said', '둘 다 말로 듣는 걸 좋아해요'],
    'water+water': ['both notice without being told', '둘 다 말 안 해도 알아채요'],
    'fire+air': ['both show it openly', '둘 다 숨기지 않고 표현해요'],
    'earth+water': ['both show it in small ways', '둘 다 작은 일로 표현해요'],
  },
  Mars: {
    'fire+fire': ['both get over it fast', '둘 다 금방 풀려요'],
    'earth+earth': ['both calm down before they talk', '둘 다 가라앉힌 다음에 얘기해요'],
    'air+air': ['both drop it once it’s said', '둘 다 할 말을 하고 나면 끝이에요'],
    'water+water': ['both feel sorry fast', '둘 다 금방 미안해져요'],
    'fire+air': ['both want it over today', '둘 다 그날 안에 끝내고 싶어 해요'],
    'earth+water': ['both make peace without a big talk', '둘 다 긴말 없이 화해해요'],
  },
}

/**
 * Why it takes work: what the two do differently, after "Fire signs ...". One fixed wording each.
 * mid and end are the Korean endings in the middle and at the end of the sentence.
 */
export const KIND_RULE: Readonly<
  Record<Everyday, Readonly<Record<SkyElement, { en: string; mid: string; end: string }>>>
> = {
  Mercury: {
    fire: { en: 'say it right away', mid: '바로 말하고', end: '바로 말해요' },
    earth: { en: 'take one thing at a time', mid: '하나씩 말하고', end: '하나씩 말해요' },
    air: {
      en: 'say whatever comes to mind',
      mid: '생각나는 대로 다 말하고',
      end: '생각나는 대로 다 말해요',
    },
    water: { en: 'say only half of it', mid: '반만 말하고', end: '반만 말해요' },
  },
  Venus: {
    fire: { en: 'show it loudly', mid: '크게 표현하고', end: '크게 표현해요' },
    earth: { en: 'show it by doing', mid: '행동으로 보여 주고', end: '행동으로 보여 줘요' },
    air: { en: 'put it in words', mid: '말로 표현하고', end: '말로 표현해요' },
    water: { en: 'show it quietly', mid: '조용히 표현하고', end: '조용히 표현해요' },
  },
  Mars: {
    fire: {
      en: 'blow up and forget it',
      mid: '확 끓었다가 금방 잊고',
      end: '확 끓었다가 금방 잊어요',
    },
    earth: { en: 'take their time', mid: '서두르지 않고', end: '서두르지 않아요' },
    air: { en: 'keep talking', mid: '끝까지 말로 풀려 하고', end: '끝까지 말로 풀려고 해요' },
    water: {
      en: 'feel every word',
      mid: '말 한마디도 크게 느끼고',
      end: '말 한마디도 크게 느껴요',
    },
  },
}
