/**
 * What to do and what to leave on a day: the finished lines, [English, Korean].
 *
 * They are small examples we wrote for a part of life, not facts of the chart (the how page says so).
 * So every line is an order, never a forecast. Rules for a new line:
 *  - it fits the reason that stands under it: `home` lines are about family (the family sign), `things`
 *    lines about getting things done, `learn` lines on the "leave" side about overthinking, and so on;
 *  - no "today": the same line is read on other days and in a calendar file;
 *  - `week` lines are for working days, `free` lines for weekends and holidays (no office, no "next week":
 *    a holiday can be a Monday);
 *  - no job title, partner or child is assumed; nothing about money or health (honestyViolations);
 *  - two lines that can meet in one month never say nearly the same thing;
 *  - "they" and "them" only after the person has been named in the same line: nobody lives with "them";
 *  - at most 54 letters, so the bold line stays within two lines on a phone.
 */
export type ActTopic =
  | 'work'
  | 'people'
  | 'home'
  | 'making'
  | 'help'
  | 'things'
  | 'duty'
  | 'learn'
  | 'friends'
  | 'talk'

/**
 * `open`: needs a shop or a museum, left out when they are shut. `grown`: left out for under-19s. `early`,
 * `late`: a line for the first or the last part of a day, left out when the best hours are at the other end.
 */
export type ActNeed = 'open' | 'grown' | 'early' | 'late'
export type ActRow = readonly [en: string, ko: string, ...needs: ActNeed[]]
export type ActPart = 'week' | 'free'
/** The same name on working days and days off. */
function both(en: string, ko: string): Readonly<Record<ActPart, readonly [string, string]>> {
  return { week: [en, ko], free: [en, ko] }
}
type Table<T extends ActTopic> = Readonly<Record<T, Readonly<Record<ActPart, readonly ActRow[]>>>>

/** What a day without a mark is called: the part of life of its "do" row, [English, Korean]. */
export const TITLES: Readonly<
  Record<ActTopic, Readonly<Record<ActPart, readonly [string, string]>>>
> = {
  work: {
    week: ['A day for work', '일하기 좋은 날'],
    free: ['A day for work plans', '일 계획을 세우는 날'],
  },
  people: both('A day for someone close', '가까운 사람과 보내는 날'),
  home: both('A day for family', '가족의 날'),
  making: both('A day for your own project', '내 프로젝트를 하는 날'),
  help: both('A day to ask for help', '도움을 청하는 날'),
  things: both('A day to get things done', '일을 해치우는 날'),
  duty: both('A day to keep a promise', '약속을 지키는 날'),
  learn: both('A day to learn something', '배우는 날'),
  friends: both('A day for friends', '친구와 보내는 날'),
  talk: both('A day to speak up', '하고 싶은 말을 하는 날'),
}

