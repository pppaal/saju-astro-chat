/**
 * What each one gives the other. {A} gives, {B} gets. Every row is one small scene with both in it.
 *
 * `young` replaces a scene with a car or a job for under 18, `friends` one that needs a shared home.
 */
import type { GivingMeeting, Lack } from '../facts/gives'
import type { Row } from './fill'

export interface GiveScene {
  /** Who acts while the other one hesitates. Left out when the scene doesn't show that. */
  acts?: 'A' | 'B'
  line: Row
  /** The scene needs a home they share. */
  married?: Row
  friends?: Row
  young?: Row
}

const PATIENCE: readonly GiveScene[] = [
  {
    line: [
      '{B} wants to quit on a Thursday. {A} says, “Finish Friday, then decide,” and {B} finishes.',
      '{B}은 목요일에 그만두고 싶어 해요. {A}이 “금요일까지만 하고 정해” 하면, {B}은 끝까지 해요.',
    ],
  },
  {
    line: [
      '{B} has no idea when the dentist is. {A} knows the day, the time and the floor.',
      '{B}은 치과 예약이 언제인지 몰라요. {A}은 날짜도, 시간도, 몇 층인지도 알고요.',
    ],
  },
  {
    line: [
      '{B} has a new hobby every month. {A} asks about the last one, and {B} picks it up again.',
      '{B}은 취미가 달마다 바뀌어요. {A}이 지난번 건 어떻게 됐냐고 물으면, {B}은 다시 꺼내요.',
    ],
  },
  {
    line: [
      '{B} says, “It’ll never be done.” {A} says, “One box a day.” Two weeks later it’s done.',
      '{B}은 “이거 평생 못 끝내” 해요. {A}은 “하루에 한 상자씩” 해요. 이 주 뒤엔 끝나 있어요.',
    ],
  },
]

export const GIVE_BY_MEETING: Readonly<Record<GivingMeeting, readonly GiveScene[]>> = {
  'Jupiter>Moon': [
    {
      line: [
        '{B} calls on a rotten Tuesday and says, “It was okay.” Ten minutes later {A} has {B} laughing about it.',
        '엉망인 화요일에 {B}이 전화해서 “그냥 그랬어” 해요. 십 분 뒤 {A} 덕분에 {B}은 그 얘기를 하며 웃고 있어요.',
      ],
    },
    {
      line: [
        '{B} says nothing is funny today. {A} gets one smile out of it, then the whole laugh.',
        '{B}은 오늘은 웃을 일이 없대요. {A}이 미소 하나를 끌어내더니, 결국 크게 웃게 만들어요.',
      ],
    },
  ],
  'Jupiter>Sun': [
    {
      line: [
        '{B} says, “I can’t do that.” {A} says, “Since when?” and {B} signs up.',
        '{B}이 “난 못 해” 하면 {A}이 “언제부터?” 해요. 그리고 {B}은 신청해요.',
      ],
    },
    {
      line: [
        '{B} asks for the small one. {A} says, “You’re ready for the big one,” and is right.',
        '{B}은 작은 걸로 하겠대요. {A}이 “넌 큰 거 할 때 됐어” 해요. 그 말이 맞고요.',
      ],
    },
  ],
  'Jupiter>Venus': [
    {
      line: [
        'A plain Tuesday with {A} turns into the story {B} tells all year.',
        '{A}과 보낸 평범한 화요일이 {B}이 일 년 내내 하는 얘기가 돼요.',
      ],
    },
    {
      line: [
        '{B} came for one cookie. With {A} it’s a feast with three desserts.',
        '{B}은 쿠키 하나 먹으러 왔어요. {A}과 있으면 디저트 세 개짜리 잔치가 돼요.',
      ],
    },
  ],
  'Venus>Moon': [
    {
      line: [
        '{B} had a bad phone call. {A} doesn’t ask, just puts the good blanket on the couch.',
        '{B}이 안 좋은 전화를 받았어요. {A}은 묻지 않고 제일 좋은 담요를 소파에 놔둬요.',
      ],
    },
    {
      line: [
        '{B} is quiet tonight. {A} makes the thing with the extra cheese and sits down close by.',
        '오늘 저녁 {B}은 말이 없어요. {A}은 치즈를 듬뿍 넣은 그걸 만들어서 가까이 앉아요.',
      ],
    },
  ],
  'Mercury>Moon': [
    {
      line: [
        '{B} says, “It’s nothing.” {A} says what it is.',
        '{B}이 “별일 아니야” 하면, {A}이 그 별일이 뭔지 말해 줘요.',
      ],
    },
    {
      line: [
        '{B} tells it in the wrong order. {A} puts it in the right one, and {B} feels better.',
        '{B}은 순서 없이 얘기해요. {A}이 차례대로 정리해 주면 {B} 마음이 편해져요.',
      ],
    },
  ],
  'Mercury>Sun': [
    {
      line: [
        '{B} has been stuck on it for a week. {A} asks one question in the car, and it’s solved by the exit.',
        '{B}은 일주일째 막혀 있었어요. 차 안에서 {A}이 질문 하나를 하고, 내릴 때쯤 풀려요.',
      ],
      young: [
        '{B} has been stuck on it for a week. {A} asks one question on the way home, and it’s solved by the corner.',
        '{B}은 일주일째 막혀 있었어요. 집에 가는 길에 {A}이 질문 하나를 하고, 모퉁이에 닿기 전에 풀려요.',
      ],
    },
    {
      line: [
        '{B} can’t say what the plan is. {A} says it back in six words, and that’s the plan.',
        '{B}은 계획이 뭔지 말로 못 해요. {A}이 여섯 마디로 되돌려 주면, 그게 계획이에요.',
      ],
    },
  ],
  'Sun>Moon': [
    {
      line: [
        '{B} comes in wound up. {A} says hi from the kitchen, and the day is finally over.',
        '{B}이 잔뜩 곤두서서 들어와요. 부엌에서 {A}이 “왔어?” 하면 그날은 끝난 거예요.',
      ],
      friends: [
        '{B} shows up wound up. {A} says, “Sit,” and the day is finally over.',
        '{B}이 잔뜩 곤두서서 나타나요. {A}이 “앉아” 하면 그날은 끝난 거예요.',
      ],
    },
    {
      line: [
        '{B} keeps an eye on the door until {A} is there. Then the evening can start.',
        '{B}은 {A}이 올 때까지 자꾸 문을 봐요. {A}이 오면 그제야 저녁이 시작돼요.',
      ],
    },
  ],
  'Saturn>Sun': PATIENCE,
  'Saturn>Moon': PATIENCE,
  'Mars>Sun': [
    {
      acts: 'A',
      line: [
        '{B} has meant to do it since spring. {A} says, “Get in the car,” and it’s done that same day.',
        '{B}은 봄부터 하려고 했어요. {A}이 “차에 타” 하면 그날로 끝나요.',
      ],
      young: [
        '{B} has meant to do it since spring. {A} says, “Get your shoes,” and it’s done that same day.',
        '{B}은 봄부터 하려고 했어요. {A}이 “신발 신어” 하면 그날로 끝나요.',
      ],
    },
    {
      acts: 'A',
      line: [
        '{B} is still making the list. {A} did the first three things on it.',
        '{B}은 아직 목록을 쓰고 있어요. {A}은 벌써 위에서 세 개를 해 놨고요.',
      ],
    },
  ],
}

