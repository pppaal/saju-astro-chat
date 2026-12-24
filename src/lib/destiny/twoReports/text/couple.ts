/**
 * Texts for a reader who has a partner. The scene of the night out, twelve times, one for each animal of
 * the birth day. The animal and its manner are old rules; the evenings and the questions are our examples.
 */
import type { Bi } from '../types'
import type { DayKind } from '../facts/dates'
import { b } from '../words'

export interface CoupleWords {
  /** Scene of the night out. */
  headline: Bi
  text: Bi
  say: Bi
  sign: { lead: Bi; rest: Bi }
  /** The part about the two of you. */
  part: Bi
  trips: Bi
  works: Bi
}

export const COUPLES: Readonly<Record<string, CoupleWords>> = {
  子: {
    headline: b('The jokes come before the menu.', '메뉴보다 농담이 먼저 와요.'),
    text: b(
      'You laugh for an hour, and nobody says anything serious. Between two jokes, ask this:',
      '한 시간을 웃는데 진지한 얘기는 아무도 안 해요. 농담 사이에 이렇게 물어보세요.'
    ),
    say: b('"What do you want more of this year?"', '"올해 뭘 더 하고 싶어?"'),
    sign: {
      lead: b('Listen for the answer that is not a joke.', '농담이 아닌 대답을 들어 보세요.'),
      rest: b(
        "When it comes, don't make a better joke. Ask how you can help.",
        '나오면 농담으로 받지 말고, 뭘 도와주면 되는지 물어보세요.'
      ),
    },
    part: b(
      'You two are fun. Say one serious thing a week.',
      '둘이 있으면 재미있어요. 일주일에 한 번은 진지한 말도 하세요.'
    ),
    trips: b(
      'A joke lands in the wrong place, and both of you laugh it away.',
      '농담이 엉뚱한 데를 찌르는데 둘 다 웃어넘겨요.'
    ),
    works: b(
      'Say "that one hurt" the same evening, and leave it there.',
      '"그건 좀 아팠어" 한마디를 그날 저녁에 하세요.'
    ),
  },
  丑: {
    headline: b('Ten quiet minutes, and that is fine.', '10분 동안 말이 없어도 괜찮아요.'),
    text: b(
      'The food is ordered, and neither of you talks. Wait a little longer than feels normal. Then ask:',
      '음식은 시켰고, 둘 다 말이 없어요. 평소보다 조금만 더 기다렸다가 물어보세요.'
    ),
    say: b('"What was the best part of your week?"', '"이번 주에 뭐가 제일 좋았어?"'),
    sign: {
      lead: b('Look for the second sentence.', '두 번째 문장을 기다리세요.'),
      rest: b(
        'The first one is short. The second one is the one you came for.',
        '첫 문장은 짧아요. 들으러 온 얘기는 두 번째에 나와요.'
      ),
    },
    part: b(
      'One of you needs time to answer. Give it a day.',
      '한 사람은 대답할 시간이 필요해요. 하루를 주세요.'
    ),
    trips: b(
      'One goes quiet, and the other fills the gap with five more questions.',
      '한 사람이 조용해지면 다른 사람이 질문을 다섯 개 더 해요.'
    ),
    works: b(
      'Ask in the evening, and say you would like to hear it tomorrow.',
      '저녁에 물어보고, 답은 내일 듣겠다고 하세요.'
    ),
  },
  寅: {
    headline: b('Tonight the other one plans.', '오늘은 평소에 안 정하던 사람이 정해요.'),
    text: b(
      'Usually the same person books the table. This time swap, and say nothing about the choice. Ask:',
      '늘 같은 사람이 예약하죠. 이번엔 바꿔 보고, 고른 곳에 대해선 아무 말도 하지 마세요. 이렇게 물어보세요.'
    ),
    say: b('"What should I stop doing for you?"', '"내가 대신 안 해 줘도 되는 게 뭐야?"'),
    sign: {
      lead: b('Look for relief.', '한결 편해하는지 보세요.'),
      rest: b(
        'If there is a fast answer, it has been waiting for a while.',
        '대답이 바로 나오면 오래 기다린 말이에요.'
      ),
    },
    part: b(
      'One of you runs everything. Hand half of it over.',
      '한 사람이 다 맡고 있어요. 절반을 넘기세요.'
    ),
    trips: b(
      'One decides, the other goes along, and the bill comes a month later.',
      '한 사람이 정하고 다른 사람은 따르다가, 한 달 뒤에 서운함이 나와요.'
    ),
    works: b(
      'Split the week: three evenings each, and Sunday is open.',
      '일주일을 나누세요. 사흘씩 정하고 일요일은 비워 두고요.'
    ),
  },
  卯: {
    headline: b('"I don\'t mind" is not an answer.', '"난 다 괜찮아"는 대답이 아니에요.'),
    text: b(
      'Both of you are being nice about where to eat. After the third "you choose," ask this:',
      '어디서 먹을지 둘 다 양보만 해요. "네가 골라"가 세 번째 나오면 이렇게 물어보세요.'
    ),
    say: b('"If I weren\'t here, what would you order?"', '"나 없으면 뭐 시킬 거야?"'),
    sign: {
      lead: b('Look for a quick, real wish.', '바로 나오는 진짜 대답을 들어 보세요.'),
      rest: b('Do exactly that one, tonight.', '오늘은 그대로 하세요.'),
    },
    part: b(
      'You are both polite. Somebody has to say what they want.',
      '둘 다 배려만 해요. 누군가는 원하는 걸 말해야 해요.'
    ),
    trips: b(
      'Each of you waits for the other to say it first.',
      '서로 상대가 먼저 말하길 기다려요.'
    ),
    works: b(
      'Each says one wish before you leave the house.',
      '집을 나서기 전에 하나씩 바라는 걸 말하세요.'
    ),
  },
  辰: {
    headline: b('Two opinions, one dessert.', '의견은 둘, 디저트는 하나예요.'),
    text: b(
      'You disagree about something small, loudly and with fun. Before it turns into a contest, say:',
      '작은 일로 신나게 다른 말을 해요. 이기고 지는 일이 되기 전에 이렇게 말하세요.'
    ),
    say: b('"You decide this one. I take the next."', '"이건 네가 정해. 다음은 내가 할게."'),
    sign: {
      lead: b('Look for the smile after "you decide."', '"네가 정해" 다음에 웃는지 보세요.'),
      rest: b(
        'It means room, and that is what was missing.',
        '필요했던 건 마음대로 해도 되는 자리였어요.'
      ),
    },
    part: b(
      'You both like to decide. Take turns, out loud.',
      '둘 다 정하는 걸 좋아해요. 말로 순서를 정하세요.'
    ),
    trips: b('A small choice turns into who is right.', '작은 선택이 누가 맞느냐로 번져요.'),
    works: b(
      'Put two options on the table and let the other one choose.',
      '두 가지를 내놓고 상대가 고르게 하세요.'
    ),
  },
  巳: {
    headline: b('Something is on their mind. You can tell.', '뭔가 생각하고 있어요. 보면 알아요.'),
    text: b(
      "The answers are short tonight. Don't guess. After the main course, ask once:",
      '오늘은 대답이 짧아요. 넘겨짚지 말고, 밥을 다 먹고 한 번만 물어보세요.'
    ),
    say: b(
      '"Is there something I should know, or do you want to tell me later?"',
      '"내가 알아야 할 게 있어? 아니면 나중에 말해 줄래?"'
    ),
    sign: {
      lead: b('"Later" is a good answer.', '"나중에"도 좋은 대답이에요.'),
      rest: b(
        "Say okay, mean it, and don't bring it up again tonight.",
        '알겠다고 하고, 오늘은 다시 꺼내지 마세요.'
      ),
    },
    part: b('One of you keeps it in too long.', '한 사람이 너무 오래 담아 둬요.'),
    trips: b(
      'One notices the silence, guesses the reason, and guesses wrong.',
      '조용한 이유를 혼자 짐작하는데, 그 짐작이 틀려요.'
    ),
    works: b(
      'Ask once, then leave the door open for three days.',
      '한 번만 묻고, 사흘은 기다려 주세요.'
    ),
  },
  午: {
    headline: b('Just two chairs this time.', '이번엔 의자가 두 개뿐이에요.'),
    text: b(
      'No friends, no group, no "let\'s see who is around." When it gets quiet, ask:',
      '친구도 모임도 없이 둘만 나와요. 조용해지면 이렇게 물어보세요.'
    ),
    say: b(
      '"When did we last do something for the first time?"',
      '"우리 처음 해 본 게 마지막으로 언제였지?"'
    ),
    sign: {
      lead: b('See if you both think of the same evening.', '둘이 같은 날을 떠올리는지 보세요.'),
      rest: b(
        'If not, plan the next first time before you pay.',
        '다르면 계산하기 전에 다음 "처음"을 정하세요.'
      ),
    },
    part: b(
      'You are great in a crowd. Book time without one.',
      '여럿이 있을 땐 최고예요. 둘만의 시간도 잡으세요.'
    ),
    trips: b(
      'Every free evening has six other people in it.',
      '빈 저녁마다 다른 사람이 여섯 명 있어요.'
    ),
    works: b(
      'One evening a week without guests, and nobody has to be funny.',
      '일주일에 하루는 손님 없이, 웃기지 않아도 되는 저녁으로 하세요.'
    ),
  },
  未: {
    headline: b('"Is this good for you too?"', '"너도 정말 괜찮아?"'),
    text: b(
      'One of you has picked the place the other one likes, again. Notice it, and say:',
      '이번에도 한 사람이 상대가 좋아하는 곳을 골랐어요. 알아채고 이렇게 말하세요.'
    ),
    say: b(
      '"Next time we go where you want. Where is that?"',
      '"다음엔 네가 가고 싶은 데로 가자. 어디야?"'
    ),
    sign: {
      lead: b(
        'Wait past the first "I\'m fine with anything."',
        '첫 "난 아무 데나 좋아"에서 멈추지 마세요.'
      ),
      rest: b(
        'The real place comes after you ask again.',
        '한 번 더 물으면 진짜 가고 싶은 데가 나와요.'
      ),
    },
    part: b('One of you says "it\'s fine" too often.', '한 사람이 "괜찮아"를 너무 자주 해요.'),
    trips: b(
      'You hear about it three weeks later, together with four other things.',
      '3주 뒤에 다른 네 가지와 한꺼번에 듣게 돼요.'
    ),
    works: b(
      'Ask twice, and thank them for the honest answer.',
      '두 번 묻고, 솔직하게 말해 줘서 고맙다고 하세요.'
    ),
  },
  申: {
    headline: b('Nobody has to win tonight.', '오늘은 아무도 안 이겨도 돼요.'),
    text: b(
      'Trivia, bowling, the shortest way there: you two compete over everything. Lose one on purpose and ask:',
      '퀴즈든 볼링이든 지름길이든, 둘은 뭐든 겨뤄요. 하나는 일부러 지고 이렇게 물어보세요.'
    ),
    say: b('"What am I still bad at?"', '"내가 아직도 못하는 게 뭐야?"'),
    sign: {
      lead: b('Look for a kind answer.', '다정한 대답인지 보세요.'),
      rest: b(
        'If it is funny and kind at once, you two are doing well.',
        '웃기면서 다정하면 둘은 잘 지내고 있는 거예요.'
      ),
    },
    part: b('You are both quick. Listen to the end.', '둘 다 말이 빨라요. 끝까지 들어 주세요.'),
    trips: b(
      'One explains, the other corrects, and dinner gets cold.',
      '한 사람이 설명하고, 한 사람이 고쳐 주고, 밥은 식어요.'
    ),
    works: b(
      'The one who talks holds the spoon. The other one waits.',
      '숟가락을 든 사람만 말하기로 해 보세요. 다른 사람은 기다리고요.'
    ),
  },
  酉: {
    headline: b('The table is perfect. Leave it like that.', '식탁은 완벽해요. 그대로 두세요.'),
    text: b(
      'Somebody corrects how the other one parks, cuts or orders. Stop there and say one good thing instead:',
      '주차든 고기 굽는 법이든 한 사람이 고쳐 주기 시작해요. 거기서 멈추고 좋은 말 하나를 하세요.'
    ),
    say: b('"You did that really well this week."', '"이번 주에 그거 진짜 잘했어."'),
    sign: {
      lead: b('See if the shoulders come down.', '어깨가 풀리는지 보세요.'),
      rest: b(
        'One of you hears criticism all day. This was the first nice sentence.',
        '한 사람은 하루 종일 지적만 들었어요. 처음 듣는 좋은 말이에요.'
      ),
    },
    part: b(
      'One of you corrects, the other one stops talking.',
      '한 사람은 고쳐 주고, 한 사람은 입을 닫아요.'
    ),
    trips: b(
      'A tip about the dishes sounds like a grade.',
      '설거지 얘기가 점수 매기는 말처럼 들려요.'
    ),
    works: b(
      'Two compliments for every correction. Count them for a week.',
      '지적 하나에 칭찬 둘. 일주일만 세어 보세요.'
    ),
  },
  戌: {
    headline: b('Same place as always, one new question.', '늘 가던 집에서 새로운 질문 하나예요.'),
    text: b(
      'You could order without the menu. Do that, and then ask something you have never asked:',
      '메뉴판이 없어도 시킬 수 있는 집이에요. 시켜 놓고 한 번도 안 물어본 걸 물어보세요.'
    ),
    say: b(
      '"What would you change about our weeks?"',
      '"우리 일주일에서 하나 바꾼다면 뭘 바꿀래?"'
    ),
    sign: {
      lead: b('Look for something small.', '작은 대답이 나오는지 보세요.'),
      rest: b('Small means it can start on Monday.', '작으면 월요일부터 할 수 있어요.'),
    },
    part: b('It runs so smoothly that nobody asks anymore.', '너무 잘 굴러가서 서로 안 물어봐요.'),
    trips: b(
      'Weeks go by, and all you talked about was the shopping list.',
      '몇 주가 지났는데 장 볼 얘기만 했어요.'
    ),
    works: b(
      'Keep the routine and change one evening a month.',
      '하던 대로 하되, 한 달에 하루 저녁만 바꾸세요.'
    ),
  },
  亥: {
    headline: b('Home by nine, both happy.', '9시엔 집에, 둘 다 기분 좋게.'),
    text: b(
      'One of you would rather be on the couch. So go early, eat well, and ask on the way back:',
      '한 사람은 소파가 더 좋아요. 일찍 가서 잘 먹고, 돌아오는 길에 물어보세요.'
    ),
    say: b('"What would make our place nicer?"', '"우리 집에 뭐 하나 더 있으면 좋을까?"'),
    sign: {
      lead: b('Listen for a picture, not a price.', '가격 말고 그림이 나오는지 들어 보세요.'),
      rest: b(
        '"A lamp there" is a plan you can finish this week.',
        '"저기 스탠드 하나"면 이번 주에 끝낼 수 있어요.'
      ),
    },
    part: b(
      'One of you wants out, the other one wants home.',
      '한 사람은 나가고 싶고, 한 사람은 집이 좋아요.'
    ),
    trips: b(
      'One waits to be asked out, the other thinks staying in was the nice part.',
      '한 사람은 나가자는 말을 기다리고, 한 사람은 집에 있는 게 제일 좋았다고 생각해요.'
    ),
    works: b(
      'Agree on the time you come home before you go.',
      '나가기 전에 돌아올 시간부터 정하세요.'
    ),
  },
}