export const DO_LINES: Table<ActTopic> = {
  // The work sign and the day's animal go together.
  work: {
    week: [
      [
        'Send the work message you rewrote three times.',
        '세 번 고쳐 쓴 그 업무 메시지를 보내세요.',
      ],
      ['Ask the question at work you’ve been saving.', '일터에서 미뤄 둔 질문을 하세요.'],
      ['Show your work before it’s perfect.', '완벽해지기 전에 먼저 보여 주세요.'],
      [
        'Eat lunch with someone new from work.',
        '일터에서 잘 모르던 사람과 점심을 드세요.',
        'early',
      ],
      ['Tell someone at work what you just finished.', '방금 끝낸 일을 일터 사람에게 알리세요.'],
      ['Finish the half-done job before a new one.', '새 일 전에 하다 만 일부터 끝내세요.'],
      [
        'Ask a coworker how they do that so fast.',
        '동료에게 어떻게 그렇게 빨리 하는지 물어보세요.',
      ],
      [
        'Tell your boss what you’d like to do more of.',
        '더 하고 싶은 일이 뭔지 상사에게 말하세요.',
      ],
    ],
    free: [
      ['Read about the job you’d like next.', '다음에 하고 싶은 일을 찾아 읽으세요.'],
      ['Write down one work idea, then stop.', '일 아이디어 하나만 적고 덮으세요.'],
      [
        'Tell a friend what you’d love to do for work.',
        '어떤 일을 하고 싶은지 친구에게 말해 보세요.',
      ],
      ['Thank someone you work with, just because.', '같이 일하는 사람에게 그냥 고맙다고 하세요.'],
      ['Lay out your things for the next work day.', '다음에 일하러 갈 때 쓸 걸 미리 챙겨 두세요.'],
      [
        'Tell your family what you do all day at work.',
        '요즘 무슨 일을 하는지 가족에게 얘기해 주세요.',
      ],
    ],
  },
  // The sign for close people and the day's animal go together.
  people: {
    week: [
      ['Eat with the one who makes you laugh.', '나를 웃게 하는 그 사람과 밥을 드세요.'],
      [
        'Call the person you like best. Don’t text.',
        '제일 좋아하는 사람에게 문자 말고 전화하세요.',
      ],
      [
        'Give someone a compliment out loud at dinner.',
        '저녁 먹으면서 한 사람을 소리 내서 칭찬하세요.',
        'late',
      ],
      [
        'Take a walk with someone, phones in pockets.',
        '누군가와 같이 걸으세요. 휴대폰은 주머니에 넣고요.',
      ],
      [
        'Put a nice note in your favorite person’s bag.',
        '제일 좋아하는 사람 가방에 다정한 쪽지를 넣어 두세요.',
      ],
      [
        'Ask a friend about their day, and really listen.',
        '친구에게 하루가 어땠는지 묻고, 끝까지 들으세요.',
      ],
      [
        'Do the chore someone else always ends up doing.',
        '늘 다른 사람이 하던 집안일을 대신 하세요.',
      ],
      [
        'Watch the movie a friend picked. No sighing.',
        '친구가 고른 영화를 보세요. 한숨은 쉬지 말고요.',
      ],
    ],
    free: [
      [
        'Have brunch with the person you like best.',
        '제일 좋아하는 사람과 브런치를 드세요.',
        'early',
      ],
      ['Go out for coffee, just the two of you.', '둘이서 커피 한잔하러 가세요.', 'open'],
      ['Cook one person their favorite dish.', '한 사람이 제일 좋아하는 요리를 해 주세요.'],
      [
        'Ask someone close the question you always put off.',
        '가까운 사람에게 늘 미뤄 온 질문을 하세요.',
      ],
      [
        'Take someone you like somewhere, without a plan.',
        '좋아하는 사람과 계획 없이 어디든 가 보세요.',
        'grown',
      ],
      [
        'Do nothing for an hour with someone you like.',
        '좋아하는 사람과 한 시간 동안 그냥 쉬세요.',
      ],
    ],
  },
  // The family sign and the day's animal go together.
  home: {
    week: [
      [
        'Call your family before you do the dishes.',
        '설거지하기 전에 가족에게 전화하세요.',
        'grown',
        'late',
      ],
      ['Send your family one photo.', '가족에게 사진 한 장을 보내세요.'],
      ['Make the dinner you grew up with.', '어릴 때 먹던 저녁을 차리세요.', 'grown', 'late'],
      ['Text the cousin you never text.', '연락 안 하던 사촌에게 문자하세요.'],
      [
        'Ask the oldest one in the family a question.',
        '집안에서 제일 나이 많은 분께 하나 물어보세요.',
      ],
      ['Eat dinner with family, screens off.', '화면은 끄고 가족과 저녁을 드세요.', 'late'],
      ['Thank the one who raised you.', '나를 키워 준 사람에게 고맙다고 하세요.'],
      ['Do one thing at home nobody asked you to.', '집에서 아무도 안 시킨 일 하나를 하세요.'],
    ],
    free: [
      ['Have a long lunch with your family.', '가족과 점심을 길게 드세요.', 'early'],
      ['Look through the old family photos together.', '옛날 가족사진을 같이 넘겨 보세요.'],
      ['Get the family recipe and cook it.', '집안 요리법을 물어보고 직접 만들어 보세요.'],
      ['Go for a walk with your whole family.', '온 가족과 같이 산책하세요.'],
      [
        'Drop by family and help with one small thing.',
        '가족에게 들러 작은 일 하나를 도와주세요.',
        'grown',
      ],
      ['Call the relative who lives far away.', '멀리 사는 친척에게 전화하세요.'],
    ],
  },
  // The project sign and the day's animal go together.
  making: {
    week: [
      ['Let one person see your project.', '내가 만드는 걸 한 사람에게 보여 주세요.'],
      ['Give your own project the first free hour.', '비는 첫 한 시간을 내 프로젝트에 쓰세요.'],
      ['Say your idea out loud, in one sentence.', '내 아이디어를 한 문장으로 말해 보세요.'],
      ['Write the first page. Only the first.', '첫 쪽을 쓰세요. 첫 쪽만요.'],
      ['Sketch your idea on paper first.', '아이디어를 종이에 먼저 그려 보세요.'],
      ['Give your project a name.', '내 프로젝트에 이름을 붙이세요.'],
      ['Pick one idea and drop the other two.', '아이디어는 하나만 고르고 둘은 버리세요.'],
      [
        'Fix the weakest part of your project first.',
        '내 프로젝트에서 제일 약한 부분부터 고치세요.',
      ],
    ],
    free: [
      ['Finish one thing you started months ago.', '몇 달 전에 시작한 것 하나를 끝내세요.'],
      ['Post the photo you keep looking at.', '자꾸 들여다보던 그 사진을 올리세요.', 'grown'],
      ['Give two whole hours to your own thing.', '두 시간을 통째로 내가 하고 싶던 것에 쓰세요.'],
      ['Cook, draw or build something new.', '새로운 걸 요리하거나 그리거나 만드세요.'],
      [
        'Get out the thing you used to play or paint.',
        '예전에 연주하거나 그리던 걸 다시 꺼내세요.',
      ],
      ['Make a gift instead of choosing one.', '선물을 고르지 말고 직접 만드세요.'],
    ],
  },
  // The day's animal is one of the two helper animals: ask, and let yourself be helped.
  help: {
    week: [
      ['Ask someone to look it over before you send it.', '보내기 전에 한번 봐 달라고 하세요.'],
      ['Ask someone who has done it before.', '먼저 해 본 사람에게 물어보세요.'],
      ['Say yes when somebody offers a hand.', '누가 도와준다고 하면 그러라고 하세요.'],
      ['Ask a friend, “Who do you know who…?”', '“혹시 아는 사람 있어?” 하고 물어보세요.'],
      ['Tell someone what you’re looking for.', '무엇을 찾고 있는지 누군가에게 말하세요.'],
      ['Hand half of your list to someone else.', '할 일 절반은 다른 사람에게 맡기세요.'],
    ],
    free: [
      ['Get someone to help you with the heavy thing.', '무거운 건 같이 들자고 하세요.'],
      ['Let somebody else cook.', '요리는 다른 사람에게 맡기세요.'],
      ['Ask someone good at it to show you once.', '잘하는 사람에게 한 번만 보여 달라고 하세요.'],
      ['Call the person who always knows how.', '늘 방법을 아는 그 사람에게 전화하세요.'],
      ['Let a friend pick the place.', '어디로 갈지는 친구가 고르게 하세요.'],
    ],
  },
  // "…is for getting things done."
  things: {
    week: [
      [
        'Check off three small things before lunch.',
        '점심 전에 작은 일 세 가지를 끝내세요.',
        'early',
      ],
      ['Make the call you’ve moved to “tomorrow.”', '“내일”로 미뤄 온 그 전화를 거세요.'],
      ['Answer your three oldest messages.', '제일 오래된 메시지 세 개에 답하세요.'],
      ['Return the thing you keep meaning to return.', '돌려줘야지 하던 그걸 돌려주세요.'],
      ['Empty the one drawer you never open.', '절대 안 여는 그 서랍을 비우세요.'],
      ['Do the two-minute thing right now.', '2분이면 되는 일을 바로 하세요.'],
    ],
    free: [
      ['Do all your errands before lunch.', '볼일을 점심 전에 다 끝내세요.', 'open', 'early'],
      ['Clear one shelf. Keep what you use.', '선반 하나를 비우고 쓰는 것만 남기세요.'],
      ['Hang the picture you never got around to.', '걸어야지 하던 그 그림을 거세요.'],
      ['Empty the bag you carry every day.', '날마다 드는 그 가방을 비우세요.'],
      ['Fix the small thing that bugs you every day.', '날마다 거슬리던 작은 걸 고치세요.'],
      ['Throw out the pens that don’t write.', '안 나오는 펜을 다 버리세요.'],
    ],
  },
  // "…is for keeping promises." Under-19s read these for the school sign as well.
  duty: {
    week: [
      ['Do the thing you promised, first.', '약속한 일을 제일 먼저 하세요.'],
      ['Be ten minutes early.', '10분 일찍 가세요.'],
      ['Fill out the form you’ve been putting off.', '미뤄 둔 그 서류를 쓰세요.'],
      ['Give a clear yes or a clear no.', '된다, 안 된다를 분명히 말하세요.'],
      ['Follow the instructions, step by step.', '설명서대로 한 단계씩 하세요.'],
      ['Write down what you said you’d do.', '하겠다고 한 걸 적어 두세요.'],
    ],
    free: [
      ['Bring what you said you’d bring.', '가져오기로 한 걸 챙겨 가세요.'],
      ['Show up on time, and help clean up.', '제시간에 가고, 치우는 것까지 도와주세요.'],
      ['Keep the one plan you made.', '잡아 둔 약속 하나를 지키세요.'],
      ['Write the thank-you note you owe.', '밀린 감사 인사를 쓰세요.'],
      ['Do the favor you said you’d do “sometime.”', '“언제 한번” 해 준다던 그 일을 해 주세요.'],
    ],
  },
  // "…is for learning and being looked after."
  learn: {
    week: [
      ['Read ten pages, phone in another room.', '휴대폰은 딴 방에 두고 열 쪽만 읽으세요.'],
      [
        'Ask somebody older how they got started.',
        '처음에 어떻게 시작했는지 나이 많은 분께 물어보세요.',
      ],
      ['Let somebody make you dinner.', '누가 차려 주는 저녁을 드세요.', 'late'],
      ['Watch a how-to video, then try it once.', '방법 영상을 하나 보고 따라 해 보세요.'],
      ['Look up the word you always pretend to know.', '아는 척하던 그 말을 찾아보세요.'],
      ['Write down one thing you didn’t know.', '몰랐던 것 하나를 적어 두세요.'],
    ],
    free: [
      ['Read on the couch until lunch.', '점심때까지 소파에서 책을 읽으세요.', 'early'],
      ['Go to the museum you always walk past.', '늘 지나치기만 하던 박물관에 가 보세요.', 'open'],
      ['Let someone take care of you for once.', '한 번쯤은 남이 챙겨 주게 두세요.'],
      ['Watch the documentary you saved.', '저장해 둔 그 다큐멘터리를 보세요.'],
      [
        'Learn one song, one dish or one card trick.',
        '노래든 요리든 카드 마술이든 하나만 배우세요.',
      ],
    ],
  },
  // "…is for friends."
  friends: {
    week: [
      ['Take a friend along, wherever you go.', '어디를 가든 친구와 같이 가세요.'],
      ['Be the first to text the group.', '단톡방에 먼저 말을 거세요.'],
      ['Send a friend the thing that made you laugh.', '웃긴 걸 보면 친구에게 바로 보내세요.'],
      ['Cheer for someone out loud.', '누군가를 소리 내서 응원하세요.'],
      ['Ask a friend how the big thing went.', '친구에게 그 큰일은 어떻게 됐는지 물어보세요.'],
      ['Say “same here” and tell the story.', '“나도 그래” 하고 그 얘기를 들려주세요.'],
    ],
    free: [
      ['Get the group together. Four is enough.', '친구들을 모으세요. 넷이면 충분해요.'],
      ['Play cards or a board game with friends.', '친구들과 카드나 보드게임을 하세요.'],
      ['Meet up with the friend you only text.', '문자로만 보던 친구를 만나세요.', 'grown'],
      ['Order one big dish and share it.', '큰 요리 하나를 시켜서 나눠 드세요.', 'open'],
      ['Ask a friend over, mess and all.', '집이 어질러졌어도 친구를 부르세요.'],
    ],
  },
  // "…is for saying what you think."
  talk: {
    week: [
      ['Say your idea while everyone’s still there.', '다들 있을 때 내 생각을 말하세요.'],
      ['Tell your good story at lunch.', '점심때 그 재미있는 얘기를 하세요.', 'early'],
      [
        'Write the message you’ve been drafting in your head.',
        '머릿속으로만 쓰던 메시지를 쓰세요.',
      ],
      ['Be the first to ask a question.', '제일 먼저 질문하세요.'],
      ['Send a voice note instead of a text.', '문자 대신 음성 메시지를 보내세요.'],
      ['Say what you really think of the plan.', '그 계획을 어떻게 생각하는지 솔직히 말하세요.'],
    ],
    free: [
      ['Tell the story your friends always ask for.', '친구들이 늘 해 달라는 그 얘기를 하세요.'],
      ['Sing in the car. Loud.', '차에서 노래하세요. 크게요.'],
      ['Teach somebody the thing you’re good at.', '잘하는 것 하나를 누군가에게 가르쳐 주세요.'],
      ['Give the speech you practice in the shower.', '샤워하면서 연습하던 그 말을 진짜로 하세요.'],
      ['Say what you’d like to do before anyone asks.', '묻기 전에 뭘 하고 싶은지 먼저 말하세요.'],
    ],
  },
}

