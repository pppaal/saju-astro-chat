/**
 * One text message each, by the sign of Venus of the person who gets it. Two wordings per sign: the
 * second one is for two people with Venus in the same sign, and for the next reading of a friend.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

export interface Note {
  couple: Row
  married?: Row
  /** Friends and family. */
  friends?: Row
  /** Somebody is under 18. */
  young?: Row
}

export const NOTES: Readonly<Record<Sign, readonly [Note, Note]>> = {
  Aries: [
    {
      couple: ['Put your shoes on. I’m downstairs.', '신발 신어. 나 아래층이야.'],
      married: ['Shoes on. I’m in the car already.', '신발 신어. 나 벌써 차에 탔어.'],
      friends: ['Shoes on. I’m outside.', '신발 신어. 나 밖이야.'],
      young: ['Shoes on. Everybody’s outside.', '신발 신어. 다들 밖에 있어.'],
    },
    { couple: ['Ten minutes. Bring a jacket.', '십 분 뒤야. 겉옷 챙겨.'] },
  ],
  Taurus: [
    {
      couple: ['Got the good bread. Come hungry.', '맛있는 빵 사 놨어. 배고픈 채로 와.'],
      married: ['Got the good bread. Come home hungry.', '맛있는 빵 사 놨어. 배고픈 채로 들어와.'],
      friends: [
        'Found the place with the good fries. Thursday?',
        '감자튀김 맛있는 집 찾았어. 목요일 어때?',
      ],
    },
    {
      couple: ['I’m cooking. You only have to sit.', '내가 요리할게. 넌 앉아만 있어.'],
      friends: ['Leftovers for two. Want half?', '둘이 먹을 만큼 남았어. 반 줄까?'],
    },
  ],
  Gemini: [
    {
      couple: [
        'I have a story and you’re the only one who’ll get it.',
        '얘기할 거 있는데, 이거 알아들을 사람은 너뿐이야.',
      ],
      friends: [
        'I have a question and you’re going to love it.',
        '물어볼 거 있는데, 너 이거 좋아할 거야.',
      ],
    },
    { couple: ['Guess who I just ran into.', '방금 누구 만났게?'] },
  ],
  Cancer: [
    {
      couple: ['Made your favorite. There’s extra.', '네가 좋아하는 거 해 놨어. 넉넉히.'],
      friends: ['There’s soup. The door is open.', '국 끓여 놨어. 문 열려 있어.'],
      young: ['Saved you the last cookie.', '마지막 쿠키 네 거로 남겨 놨어.'],
    },
    {
      couple: ['You don’t have to talk. Just come over.', '말 안 해도 돼. 그냥 와.'],
      married: [
        'You don’t have to talk. Just come sit with me.',
        '말 안 해도 돼. 그냥 옆에 와서 앉아.',
      ],
      friends: ['Your mug is still here. Come by.', '네 컵 아직 여기 있어. 들러.'],
      young: ['Your drawing is still on the fridge.', '네 그림 아직 냉장고에 붙어 있어.'],
    },
  ],
  Leo: [
    {
      couple: ['I bragged about you at lunch today.', '오늘 점심때 네 자랑했어.'],
      friends: [
        'I told everybody about your thing. They want details.',
        '네 얘기 다 했어. 다들 더 듣고 싶대.',
      ],
    },
    {
      couple: ['You were the best part of today.', '오늘 제일 좋았던 건 너야.'],
      friends: [
        'That was all you. I told them so.',
        '그거 다 네 덕분이야. 다들한테도 그렇게 말했어.',
      ],
    },
  ],
  Virgo: [
    {
      couple: ['I did the annoying one on your list.', '네 할 일 중에 제일 귀찮은 거, 내가 했어.'],
    },
    {
      couple: [
        'I read the instructions, so you don’t have to.',
        '설명서는 내가 읽었어. 넌 안 읽어도 돼.',
      ],
    },
  ],
  Libra: [
    {
      couple: [
        'I got us the quiet table. Wear the good shoes.',
        '조용한 자리로 잡았어. 제일 좋은 신발 신고 와.',
      ],
      friends: [
        'You pick the place. You always get it right.',
        '장소는 네가 골라. 넌 늘 잘 고르잖아.',
      ],
    },
    { couple: ['Two options. You’ll like both.', '두 개 골라 놨어. 둘 다 좋아할걸.'] },
  ],
  Scorpio: [
    {
      couple: ['I haven’t told anyone else this.', '이건 아직 아무한테도 말 안 했어.'],
      friends: ['You’re the only one I’m telling this to.', '이거 너한테만 말하는 거야.'],
      young: ['You have to hear this one.', '이 얘기는 네가 꼭 들어야 해.'],
    },
    {
      couple: ['Ask me the question. I’ll answer it.', '그 질문 해 봐. 대답할게.'],
      young: ['I looked it up. You were right.', '내가 찾아봤어. 네 말이 맞더라.'],
    },
  ],
  Sagittarius: [
    {
      couple: ['Keep Saturday free. I’m not saying why.', '토요일 비워 둬. 이유는 비밀.'],
      friends: [
        'Road trip. Say yes first, ask later.',
        '여행 가자. 일단 간다고 하고, 질문은 나중에.',
      ],
      young: ['Pick the movie. I’ll bring the snacks.', '영화는 네가 골라. 간식은 내가 가져갈게.'],
    },
    {
      couple: [
        'Found a town neither of us can pronounce. Saturday?',
        '이름도 못 읽는 동네를 찾았어. 토요일 어때?',
      ],
      young: [
        'Found a game nobody else knows. Want to try it?',
        '아무도 모르는 게임을 찾았어. 해 볼래?',
      ],
    },
  ],
  Capricorn: [
    {
      couple: [
        'I took care of the thing you’ve been putting off.',
        '네가 미뤄 둔 그거, 내가 해 놨어.',
      ],
    },
    {
      couple: [
        'It’s booked. You don’t have to think about it.',
        '내가 예약했어. 넌 신경 안 써도 돼.',
      ],
      young: [
        'It’s on the list. You don’t have to think about it.',
        '내가 적어 놨어. 넌 신경 안 써도 돼.',
      ],
    },
  ],
  Aquarius: [
    {
      couple: [
        'Saw something weird and thought of you first.',
        '이상한 거 봤는데 네 생각이 제일 먼저 났어.',
      ],
    },
    {
      couple: [
        'This is either genius or terrible. You decide.',
        '이거 천재적이거나 최악이거나 둘 중 하나야. 네가 정해.',
      ],
    },
  ],
  Pisces: [
    {
      couple: ['This song is you. Listen to the end.', '이 노래 딱 너야. 끝까지 들어 봐.'],
      friends: [
        'You’ll like this one. Listen to the end.',
        '이 노래 네가 좋아할 거야. 끝까지 들어 봐.',
      ],
    },
    {
      couple: [
        'I dreamed we had a boat. I’ll tell you later.',
        '우리한테 배가 있는 꿈을 꿨어. 이따 얘기해 줄게.',
      ],
      friends: ['I dreamed you had a boat. Call me.', '너한테 배가 있는 꿈을 꿨어. 전화해.'],
    },
  ],
}

