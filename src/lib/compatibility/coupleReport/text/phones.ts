/**
 * How somebody texts, by the sign of Mercury. Three wordings per sign, so that two friends who both
 * read their reports do not find the same line twice.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

export interface Phone {
  /** About {N}. {O} is the other person. */
  line: Row
  /** The same, said to that person in the message: "it says you ... . True?" */
  you: Row
  /** "How you can tell": what changes on the phone when something is wrong with {N}. */
  tell: Row
  /** Asks what {O} left out, so no other part may say that {N} knows it without asking. */
  asks?: true
  /** The answer takes its time. Never next to "hates to wait" without a word that joins the two. */
  late?: true
  /** The same phone for somebody who hates to wait: quick to want an answer, slow to give one. */
  joined?: { line: Row; you: Row }
}

export const PHONES: Readonly<Record<Sign, readonly Phone[]>> = {
  Aries: [
    {
      line: [
        '{N} sends four words and means all four.',
        '{N}은 네 마디를 보내고, 그 네 마디가 전부 진심이에요.',
      ],
      you: ['send four words and mean all four', '네 마디를 보내는데 그 네 마디가 전부 진심이래'],
      tell: [
        'Four words is {N} in a good mood. One word isn’t.',
        '네 마디면 {N} 기분이 좋은 날이에요. 한 마디면 아니고요.',
      ],
    },
    {
      line: ['{N} answers before {O} finishes typing.', '{N}은 {O}이 다 쓰기도 전에 답해요.'],
      you: ['answer before I finish typing', '내가 다 쓰기도 전에 답한대'],
      tell: [
        'If {N} lets you finish typing, ask what’s wrong.',
        '{N}이 끝까지 기다려 주면, 무슨 일 있냐고 물어보세요.',
      ],
    },
    {
      line: ['{N} calls. Typing takes too long.', '{N}은 전화해요. 쓰는 건 너무 오래 걸린대요.'],
      you: ['call because typing takes too long', '쓰는 건 너무 오래 걸린다고 전화한대'],
      tell: [
        'If {N} types it all out instead of calling, something’s up.',
        '{N}이 전화 대신 길게 써서 보내면, 뭔가 있는 거예요.',
      ],
    },
    {
      line: [
        '{N} answers with one word, and it’s usually “Now?”',
        '{N}은 한 단어로 답해요. 보통 “지금?”이에요.',
      ],
      you: ['answer with one word, and it’s usually “now?”', '한 단어로 답하는데 보통 “지금?”이래'],
      tell: [
        'If {N} writes, “Maybe later,” ask why.',
        '{N}이 “나중에 봐서”라고 하면, 왜냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} texts, “Look outside,” and is already there.',
        '{N}은 “밖에 봐 봐”라고 보내요. 내다보면 벌써 와 있어요.',
      ],
      you: [
        'text me “look outside” and you’re already there',
        '“밖에 봐 봐”라고 보내는데, 내다보면 벌써 와 있대',
      ],
      tell: [
        'If {N} plans it a week ahead, ask what’s going on.',
        '{N}이 일주일 전부터 약속을 잡으면, 무슨 일이냐고 물어보세요.',
      ],
    },
  ],
  Taurus: [
    {
      late: true,
      joined: {
        line: [
          '{N} wants an answer right away, but gives one tomorrow.',
          '{N}은 답을 바로 받고 싶어 하는데, 본인은 내일 답해요.',
        ],
        you: [
          'want an answer right away but give one the next day',
          '답은 바로 받고 싶어 하면서 정작 다음 날 답한대',
        ],
      },
      line: [
        '{N} answers tomorrow, and it’s a real answer.',
        '{N}은 내일 답해요. 대신 제대로 된 답이에요.',
      ],
      you: [
        'answer the next day, and it’s a real answer',
        '다음 날 답하는데 대신 제대로 된 답이래',
      ],
      tell: [
        'If {N} answers in the same minute, call.',
        '{N}에게서 일 분 만에 답이 오면, 전화해 보세요.',
      ],
    },
    {
      late: true,
      joined: {
        line: [
          '{N} can’t wait for an answer, but takes until dinner to send one.',
          '{N}은 답이 안 오면 못 기다려요. 그런데 본인 답은 저녁에 보내요.',
        ],
        you: [
          'can’t wait for my answer but take until dinner to send yours',
          '내 답은 못 기다리면서 네 답은 저녁에 보낸대',
        ],
      },
      line: [
        '{N} reads it at breakfast and answers at dinner, in full sentences.',
        '{N}은 아침에 읽고 저녁에 답해요. 그것도 온전한 문장으로요.',
      ],
      you: [
        'read it at breakfast and answer at dinner, in full sentences',
        '아침에 읽고 저녁에 답하는데, 그것도 온전한 문장이래',
      ],
      tell: [
        'Full sentences mean {N} is fine. “K” means ask.',
        '온전한 문장이면 {N}은 괜찮은 거예요. “ㅇ” 하나면 물어보세요.',
      ],
    },
    {
      line: [
        '{N} sends one picture of the food, and that’s the invitation.',
        '{N}은 음식 사진 한 장을 보내요. 그게 오라는 말이에요.',
      ],
      you: [
        'send one picture of the food and that’s the invitation',
        '음식 사진 한 장만 보내는데 그게 오라는 말이래',
      ],
      tell: [
        'If {N} says, “I’m not hungry,” it isn’t about food.',
        '{N}이 “배 안 고파” 하면, 음식 얘기가 아니에요.',
      ],
    },
    {
      line: [
        '{N} has three favorite emojis and sees no need for a fourth.',
        '{N}은 쓰는 이모티콘이 세 개예요. 네 번째는 필요 없대요.',
      ],
      you: [
        'have three favorite emojis and see no need for a fourth',
        '쓰는 이모티콘이 세 개인데 네 번째는 필요 없대',
      ],
      tell: [
        'A new emoji from {N}? Something happened. Ask.',
        '{N}이 안 쓰던 이모티콘을 쓰면, 무슨 일이 있는 거예요. 물어보세요.',
      ],
    },
    {
      late: true,
      joined: {
        line: [
          '{N} wants {O} to pick up on the first ring, but calls back after lunch.',
          '{N}은 {O}이 전화를 바로 받아 주길 바라요. 그런데 본인은 점심을 다 먹고 다시 걸어요.',
        ],
        you: [
          'want me to pick up on the first ring but call me back after lunch',
          '내가 바로 받아 주길 바라면서 정작 점심 다 먹고 다시 건대',
        ],
      },
      line: [
        '{N} lets it ring, finishes lunch, and calls back.',
        '{N}은 벨이 울려도 먹던 점심을 다 먹고 다시 걸어요.',
      ],
      you: [
        'let it ring, finish lunch and call me back',
        '벨이 울려도 먹던 점심을 다 먹고 다시 건대',
      ],
      tell: [
        'If {N} doesn’t call back by evening, call again.',
        '저녁까지 {N}이 다시 안 걸면, 한 번 더 거세요.',
      ],
    },
  ],
  Gemini: [
    {
      line: [
        '{N} sends nine messages and a video before {O} has answered one.',
        '{O}이 하나에 답하기도 전에 {N}은 메시지 아홉 개와 영상 하나를 보내요.',
      ],
      you: [
        'send nine messages and a video before I answer one',
        '내가 하나에 답하기도 전에 메시지 아홉 개랑 영상 하나를 보낸대',
      ],
      tell: [
        'Nine messages is {N} in a good mood. One with a period at the end isn’t.',
        '아홉 통이면 {N} 기분이 좋은 날이에요. 마침표 찍힌 한 통이면 아니고요.',
      ],
    },
    {
      line: [
        '{N} is in three chats at once and answers in the wrong one.',
        '{N}은 대화방 세 개를 한꺼번에 쓰다가 엉뚱한 방에 답해요.',
      ],
      you: [
        'are in three chats at once and answer in the wrong one',
        '대화방 세 개를 한꺼번에 쓰다가 엉뚱한 방에 답한대',
      ],
      tell: [
        'When {N} gets the chat right and sends one line, ask.',
        '{N}이 방도 안 틀리고 한 줄만 보내면, 물어보세요.',
      ],
    },
    {
      line: [
        '{N} starts a message, calls halfway through, and keeps typing.',
        '{N}은 쓰다 말고 전화해요. 통화하면서도 계속 쓰고 있고요.',
      ],
      you: [
        'start a message, call me halfway through and keep typing',
        '쓰다 말고 전화하고 통화하면서도 계속 쓴대',
      ],
      tell: [
        'If {N} has nothing to add, ask twice.',
        '{N}이 덧붙일 말이 없다고 하면, 두 번 물어보세요.',
      ],
    },
    {
      line: [
        '{N} sends a link, a photo and a question, all about different things.',
        '{N}은 링크랑 사진이랑 질문을 보내요. 셋 다 다른 얘기예요.',
      ],
      you: [
        'send a link, a photo and a question, all about different things',
        '링크랑 사진이랑 질문을 보내는데 셋 다 다른 얘기래',
      ],
      tell: [
        'If {N} stays on one topic all day, that topic matters.',
        '{N}이 하루 종일 한 가지 얘기만 하면, 그게 중요한 얘기예요.',
      ],
    },
    {
      late: true,
      line: [
        '{N} answers a message from Tuesday as if it just came in.',
        '{N}은 화요일에 온 메시지에 방금 온 것처럼 답해요.',
      ],
      you: [
        'answer a message from Tuesday as if it just came in',
        '화요일에 온 메시지에 방금 온 것처럼 답한대',
      ],
      tell: ['If {N} writes, “Noted,” call.', '{N}이 “확인”이라고만 쓰면, 전화해 보세요.'],
    },
  ],
  Cancer: [
    {
      late: true,
      line: [
        '{N} reads it right away and answers after dinner, because it mattered.',
        '{N}은 바로 읽고 저녁을 먹고 나서 답해요. 중요한 말이라서요.',
      ],
      you: [
        'read it right away and answer after dinner, because it mattered',
        '바로 읽고 저녁 먹고 나서 답하는데, 중요한 말이라서 그렇대',
      ],
      tell: [
        'A quick “It’s fine” from {N} is the one to ask about.',
        '{N}이 바로 “괜찮아”라고 답하면, 그때는 한 번 더 물어보세요.',
      ],
    },
    {
      line: [
        '{N} still has the first message {O} ever sent.',
        '{N}은 {O}이 처음 보낸 메시지를 아직 갖고 있어요.',
      ],
      you: [
        'still have the first message I ever sent you',
        '내가 처음 보낸 메시지를 아직 갖고 있대',
      ],
      tell: [
        'If {N} asks, “Did you mean that?” call.',
        '{N}이 “그 말 진심이야?” 하고 물으면, 전화해 보세요.',
      ],
    },
    {
      line: [
        '{N} wants a text when {O} gets there, every time.',
        '{N}은 {O}이 도착하면 꼭 문자하라고 해요. 매번요.',
      ],
      you: ['want a text when I get there, every time', '도착하면 꼭 문자하라고 한대, 매번'],
      tell: [
        'If {N} forgets to ask for that text, something is on {N}’s mind.',
        '{N}이 “도착하면 문자해”라는 말을 깜빡하면, 마음에 걸리는 게 있는 거예요.',
      ],
    },
    {
      line: [
        '{N} asks whether {O} has eaten before asking anything else.',
        '{N}은 무엇보다 먼저 {O}이 밥을 먹었는지 물어요.',
      ],
      you: [
        'ask whether I’ve eaten before you ask anything else',
        '무엇보다 먼저 밥 먹었냐고 묻는대',
      ],
      tell: [
        'If {N} doesn’t ask what you ate, ask what’s wrong.',
        '{N}이 밥 얘기를 안 꺼내면, 무슨 일이냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} says good night every night, even after a bad day.',
        '{N}은 힘든 날에도 잘 자라는 말은 꼭 보내요.',
      ],
      you: [
        'wish me good night every night, even after a bad day',
        '힘든 날에도 잘 자라는 말은 꼭 보낸대',
      ],
      tell: [
        'No good-night text from {N}? Send yours first.',
        '{N}에게서 잘 자라는 말이 안 오면, 먼저 보내세요.',
      ],
    },
  ],
  Leo: [
    {
      line: [
        '{N} sends a voice memo, and it has a good ending.',
        '{N}은 음성 메시지를 보내요. 마무리가 멋져요.',
      ],
      you: [
        'send voice memos, and they have good endings',
        '음성 메시지를 보내는데 마무리가 멋지대',
      ],
      tell: [
        'If {N} types instead of sending a voice memo, ask what happened.',
        '{N}이 음성 메시지 대신 글자로 보내면, 무슨 일이냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} tells it better than it happened, with photos.',
        '{N}은 있었던 일보다 더 재밌게 얘기해요. 사진까지 붙여서요.',
      ],
      you: [
        'tell it better than it happened, with photos',
        '있었던 일보다 더 재밌게 얘기한대, 사진까지 붙여서',
      ],
      tell: [
        'If {N} says, “Nothing much,” ask again.',
        '{N}이 “별거 없었어” 하면, 한 번 더 물어보세요.',
      ],
    },
    {
      line: [
        '{N} puts three exclamation points where others put one.',
        '{N}은 남들이 느낌표 하나 찍을 데에 세 개를 찍어요.',
      ],
      you: [
        'put three exclamation points where others put one',
        '남들이 느낌표 하나 찍을 데에 세 개를 찍는대',
      ],
      tell: [
        'No exclamation points? Ask {N} about the day.',
        '느낌표가 하나도 없으면, {N}에게 오늘 어땠냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} picks the photo where everybody looks good and sends that one.',
        '{N}은 다들 잘 나온 사진을 골라서 보내요.',
      ],
      you: [
        'pick the photo where everybody looks good and send that one',
        '다들 잘 나온 사진을 골라서 보낸대',
      ],
      tell: [
        'No photo from the party? Ask {N} how it was.',
        '모임에 다녀온 {N}에게서 사진이 안 오면, 어땠냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} opens with “You won’t believe this,” and it’s true.',
        '{N}은 “너 이거 안 믿을걸”로 시작해요. 정말 못 믿을 얘기고요.',
      ],
      you: [
        'open with “you won’t believe this,” and it’s true',
        '“너 이거 안 믿을걸”로 시작하는데 정말 못 믿을 얘기래',
      ],
      tell: [
        'If {N} tells it in one line, ask for the long version.',
        '{N}이 한 줄로 끝내면, 긴 얘기로 해 달라고 하세요.',
      ],
    },
  ],
  Virgo: [
    {
      line: [
        '{N} sends a second message to fix the typo in the first.',
        '{N}은 오타를 고치는 메시지를 한 통 더 보내요.',
      ],
      you: [
        'send a second message to fix the typo in the first',
        '오타를 고치는 메시지를 한 통 더 보낸대',
      ],
      tell: [
        'If {N} leaves a typo standing, ask what’s up.',
        '{N}이 오타를 안 고치고 두면, 무슨 일 있냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} answers all three questions, in order.',
        '{N}은 질문 세 개에 차례대로 전부 답해요.',
      ],
      you: ['answer all three questions, in order', '질문 세 개에 차례대로 전부 답한대'],
      tell: [
        'If {N} skips one question, that’s the one to ask about.',
        '{N}이 질문 하나를 건너뛰면, 물어볼 건 바로 그거예요.',
      ],
    },
    {
      line: [
        '{N} sends a list, and it already has check marks on it.',
        '{N}은 목록을 보내요. 벌써 체크까지 돼 있어요.',
      ],
      you: ['send me a list that already has check marks on it', '벌써 체크까지 된 목록을 보낸대'],
      tell: [
        'If {N} says it doesn’t matter which one, it matters.',
        '{N}이 “아무거나 괜찮아” 하면, 아무거나 괜찮은 게 아니에요.',
      ],
    },
    {
      line: [
        '{N} sends the address, the parking and the weather.',
        '{N}은 주소랑 주차랑 날씨까지 보내요.',
      ],
      you: ['send me the address, the parking and the weather', '주소랑 주차랑 날씨까지 보낸대'],
      tell: [
        'If {N} writes, “Just come by whenever,” ask what happened.',
        '{N}이 “그냥 아무 때나 들러”라고 하면, 무슨 일이냐고 물어보세요.',
      ],
    },
    {
      line: [
        '{N} puts a period at the end. It isn’t personal.',
        '{N}은 문장 끝에 꼭 마침표를 찍어요. 화난 거 아니에요.',
      ],
      you: [
        'put a period at the end, and it isn’t personal',
        '끝에 꼭 마침표를 찍는데 화난 건 아니래',
      ],
      tell: [
        'If {N} answers half of the message, ask about the other half.',
        '{N}이 메시지의 반에만 답하면, 나머지 반을 물어보세요.',
      ],
    },
  ],
  Libra: [
    {
      line: [
        '{N} writes, “Totally.” Two minutes later: “But I get their side, too.”',
        '{N}은 “완전 그렇지”라고 써요. 이 분 뒤에 한 통 더 와요. “근데 그쪽 마음도 알겠어.”',
      ],
      you: [
        'text “totally” and then “but I get their side, too”',
        '“완전 그렇지” 하고 나서 “근데 그쪽 마음도 알겠어”라고 보낸대',
      ],
      tell: [
        '{N} always sends two answers. When only one comes, ask.',
        '{N}은 늘 답장을 두 번 해요. 한 번만 오면 물어보세요.',
      ],
    },
    {
      line: [
        '{N} types, “Where do you want to eat?” and already has two places in mind.',
        '{N}은 “어디서 먹을까?”라고 물어요. 생각해 둔 곳이 벌써 두 군데 있고요.',
      ],
      you: [
        'ask me where I want to eat and already have two places in mind',
        '어디서 먹을지 물어보면서 벌써 두 군데를 생각해 뒀대',
      ],
      tell: ['If {N} writes, “You decide,” call.', '{N}이 “네가 정해”라고 하면, 전화해 보세요.'],
    },
    {
      line: [
        '{N} writes three versions and sends the nicest one.',
        '{N}은 세 번 고쳐 쓰고 제일 다정한 걸 보내요.',
      ],
      you: [
        'write three versions and send me the nicest one',
        '세 번 고쳐 쓰고 제일 다정한 걸 보낸대',
      ],
      tell: ['When {N} is extra polite, ask.', '{N}이 유난히 예의를 차리면, 물어보세요.'],
    },
    {
      line: [
        '{N} adds, “if that works for you,” even to a thank-you.',
        '{N}은 고맙다는 말에도 “너 괜찮으면”을 붙여요.',
      ],
      you: [
        'add “if that works for you,” even to a thank-you',
        '고맙다는 말에도 “너 괜찮으면”을 붙인대',
      ],
      tell: ['If {N} stops saying please, ask.', '{N}이 “혹시 괜찮으면”을 빼먹으면, 물어보세요.'],
    },
    {
      line: [
        '{N} sends two photos and asks, “This one or that one?”',
        '{N}은 사진 두 장을 보내고 “이거? 저거?” 하고 물어요.',
      ],
      you: [
        'send me two photos and ask, “this one or that one?”',
        '사진 두 장을 보내고 “이거? 저거?” 하고 묻는대',
      ],
      tell: [
        'If {N} picks without asking you, ask about it.',
        '{N}이 안 묻고 혼자 고르면, 왜 그랬는지 물어보세요.',
      ],
    },
  ],
  Scorpio: [
    {
      asks: true,
      line: [
        '{N} answers with one question, the one {O} was hoping to skip.',
        '{N}은 질문 하나로 답해요. 하필 {O}이 넘어가고 싶던 그 질문으로요.',
      ],
      you: [
        'answer with one question, the one I was hoping to skip',
        '질문 하나로 답하는데, 하필 내가 넘어가고 싶던 그 질문이래',
      ],
      tell: [
        'When {N} stops asking questions, ask one.',
        '{N}이 질문을 안 하기 시작하면, 이번엔 먼저 물어보세요.',
      ],
    },
    {
      line: [
        '{N} reads the message, then reads it again for what’s missing.',
        '{N}은 메시지를 읽고, 빠진 말이 뭔지 한 번 더 읽어요.',
      ],
      you: [
        'read my message twice, the second time for what’s missing',
        '내 메시지를 두 번 읽는데, 두 번째는 빠진 말을 찾느라 그렇대',
      ],
      tell: [
        '“Okay” from {N} means there’s a second page. Ask for it.',
        '{N}의 “알았어” 뒤에는 할 말이 한 장 더 있어요. 물어보세요.',
      ],
    },
    {
      line: [
        '{N} remembers what {O} wrote in March, word for word.',
        '{N}은 {O}이 삼월에 쓴 말을 그대로 기억해요.',
      ],
      you: ['remember what I wrote in March, word for word', '내가 삼월에 쓴 말을 그대로 기억한대'],
      tell: [
        'If {N} has been quiet all day, write first.',
        '{N}이 하루 종일 조용하면, 먼저 말을 거세요.',
      ],
    },
    {
      line: [
        '{N} saves the important thing for last, after “good night.”',
        '{N}은 제일 중요한 말을 맨 끝에 해요. “잘 자” 다음에요.',
      ],
      you: [
        'save the important thing for last, after “good night”',
        '제일 중요한 말은 맨 끝에, “잘 자” 다음에 한대',
      ],
      tell: [
        'If nothing comes after the “good night,” ask {N}.',
        '“잘 자” 다음에 아무것도 안 오면, {N}에게 물어보세요.',
      ],
    },
    {
      line: [
        '{N} writes little, and no word is there by accident.',
        '{N}은 짧게 써요. 대신 한 마디도 그냥 쓴 게 없어요.',
      ],
      you: [
        'write little, and no word is there by accident',
        '짧게 쓰는데 한 마디도 그냥 쓴 게 없대',
      ],
      tell: [
        'If {N} suddenly explains a lot, listen closely.',
        '{N}의 말이 갑자기 길어지면, 잘 들어 보세요.',
      ],
    },
  ],
  Sagittarius: [
    {
      line: [
        '{N} sends five in a row. The fifth is the point.',
        '{N}은 다섯 개를 연달아 보내요. 다섯 번째가 본론이에요.',
      ],
      you: [
        'send five in a row and the fifth is the point',
        '다섯 개를 연달아 보내는데 다섯 번째가 본론이래',
      ],
      tell: [
        'Five in a row means {N} is fine. None until evening means ask.',
        '다섯 개가 연달아 오면 {N}은 괜찮아요. 저녁까지 하나도 없으면 물어보세요.',
      ],
    },
    {
      line: [
        '{N} answers from somewhere else, with a photo of it.',
        '{N}은 늘 어딘가 다른 데서 답해요. 거기 사진이랑 같이요.',
      ],
      you: [
        'answer from somewhere else, with a photo of it',
        '늘 어딘가 다른 데서 답한대, 거기 사진이랑 같이',
      ],
      tell: [
        'No photo for two days? Ask {N} where the next trip goes.',
        '이틀째 사진이 없으면, {N}에게 다음엔 어디 가냐고 물어보세요.',
      ],
    },
    {
      line: ['{N} skips hello and sends the plan.', '{N}은 인사를 건너뛰고 계획부터 보내요.'],
      you: ['skip hello and send the plan', '인사를 건너뛰고 계획부터 보낸대'],
      tell: [
        'If {N} says hello first, something happened.',
        '{N}이 인사부터 하면, 무슨 일이 있는 거예요.',
      ],
    },
    {
      line: [
        '{N} sends, “Guess where I am,” and no other clue.',
        '{N}은 “나 지금 어디게?”만 보내요. 힌트는 없고요.',
      ],
      you: ['send “guess where I am” and no other clue', '“나 지금 어디게?”만 보내고 힌트는 없대'],
      tell: [
        'If {N} just tells you where, ask what happened.',
        '{N}이 어딘지 바로 말해 주면, 무슨 일이냐고 물어보세요.',
      ],
    },
    {
      late: true,
      line: [
        '{N} answers on Monday what {O} asked on Friday, with a great story.',
        '{N}은 {O}이 금요일에 물은 걸 월요일에 답해요. 재밌는 얘기랑 같이요.',
      ],
      you: [
        'answer on Monday what I asked on Friday, with a great story',
        '내가 금요일에 물은 걸 월요일에 답하는데 재밌는 얘기랑 같이 온대',
      ],
      tell: [
        'If the answer comes without a story, ask {N} for one.',
        '{N}의 답에 얘기가 안 붙어 있으면, 하나 해 달라고 하세요.',
      ],
    },
  ],
  Capricorn: [
    {
      line: [
        '{N} writes “ok,” and it’s already done.',
        '{N}은 “ㅇㅇ”이라고 써요. 일은 벌써 끝나 있고요.',
      ],
      you: ['write “ok” and it’s already done', '“ㅇㅇ”이라고 쓰는데 일은 벌써 끝나 있대'],
      tell: [
        '“ok” from {N} is good. “OK.” isn’t.',
        '{N}의 “ㅇㅇ”은 좋은 거예요. “네.”는 아니고요.',
      ],
    },
    {
      line: [
        '{N} answers in one line, with the time and the address.',
        '{N}은 한 줄로 답해요. 시간과 주소까지 다 들어 있어요.',
      ],
      you: [
        'answer in one line, with the time and the address',
        '한 줄로 답하는데 시간이랑 주소까지 다 들어 있대',
      ],
      tell: ['If {N} writes, “We’ll see,” ask.', '{N}이 “상황 보고”라고 하면, 물어보세요.'],
    },
    {
      line: ['{N} sends a calendar invite for lunch.', '{N}은 점심 약속도 캘린더 초대로 보내요.'],
      you: ['send me a calendar invite for lunch', '점심 약속도 캘린더 초대로 보낸대'],
      tell: [
        'If {N} says, “Whenever,” ask what’s going on.',
        '{N}이 “아무 때나” 하면, 무슨 일 있냐고 물어보세요.',
      ],
    },
    {
      late: true,
      line: [
        '{N} answers everything in one go at the end of the day.',
        '{N}은 하루가 끝날 때 한꺼번에 다 답해요.',
      ],
      you: [
        'answer everything in one go at the end of the day',
        '하루가 끝날 때 한꺼번에 다 답한대',
      ],
      tell: [
        'If the day ends without an answer from {N}, call.',
        '하루가 끝나도 {N}의 답이 없으면, 전화해 보세요.',
      ],
    },
    {
      line: [
        '{N} texts, “Here,” and is five minutes early.',
        '{N}은 “도착”이라고 보내요. 그것도 오 분 일찍요.',
      ],
      you: [
        'text me “here” and you’re five minutes early',
        '“도착”이라고 보내는데 그것도 오 분 일찍이래',
      ],
      tell: [
        'If {N} is late, don’t ask why. Ask what happened.',
        '{N}이 늦으면, 왜 늦었냐 말고 무슨 일이냐고 물어보세요.',
      ],
    },
  ],
  Aquarius: [
    {
      line: [
        '{N} answers with an article instead of a yes.',
        '{N}은 “그래” 대신 기사 링크로 답해요.',
      ],
      you: ['answer with an article instead of a yes', '“그래” 대신 기사 링크로 답한대'],
      tell: [
        'When the odd articles from {N} stop, call.',
        '{N}이 보내던 엉뚱한 기사 링크가 끊기면, 전화해 보세요.',
      ],
    },
    {
      late: true,
      line: [
        '{N} disappears for a day and comes back with a better idea.',
        '{N}은 하루 사라졌다가 더 좋은 생각을 들고 돌아와요.',
      ],
      you: [
        'disappear for a day and come back with a better idea',
        '하루 사라졌다가 더 좋은 생각을 들고 돌아온대',
      ],
      tell: [
        'One quiet day is normal for {N}. After three days, ask.',
        '{N}이 하루 조용한 건 보통이에요. 사흘이면 물어보세요.',
      ],
    },
    {
      line: [
        '{N} answers with one picture, and {O} gets it a day later.',
        '{N}은 그림 한 장으로 답해요. {O}은 하루 지나서야 무슨 뜻인지 알고요.',
      ],
      you: [
        'answer with one picture, and I get it a day later',
        '그림 한 장으로 답하는데 나는 하루 지나서야 알아듣는대',
      ],
      tell: [
        'If {N} explains the joke, something’s wrong.',
        '{N}이 농담을 설명하기 시작하면, 뭔가 있는 거예요.',
      ],
    },
    {
      late: true,
      line: [
        '{N} answers a question {O} asked in the spring.',
        '{N}은 {O}이 봄에 물어본 걸 이제 답해요.',
      ],
      you: ['answer a question I asked in the spring', '내가 봄에 물어본 걸 이제 답한대'],
      tell: [
        'If {N} says, “You’re right,” and nothing else, ask.',
        '{N}이 “네 말이 맞아”라고만 하면, 물어보세요.',
      ],
    },
    {
      line: [
        '{N} sends a voice memo that starts in the middle.',
        '{N}은 중간부터 시작하는 음성 메시지를 보내요.',
      ],
      you: [
        'send me voice memos that start in the middle',
        '중간부터 시작하는 음성 메시지를 보낸대',
      ],
      tell: [
        'If {N} starts with “How are you,” something’s going on.',
        '{N}이 “잘 지내?”로 시작하면, 무슨 일이 있는 거예요.',
      ],
    },
  ],
  Pisces: [
    {
      line: [
        '{N} types, deletes, types, and sends a song.',
        '{N}은 썼다가 지우고, 다시 쓰다가 노래를 보내요.',
      ],
      you: ['type, delete, type and then send a song', '썼다가 지우고 다시 쓰다가 노래를 보낸대'],
      tell: [
        'If {N} sends a thumbs-up instead of a song, ask.',
        '{N}이 노래 대신 엄지 하나만 보내면, 물어보세요.',
      ],
    },
    {
      line: [
        '{N} answers what {O} meant, not what {O} wrote.',
        '{N}은 {O}이 쓴 말 말고 하려던 말에 답해요.',
      ],
      you: ['answer what I meant, not what I wrote', '내가 쓴 말 말고 하려던 말에 답한대'],
      tell: ['If {N} answers word for word, ask.', '{N}이 쓴 말 그대로에만 답하면, 물어보세요.'],
    },
    {
      line: [
        '{N} sends a moon and a wave and no words.',
        '{N}은 달이랑 파도만 보내요. 글자는 없고요.',
      ],
      you: ['send a moon and a wave and no words', '글자는 없이 달이랑 파도만 보낸대'],
      tell: [
        'If {N} writes a whole sentence, read it twice.',
        '{N}이 문장을 끝까지 다 쓰면, 두 번 읽어 보세요.',
      ],
    },
    {
      line: [
        '{N} sends a photo of the clouds and not a word about dinner.',
        '{N}은 구름 사진을 보내요. 저녁 얘기는 한마디도 없고요.',
      ],
      you: [
        'send me a photo of the clouds and not a word about dinner',
        '구름 사진을 보내는데 저녁 얘기는 한마디도 없대',
      ],
      tell: ['If {N} sends only the shopping list, ask.', '{N}이 장 볼 목록만 보내면, 물어보세요.'],
    },
    {
      line: ['{N} records the rain and sends it.', '{N}은 빗소리를 녹음해서 보내요.'],
      you: ['record the rain and send it to me', '빗소리를 녹음해서 보낸대'],
      tell: [
        'If {N} sends only the facts, ask how the day was.',
        '{N}이 사실만 적어 보내면, 오늘 어땠냐고 물어보세요.',
      ],
    },
  ],
}