export const LEAVE_LINES: Table<Exclude<ActTopic, 'help'>> = {
  work: {
    week: [
      ['Don’t answer the work chat after dinner.', '저녁 먹은 뒤에는 업무 채팅에 답하지 마세요.'],
      ['Don’t argue at work. Write it down first.', '일터에서 다투지 말고 먼저 적어 두세요.'],
      ['Don’t take on one more job at work.', '일터에서 일을 하나 더 맡지 마세요.'],
      ['Don’t send the long work email. Save it.', '긴 업무 메일은 보내지 말고 저장해 두세요.'],
      ['Don’t redo a coworker’s part.', '동료가 맡은 부분을 다시 하지 마세요.'],
      ['Don’t read work messages before breakfast.', '아침 먹기 전에 업무 메시지를 읽지 마세요.'],
      ['Don’t stay late just to look busy.', '바빠 보이려고 늦게까지 남지 마세요.'],
      ['Don’t promise your boss a date yet.', '상사에게 날짜부터 약속하지 마세요.'],
    ],
    free: [
      ['Leave work alone, even one email.', '일은 메일 한 통도 열지 마세요.'],
      ['No work talk at the table.', '밥상에서 일 얘기는 하지 마세요.'],
      ['Leave the work laptop in its bag.', '업무 노트북은 가방에 그대로 두세요.'],
      ['Don’t peek at the work chat.', '업무 채팅은 들여다보지 마세요.'],
      ['Save the work to-do list for a work day.', '일할 목록은 일하러 가는 날에 쓰세요.'],
      ['Don’t tell that work story again.', '그 회사 얘기를 또 하지 마세요.'],
    ],
  },
  people: {
    week: [
      ['Don’t have the big talk over text.', '중요한 얘기를 문자로 하지 마세요.'],
      ['Don’t bring up the old fight.', '예전에 다툰 얘기는 꺼내지 마세요.'],
      ['Don’t read too much into a short reply.', '짧은 답장에 너무 마음 쓰지 마세요.'],
      ['Don’t ask “Are you mad at me?” twice.', '“나한테 화났어?”를 두 번 묻지 마세요.'],
      ['Don’t say “I’m fine” if you’re not.', '괜찮지 않으면서 “괜찮아” 하지 마세요.'],
      ['Don’t text back while you’re annoyed.', '짜증 난 채로 답장하지 마세요.'],
      [
        'Don’t give advice when a friend just wants to talk.',
        '친구가 그냥 들어 달라고 할 때 해결책부터 내지 마세요.',
      ],
      ['Don’t expect anyone to guess what’s wrong.', '말 안 해도 누가 알아주기를 바라지 마세요.'],
    ],
    free: [
      ['Don’t count who did more.', '누가 더 했는지 세지 마세요.'],
      ['Don’t plan somebody else’s whole day.', '남의 하루까지 다 정하지 마세요.'],
      ['Don’t start the big talk at bedtime.', '잘 시간에 큰 얘기를 시작하지 마세요.'],
      ['Don’t cancel at the last minute.', '직전에 약속을 깨지 마세요.'],
      ['Don’t look at your phone while someone’s talking.', '누가 말할 때 휴대폰을 보지 마세요.'],
      ['Don’t say “you always” or “you never.”', '“너는 맨날”이라는 말은 하지 마세요.'],
    ],
  },
  home: {
    week: [
      ['Don’t reply in the family chat right away.', '가족 단톡방에 바로 답하지 마세요.'],
      ['Don’t take sides in a family fight.', '집안 다툼에서 편들지 마세요.'],
      ['Don’t rush into a promise to your family.', '가족에게 급하게 약속부터 하지 마세요.'],
      ['Don’t ask who left the dishes.', '설거지를 누가 안 했는지 묻지 마세요.'],
      ['Don’t call home to win an argument.', '따지려고 집에 전화하지 마세요.', 'grown'],
      ['Don’t take things at home without asking.', '집에 있는 물건을 말없이 가져가지 마세요.'],
      ['Don’t tell a relative how to live.', '친척에게 이래라저래라 하지 마세요.'],
      ['Don’t clean the whole house in one night.', '하룻밤에 온 집을 다 치우려 하지 마세요.'],
    ],
    free: [
      ['Skip the old family debate.', '늘 하던 집안 논쟁은 넘어가세요.'],
      [
        'Visit family, but don’t stay all day.',
        '가족에게 들르되 하루 종일 있지는 마세요.',
        'grown',
      ],
      ['Don’t do all the family chores by yourself.', '집안일을 혼자 다 하지 마세요.'],
      ['Don’t rearrange somebody else’s kitchen.', '남의 부엌을 내 식으로 바꾸지 마세요.'],
      ['Don’t answer “So when are you going to…?”', '“너는 언제 할 거니?”에는 웃고 넘어가세요.'],
      ['Don’t bring up the past over dessert.', '디저트 먹다가 옛일을 꺼내지 마세요.'],
    ],
  },
  making: {
    week: [
      ['Don’t scrap your project and start over.', '만들던 걸 다 엎고 다시 시작하지 마세요.'],
      ['Don’t show your draft yet.', '초안은 아직 보여 주지 마세요.'],
      ['Don’t start a second project.', '프로젝트를 하나 더 벌이지 마세요.'],
      ['Don’t post it the minute it’s done.', '만들자마자 올리지 마세요.'],
      [
        'Don’t ask ten people if your idea is good.',
        '내 아이디어가 어떤지 열 사람에게 묻지 마세요.',
      ],
      ['Don’t add one more thing to your project.', '내 프로젝트에 하나 더 붙이지 마세요.'],
      [
        'Don’t fuss over one small detail all evening.',
        '저녁 내내 작은 것 하나만 붙잡고 있지 마세요.',
      ],
      ['Don’t give yourself a new deadline.', '나에게 새 마감을 정하지 마세요.'],
    ],
    free: [
      ['Leave your own project alone for one day.', '내 프로젝트는 하루 쉬세요.'],
      ['Don’t judge what you made last week.', '지난주에 만든 걸 평가하지 마세요.'],
      ['Don’t turn your hobby into homework.', '취미를 숙제로 만들지 마세요.'],
      ['Don’t get more supplies for your project yet.', '내 프로젝트 재료를 벌써 더 사지 마세요.'],
      ['Don’t explain your project at dinner.', '저녁 먹으면서 내 프로젝트를 설명하지 마세요.'],
      ['Don’t stay up late over your project.', '내 프로젝트 하느라 늦게까지 깨어 있지 마세요.'],
    ],
  },
  // "…can mean errands that pile up."
  things: {
    week: [
      ['Don’t start five errands at once.', '볼일 다섯 개를 한꺼번에 시작하지 마세요.'],
      ['Don’t squeeze in one more stop.', '들를 곳을 하나 더 끼워 넣지 마세요.'],
      ['Don’t rush the last ten minutes.', '마지막 10분을 서두르지 마세요.'],
      ['Don’t promise anything by tomorrow.', '내일까지 된다고 약속하지 마세요.'],
      ['Don’t put ten things on the list.', '목록에 열 가지를 적지 마세요.'],
      ['Leave the dishes until morning.', '설거지는 아침까지 그냥 두세요.'],
    ],
    free: [
      ['Don’t put four things in one afternoon.', '한 오후에 네 가지를 넣지 마세요.'],
      ['Don’t clean out the whole garage.', '창고를 통째로 치우지 마세요.'],
      ['Leave one errand for another day.', '볼일 하나는 다른 날로 넘기세요.'],
      [
        'Don’t go to a third store for one thing.',
        '그거 하나 찾자고 세 번째 가게까지 가지 마세요.',
        'open',
      ],
      ['Don’t say you’ll “just quickly” do it.', '“이것만 잠깐” 하면서 시작하지 마세요.'],
    ],
  },
  // "…can mean duties that pile up."
  duty: {
    week: [
      ['Don’t say yes to one more thing.', '하나 더 하겠다고 하지 마세요.'],
      ['Don’t raise your hand just because it’s quiet.', '조용하다고 먼저 손들지 마세요.'],
      ['Don’t skip lunch to get it done.', '끝내겠다고 점심을 거르지 마세요.'],
      ['Don’t do what somebody else promised.', '남이 하기로 한 일까지 하지 마세요.'],
      ['Don’t take on a task that isn’t yours.', '내 일이 아닌 일을 맡지 마세요.'],
      ['Take one “I really should” off your list.', '“해야 하는데” 하나는 목록에서 빼세요.'],
    ],
    free: [
      ['Don’t turn the day into a to-do list.', '하루를 할 일 목록으로 만들지 마세요.'],
      ['Don’t be the one who plans it all.', '혼자 다 계획하지 마세요.'],
      ['Don’t go only because you feel you should.', '가야 할 것 같아서 가지는 마세요.'],
      ['Don’t pack your day off with favors.', '쉬는 날을 남의 부탁으로 채우지 마세요.'],
      ['Let one message wait.', '메시지 하나는 나중에 답하세요.'],
    ],
  },
  // "…can mean overthinking."
  learn: {
    week: [
      ['Don’t ask five people the same question.', '같은 질문을 다섯 사람에게 하지 마세요.'],
      ['Don’t read one more review. Pick one.', '후기는 그만 읽고 하나 고르세요.'],
      ['Don’t wait until you feel ready.', '준비됐다고 느낄 때까지 기다리지 마세요.'],
      ['Don’t lie in bed going over the same thing.', '누워서 같은 생각을 또 하지 마세요.'],
      ['Don’t reread what you already sent.', '이미 보낸 글을 다시 읽지 마세요.'],
      ['Don’t write another list of pros and cons.', '장단점 목록을 또 만들지 마세요.'],
    ],
    free: [
      ['Don’t think about it on the couch. Walk.', '소파에서 고민하지 말고 걸으세요.'],
      [
        'Don’t scroll until you find a better idea.',
        '더 좋은 게 나올 때까지 휴대폰만 넘기지 마세요.',
      ],
      ['Don’t guess what a text meant. Ask.', '문자가 무슨 뜻일까 고민하지 말고 물어보세요.'],
      [
        'Don’t replay last week’s talk in your head.',
        '지난주에 한 얘기를 머릿속에서 되풀이하지 마세요.',
      ],
      ['Don’t research a trip all afternoon.', '여행 정보만 오후 내내 찾지 마세요.'],
    ],
  },
  // "…can mean rivals."
  friends: {
    week: [
      ['Don’t turn a chat into a contest.', '얘기를 경쟁으로 만들지 마세요.'],
      ['Don’t say yes just to keep up with others.', '남들 따라서 하겠다고 하지 마세요.'],
      ['Don’t answer a friend’s story with a bigger one.', '친구 얘기에 더 센 얘기로 받지 마세요.'],
      ['Don’t compare. Close the app.', '비교하지 마세요. 앱을 닫으세요.'],
      ['Let the other person have the last word.', '마지막 말은 상대에게 맡기세요.'],
      ['Don’t reply just to be right.', '내가 맞다는 걸 보이려고 답하지 마세요.'],
    ],
    free: [
      ['Let somebody else win the game.', '게임 한 판은 져 주세요.'],
      ['Don’t split the bill down to the cent.', '동전까지 나눠 계산하지 마세요.', 'grown'],
      ['Don’t compare your weekend with a friend’s.', '내 주말을 친구의 주말과 비교하지 마세요.'],
      ['Don’t argue about the rules of the game.', '게임 규칙을 두고 다투지 마세요.'],
      ['Don’t say you did it first.', '“내가 먼저 해 봤어” 하지 마세요.'],
    ],
  },
  // "…can mean too much talk."
  talk: {
    week: [
      ['Don’t correct people in front of others.', '남들 앞에서 틀린 걸 짚지 마세요.'],
      ['Count to three before you answer.', '대답하기 전에 셋을 세세요.'],
      ['Don’t send the joke you had to read twice.', '두 번 읽어 본 그 농담은 보내지 마세요.'],
      ['Don’t explain it a third time.', '세 번째로 또 설명하지 마세요.'],
      ['Don’t tell everyone before it’s settled.', '정해지기 전에 말하고 다니지 마세요.'],
      ['Don’t fill every silence.', '조용한 순간을 말로 다 채우지 마세요.'],
    ],
    free: [
      ['Don’t give advice nobody asked for.', '아무도 안 물은 조언은 하지 마세요.'],
      ['Don’t pass on a secret, even a small one.', '작은 비밀도 옮기지 마세요.'],
      ['Don’t post at midnight.', '한밤중에 글을 올리지 마세요.'],
      ['Let somebody else finish the story.', '얘기의 끝은 다른 사람에게 맡기세요.'],
      ['Don’t talk through the movie.', '영화 보면서 말하지 마세요.'],
    ],
  },
}