/** A third one for friends and family, who are read with one person after the other. */
export const NOTES_FOR_FRIENDS: Readonly<Record<Sign, { friends: Row; young?: Row }>> = {
  Aries: {
    friends: ['I’m on my way. Any shirt is fine.', '지금 가는 중이야. 옷은 아무거나 입어.'],
  },
  Taurus: { friends: ['Saved you the corner piece.', '제일 맛있는 조각은 네 거로 남겨 놨어.'] },
  Gemini: { friends: ['Quick question. It’s not quick.', '간단한 질문 하나. 사실 안 간단해.'] },
  Cancer: { friends: ['Text me when you’re home, okay?', '집에 도착하면 문자해, 알았지?'] },
  Leo: { friends: ['Everybody asked where you were.', '다들 너 어디 있냐고 물어봤어.'] },
  Virgo: {
    friends: [
      'I fixed the wobbly chair. You can sit now.',
      '흔들리던 의자 고쳤어. 이제 앉아도 돼.',
    ],
  },
  Libra: {
    friends: [
      'The blue one or the green one? I’ll do what you say.',
      '파란색이랑 초록색 중에 뭐? 네 말대로 할게.',
    ],
  },
  Scorpio: { friends: ['I noticed. You don’t have to explain.', '눈치챘어. 설명 안 해도 돼.'] },
  Sagittarius: {
    friends: ['Bring a bag. That’s the only clue.', '가방 챙겨. 힌트는 그것뿐이야.'],
    young: ['First one to spot a silly sign wins.', '웃긴 간판 먼저 찾는 사람이 이기는 거야.'],
  },
  Capricorn: { friends: ['Done. One less thing for tomorrow.', '끝냈어. 내일 할 일 하나 줄었다.'] },
  Aquarius: {
    friends: [
      'I have a theory. You won’t like it. Call me.',
      '나 가설이 하나 있어. 마음에 안 들걸. 전화해.',
    ],
  },
  Pisces: { friends: ['Look out the window. Right now.', '창밖 좀 봐. 지금 당장.'] },
}

/** Printed under the line. The other one sees something else, and that is worth a question. */
export const NOTE_TEASE: Row = [
  '{N} gets a different line. Ask what it says.',
  '{N} 화면에는 다른 문장이 나와요. 뭐라고 쓰여 있는지 물어보세요.',
]