/** Two people with one kitchen do not answer each other after dinner by phone. */
export const PHONES_MARRIED: Partial<Record<Sign, Phone>> = {
  Cancer: {
    line: [
      '{N} reads it right away and answers in the kitchen that night, because it mattered.',
      '{N}은 바로 읽고, 그날 밤 부엌에서 답해요. 중요한 말이라서요.',
    ],
    you: [
      'read it right away and answer in the kitchen that night, because it mattered',
      '바로 읽고 그날 밤 부엌에서 답하는데, 중요한 말이라서 그렇대',
    ],
    tell: PHONES.Cancer[0].tell,
  },
}

/** When the report opens with "says nothing", a loud phone needs the bridge between the two. */
export const LOUD_PHONES: Partial<Record<Sign, Row>> = {
  Gemini: [
    'On a normal day {N} sends nine messages and a video. In an argument, nothing.',
    '보통 날 {N}은 메시지 아홉 개와 영상 하나를 보내요. 다툴 때는 하나도 안 보내고요.',
  ],
  Leo: [
    'On a normal day {N} sends a voice memo with a good ending. In an argument, nothing.',
    '보통 날 {N}은 마무리가 멋진 음성 메시지를 보내요. 다툴 때는 아무것도 없고요.',
  ],
  Sagittarius: [
    'On a normal day {N} sends five in a row, and the fifth is the point. In an argument, nothing.',
    '보통 날 {N}은 다섯 개를 연달아 보내고, 다섯 번째가 본론이에요. 다툴 때는 하나도 없고요.',
  ],
}