export const GIVE_BY_LACK: Readonly<Record<Lack, readonly GiveScene[]>> = {
  fire: [
    {
      acts: 'A',
      line: [
        '{B} would think about it until Sunday. {A} starts the engine.',
        '{B} 혼자라면 일요일까지 생각했을 거예요. {A}은 시동을 걸어요.',
      ],
      young: [
        '{B} would think about it until Sunday. {A} already rang the doorbell.',
        '{B} 혼자라면 일요일까지 생각했을 거예요. {A}은 벌써 초인종을 눌렀어요.',
      ],
    },
    {
      acts: 'A',
      line: [
        '{B} has three good reasons to wait. {A} has the front door open.',
        '{B}에게는 기다려야 할 좋은 이유가 세 개 있어요. {A}은 벌써 현관문을 열어 놨고요.',
      ],
    },
  ],
  earth: [
    {
      line: [
        '{B} has ten ideas. {A} has the charger, the tickets and a snack.',
        '{B}에게는 생각이 열 개 있어요. {A}에게는 충전기와 표와 간식이 있고요.',
      ],
    },
    {
      line: [
        '{B} packs for the trip in the doorway. {A} already put in both rain jackets.',
        '{B}은 나가는 길에 짐을 싸요. {A}은 벌써 비옷 두 벌을 넣어 놨어요.',
      ],
    },
  ],
  air: [
    {
      acts: 'B',
      line: [
        '{B} already has the car in reverse. {A} asks, “Did you bring the tickets?” They’re on the counter.',
        '{B}은 벌써 차를 빼고 있어요. {A}이 “표 챙겼어?” 하고 물어요. 표는 식탁 위에 있어요.',
      ],
      young: [
        '{B} is already out the door. {A} asks, “Did you bring the tickets?” They’re on the counter.',
        '{B}은 벌써 문밖에 나가 있어요. {A}이 “표 챙겼어?” 하고 물어요. 표는 식탁 위에 있어요.',
      ],
    },
    {
      line: [
        '{B} is sure about it. {A} asks, “And if it rains?” and now there’s a better plan.',
        '{B}은 확신해요. {A}이 “비 오면?” 하고 물어요. 그래서 더 나은 계획이 생겨요.',
      ],
    },
  ],
  water: [
    {
      line: [
        '{B} hasn’t eaten since breakfast and hasn’t noticed. {A} has, and makes toast.',
        '{B}은 아침부터 아무것도 안 먹은 줄도 몰라요. {A}이 알아채고 토스트를 구워요.',
      ],
    },
    {
      line: [
        '{B} loved the party. {A} saw who was sitting alone, and took over a plate.',
        '{B}은 파티가 재밌었어요. {A}은 혼자 앉아 있는 사람을 보고 접시를 들고 갔고요.',
      ],
    },
    {
      line: [
        '{B} has a joke for everything. {A} laughs, waits, and asks again.',
        '{B}은 뭐든 농담으로 넘겨요. {A}은 같이 웃고, 기다렸다가, 다시 물어요.',
      ],
    },
  ],
  metal: [
    {
      line: [
        '{B} can’t say no to the extra shift. {A} practices the sentence with {B} until it’s easy.',
        '{B}은 추가 근무를 거절 못 해요. {A}은 그 한마디가 쉬워질 때까지 같이 연습해요.',
      ],
      young: [
        '{B} can’t say no to one more favor. {A} practices the sentence with {B} until it’s easy.',
        '{B}은 부탁을 거절 못 해요. {A}은 그 한마디가 쉬워질 때까지 같이 연습해요.',
      ],
    },
    {
      line: [
        '{B} never threw out a box. {A} asks, “Keep or toss?” and now there’s a floor again.',
        '{B}은 상자를 하나도 안 버려요. {A}이 “둘까, 버릴까?” 하고 물어요. 이제 바닥이 보여요.',
      ],
    },
  ],
  wood: [
    {
      acts: 'A',
      line: [
        '{B} would leave everything where it is. {A} buys the paint.',
        '{B} 혼자라면 전부 그대로 뒀을 거예요. {A}은 페인트를 사 와요.',
      ],
    },
    {
      line: [
        '{B} has had the same four dinners for years. {A} shows up with a fifth.',
        '{B}은 몇 년째 저녁 메뉴가 네 가지예요. {A}이 다섯 번째를 들고 나타나요.',
      ],
    },
  ],
}

