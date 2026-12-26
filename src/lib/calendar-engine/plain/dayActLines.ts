/**
 * What to do and what to leave, sorted by the thirteen kinds of days: [English, Korean, ...tags].
 *
 * A line stands under one kind and belongs to it: whoever reads it could name the kind. The rules for a line,
 * its needs and its effects stand in dayActWords.ts, who gets which one in dayActs.ts.
 *
 *   do     any day of the kind          good   a sun, before the ones of `do`
 *   best   the best day of the month    leave  a day that leaves the kind for another one
 *
 * `week` is for working days, `free` for weekends and holidays, `both` for either. Work has none for a day
 * off. Favors and trips have none to leave: nothing crosses them out. `rest.leave` is what to skip on a day to
 * take it easy. `any`: a sun on which no kind has a reason.
 */
import type { ActNeed, ActPart, ActRow, EffectKey } from './dayActWords'
import type { KindId } from './plainTypes'

export type LineSet = 'do' | 'good' | 'best' | 'leave'
type Line = readonly [en: string, ko: string, ...tags: (ActNeed | EffectKey)[]]
type Lines = Readonly<
  Partial<Record<LineSet, Readonly<Partial<Record<ActPart | 'both', readonly Line[]>>>>>
>

export const LINES = {
  date: {
    do: {
      week: [
        ['Eat with the one who makes you laugh.', '나를 웃게 하는 그 사람과 밥을 드세요.'],
        ['Call your favorite person. Don’t text.', '제일 좋아하는 사람에게 문자 말고 전화하세요.'],
        [
          'Compliment someone you like at dinner.',
          '저녁 먹으면서 좋아하는 사람을 칭찬하세요.',
          'late',
        ],
        ['Take a walk for two, phones in pockets.', '둘이서 걸으세요. 휴대폰은 주머니에 넣고요.'],
        ['Leave a kind note for someone you like.', '좋아하는 사람에게 다정한 쪽지를 남기세요.'],
        ['Ask how the day was, and really listen.', '하루가 어땠는지 묻고, 끝까지 들으세요.'],
        ['Let someone you like pick the movie.', '영화는 좋아하는 사람이 고르게 하세요.'],
        ['Bring one person their favorite snack.', '한 사람이 제일 좋아하는 간식을 사다 주세요.'],
      ],
      free: [
        ['Have brunch with someone you like.', '좋아하는 사람과 브런치를 드세요.', 'early'],
        ['Go out for coffee, just the two of you.', '둘이서 커피 한잔하러 가세요.', 'open'],
        ['Cook one person their favorite dish.', '한 사람이 제일 좋아하는 요리를 해 주세요.'],
        ['See an exhibit together, just you two.', '둘이서 전시를 보러 가세요.', 'open'],
        [
          'Go out with someone you like, no plan.',
          '좋아하는 사람과 계획 없이 어디든 가 보세요.',
          'grown',
        ],
        ['Laze for an hour with someone you like.', '좋아하는 사람과 한 시간 동안 그냥 쉬세요.'],
        ['Swap playlists with someone you like.', '좋아하는 사람과 듣는 노래를 바꿔 들어 보세요.'],
      ],
    },
    good: {
      week: [
        [
          'Text one person, “Want to get dinner?”',
          '한 사람에게 “저녁 같이 먹을래?” 하고 보내세요.',
          'late',
        ],
        ['Book the table you two talk about.', '둘이 말만 하던 그 식당을 예약하세요.', 'grown'],
        ['Take a photo of the two of you.', '둘이 사진을 한 장 찍으세요.'],
        ['Say yes to the movie you’d never pick.', '나라면 안 고를 영화도 같이 보자고 하세요.'],
      ],
      free: [
        [
          'Put both phones in a drawer for an hour.',
          '한 시간만 두 사람 휴대폰을 서랍에 넣어 두세요.',
        ],
        ['Hand one person a short note.', '한 사람에게 짧은 편지를 써서 직접 건네세요.'],
        ['Let your friends meet someone you like.', '좋아하는 사람을 친구들에게 소개하세요.'],
        [
          'Go on a real date, good shoes and all.',
          '좋은 신발을 신고 제대로 데이트하세요.',
          'grown',
        ],
      ],
    },
    best: {
      week: [
        [
          'Ask the person you like best on a date.',
          '제일 좋아하는 사람에게 데이트하자고 하세요.',
          'grown',
        ],
        ['Plan a small surprise for one person.', '한 사람을 위해 작은 깜짝 선물을 준비하세요.'],
        [
          'Keep the evening free for one person.',
          '저녁 시간은 한 사람을 위해 비워 두세요.',
          'late',
        ],
      ],
      free: [
        ['Do what someone you like loves to do.', '좋아하는 사람이 하고 싶어 하는 걸 같이 하세요.'],
        ['Go somewhere new with someone you like.', '좋아하는 사람과 안 가 본 곳에 가세요.'],
        [
          'Show someone the place you talk about.',
          '늘 말하던 그곳에 한 사람을 데려가세요.',
          'grown',
        ],
      ],
    },
    leave: {
      week: [
        ['Don’t have the big talk over text.', '중요한 얘기를 문자로 하지 마세요.'],
        ['Don’t bring up old stories to win.', '이기려고 옛날얘기를 꺼내지 마세요.'],
        ['Don’t read too much into a short reply.', '짧은 답장에 너무 마음 쓰지 마세요.'],
        ['Don’t ask “Are you mad at me?” twice.', '“나한테 화났어?”를 두 번 묻지 마세요.'],
        ['Don’t say “I’m fine” if you’re not.', '괜찮지 않으면서 “괜찮아” 하지 마세요.'],
        ['Don’t text back while you’re annoyed.', '짜증 난 채로 답장하지 마세요.'],
        ['Don’t give advice. Just listen.', '그냥 들어 달라는데 해결책부터 내지 마세요.'],
        ['Don’t hope someone guesses what’s wrong.', '말 안 해도 누가 알아주기를 바라지 마세요.'],
        [
          'Don’t plan a big date. Coffee is enough.',
          '거창한 데이트는 잡지 마세요. 커피 한잔이면 돼요.',
          'grown',
        ],
      ],
      free: [
        ['Don’t test people to see if they notice.', '알아채는지 보려고 떠보지 마세요.'],
        ['Don’t plan somebody else’s whole day.', '남의 하루까지 다 정하지 마세요.'],
        ['Don’t start the big talk at bedtime.', '잘 시간에 큰 얘기를 시작하지 마세요.'],
        ['Don’t text while someone’s talking.', '누가 말할 때 휴대폰을 보지 마세요.'],
        ['Don’t say “you always” or “you never.”', '“너는 맨날”이라는 말은 하지 마세요.'],
        ['Don’t stay out late on a date.', '데이트하느라 늦게까지 있지 마세요.', 'grown'],
      ],
    },
  },
  family: {
    do: {
      week: [
        [
          'Call your family before the dishes.',
          '설거지하기 전에 가족에게 전화하세요.',
          'grown',
          'late',
        ],
        ['Send your family one photo.', '가족에게 사진 한 장을 보내세요.'],
        ['Make the dinner you grew up with.', '어릴 때 먹던 저녁을 차리세요.', 'grown', 'late'],
        ['Text the cousin you never text.', '연락 안 하던 사촌에게 문자하세요.'],
        [
          'Ask the oldest in the family a question.',
          '집안에서 제일 나이 많은 분께 하나 물어보세요.',
        ],
        ['Eat dinner with family, screens off.', '화면은 끄고 가족과 저녁을 드세요.', 'late'],
        ['Say hi to the one who raised you.', '나를 키워 준 사람에게 안부를 물으세요.'],
        ['Send your family a song they’d like.', '가족이 좋아할 노래를 하나 보내세요.'],
      ],
      free: [
        ['Have a long lunch with your family.', '가족과 점심을 길게 드세요.', 'early'],
        ['Look at the old family photos together.', '옛날 가족사진을 같이 넘겨 보세요.'],
        ['Get the family recipe and cook it.', '집안 요리법을 물어보고 직접 만들어 보세요.'],
        ['Go for a walk with your whole family.', '온 가족과 같이 산책하세요.'],
        ['Help family with one small thing.', '가족의 작은 일 하나를 도와주세요.', 'grown'],
        ['Call the relative who lives far away.', '멀리 사는 친척에게 전화하세요.'],
        ['Watch a movie the whole family picks.', '온 가족이 같이 고른 영화를 보세요.'],
      ],
    },
    good: {
      both: [['Ask your family for the help you need.', '가족에게 필요한 도움을 부탁하세요.']],
      week: [
        ['Invite one relative to dinner.', '친척 한 분을 저녁에 부르세요.', 'grown', 'late'],
        ['Call a relative you lost touch with.', '연락이 뜸했던 친척에게 전화하세요.', 'grown'],
        [
          'Ask the wisest one at home for advice.',
          '집안에서 제일 지혜로운 사람에게 조언을 구하세요.',
        ],
        ['Play one game with your family.', '가족과 게임 한 판 하세요.'],
      ],
      free: [
        ['Visit a relative you rarely see.', '자주 못 보는 친척을 찾아가세요.', 'grown'],
        ['Ask about the family story nobody tells.', '아무도 안 해 주던 집안 얘기를 물어보세요.'],
        ['Cook one big meal, everybody helping.', '다 같이 거들어서 큰 상을 차리세요.'],
        ['Take your family out for ice cream.', '가족과 아이스크림 먹으러 나가세요.', 'open'],
      ],
    },
    best: {
      week: [
        ['Set a date to see your family.', '가족과 만날 날짜를 잡으세요.'],
        ['Get the whole family around one table.', '온 가족을 한 식탁에 모으세요.', 'late'],
        ['Ask your family what to do together.', '가족에게 다 같이 뭘 하고 싶은지 물어보세요.'],
      ],
      free: [
        ['Go and see the family you see too little.', '자주 못 보는 가족에게 가세요.'],
        ['Have the family over. You cook.', '가족을 집으로 부르세요. 요리는 내가 하고요.', 'grown'],
        ['Take one new photo with the whole family.', '온 가족이 새 사진 한 장을 찍으세요.'],
      ],
    },
    leave: {
      week: [
        ['Don’t answer the family chat right away.', '가족 단톡방에 바로 답하지 마세요.'],
        ['Don’t take sides at home.', '집에서는 누구 편도 들지 마세요.'],
        ['Don’t rush into a promise to your family.', '가족에게 급하게 약속부터 하지 마세요.'],
        ['Don’t ask who left the dishes.', '설거지를 누가 안 했는지 묻지 마세요.'],
        ['Don’t call home just to be right.', '내가 맞다고 하려고 집에 전화하지 마세요.', 'grown'],
        ['Don’t bring up who forgot what.', '누가 뭘 잊었는지 꺼내지 마세요.'],
        ['Don’t tell a relative how to live.', '친척에게 이래라저래라 하지 마세요.'],
        [
          'Don’t fix how others load the dishwasher.',
          '식기세척기에 그릇 넣는 걸로 뭐라 하지 마세요.',
        ],
      ],
      free: [
        ['Don’t drop in on family unannounced.', '가족 집에 말없이 찾아가지 마세요.', 'grown'],
        ['Don’t stay with the family all day.', '가족 집에 하루 종일 있지는 마세요.', 'grown'],
        ['Don’t do all the family chores alone.', '집안일을 혼자 다 하지 마세요.'],
        ['Don’t rearrange somebody else’s kitchen.', '남의 부엌을 내 식으로 바꾸지 마세요.'],
        ['Don’t answer “So when are you going to…?”', '“너는 언제 할 거니?”에 대답하지 마세요.'],
        ['Don’t bring up politics over dessert.', '디저트 먹다가 정치 얘기를 꺼내지 마세요.'],
      ],
    },
  },
  friends: {
    do: {
      week: [
        ['Take a friend along, wherever you go.', '어디를 가든 친구와 같이 가세요.', 'both'],
        ['Be the first to text the group.', '단톡방에 먼저 말을 거세요.', 'first'],
        ['Send a friend what made you laugh.', '웃긴 걸 보면 친구에게 바로 보내세요.', 'get'],
        ['Cheer for a friend out loud.', '친구를 소리 내서 응원하세요.', 'glad'],
        [
          'Ask a friend how the big thing went.',
          '친구에게 그 큰일은 어떻게 됐는지 물어보세요.',
          'first',
        ],
        ['Meet a friend at your usual place.', '늘 가던 그곳에서 친구를 만나세요.', 'alike'],
        [
          'Have lunch with a friend, phones away.',
          '친구와 점심을 드세요. 휴대폰은 엎어 놓고요.',
          'get',
          'early',
        ],
      ],
      free: [
        ['Get the group together. Four is enough.', '친구들을 모으세요. 넷이면 충분해요.', 'both'],
        ['Play cards or a board game with friends.', '친구들과 카드나 보드게임을 하세요.', 'alike'],
        [
          'Meet up with the friend you only text.',
          '문자로만 보던 친구를 만나세요.',
          'first',
          'grown',
        ],
        [
          'Share one big dish with friends.',
          '친구들과 큰 요리 하나를 시켜서 나눠 드세요.',
          'both',
          'open',
        ],
        ['Ask a friend over, mess and all.', '집이 어질러졌어도 친구를 부르세요.', 'get'],
        ['Celebrate a friend for no reason.', '아무 이유 없이 친구를 축하해 주세요.', 'glad'],
        [
          'Tell your friends where and when.',
          '친구들에게 어디서 몇 시에 볼지 먼저 정해 주세요.',
          'first',
        ],
        ['Write a friend a thank-you note.', '친구에게 밀린 감사 인사를 쓰세요.', 'first'],
        [
          'Do the favor you promised a friend.',
          '“언제 한번” 해 준다던 그 일을 친구에게 해 주세요.',
          'both',
        ],
      ],
    },
    good: {
      week: [
        ['Ask a friend to sign up with you.', '친구에게 같이 신청하자고 하세요.', 'both'],
        [
          'Get tickets for something with a friend.',
          '친구와 같이 볼 표를 끊으세요.',
          'alike',
          'grown',
        ],
        [
          'Write to the friend you lost touch with.',
          '연락이 끊긴 그 친구에게 글을 쓰세요.',
          'first',
        ],
        ['Bring two groups of friends together.', '두 모임의 친구들을 한자리에 부르세요.', 'both'],
      ],
      free: [
        ['Go to the party you’d usually skip.', '평소라면 안 갈 모임에 가세요.', 'first'],
        ['Introduce two of your friends.', '잘 맞을 것 같은 두 친구를 소개해 주세요.', 'alike'],
        ['Stay one more hour with your friends.', '친구들과 한 시간만 더 있다 오세요.', 'both'],
        ['Go to a friend’s game or show.', '친구의 경기나 공연을 보러 가세요.', 'glad'],
        [
          'Invite your friends over. Name the date.',
          '친구들에게 우리 집에서 모이자고 하고 날짜까지 말하세요.',
          'both',
          'grown',
        ],
      ],
    },
    best: {
      both: [
        [
          'Call the friend you keep meaning to call.',
          '늘 전화해야지 하던 그 친구에게 전화하세요.',
          'first',
        ],
        ['Start the plan you made with a friend.', '친구와 늘 말만 하던 그걸 시작하세요.', 'both'],
        ['Go and see the friend you miss.', '보고 싶은 그 친구를 만나러 가세요.', 'alike'],
      ],
    },
    leave: {
      week: [
        ['Don’t turn a chat into a contest.', '얘기를 경쟁으로 만들지 마세요.', 'contest'],
        [
          'Don’t say yes just because friends do.',
          '친구들 따라서 하겠다고 하지 마세요.',
          'compare',
        ],
        ['Don’t top a friend’s story.', '친구 얘기를 더 센 얘기로 받지 마세요.', 'contest'],
        ['Don’t compare. Close the app.', '비교하지 마세요. 앱을 닫으세요.', 'compare'],
        ['Don’t fight for the last word.', '마지막 말을 하려고 다투지 마세요.', 'right'],
        ['Don’t bring up who got lunch last time.', '지난번에 누가 냈는지 따지지 마세요.', 'fair'],
      ],
      free: [
        [
          'Don’t play to win. It’s just a game.',
          '이기려고 하지 마세요. 게임일 뿐이에요.',
          'contest',
        ],
        [
          'Don’t split the bill down to the cent.',
          '동전까지 나눠 계산하지 마세요.',
          'fair',
          'grown',
        ],
        [
          'Don’t compare weekends with a friend.',
          '내 주말을 친구의 주말과 비교하지 마세요.',
          'compare',
        ],
        ['Don’t argue about the rules of the game.', '게임 규칙을 두고 다투지 마세요.', 'right'],
        ['Don’t say you did it first.', '“내가 먼저 해 봤어” 하지 마세요.', 'contest'],
        ['Don’t be the one who plans it all.', '모임을 혼자 다 계획하지 마세요.', 'fair'],
      ],
    },
  },
  work: {
    do: {
      week: [
        [
          'Send the work message you keep editing.',
          '세 번 고쳐 쓴 그 업무 메시지를 보내세요.',
          'grown',
          'start',
        ],
        [
          'At work, ask the question you saved.',
          '일터에서 미뤄 둔 질문을 하세요.',
          'grown',
          'start',
        ],
        [
          'Show your work before it’s perfect.',
          '완벽해지기 전에 먼저 보여 주세요.',
          'start',
          'grown',
        ],
        [
          'Eat lunch with someone new from work.',
          '일터에서 잘 모르던 사람과 점심을 드세요.',
          'grown',
          'early',
        ],
        ['At work, say what you just finished.', '방금 끝낸 일을 일터 사람에게 알리세요.', 'grown'],
        [
          'Finish the half-done job first.',
          '새 일 전에 하다 만 일부터 끝내세요.',
          'grown',
          'start',
          'finish',
        ],
        [
          'Ask a coworker how they do that so fast.',
          '동료에게 어떻게 그렇게 빨리 하는지 물어보세요.',
          'grown',
        ],
        [
          'Tell your boss what you want more of.',
          '더 하고 싶은 일이 뭔지 상사에게 말하세요.',
          'grown',
        ],
        ['Do the thing you promised, first.', '약속한 일을 제일 먼저 하세요.'],
        ['Be ten minutes early.', '10분 일찍 가세요.'],
        ['Raise your hand once in class.', '수업 시간에 손을 한 번 드세요.', 'young', 'meet'],
        ['Sit in the front row for one class.', '한 시간만 맨 앞자리에 앉아 보세요.', 'young'],
        ['Ask your teacher what you didn’t get.', '이해 안 된 걸 선생님께 여쭤보세요.', 'young'],
        [
          'Compare notes with someone in your class.',
          '같은 반 친구와 필기를 맞춰 보세요.',
          'young',
        ],
        [
          'Start with the homework that’s due first.',
          '제일 급한 숙제부터 하세요.',
          'young',
          'start',
          'chore',
        ],
        [
          'Have lunch with someone new in class.',
          '잘 모르던 반 친구와 점심을 드세요.',
          'young',
          'early',
        ],
      ],
    },
    good: {
      week: [
        ['Ask for more time on the deadline.', '마감을 늦춰 달라고 하세요.', 'grown'],
        ['Send the proposal.', '그 제안서를 보내세요.', 'grown'],
        ['Ask for the meeting you want.', '원하는 회의를 잡아 달라고 하세요.', 'grown'],
        [
          'Ask to meet the person who decides.',
          '결정하는 사람에게 만나자고 하세요.',
          'grown',
          'meet',
        ],
        ['Give the presentation yourself.', '발표는 직접 하세요.'],
        ['Hand it in, even if it’s early.', '일찍 끝났어도 바로 내세요.'],
        ['Put your name down for a club.', '동아리에 이름을 올리세요.', 'young'],
        [
          'Show your teacher what you’re working on.',
          '지금 하고 있는 걸 선생님께 보여 드리세요.',
          'young',
        ],
      ],
    },
    best: {
      week: [
        ['Tell your boss what you really want.', '상사에게 정말 원하는 걸 말하세요.', 'grown'],
        [
          'Ask for the project you want at work.',
          '하고 싶은 일을 맡겨 달라고 일터에서 말하세요.',
          'grown',
        ],
        ['Say yes to being in charge.', '책임을 맡겠다고 하세요.', 'grown'],
        ['Try out for the team or the play.', '운동부든 연극이든 지원해 보세요.', 'young'],
        [
          'Offer to lead the next group project.',
          '다음 조별 과제는 내가 이끌겠다고 하세요.',
          'young',
        ],
        [
          'Ask your teacher about your dream job.',
          '내가 꿈꾸는 일을 선생님과 상의하세요.',
          'young',
        ],
      ],
    },
    leave: {
      week: [
        [
          'Don’t answer the work chat after dinner.',
          '저녁 먹은 뒤에는 업무 채팅에 답하지 마세요.',
          'grown',
        ],
        [
          'Don’t argue at work. Write it down first.',
          '일터에서 다투지 마세요. 먼저 적어 두세요.',
          'grown',
        ],
        ['Don’t take on one more job at work.', '일터에서 일을 하나 더 맡지 마세요.', 'grown'],
        [
          'Don’t send the long work email. Save it.',
          '긴 업무 메일은 보내지 마세요. 저장만 해 두세요.',
          'grown',
        ],
        ['Don’t redo a coworker’s part.', '동료가 맡은 부분을 다시 하지 마세요.', 'grown'],
        [
          'Don’t read work chat before breakfast.',
          '아침 먹기 전에 업무 메시지를 읽지 마세요.',
          'grown',
        ],
        ['Don’t stay late just to look busy.', '바빠 보이려고 늦게까지 남지 마세요.', 'grown'],
        ['Don’t promise your boss a date yet.', '상사에게 날짜부터 약속하지 마세요.', 'grown'],
        ['Don’t start big homework after ten.', '큰 숙제를 밤 10시 뒤로 미루지 마세요.', 'young'],
        ['Don’t argue about a grade in class.', '수업 시간에 점수로 따지지 마세요.', 'young'],
        ['Don’t do the group project alone.', '조별 과제를 혼자 다 하지 마세요.', 'young'],
        ['Don’t compare test scores at lunch.', '점심시간에 시험 점수를 비교하지 마세요.', 'young'],
        ['Don’t join one more club.', '동아리를 하나 더 들지 마세요.', 'young'],
      ],
    },
  },
  project: {
    do: {
      week: [
        ['Let one person see your project.', '내가 만드는 걸 한 사람에게 보여 주세요.'],
        [
          'Give your project the first free hour.',
          '비는 첫 한 시간을 내 프로젝트에 쓰세요.',
          'begin',
          'start',
        ],
        [
          'Write your idea down in one sentence.',
          '내 아이디어를 한 문장으로 적어 보세요.',
          'begin',
        ],
        ['Write the first page. Only the first.', '첫 쪽을 쓰세요. 첫 쪽만요.', 'begin', 'start'],
        ['Sketch your idea on paper first.', '아이디어를 종이에 먼저 그려 보세요.', 'hands'],
        ['Give your project a name.', '내 프로젝트에 이름을 붙이세요.'],
        [
          'Pick one idea and drop the other two.',
          '아이디어는 하나만 고르고 둘은 버리세요.',
          'close',
        ],
        [
          'Fix your project’s weakest part first.',
          '내 프로젝트에서 제일 약한 부분부터 고치세요.',
          'hands',
          'start',
        ],
      ],
      free: [
        [
          'Finish one thing you started months ago.',
          '몇 달 전에 만들다 만 것 하나를 끝내세요.',
          'close',
          'start',
          'chore',
          'finish',
        ],
        ['Print one photo and put it in a frame.', '사진 한 장을 뽑아서 액자에 넣으세요.', 'hands'],
        ['Give two whole hours to your own thing.', '두 시간을 통째로 내가 하고 싶던 것에 쓰세요.'],
        [
          'Cook, draw or build something new.',
          '새로운 걸 요리하거나 그리거나 만드세요.',
          'begin',
          'start',
        ],
        [
          'Pick up what you used to play or paint.',
          '예전에 연주하거나 그리던 걸 다시 꺼내세요.',
          'begin',
        ],
        ['Make a gift instead of choosing one.', '선물을 고르지 말고 직접 만드세요.', 'hands'],
      ],
    },
    good: {
      both: [
        ['Ask someone to join your project.', '내 프로젝트를 같이 하자고 하세요.'],
        [
          'Ask for feedback on something you made.',
          '내가 만든 것에 의견을 달라고 하세요.',
          'finish',
        ],
      ],
      week: [
        ['Show someone the thing you made.', '내가 만든 걸 누군가에게 보여 주세요.'],
        ['Pick the day your project goes public.', '내 프로젝트를 공개할 날을 정하세요.', 'close'],
        [
          'Give your project two evenings a week.',
          '내 프로젝트에 일주일에 이틀 저녁을 정해 주세요.',
          'begin',
        ],
      ],
      free: [
        [
          'Finish a rough first version.',
          '거칠어도 첫 완성본을 끝내세요.',
          'close',
          'chore',
          'finish',
        ],
        [
          'Set up a corner just for making things.',
          '만들기만 하는 곳을 한구석에 정하세요.',
          'hands',
        ],
        ['Let somebody try out what you made.', '내가 만든 걸 다른 사람에게 써 보게 하세요.'],
      ],
    },
    best: {
      both: [
        [
          'Start the big project you talk about.',
          '말로만 하던 그 큰 프로젝트를 시작하세요.',
          'begin',
        ],
      ],
      week: [
        [
          'Put your name on what you made. Show it.',
          '내가 만든 걸 내 이름을 걸고 내놓으세요.',
          'grown',
        ],
        ['Enter your project in a contest.', '내가 만든 걸 공모전에 내세요.'],
      ],
      free: [
        ['Show your project to the whole room.', '모인 사람 모두에게 내 프로젝트를 보여 주세요.'],
        [
          'Do your favorite part of your project.',
          '내 프로젝트에서 제일 좋아하는 부분을 하세요.',
          'hands',
        ],
      ],
    },
    leave: {
      week: [
        [
          'Don’t scrap your project and start over.',
          '만들던 걸 다 엎고 다시 시작하지 마세요.',
          'rush',
        ],
        ['Don’t show your draft yet.', '초안은 아직 보여 주지 마세요.'],
        ['Don’t start a second project.', '프로젝트를 하나 더 벌이지 마세요.', 'many'],
        ['Don’t post it the minute it’s done.', '만들자마자 올리지 마세요.', 'rush'],
        ['Don’t ask ten people about your idea.', '내 아이디어가 어떤지 열 사람에게 묻지 마세요.'],
        [
          'Don’t add one more thing to your project.',
          '내 프로젝트에 하나 더 붙이지 마세요.',
          'many',
        ],
        [
          'Don’t fuss over one detail all evening.',
          '저녁 내내 작은 것 하나만 붙잡고 있지 마세요.',
          'over',
        ],
        ['Don’t give yourself a new deadline.', '나에게 새 마감을 정하지 마세요.', 'rush'],
      ],
      free: [
        ['Don’t touch your project for one day.', '하루는 내 프로젝트에 손대지 마세요.'],
        ['Don’t judge what you made last week.', '지난주에 만든 걸 평가하지 마세요.'],
        ['Don’t turn your hobby into homework.', '취미를 숙제로 만들지 마세요.', 'over'],
        ['Don’t get more project supplies yet.', '내 프로젝트 재료를 벌써 더 사지 마세요.', 'many'],
        ['Don’t explain your project at dinner.', '저녁 먹으면서 내 프로젝트를 설명하지 마세요.'],
        [
          'Don’t stay up late over your project.',
          '내 프로젝트 하느라 늦게까지 깨어 있지 마세요.',
          'over',
        ],
      ],
    },
  },
  favor: {
    do: {
      week: [
        ['Ask someone to look it over first.', '보내기 전에 한번 봐 달라고 하세요.'],
        ['Ask someone who has done it before.', '먼저 해 본 사람에게 물어보세요.'],
        ['Ask the quiet expert in the room.', '조용히 있는 고수에게 물어보세요.'],
        [
          'Ask around: “Know someone who can?”',
          '친구에게 “이거 할 줄 아는 사람 있어?” 하고 물어보세요.',
        ],
        ['Tell someone what you’re looking for.', '무엇을 찾고 있는지 누군가에게 말하세요.'],
        ['Ask someone to take half of your list.', '할 일 절반을 맡아 달라고 하세요.'],
        ['Ask for directions instead of guessing.', '짐작하지 말고 길을 물어보세요.'],
        ['Ask to borrow something for a weekend.', '주말 동안만 빌려 달라고 해 보세요.'],
      ],
      free: [
        ['Get help with the heavy thing.', '무거운 건 같이 들자고 하세요.'],
        ['Ask somebody else to cook.', '요리는 다른 사람에게 부탁하세요.'],
        ['Ask someone good at it to show you once.', '잘하는 사람에게 한 번만 보여 달라고 하세요.'],
        ['Call the person who always knows how.', '늘 방법을 아는 그 사람에게 전화하세요.'],
        ['Ask a friend to pick the place.', '어디로 갈지 친구에게 골라 달라고 하세요.'],
        ['Ask for a ride.', '태워 달라고 하세요.'],
      ],
    },
    good: {
      week: [
        ['Ask for that introduction you want.', '전부터 만나고 싶던 사람을 소개해 달라고 하세요.'],
        ['Ask for the exception. Nicely.', '한 번만 예외로 해 달라고 부탁하세요.'],
        ['Ask someone to put in a good word.', '나를 좋게 말해 달라고 부탁하세요.'],
        ['Ask someone to cover for you once.', '한 번만 대신 해 달라고 부탁하세요.'],
      ],
      free: [
        ['Ask a neighbor to lend a hand.', '이웃에게 도와 달라고 하세요.'],
        ['Ask that “too small” question.', '너무 사소한가 싶던 그걸 물어보세요.'],
        ['Ask someone to save you a seat.', '자리를 하나 맡아 달라고 하세요.'],
        ['Ask for the recipe you’ve always wanted.', '늘 궁금하던 그 요리법을 알려 달라고 하세요.'],
      ],
    },
    best: {
      both: [
        ['Ask for the big favor you put off.', '계속 미뤄 온 그 큰 부탁을 하세요.'],
        ['Ask the one person who can really help.', '정말 도와줄 수 있는 그 사람에게 부탁하세요.'],
      ],
      week: [
        [
          'Ask how someone got your dream job.',
          '내가 꿈꾸는 일을 하는 사람에게 어떻게 시작했는지 물어보세요.',
          'grown',
        ],
      ],
      free: [
        ['Ask three people to help with one thing.', '세 사람에게 큰일 하나를 도와 달라고 하세요.'],
      ],
    },
  },
  talk: {
    do: {
      week: [
        [
          'Say your idea while everyone’s there.',
          '다들 있을 때 내 생각을 말하세요.',
          'group',
          'meet',
        ],
        ['Tell your good story at lunch.', '점심때 그 재미있는 얘기를 하세요.', 'quick', 'early'],
        [
          'Write the message that’s in your head.',
          '머릿속으로만 쓰던 메시지를 쓰세요.',
          'out',
          'start',
        ],
        ['Be the first to ask a question.', '제일 먼저 질문하세요.', 'ask', 'meet'],
        ['Send a voice note instead of a text.', '문자 대신 음성 메시지를 보내세요.', 'quick'],
        [
          'Say what you really think of the plan.',
          '그 계획을 어떻게 생각하는지 솔직히 말하세요.',
          'mean',
          'meet',
          'hard',
        ],
        [
          'Make the call you’ve moved to “tomorrow.”',
          '“내일”로 미뤄 온 그 전화를 거세요.',
          'ask',
          'start',
        ],
        ['Give a clear yes or a clear no.', '된다, 안 된다를 분명히 말하세요.', 'mean'],
        ['Answer your three oldest messages.', '제일 오래된 메시지 세 개에 답하세요.', 'quick'],
      ],
      free: [
        [
          'Tell the story friends always ask for.',
          '친구들이 늘 해 달라는 그 얘기를 하세요.',
          'quick',
        ],
        [
          'Teach somebody the thing you’re good at.',
          '잘하는 것 하나를 누군가에게 가르쳐 주세요.',
          'teach',
        ],
        [
          'Say what you practice in the shower.',
          '샤워하면서 연습하던 그 말을 진짜로 하세요.',
          'mean',
          'start',
          'hard',
        ],
        ['Say what you want before anyone asks.', '묻기 전에 뭘 하고 싶은지 먼저 말하세요.', 'ask'],
        ['Say clearly when you have to leave.', '몇 시에 가야 하는지 분명히 말하세요.', 'mean'],
        [
          'Call one person just to ask how they are.',
          '한 사람에게 전화해서 안부만 물어보세요.',
          'quick',
        ],
      ],
    },
    good: {
      both: [
        [
          'Have the hard talk you keep putting off.',
          '미뤄 온 그 어려운 얘기를 하세요.',
          'mean',
          'hard',
        ],
      ],
      week: [
        [
          'Pitch the idea you’ve been sitting on.',
          '묵혀 둔 그 아이디어를 제안하세요.',
          'group',
          'meet',
        ],
        [
          'Explain the plan in five minutes.',
          '모두에게 그 계획을 5분 안에 설명하세요.',
          'teach',
          'meet',
        ],
        [
          'Turn down the thing you never wanted.',
          '처음부터 하기 싫던 그 일을 거절하세요.',
          'mean',
          'hard',
        ],
        ['Start the talk with someone new.', '처음 보는 사람에게 먼저 말을 거세요.', 'ask'],
      ],
      free: [
        ['Ask the question on your mind.', '내내 마음에 두던 그 질문을 하세요.', 'mean', 'hard'],
        ['Be the first to suggest a plan.', '기다리지 말고 먼저 약속을 제안하세요.', 'ask'],
        ['Stand up and say a few words.', '일어나서 한마디 하세요.', 'group'],
        [
          'Settle on one house rule for everybody.',
          '모두 지킬 수 있는 집안 규칙 하나를 정하세요.',
          'mean',
        ],
      ],
    },
    best: {
      both: [
        [
          'Tell one person what’s bothering you.',
          '마음에 걸리던 일을 한 사람에게 말하세요.',
          'mean',
          'hard',
        ],
        [
          'Tell someone a story you’ve never told.',
          '한 번도 안 한 그 얘기를 한 사람에게 들려주세요.',
          'out',
        ],
      ],
      week: [
        ['Put your idea in front of people.', '내 생각을 사람들 앞에 내놓으세요.', 'group', 'meet'],
      ],
      free: [
        [
          'Tell a group the story you tell best.',
          '여럿 앞에서 제일 자신 있는 얘기를 하세요.',
          'group',
        ],
      ],
    },
    leave: {
      week: [
        ['Don’t correct people in front of others.', '남들 앞에서 틀린 걸 짚지 마세요.', 'pick'],
        [
          'Don’t answer before the question is over.',
          '질문이 끝나기 전에 대답하지 마세요.',
          'fast',
        ],
        [
          'Don’t send a joke you had to read twice.',
          '두 번 읽어 본 그 농담은 보내지 마세요.',
          'more',
        ],
        ['Don’t explain it a third time.', '세 번째로 또 설명하지 마세요.', 'long'],
        ['Don’t tell everyone before it’s settled.', '정해지기 전에 말하고 다니지 마세요.', 'slip'],
        ['Don’t fill every silence.', '조용한 순간을 말로 다 채우지 마세요.', 'long'],
        ['Don’t start a big topic at the door.', '나가는 길에 큰 얘기를 꺼내지 마세요.', 'fast'],
      ],
      free: [
        ['Don’t give advice nobody asked for.', '아무도 안 물은 조언은 하지 마세요.', 'more'],
        ['Don’t pass on a secret, even a small one.', '작은 비밀도 옮기지 마세요.', 'slip'],
        ['Don’t post at midnight.', '한밤중에 글을 올리지 마세요.', 'fast'],
        [
          'Don’t correct how someone tells a story.',
          '남이 얘기할 때 틀린 데를 고쳐 주지 마세요.',
          'pick',
        ],
        ['Don’t talk through the movie.', '영화 보면서 말하지 마세요.', 'long'],
        ['Don’t try to settle it all in one talk.', '한 번에 다 풀려고 하지 마세요.', 'long'],
      ],
    },
  },
  chores: {
    do: {
      both: [
        [
          'Do the two-minute thing right now.',
          '2분이면 되는 일을 바로 하세요.',
          'small',
          'chore',
          'start',
        ],
        ['Water the plant you forgot about.', '잊고 있던 화분에 물을 주세요.', 'small', 'chore'],
        [
          'Make your bed. That’s a start.',
          '이불부터 개세요. 그거면 시작이에요.',
          'begin',
          'chore',
          'start',
        ],
        [
          'Lay out clothes for the next morning.',
          '다음 날 입을 옷을 미리 꺼내 두세요.',
          'small',
          'chore',
        ],
      ],
      week: [
        [
          'Do three small chores before dinner.',
          '저녁 먹기 전에 작은 집안일 세 가지를 하세요.',
          'small',
          'late',
        ],
        ['Take back the thing you need to return.', '돌려줘야지 하던 그걸 돌려주세요.', 'begin'],
        ['Empty the one drawer you never open.', '절대 안 여는 그 서랍을 비우세요.', 'tidy'],
        ['Put away the thing by the door.', '현관에 둔 그 물건을 갈 곳에 갖다 놓으세요.', 'begin'],
        [
          'Run one load of laundry, and fold it too.',
          '빨래를 한 번 돌리고, 개는 것까지 하세요.',
          'close',
        ],
        ['Wipe the one spot you never wipe.', '한 번도 안 닦던 데를 한 군데만 닦으세요.', 'small'],
      ],
      free: [
        [
          'Do all your errands before lunch.',
          '볼일을 점심 전에 다 끝내세요.',
          'small',
          'open',
          'early',
          'start',
        ],
        ['Clear one shelf. Keep what you use.', '선반 하나를 비우고 쓰는 것만 남기세요.', 'tidy'],
        ['Hang the picture you never got around to.', '걸어야지 하던 그 그림을 거세요.', 'begin'],
        ['Fix one small thing that bugs you.', '날마다 거슬리던 작은 걸 고치세요.', 'hands'],
        ['Throw out the pens that don’t write.', '안 나오는 펜을 다 버리세요.', 'tidy'],
        ['Wash the sheets and air out the room.', '이불을 빨고 방 창문을 활짝 여세요.', 'close'],
      ],
    },
    good: {
      week: [
        ['Do the chore you like least first.', '제일 하기 싫은 집안일부터 하세요.', 'begin'],
        [
          'Clean the whole kitchen, stove and all.',
          '가스레인지까지 부엌을 싹 치우세요.',
          'close',
          'grown',
        ],
        ['Fill one bag with things to give away.', '남 줄 물건을 한 봉지 채우세요.', 'tidy'],
        ['Fix what’s been dripping or squeaking.', '물이 새거나 삐걱대던 걸 고치세요.', 'hands'],
      ],
      free: [
        ['Fix it or toss it. Decide now.', '고치든 버리든 지금 정하세요.', 'tidy'],
        [
          'Build the shelf that’s still in the box.',
          '아직 상자 안에 있는 그 선반을 조립하세요.',
          'hands',
        ],
        ['Do the chore you keep putting off.', '주말마다 미뤄 온 집안일을 하세요.', 'begin'],
        ['Clean the windows, inside and out.', '창문을 안팎으로 닦으세요.', 'close'],
      ],
    },
    best: {
      both: [
        [
          'Do the one big chore you’ve been dodging.',
          '피해 다니던 그 큰 집안일 하나를 하세요.',
          'begin',
        ],
        [
          'Finish the room you left half done.',
          '반쯤 치우다 만 방을 끝까지 치우세요.',
          'close',
          'finish',
        ],
      ],
      week: [
        ['Do the oldest chore on your list.', '목록에서 제일 오래 묵은 집안일을 하세요.', 'close'],
      ],
      free: [['Clear the room you keep shut.', '문 닫아 두고 지내던 그 방을 치우세요.', 'tidy']],
    },
    leave: {
      week: [
        ['Don’t start five errands at once.', '볼일 다섯 개를 한꺼번에 시작하지 마세요.', 'many'],
        ['Don’t squeeze in one more stop.', '들를 곳을 하나 더 끼워 넣지 마세요.', 'full'],
        ['Don’t clean in a rush before people come.', '손님 온다고 급하게 치우지 마세요.', 'rush'],
        ['Don’t start the laundry right before bed.', '자기 직전에 빨래를 돌리지 마세요.', 'rush'],
        ['Don’t put ten chores on the list.', '집안일 목록에 열 가지를 적지 마세요.', 'full'],
        ['Don’t clean up after everyone.', '모두의 뒷정리까지 하지 마세요.', 'over'],
      ],
      free: [
        [
          'Don’t put four chores in one afternoon.',
          '한 오후에 집안일 네 가지를 넣지 마세요.',
          'full',
        ],
        ['Don’t clean out the whole garage.', '창고를 통째로 치우지 마세요.', 'over'],
        ['Don’t run every errand in one go.', '볼일을 한 번에 다 보려 하지 마세요.', 'many'],
        [
          'Don’t go to a third store for one thing.',
          '그거 하나 찾자고 세 번째 가게까지 가지 마세요.',
          'over',
          'open',
        ],
        [
          'Don’t say you’ll “just quickly” clean it.',
          '“이것만 잠깐” 하면서 치우기 시작하지 마세요.',
          'rush',
        ],
        ['Don’t turn the day into a to-do list.', '하루를 할 일 목록으로 만들지 마세요.', 'full'],
      ],
    },
  },
  paper: {
    do: {
      week: [
        ['Fill out the form you keep putting off.', '미뤄 둔 그 서류를 쓰세요.', 'forms', 'start'],
        ['Follow the instructions, step by step.', '설명서대로 한 단계씩 하세요.', 'forms'],
        [
          'Write down what you promised, with dates.',
          '하기로 한 일을 날짜까지 적어 두세요.',
          'plan',
        ],
        ['Cancel the subscription you never use.', '안 쓰는 구독을 해지하세요.', 'forms', 'grown'],
        ['Sort one folder of files.', '파일 폴더 하나를 정리하세요.', 'forms'],
        ['Put three dates on your calendar.', '날짜 세 개를 달력에 적어 두세요.', 'plan'],
        [
          'Answer the email that needs a decision.',
          '정해서 답해야 하는 그 메일에 답하세요.',
          'plan',
          'grown',
        ],
        ['Make a plan for the week on one page.', '일주일 계획을 종이 한 장에 적으세요.', 'plan'],
      ],
      free: [
        [
          'Check when your passport runs out.',
          '여권이 언제 끝나는지 확인하세요.',
          'forms',
          'grown',
        ],
        [
          'Go through the mail pile, one by one.',
          '쌓인 우편물을 하나씩 열어 보세요.',
          'forms',
          'grown',
        ],
        ['Sort your papers: keep, or recycle.', '종이를 둘 것과 버릴 것으로 나누세요.', 'forms'],
        ['Write the whole week on the fridge.', '일주일 일정을 냉장고에 붙여 두세요.', 'plan'],
        ['Give your files names you can search for.', '찾기 쉽게 파일 이름을 고치세요.', 'forms'],
        ['Write down the birthdays you forget.', '늘 잊는 생일들을 달력에 적어 두세요.', 'plan'],
        ['Make a list of what’s due this month.', '이달에 내야 할 것을 목록으로 적으세요.', 'plan'],
        [
          'Put tickets, cards and ID in one place.',
          '표와 카드와 신분증을 한군데에 모으세요.',
          'forms',
        ],
      ],
    },
    good: {
      both: [
        ['Set the date and tell everyone.', '날짜를 정하고 모두에게 알리세요.', 'plan'],
        ['Read the small print you always skip.', '늘 넘기던 작은 글씨를 읽으세요.', 'forms'],
      ],
      week: [
        ['Get the paperwork signed.', '서류에 서명까지 받으세요.', 'forms', 'grown'],
        ['Hand in the form with the deadline.', '마감이 있는 그 서류를 내세요.', 'forms'],
        ['Book the table or the repair.', '식당이든 수리든 예약하세요.', 'plan', 'grown'],
      ],
      free: [
        [
          'Fill out the long form, start to finish.',
          '긴 신청서를 처음부터 끝까지 쓰세요.',
          'forms',
        ],
        ['Put the whole month on one calendar.', '한 달 일정을 달력 하나에 모으세요.', 'plan'],
      ],
    },
    best: {
      both: [
        ['Finish the form with the most pages.', '제일 쪽수가 많은 서류를 끝내세요.', 'forms'],
        ['Clear every form off your desk.', '책상 위 서류를 전부 처리하세요.', 'forms'],
        ['Pick the date and write it down.', '중요한 일의 날짜를 정해서 적어 두세요.', 'plan'],
      ],
    },
    leave: {
      week: [
        ['Don’t sign it the day you get it.', '받은 날 바로 서명하지 마세요.', 'print', 'grown'],
        ['Don’t fill out a long form in one go.', '긴 신청서를 한 번에 다 쓰지 마세요.', 'heavy'],
        ['Don’t start paperwork at ten at night.', '밤 10시에 서류를 시작하지 마세요.', 'heavy'],
        ['Don’t hand in a form you read just once.', '한 번만 읽은 서류는 내지 마세요.', 'print'],
        ['Don’t plan the whole month at once.', '한 달 계획을 한 번에 다 짜지 마세요.', 'heavy'],
        ['Don’t click “yes” before you read it.', '읽기 전에 “동의”부터 누르지 마세요.', 'print'],
      ],
      free: [
        ['Don’t fill your day off with forms.', '쉬는 날을 서류로 채우지 마세요.', 'heavy'],
        ['Don’t open every envelope at once.', '봉투를 한꺼번에 다 뜯지 마세요.', 'heavy', 'grown'],
        [
          'Don’t sort ten years of papers in one go.',
          '10년 치 서류를 한 번에 정리하지 마세요.',
          'heavy',
        ],
        [
          'Don’t book the first thing you see.',
          '처음 본 걸로 바로 예약하지 마세요.',
          'print',
          'grown',
        ],
        [
          'Don’t hunt for one receipt all day.',
          '영수증 하나 찾느라 하루를 다 쓰지 마세요.',
          'heavy',
        ],
        ['Don’t read the whole manual at once.', '설명서를 한 번에 다 읽지 마세요.', 'print'],
      ],
    },
  },
  study: {
    do: {
      week: [
        [
          'Read ten pages, phone in another room.',
          '휴대폰은 딴 방에 두고 열 쪽만 읽으세요.',
          'read',
        ],
        [
          'Ask somebody older how they learned it.',
          '어떻게 배웠는지 나이 많은 분께 물어보세요.',
          'listen',
        ],
        ['Take notes by hand for once.', '한 번쯤은 손으로 받아 적으세요.', 'stick'],
        [
          'Watch a how-to video, then try it once.',
          '방법 영상을 하나 보고 따라 해 보세요.',
          'stick',
        ],
        ['Look up the word you pretend to know.', '아는 척하던 그 말을 찾아보세요.', 'curious'],
        ['Write down one thing you didn’t know.', '몰랐던 것 하나를 적어 두세요.', 'stick'],
        ['Learn ten new words in another language.', '외국어 단어 열 개를 외우세요.', 'stick'],
      ],
      free: [
        ['Read on the couch until lunch.', '점심때까지 소파에서 책을 읽으세요.', 'read', 'early'],
        ['Read the book before you see the movie.', '영화 보기 전에 책부터 읽으세요.', 'read'],
        [
          'Learn one song, one dish or one trick.',
          '노래든 요리든 카드 마술이든 하나만 배우세요.',
          'stick',
        ],
        ['Listen to a talk on something new.', '처음 듣는 주제의 강연을 하나 들으세요.', 'listen'],
        [
          'Go to the library and stay an hour.',
          '도서관에 가서 한 시간만 있다 오세요.',
          'read',
          'open',
        ],
        ['Look up what you’ve always wondered.', '늘 궁금하던 것 하나를 찾아보세요.', 'curious'],
      ],
    },
    good: {
      both: [
        [
          'Practice for the test or the interview.',
          '시험이든 면접이든 연습하세요.',
          'stick',
          'chore',
        ],
      ],
      week: [
        ['Study the hard chapter first.', '어려운 장부터 공부하세요.', 'read'],
        [
          'Ask the expert your one real question.',
          '전문가에게 제일 궁금한 걸 하나 물어보세요.',
          'curious',
        ],
        ['Explain what you learned to one person.', '배운 걸 한 사람에게 설명해 보세요.', 'stick'],
      ],
      free: [
        ['Do one full lesson, start to finish.', '강의 하나를 처음부터 끝까지 들으세요.', 'listen'],
        ['Put what you learned on one page.', '배운 걸 종이 한 장에 요약하세요.', 'stick'],
        ['Read a whole chapter out loud.', '한 장을 소리 내서 읽으세요.', 'read'],
      ],
    },
    best: {
      both: [
        [
          'Learn it from the best person you know.',
          '아는 사람 중 제일 잘하는 사람에게 배우세요.',
          'listen',
        ],
        ['Finish the book you never finish.', '늘 끝까지 못 읽던 그 책을 다 읽으세요.', 'read'],
      ],
      week: [
        [
          'Join the class you keep reading about.',
          '자꾸 찾아보던 그 수업을 신청하세요.',
          'curious',
        ],
      ],
      free: [
        [
          'Take the first lesson in one new thing.',
          '배우고 싶은 걸 하나 골라서 첫 수업을 들으세요.',
          'stick',
        ],
      ],
    },
    leave: {
      week: [
        [
          'Don’t ask five people the same question.',
          '같은 질문을 다섯 사람에게 하지 마세요.',
          'more',
        ],
        [
          'Don’t open ten tabs to look up one thing.',
          '하나 찾자고 창을 열 개 열지 마세요.',
          'more',
        ],
        ['Don’t cram a whole chapter at night.', '밤에 한 단원을 몰아서 외우지 마세요.', 'circles'],
        ['Don’t lie in bed thinking in circles.', '누워서 같은 생각을 또 하지 마세요.', 'circles'],
        ['Don’t read the same page five times.', '같은 쪽을 다섯 번 읽지 마세요.', 'circles'],
        [
          'Don’t tidy your desk for an hour first.',
          '공부 전에 책상 정리로 한 시간을 쓰지 마세요.',
          'wait',
        ],
        ['Don’t let one wrong answer stop you.', '하나 틀렸다고 그만두지 마세요.', 'into'],
      ],
      free: [
        [
          'Don’t study all day. An hour is enough.',
          '하루 종일 공부하지 마세요. 한 시간이면 돼요.',
          'circles',
        ],
        [
          'Don’t watch five videos on one thing.',
          '같은 내용의 영상을 다섯 개 보지 마세요.',
          'more',
        ],
        ['Don’t get another textbook yet.', '교재를 벌써 하나 더 사지 마세요.', 'more'],
        ['Don’t quiz yourself at the table.', '밥 먹으면서까지 문제를 풀지 마세요.', 'circles'],
        ['Don’t give up after one try.', '한 번 해 보고 그만두지 마세요.', 'into'],
        [
          'Don’t save the reading for Sunday night.',
          '읽을거리를 일요일 밤으로 다 미루지 마세요.',
          'wait',
        ],
      ],
    },
  },
  sport: {
    do: {
      week: [
        ['Take the stairs, all the way up.', '엘리베이터 말고 계단으로 끝까지 올라가세요.'],
        ['Get off one stop early and walk.', '한 정거장 먼저 내려서 걸으세요.'],
        ['Hit one bucket of golf balls.', '골프 연습장에서 공 한 바구니만 치세요.', 'grown'],
        ['Do ten minutes, then decide about more.', '10분만 운동하고, 더 할지는 그때 정하세요.'],
        ['Put on your workout clothes first.', '운동복부터 입으세요.'],
        ['Stretch while the water boils.', '물이 끓는 동안 스트레칭하세요.'],
        ['Dance to three songs in the kitchen.', '부엌에서 노래 세 곡에 맞춰 춤추세요.'],
      ],
      free: [
        ['Go for a hike. Start with the easy trail.', '등산하러 가세요. 쉬운 길부터요.'],
        ['Play nine holes instead of eighteen.', '골프는 18홀 말고 9홀만 치세요.', 'grown', 'open'],
        ['Take your bike out for half an hour.', '자전거로 30분만 달리세요.'],
        ['Shoot some hoops. First to ten wins.', '농구 한 판 하세요. 먼저 10점을 내면 이겨요.'],
        ['Throw a ball around at the park.', '공원에서 공을 주고받으세요.'],
        ['Go for a swim. Ten laps, no more.', '수영장에 가서 열 바퀴만 도세요.', 'open'],
        ['Jog to the park and walk back.', '공원까지 뛰고, 돌아올 때는 걸으세요.'],
      ],
    },
    good: {
      week: [
        ['Book a tee time or a court.', '골프든 테니스든 칠 곳을 예약하세요.', 'grown'],
        ['Try one class at the gym.', '헬스장에서 단체 수업을 하나 들어 보세요.', 'grown'],
        ['Find someone to exercise with.', '같이 운동할 사람을 구하세요.'],
        ['Do one round more than last time.', '지난번보다 한 바퀴만 더 하세요.'],
        ['Beat your own time on the way home.', '집에 갈 때 내 기록보다 빨리 걸어 보세요.'],
      ],
      free: [
        ['Play a round of golf.', '골프 한 라운드 치고 오세요.', 'grown', 'open'],
        ['Take the longer trail.', '더 긴 등산로로 가 보세요.'],
        ['Play a full game, first to last.', '처음부터 끝까지 한 경기를 하세요.'],
        ['Sign up for a run or a match.', '달리기 대회든 시합이든 신청하세요.'],
      ],
    },
    best: {
      both: [
        ['Try to beat your own best.', '내 최고 기록에 도전하세요.'],
        ['Play the match you keep talking about.', '말만 하던 그 시합을 하세요.'],
        ['Do your whole favorite workout.', '제일 좋아하는 운동을 처음부터 끝까지 하세요.'],
      ],
    },
    leave: {
      week: [
        ['Don’t add more weight.', '무게를 더 올리지 마세요.', 'grown'],
        ['Don’t do the hard workout. Walk instead.', '힘든 운동은 하지 마세요. 걷기만 하세요.'],
        ['Don’t race anybody up the stairs.', '계단에서 누구와 겨루지 마세요.'],
        ['Don’t train twice in one day.', '하루에 운동을 두 번 하지 마세요.'],
        ['Don’t skip the warm-up.', '준비 운동을 빼먹지 마세요.'],
        ['Don’t try to beat your own time.', '내 기록을 깨려고 하지 마세요.'],
      ],
      free: [
        ['Don’t play the extra nine holes.', '골프는 9홀을 더 치지 마세요.', 'grown'],
        ['Don’t take the steep trail.', '가파른 길로 올라가지 마세요.'],
        ['Don’t play it like it’s the finals.', '그냥 하는 경기를 결승전처럼 하지 마세요.'],
        ['Don’t do a week’s workouts in one day.', '일주일 치 운동을 하루에 몰아서 하지 마세요.'],
        ['Don’t start a brand-new sport.', '처음 해 보는 운동은 시작하지 마세요.'],
      ],
    },
  },
  travel: {
    do: {
      week: [
        ['Take a street you’ve never walked down.', '한 번도 안 걸어 본 길로 가 보세요.'],
        ['Go home a different way.', '집에 갈 때 다른 길로 가세요.', 'late'],
        ['Go see the sunset from somewhere new.', '안 가 본 곳에서 노을을 보세요.', 'late'],
        ['Eat lunch in a part of town new to you.', '잘 모르는 동네에서 점심을 드세요.', 'early'],
        ['Mark one place to see on the map.', '가 보고 싶은 곳 하나를 지도에 표시하세요.'],
        ['Look up one place an hour away.', '한 시간 거리에 있는 곳을 하나 찾아보세요.'],
      ],
      free: [
        ['Take a train an hour out, and come back.', '기차로 한 시간 거리까지 갔다 오세요.'],
        ['Go see the beach, a lake or a river.', '바다든 호수든 강이든 보러 가세요.'],
        ['Walk around a small town nearby.', '가까운 작은 도시를 한 바퀴 걸으세요.'],
        ['See a place you’ve only read about.', '글로만 보던 곳에 직접 가 보세요.'],
        ['Take the pretty road, not the fast one.', '빠른 길 말고 경치 좋은 길로 가세요.'],
        ['Walk your own town like a visitor.', '여행 온 사람처럼 우리 동네를 걸어 보세요.'],
      ],
    },
    good: {
      week: [
        ['Pick the dates for a trip.', '여행 날짜를 잡으세요.'],
        ['Plan the trip, day by day.', '여행 계획을 하루씩 짜세요.'],
        ['Book the ticket you keep looking at.', '자꾸 들여다보던 그 표를 끊으세요.', 'grown'],
        ['Ask a friend to come along on a trip.', '친구에게 여행 같이 가자고 하세요.'],
      ],
      free: [
        ['Take a day trip, there and back.', '당일치기로 다녀오세요.'],
        ['Stay one night somewhere close.', '가까운 데서 하룻밤 자고 오세요.', 'grown'],
        ['Visit a friend in another town.', '다른 도시에 사는 친구에게 가 보세요.', 'grown'],
        ['Get on the first train that looks good.', '마음에 드는 기차를 골라 타 보세요.'],
      ],
    },
    best: {
      both: [['Pick the place you most want to see.', '늘 가 보고 싶던 곳을 정하세요.']],
      week: [
        ['Book the trip you keep talking about.', '말만 하던 그 여행을 예약하세요.', 'grown'],
        ['Say “Let’s go” and name the date.', '“가자” 하고 여행 날짜까지 말하세요.'],
      ],
      free: [
        ['Go to the place you always say you’ll go.', '언젠가 가야지 하던 그곳에 가세요.'],
        ['Take a half-day trip with one bag.', '가방 하나만 메고 반나절 여행을 다녀오세요.'],
      ],
    },
  },
  rest: {
    do: {
      both: [
        ['Walk around the block once.', '동네를 한 바퀴만 걸으세요.'],
        ['Eat lunch away from your screen.', '점심은 화면 없이 드세요.', 'early'],
        ['Go to bed one episode earlier.', '한 편만 덜 보고 주무세요.'],
        ['Open a window and make some tea.', '창문을 열고 차를 한 잔 타세요.'],
        ['Cook the easy thing you know by heart.', '눈 감고도 하는 쉬운 요리를 하세요.'],
        ['Play the album you know by heart.', '다 외우는 그 앨범을 틀어 놓으세요.'],
        ['Charge your phone in another room.', '휴대폰은 다른 방에서 충전하세요.'],
        ['Wear the comfortable shoes.', '편한 신발을 신으세요.'],
        ['Say no to one thing, and rest.', '하나는 거절하고 쉬세요.'],
        ['Sit outside for ten minutes.', '밖에 10분만 앉아 있으세요.'],
        ['Watch a movie you already love.', '좋아해서 또 보는 영화를 트세요.'],
        ['Take a twenty-minute nap.', '20분만 낮잠을 주무세요.'],
        ['Leave one hour with nothing in it.', '한 시간은 아무것도 넣지 말고 비워 두세요.'],
        ['Read something just for fun.', '재미로만 읽는 책을 펴세요.'],
        ['Take a long, warm shower.', '따뜻한 물로 천천히 씻으세요.'],
        ['Turn the lights down after dinner.', '저녁 먹고 나면 불을 조금 어둡게 하세요.', 'late'],
      ],
    },
    leave: {
      both: [
        ['Don’t plan anything after dinner.', '저녁 먹은 뒤에는 약속을 잡지 마세요.'],
        ['Don’t share big news. Pick another day.', '큰 소식은 이날 꺼내지 마세요.'],
        ['Don’t set five alarms. One is enough.', '알람을 다섯 개나 맞추지 마세요. 하나면 돼요.'],
        ['Don’t check the clock at lunch.', '점심때는 시계를 보지 마세요.'],
        ['Don’t start a show with eight seasons.', '시즌 8까지 있는 드라마는 시작하지 마세요.'],
        ['Don’t cut your own bangs.', '앞머리를 직접 자르지 마세요.'],
        ['Don’t read the comments.', '댓글은 읽지 마세요.'],
        ['Don’t say “five minutes” if it’s thirty.', '30분 걸릴 일에 “5분이면 돼” 하지 마세요.'],
        ['Don’t try the recipe with twenty steps.', '스무 단계짜리 요리는 시작하지 마세요.'],
        ['Don’t move the furniture at night.', '밤에 가구를 옮기지 마세요.'],
        ['Don’t answer texts after ten.', '밤 10시가 넘으면 문자에 답하지 마세요.'],
        ['Don’t fix what still works.', '잘 되는 걸 고치지 마세요.'],
        ['Don’t say yes before you check the date.', '날짜도 안 보고 간다고 하지 마세요.'],
        ['Don’t watch a whole season in one night.', '하룻밤에 드라마를 끝까지 보지 마세요.'],
        ['Don’t pack two things into one hour.', '한 시간에 두 가지를 넣지 마세요.'],
        ['Don’t make plans for the next month yet.', '다음 달 약속까지 벌써 잡지 마세요.'],
        ['Don’t say yes to one more thing.', '하나 더 하겠다고 하지 마세요.'],
        ['Don’t answer every message right away.', '메시지마다 바로 답하지 마세요.'],
      ],
      week: [
        ['Don’t skip lunch to get it done.', '끝내겠다고 점심을 거르지 마세요.'],
        ['Don’t take on a task that isn’t yours.', '내 일이 아닌 일을 맡지 마세요.'],
        ['Don’t go just because everyone goes.', '다들 간다고 따라가지 마세요.'],
      ],
      free: [
        ['Don’t pack your day off with favors.', '쉬는 날을 남의 부탁으로 채우지 마세요.'],
        [
          'Don’t replay last week in your head.',
          '지난주에 한 얘기를 머릿속에서 되풀이하지 마세요.',
        ],
        ['Don’t go if it only feels like a duty.', '가야 할 것 같아서 가지는 마세요.'],
      ],
    },
  },
  any: {
    good: {
      both: [
        ['Say yes to the next invitation.', '다음 초대에는 간다고 하세요.'],
        ['Wear the thing you keep saving.', '아껴 둔 그 옷을 입으세요.'],
        ['Do the fun thing first.', '재미있는 것부터 하세요.'],
        ['Play your favorite song, loud.', '제일 좋아하는 노래를 크게 트세요.'],
        ['Use the good plates.', '아끼는 그릇을 꺼내 쓰세요.'],
        ['Take the photo you’ll want to keep.', '오래 남길 사진을 한 장 찍으세요.'],
        ['Treat it like your birthday.', '내 생일인 것처럼 보내세요.'],
        ['Ask for the good table.', '좋은 자리로 달라고 하세요.'],
      ],
    },
    best: {
      both: [
        ['Do what you saved for a good day.', '좋은 날 하려고 아껴 둔 그 일을 하세요.'],
        ['Pick what you want most, and do it first.', '제일 하고 싶은 걸 골라서 그것부터 하세요.'],
        ['Set a date for what you look forward to.', '기다리던 그 일의 날짜를 잡으세요.'],
      ],
    },
  },
} as const satisfies Readonly<Record<KindId | 'any', Lines>>

/** The lines of a kind for a working day or a day off. */
export const linesOf = (kind: KindId | 'any', set: LineSet, part: ActPart): readonly ActRow[] => {
  const rows = (LINES as Readonly<Record<KindId | 'any', Lines>>)[kind][set]
  return [...(rows?.[part] ?? []), ...(rows?.both ?? [])]
}