/** Only on the one best day of a month: one bigger step. Taken in turn by month. */
export const BEST_LINES: Table<ActTopic> = {
  work: {
    week: [
      ['Ask for the thing you want at work.', '일에서 원하는 걸 달라고 하세요.'],
      ['Send the application you’ve been working on.', '준비해 온 지원서를 보내세요.'],
      ['Say at work what you’d like to do next.', '다음에 하고 싶은 일을 일터에서 말하세요.'],
    ],
    free: [
      ['Write down what you’ll ask for at work.', '일에서 무엇을 달라고 할지 적어 두세요.'],
      ['Finish your résumé and show it to a friend.', '이력서를 끝내고 친구에게 보여 주세요.'],
      [
        'Pick the job you want next. Say it out loud.',
        '다음에 갖고 싶은 일을 정하고 소리 내서 말하세요.',
      ],
    ],
  },
  people: {
    week: [
      ['Make the plan with the person you like best.', '제일 좋아하는 사람과 약속을 잡으세요.'],
      ['Tell one person what they mean to you.', '한 사람에게, 나에게 어떤 사람인지 말해 주세요.'],
      ['Give the whole evening to one person.', '저녁 시간을 통째로 한 사람에게 쓰세요.', 'late'],
    ],
    free: [
      ['Give the whole day to one person.', '하루를 통째로 한 사람에게 쓰세요.'],
      [
        'Tell someone you love the thing you never say.',
        '사랑하는 사람에게 늘 못 하던 말을 하세요.',
      ],
      [
        'Take someone to the place you always talk about.',
        '늘 말하던 그곳에 한 사람을 데려가세요.',
        'grown',
      ],
    ],
  },
  home: {
    week: [
      ['Set a date with the family you see too little.', '자주 못 보는 가족과 날짜를 잡으세요.'],
      ['Get the whole family around one table.', '온 가족을 한 식탁에 모으세요.', 'late'],
      ['Tell your family the good news first.', '좋은 소식은 가족에게 제일 먼저 알리세요.'],
    ],
    free: [
      ['Go and see the family you see too little.', '자주 못 보는 가족에게 가세요.'],
      [
        'Invite the family over. Your place, your food.',
        '가족을 집으로 부르세요. 내 음식으로요.',
        'grown',
      ],
      ['Take one new photo with the whole family.', '온 가족이 새 사진 한 장을 찍으세요.'],
    ],
  },
  making: {
    week: [
      ['Start the big project you keep talking about.', '말로만 하던 그 큰 프로젝트를 시작하세요.'],
      [
        'Put your work out there, with your name on it.',
        '내가 만든 걸 내 이름을 걸고 내놓으세요.',
        'grown',
      ],
      ['Enter your project for something real.', '내가 만든 걸로 진짜 무대에 지원하세요.'],
    ],
    free: [
      ['Start the big project you keep talking about.', '말로만 하던 그 큰 프로젝트를 시작하세요.'],
      ['Show your project to the whole room.', '모인 사람 모두에게 내 프로젝트를 보여 주세요.'],
      [
        'Give the whole day to the thing you love making.',
        '하루를 통째로 제일 좋아하는 것 만들기에 쓰세요.',
      ],
    ],
  },
  help: {
    week: [
      ['Ask for the big favor, the one you keep putting off.', '계속 미뤄 온 그 큰 부탁을 하세요.'],
      [
        'Ask someone with your dream job how they got it.',
        '내가 꿈꾸는 일을 하는 사람에게 어떻게 시작했는지 물어보세요.',
        'grown',
      ],
      [
        'Say yes to the offer you’ve been too shy to take.',
        '미안해서 못 받던 그 제안을 받으세요.',
        'grown',
      ],
    ],
    free: [
      ['Ask for the big favor, the one you keep putting off.', '계속 미뤄 온 그 큰 부탁을 하세요.'],
      [
        'Ask someone with your dream job how they got it.',
        '내가 꿈꾸는 일을 하는 사람에게 어떻게 시작했는지 물어보세요.',
        'grown',
      ],
      ['Get three people to help with the big thing.', '세 사람을 불러 그 큰일을 같이 하세요.'],
    ],
  },
  things: {
    week: [
      ['Do the one big chore you’ve been dodging.', '피해 다니던 그 큰일 하나를 하세요.'],
      ['Finish the thing that’s been 90% done for weeks.', '몇 주째 90%인 그 일을 끝내세요.'],
      ['Settle the thing you keep saying you’ll settle.', '정리해야지 하던 그 일을 정리하세요.'],
    ],
    free: [
      ['Do the one big chore you’ve been dodging.', '피해 다니던 그 큰일 하나를 하세요.'],
      ['Clear the room you keep the door closed on.', '문 닫아 두고 지내던 그 방을 치우세요.'],
      ['Finish the thing that’s been 90% done for weeks.', '몇 주째 90%인 그 일을 끝내세요.'],
    ],
  },
  duty: {
    week: [
      ['Keep the promise people stopped asking about.', '다들 더는 묻지 않는 그 약속을 지키세요.'],
      ['Take the lead for one day.', '하루만 앞장서 보세요.'],
      ['Say yes to being in charge.', '책임을 맡겠다고 하세요.'],
    ],
    free: [
      ['Keep the promise people stopped asking about.', '다들 더는 묻지 않는 그 약속을 지키세요.'],
      ['Be the one who gets everybody there.', '모두를 데리고 가는 사람이 되어 보세요.'],
      ['Make one promise, and write the date down.', '약속 하나를 하고 날짜를 적으세요.'],
    ],
  },
  learn: {
    week: [
      ['Join the class you keep reading about.', '자꾸 찾아보던 그 수업을 신청하세요.'],
      ['Ask the best person you know to teach you.', '아는 사람 중 제일 잘하는 사람에게 배우세요.'],
      ['Finish the book you never finish.', '늘 끝까지 못 읽던 그 책을 다 읽으세요.'],
    ],
    free: [
      ['Finish the book you never finish.', '늘 끝까지 못 읽던 그 책을 다 읽으세요.'],
      ['Ask the best person you know to teach you.', '아는 사람 중 제일 잘하는 사람에게 배우세요.'],
      [
        'Give the whole day to one thing you want to learn.',
        '배우고 싶은 것 하나에 하루를 통째로 쓰세요.',
      ],
    ],
  },
  friends: {
    week: [
      ['Call the friend you keep meaning to call.', '늘 전화해야지 하던 그 친구에게 전화하세요.'],
      ['Start the thing you two always talk about.', '둘이 늘 말만 하던 그걸 시작하세요.'],
      ['Make up with the friend you miss.', '보고 싶은 그 친구와 화해하세요.'],
    ],
    free: [
      ['Call the friend you keep meaning to call.', '늘 전화해야지 하던 그 친구에게 전화하세요.'],
      ['Start the thing you two always talk about.', '둘이 늘 말만 하던 그걸 시작하세요.'],
      ['Make up with the friend you miss.', '보고 싶은 그 친구와 화해하세요.'],
    ],
  },
  talk: {
    week: [
      ['Put your idea in front of people.', '내 생각을 사람들 앞에 내놓으세요.'],
      [
        'Say it out loud, to the one who should hear it.',
        '들어야 할 그 사람에게 소리 내서 말하세요.',
      ],
      [
        'Tell one person the story you’ve never told.',
        '한 번도 안 한 그 얘기를 한 사람에게 들려주세요.',
      ],
    ],
    free: [
      [
        'Say it out loud, to the one who should hear it.',
        '들어야 할 그 사람에게 소리 내서 말하세요.',
      ],
      [
        'Tell one person the story you’ve never told.',
        '한 번도 안 한 그 얘기를 한 사람에게 들려주세요.',
      ],
      ['Raise a glass and say a few words.', '잔을 들고 한마디 하세요.'],
    ],
  },
}