/** Both have Mercury in the same sign: one line about the two of them. */
export const PHONES_SAME: Readonly<Record<Sign, Row>> = {
  Aries: [
    'You two settle a weekend in six words. Anybody else would need a call.',
    '두 분은 주말 계획을 여섯 마디로 끝내요. 남들 같으면 전화를 해야 하는데요.',
  ],
  Taurus: [
    'You both answer the next day. Nobody minds, because the answer is real.',
    '둘 다 다음 날 답해요. 제대로 된 답이라 아무도 서운해하지 않아요.',
  ],
  Gemini: [
    'You both type at once. Forty messages later nobody has answered the question.',
    '둘이 동시에 써요. 마흔 통이 오간 뒤에도 그 질문에는 아무도 답을 안 했어요.',
  ],
  Cancer: [
    'You both read it right away, and both wait for the right moment to answer.',
    '둘 다 바로 읽고, 둘 다 답하기 좋은 때를 기다려요.',
  ],
  Leo: [
    'Two voice memos cross each other, and both have a good ending.',
    '음성 메시지 두 개가 동시에 엇갈려요. 둘 다 마무리가 멋지고요.',
  ],
  Virgo: [
    'You both send a second message to fix a typo. Nobody else would have seen it.',
    '둘 다 오타를 고치는 메시지를 한 통 더 보내요. 남들은 봐도 몰랐을 오타예요.',
  ],
  Libra: [
    '“Where do you want to eat?” “Wherever you like.” You two can do this until the kitchen closes.',
    '“어디서 먹을까?” “너 좋은 데로.” 식당 문 닫을 때까지 이럴 수 있어요.',
  ],
  Scorpio: [
    'You both answer a question with a question, and both know exactly why.',
    '둘 다 질문에 질문으로 답해요. 왜 그러는지도 둘 다 알고요.',
  ],
  Sagittarius: [
    'Five messages each, all at once. Both points are in there somewhere.',
    '다섯 통씩 한꺼번에 오가요. 본론 두 개가 그 안 어딘가에 있어요.',
  ],
  Capricorn: [
    '“ok.” “ok.” And the whole weekend is planned.',
    '“ㅇㅇ.” “ㅇㅇ.” 이걸로 주말 계획이 끝나요.',
  ],
  Aquarius: [
    'You send each other articles nobody else would finish.',
    '남들은 끝까지 안 읽을 기사를 서로 보내요.',
  ],
  Pisces: [
    'You both typed something long, deleted it, and sent the same song.',
    '둘 다 길게 썼다가 지우고, 같은 노래를 보냈어요.',
  ],
}

/** The same when one of the two, or both, hate to wait. */
export const PHONES_SAME_SOON: Partial<Record<Sign, Readonly<Record<'one' | 'both', Row>>>> = {
  Taurus: {
    one: [
      'You both answer the next day, even the one who hates to wait.',
      '둘 다 다음 날 답해요. 기다리기 싫어하는 사람까지요.',
    ],
    both: [
      'You both hate to wait, and you both answer the next day.',
      '둘 다 기다리는 건 싫어하면서, 답은 둘 다 다음 날 해요.',
    ],
  },
  Cancer: {
    one: [
      'You both still have the first message the other one sent.',
      '둘 다 상대가 처음 보낸 메시지를 아직 갖고 있어요.',
    ],
    both: [
      'You both still have the first message the other one sent.',
      '둘 다 상대가 처음 보낸 메시지를 아직 갖고 있어요.',
    ],
  },
}