/** One day of the two of you: the order, the short line for the list, the words to say and one tip. */
export interface EveningRow {
  order: Bi
  line: Bi
  say: Bi
  detail: Bi
}
const eve = (order: Bi, line: Bi, say: Bi, detail: Bi): EveningRow => ({ order, line, say, detail })
/** {d} is "Tuesday the 21st". */
export const EVENINGS: Readonly<Record<DayKind, readonly EveningRow[]>> = {
  weekday: [
    eve(
      b('Book a table for two on {d}.', '{d}, 두 사람 자리를 예약하세요.'),
      b('Dinner at a place neither of you knows.', '둘 다 안 가 본 집에서 저녁이요.'),
      b('"I found a place we\'ve never tried. Are you in?"', '"우리 안 가 본 데를 찾았어. 갈래?"'),
      b('Each of you orders something you have never had.', '둘 다 한 번도 안 먹어 본 걸 시키세요.')
    ),
    eve(
      b('Meet halfway on {d}, and walk home.', '{d}, 중간에서 만나 걸어서 집에 오세요.'),
      b('A slow walk home together.', '둘이 천천히 걸어서 집에 오는 저녁이요.'),
      b('"Meet me halfway at six?"', '"6시에 중간에서 만날래?"'),
      b(
        'Take the long way. The good talk starts after ten minutes.',
        '돌아가는 길로 걸으세요. 좋은 얘기는 10분쯤 지나야 나와요.'
      )
    ),
    eve(
      b('See a movie on {d}, and talk after.', '{d}, 영화를 보고 얘기하세요.'),
      b('A movie, then one hour with no phones.', '영화 한 편, 그리고 휴대폰 없는 한 시간이요.'),
      b('"You pick the movie, I pick the seats."', '"영화는 네가, 자리는 내가 고를게."'),
      b('Ask which part they would cut.', '어느 장면을 빼고 싶은지 물어보세요.')
    ),
    eve(
      b('Cook something new together on {d}.', '{d}, 안 해 본 요리를 같이 하세요.'),
      b('A new recipe. One reads, one cooks.', '새 요리요. 한 사람은 읽고 한 사람은 만들어요.'),
      b('"I\'ll read, you stir."', '"내가 읽을게, 네가 저어."'),
      b('It may go wrong. Have bread in the house.', '망할 수도 있으니 빵은 사 두세요.')
    ),
  ],
  weekend: [
    eve(
      b('Take a day trip together on {d}.', '{d}, 둘이 당일 여행을 가세요.'),
      b('One hour out of town, no fixed plan.', '집에서 한 시간 거리, 정해진 계획 없이요.'),
      b('"Let\'s just go. We\'ll see where we eat."', '"일단 가자. 밥은 가다가 정하고."'),
      b(
        'Leave before ten, and tell nobody where you are.',
        '10시 전에 나서고, 어디 가는지는 아무에게도 말하지 마세요.'
      )
    ),
    eve(
      b('Go to a live show together on {d}.', '{d}, 둘이 공연을 보러 가세요.'),
      b('A live show. The other one picks the band.', '공연이요. 누구 걸 볼지는 상대가 정해요.'),
      b(
        '"You choose the band. I\'ll get the drinks."',
        '"누구 걸 볼지는 네가 골라. 마실 건 내가 살게."'
      ),
      b('Stand near the side. You can talk there.', '옆쪽에 서세요. 거기선 얘기도 돼요.')
    ),
    eve(
      b('Sleep in and go out for lunch on {d}.', '{d}, 늦잠 자고 점심을 먹으러 나가세요.'),
      b('A long lunch, in the middle of the day.', '한낮에 길게 먹는 점심이요.'),
      b('"No alarm tomorrow. I mean it."', '"내일은 알람 끄자. 진짜로."'),
      b('Order dessert first, if you like.', '먹고 싶으면 디저트부터 시키세요.')
    ),
    eve(
      b('Go back to where you met, on {d}.', '{d}, 처음 만난 곳에 다시 가 보세요.'),
      b('The place where it started.', '우리가 시작된 곳이요.'),
      b(
        '"Same table, if they still have it. I pay."',
        '"그때 그 자리 있으면 거기 앉자. 내가 살게."'
      ),
      b(
        'Each of you tells that day from your own side.',
        '그날을 각자 기억하는 대로 얘기해 보세요.'
      )
    ),
  ],
  holiday: [
    eve(
      b('Keep {d} for just the two of you.', '{d}은 둘만의 날로 하세요.'),
      b('One evening without family.', '가족 없이 보내는 하룻저녁이요.'),
      b('"We\'re not going anywhere tonight."', '"오늘은 아무 데도 안 가."'),
      b('Tell the family a day before.', '가족에겐 하루 전에 말해 두세요.')
    ),
    eve(
      b("Look at this year's photos together on {d}.", '{d}, 올해 사진을 같이 보세요.'),
      b('The photos of this year, on the couch.', '소파에서 올해 사진을 보는 저녁이요.'),
      b('"Look, you\'re laughing in this one."', '"이것 봐, 너 웃고 있어."'),
      b('Print one, and hang it in the kitchen.', '하나는 뽑아서 부엌에 붙이세요.')
    ),
  ],
}