export const GIVE_HELPER: readonly GiveScene[] = [
  {
    line: [
      '{B} is locked out in the rain. {A} picks up on the second ring.',
      '비 오는 날 {B}이 문밖에 갇혔어요. {A}은 벨이 두 번 울리면 받아요.',
    ],
  },
  {
    line: [
      '{B} needs somebody who knows a plumber. {A} does, and the plumber is on the way.',
      '{B}에게는 배관공을 아는 사람이 필요해요. {A}이 알아요. 배관공은 벌써 오고 있고요.',
    ],
  },
  {
    line: [
      '{B} says, “It’s not heavy.” {A} is already holding the other end.',
      '{B}이 “안 무거워” 해요. {A}은 벌써 반대쪽을 들고 있어요.',
    ],
  },
]

export const GIVE_SEAT: readonly GiveScene[] = [
  {
    line: [
      '{B} walks in and says nothing. {A} moves a chair over.',
      '{B}이 말없이 들어오면, {A}은 의자를 하나 당겨 놔요.',
    ],
    married: [
      '{B} comes home, drops the keys and says nothing. {A} turns the TV down and moves over.',
      '{B}이 집에 와서 열쇠를 내려놓고 아무 말이 없으면, {A}은 텔레비전 소리를 줄이고 자리를 내줘요.',
    ],
  },
  {
    line: [
      '{B} tells good news twice: once to {A}, once to everybody else.',
      '{B}은 좋은 소식을 두 번 말해요. 한 번은 {A}에게, 한 번은 나머지 모두에게요.',
    ],
  },
]

export const GIVE_HELPFUL: readonly GiveScene[] = [
  {
    line: [
      '{B} finishes the whole list on the days {A} sits at the same table.',
      '{A}이 같은 식탁에 앉아 있는 날, {B}은 할 일을 전부 끝내요.',
    ],
  },
  {
    line: [
      '{B} had no idea where to start. {A} sat down next to it, and {B} started.',
      '{B}은 어디서부터 시작할지 몰랐어요. {A}이 옆에 앉았고, {B}은 시작했어요.',
    ],
  },
]

/** Both were born on the same day of the sixty: one scene is enough, and this line is the other. */
export const GIVE_SAME_BACK: Row = [
  'And the other way around: {A} does the same for {B}, without being asked.',
  '거꾸로도 그래요. {A}도 {B}에게 똑같이 해 줘요. 부탁하지 않아도요.',
]
