/**
 * What to do and what to leave on a day: the finished lines, [English, Korean].
 *
 * They are small examples we wrote for a part of life, not facts of the chart (the how page says so).
 * So every line is an order, never a forecast. Rules for a new line:
 *  - it fits the reason that stands under it: `home` lines are about family (the family sign); a line of
 *    the five element themes names its own reason (a key of THEME_WHY), so line and reason belong together;
 *  - a line to leave starts with "Don’t" ("-지 마세요"): the sign in front of it stands for a don't;
 *  - no "today": the same line is read on other days and in a calendar file;
 *  - `week` lines are for working days, `free` lines for weekends and holidays (no office, no "next week":
 *    a holiday can be a Monday);
 *  - no job title, partner or child is assumed, and no quarrel either ("the old fight", "make up with …"):
 *    nothing we compute shows one; nothing about money or health (honestyViolations);
 *  - what the line asks for is what its reason speaks of: "easier to get help" stands under a line that asks,
 *    never under one that says yes to somebody;
 *  - two lines that can meet in one month never say nearly the same thing;
 *  - no event is assumed that nobody told us about ("the good news"), and no line fills the whole day: the
 *    best hours stand beside it;
 *  - "they" and "them" only after the person has been named in the same line: nobody lives with "them";
 *  - at most 54 letters, so the bold line stays within two lines on a phone.
 */
export type ThemeTopic = 'talk' | 'things' | 'duty' | 'learn' | 'friends'
/** `people` is the sign of the birth day: love (a close friend under 19). `small`: no part of life, no reason. */
export type ActTopic = 'work' | 'people' | 'home' | 'making' | 'help' | 'small' | ThemeTopic

/**
 * `open`: needs a shop or a museum, left out when they are shut. `grown`: left out for under-19s. `early`,
 * `late`: a line for the first or the last part of a day, left out when the best hours are at the other end.
 * `start`: means "start now" or "push on", left out on a day to take it easy.
 */
export type ActNeed = 'open' | 'grown' | 'early' | 'late' | 'start'
export type ActPart = 'week' | 'free'
type Two = readonly [en: string, ko: string]

/**
 * What an element day means for somebody born on a day of another element (or of the same one: friends), one
 * plain effect at a time: `do` the kind side, `leave` the side to watch. No full stop: the cause follows
 * ("…: it’s a Water day, and you’re Metal.").
 */
export const THEME_WHY = {
  talk: {
    do: {
      quick: ['Words come easier than usual', '말이 평소보다 잘 나와요'],
      mean: ['It’s easier to say what you mean', '속마음을 말하기가 쉬워요'],
      ask: ['It’s easier to speak up first', '먼저 말을 꺼내기가 쉬워요'],
      group: ['It’s easier to talk in front of people', '사람들 앞에서 말하기가 쉬워요'],
      teach: ['It’s easier to explain things', '설명하기가 쉬워요'],
      out: ['It feels good to let things out', '담아 둔 말을 꺼내면 후련해요'],
    },
    leave: {
      more: ['It’s easy to say more than you meant to', '안 할 말까지 하기 쉬워요'],
      fast: ['It’s easy to speak before you think', '생각보다 말이 먼저 나가기 쉬워요'],
      pick: ['It’s easy to pick at small mistakes', '작은 실수를 꼭 짚고 싶어지기 쉬워요'],
      long: ['It’s easy to talk too long', '말이 길어지기 쉬워요'],
      slip: ['It’s easy to let things slip', '아직 하면 안 될 말이 새기 쉬워요'],
    },
  },
  things: {
    do: {
      small: ['Small jobs go faster than usual', '자잘한 일이 평소보다 빨리 끝나요'],
      begin: ['It’s easier to start what you’ve put off', '미뤄 둔 일에 손대기가 쉬워요'],
      close: ['It’s easier to get things finished', '일을 끝맺기가 쉬워요'],
      tidy: ['It’s easier to throw things out', '물건을 버리기가 쉬워요'],
      hands: ['Work with your hands goes well', '손으로 하는 일이 잘돼요'],
    },
    leave: {
      many: ['It’s easy to start too many things', '이것저것 벌이기 쉬워요'],
      full: ['It’s easy to plan too much', '하루를 너무 꽉 채우기 쉬워요'],
      rush: ['It’s easy to rush', '서두르기 쉬워요'],
      over: ['It’s easy to overdo it', '적당히 멈추기가 어려워요'],
    },
  },
  duty: {
    do: {
      word: ['It’s easier to keep your word', '약속을 지키기가 쉬워요'],
      plan: ['It’s easier to stick to a plan', '계획대로 하기가 쉬워요'],
      firm: ['It’s easier to be clear with people', '분명하게 말하기가 쉬워요'],
      forms: ['Rules and forms are less of a pain', '규칙이나 서류가 덜 귀찮아요'],
      lead: ['It’s easier to take charge', '앞장서기가 쉬워요'],
    },
    leave: {
      others: ['It’s easy to end up doing things for everyone', '남의 일까지 떠맡기 쉬워요'],
      yes: ['It’s easy to say yes too often', '거절을 못 하기 쉬워요'],
      should: ['It’s easy to do things only because you should', '해야 할 것 같아서 하기 쉬워요'],
      push: ['It’s easy to push yourself too hard', '나를 너무 몰아붙이기 쉬워요'],
    },
  },
  learn: {
    do: {
      stick: ['New things stick better than usual', '새로 배운 게 평소보다 잘 남아요'],
      read: ['It’s easier to sit still and read', '가만히 앉아 읽기가 쉬워요'],
      listen: ['You learn a lot just by listening', '듣기만 해도 배우는 게 많아요'],
      curious: ['It’s easier to get curious', '궁금한 게 많아져요'],
    },
    leave: {
      circles: ['It’s easy to think in circles', '같은 생각을 되풀이하기 쉬워요'],
      wait: ['It’s easy to wait too long', '시작을 미루기 쉬워요'],
      into: ['It’s easy to read too much into things', '별것 아닌 데에 뜻을 붙이기 쉬워요'],
      more: ['It’s easy to keep looking for more', '자꾸 더 알아보기만 하기 쉬워요'],
    },
  },
  friends: {
    do: {
      alike: ['It’s easy to be around people like you', '나와 비슷한 사람이 편해요'],
      first: ['It’s easier to reach out first', '먼저 연락하기가 쉬워요'],
      both: ['Things go better together than alone', '혼자보다 같이 하면 잘돼요'],
      glad: ['It’s easy to be happy for others', '남의 일을 같이 기뻐하기 쉬워요'],
      get: ['Friends get you without a long explanation', '친구와는 길게 설명하지 않아도 통해요'],
    },
    leave: {
      contest: ['It’s easy to turn things into a contest', '별일 아닌데 이기고 싶어지기 쉬워요'],
      compare: ['It’s easy to compare yourself with others', '남과 나를 비교하기 쉬워요'],
      right: ['It’s easy to insist on being right', '내가 맞다고 우기기 쉬워요'],
      fair: ['It’s easy to feel you do more than others', '나만 더 하는 것 같기 쉬워요'],
    },
  },
} as const satisfies Record<
  ThemeTopic,
  Record<'do' | 'leave', Record<string, readonly [en: string, ko: string]>>
>

/** What a line may carry behind its two texts: what it needs, and the key of its reason (themes only). */
type Tag<T extends ActTopic, S extends 'do' | 'leave'> =
  | ActNeed
  | (T extends ThemeTopic ? keyof (typeof THEME_WHY)[T][S] : never)
type Table<T extends ActTopic, S extends 'do' | 'leave'> = {
  readonly [K in T]: Readonly<
    Record<ActPart, ReadonlyArray<readonly [en: string, ko: string, ...tags: Tag<K, S>[]]>>
  >
}
/** Any line, for the picker. */
export type ActRow = readonly [en: string, ko: string, ...tags: string[]]

/** The reason a theme line names. null: a line of a sign, whose reason is the animal of the day. */
export function whyOfRow(topic: ActTopic, side: 'do' | 'leave', row: ActRow): string | null {
  if (!(topic in THEME_WHY)) return null
  const keys = THEME_WHY[topic as ThemeTopic][side]
  return row.slice(2).find((t) => t in keys) ?? null
}
export const themeWhy = (topic: ThemeTopic, side: 'do' | 'leave', key: string): Two =>
  (THEME_WHY[topic][side] as Readonly<Record<string, Two>>)[key]

/**
 * What a day is for, by the part of life of its "do" row. English: 'A day …', 'Good day …', 'Best day …'.
 * Korean: the part before '날' ('친구와 보내는 날') and before '좋은 날' ('친구와 보내기 좋은 날').
 */
const FOR: Readonly<Record<ActTopic, readonly [en: string, ko: string, koGood: string]>> = {
  work: ['for work', '일하는', '일하기'],
  people: ['for love', '사랑하는 사람과 보내는', '사랑하는 사람과 보내기'],
  home: ['for family', '가족과 보내는', '가족과 보내기'],
  making: ['for your project', '내 프로젝트를 하는', '내 프로젝트를 하기'],
  help: ['to ask for help', '도움을 청하는', '도움을 청하기'],
  small: ['for small things', '작은 일만 하는', '뭘 해도'],
  things: ['to get things done', '일을 해치우는', '일을 해치우기'],
  duty: ['to keep a promise', '약속을 지키는', '약속을 지키기'],
  learn: ['to learn', '새로운 걸 배우는', '새로운 걸 배우기'],
  friends: ['for friends', '친구와 보내는', '친구와 보내기'],
  talk: ['to speak up', '하고 싶은 말을 하는', '하고 싶은 말을 하기'],
}
/** Under 19 the sign of the birth day stands for a close friend. */
const FOR_MINOR = ['for a close friend', '친한 친구와 보내는', '친한 친구와 보내기'] as const

/** The name of a day: 'A day for friends' · 'Good day for family' · 'Best day for love'. */
export function titleOf(
  topic: ActTopic,
  mark: 'none' | 'good' | 'best',
  minor: boolean,
  ko: boolean
): string {
  const [en, base, good] = minor && topic === 'people' ? FOR_MINOR : FOR[topic]
  if (!ko && topic === 'small' && mark !== 'none')
    return `${mark === 'best' ? 'Best' : 'Good'} day for anything`
  if (ko) return mark === 'none' ? `${base} 날` : `${good} ${mark === 'best' ? '가장 ' : ''}좋은 날`
  return `${{ none: 'A', good: 'Good', best: 'Best' }[mark]} day ${en}`
}

/** Small things for a day that asks for no more, and what to skip on a day to take it easy: any day of the week. */
const SMALL_DO = [
  ['Do the two-minute thing right now.', '2분이면 되는 일을 바로 하세요.', 'start'],
  ['Water the plant you forgot about.', '잊고 있던 화분에 물을 주세요.'],
  ['Make your bed. That’s a start.', '이불부터 개세요. 그거면 시작이에요.', 'start'],
  ['Walk around the block once.', '동네를 한 바퀴만 걸으세요.'],
  ['Put one thing back where it belongs.', '물건 하나를 제자리에 돌려놓으세요.'],
  ['Eat lunch away from your screen.', '점심은 화면 없이 드세요.', 'early'],
  ['Go to bed one episode earlier.', '한 편만 덜 보고 주무세요.'],
  ['Open a window and make some tea.', '창문을 열고 차를 한 잔 타세요.'],
  ['Cook the easy thing you know by heart.', '눈 감고도 하는 쉬운 요리를 하세요.'],
  ['Play the album you know by heart.', '다 외우는 그 앨범을 틀어 놓으세요.'],
  ['Charge your phone in another room.', '휴대폰은 다른 방에서 충전하세요.'],
  ['Wear the comfortable shoes.', '편한 신발을 신으세요.'],
  ['Lay out your clothes for the next morning.', '다음 날 입을 옷을 미리 꺼내 두세요.'],
  ['Say no to one thing, and rest.', '하나는 거절하고 쉬세요.'],
] as const
/** A day with the sun and no part of life of its own: anything goes. */
const ANY_GOOD = [
  ['Say yes to the next invitation.', '다음 초대에는 간다고 하세요.'],
  ['Wear the thing you keep saving.', '아껴 둔 그 옷을 입으세요.'],
  ['Do the fun thing first.', '재미있는 것부터 하세요.'],
  ['Play your favorite song, loud.', '제일 좋아하는 노래를 크게 트세요.'],
  ['Use the good plates.', '아끼는 그릇을 꺼내 쓰세요.'],
  ['Take the photo you’ll want to keep.', '오래 남길 사진을 한 장 찍으세요.'],
  ['Treat it like your birthday.', '내 생일인 것처럼 보내세요.'],
  ['Ask for the good table.', '좋은 자리로 달라고 하세요.'],
] as const
const ANY_BEST = [
  ['Do the thing you’ve been saving for a good day.', '좋은 날 하려고 아껴 둔 그 일을 하세요.'],
  ['Pick what you want most, and do it first.', '제일 하고 싶은 걸 골라서 그것부터 하세요.'],
  ['Set a date for the thing you look forward to.', '기다리던 그 일의 날짜를 잡으세요.'],
] as const
const SMALL_LEAVE = [
  ['Don’t plan anything after dinner.', '저녁 먹은 뒤에는 약속을 잡지 마세요.'],
  ['Don’t pick it as the day for big news.', '큰 소식은 이날 꺼내지 마세요.'],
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
  ['Don’t say yes before you’ve checked the date.', '날짜도 안 보고 간다고 하지 마세요.'],
  ['Don’t finish the whole season in one night.', '하룻밤에 드라마를 끝까지 보지 마세요.'],
  ['Don’t pack two things into one hour.', '한 시간에 두 가지를 넣지 마세요.'],
  ['Don’t make plans for the next month yet.', '다음 달 약속까지 벌써 잡지 마세요.'],
] as const

export const DO_LINES: Table<ActTopic, 'do'> = {
  // The work sign and the day's animal go together.
  work: {
    week: [
      [
        'Send the work message you rewrote three times.',
        '세 번 고쳐 쓴 그 업무 메시지를 보내세요.',
        'start',
      ],
      ['Ask the question at work you’ve been saving.', '일터에서 미뤄 둔 질문을 하세요.', 'start'],
      ['Show your work before it’s perfect.', '완벽해지기 전에 먼저 보여 주세요.', 'start'],
      [
        'Eat lunch with someone new from work.',
        '일터에서 잘 모르던 사람과 점심을 드세요.',
        'early',
      ],
      ['Tell someone at work what you just finished.', '방금 끝낸 일을 일터 사람에게 알리세요.'],
      [
        'Finish the half-done job before a new one.',
        '새 일 전에 하다 만 일부터 끝내세요.',
        'start',
      ],
      [
        'Ask a coworker how they do that so fast.',
        '동료에게 어떻게 그렇게 빨리 하는지 물어보세요.',
      ],
      [
        'Tell your boss what you’d like to do more of.',
        '더 하고 싶은 일이 뭔지 상사에게 말하세요.',
      ],
    ],
    free: [],
  },
  // The sign of the birth day (love) and the day's animal go together.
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
      ['Take a walk for two, phones in pockets.', '둘이서 걸으세요. 휴대폰은 주머니에 넣고요.'],
      [
        'Put a nice note in your favorite person’s bag.',
        '제일 좋아하는 사람 가방에 다정한 쪽지를 넣어 두세요.',
      ],
      ['Ask how the day was, and really listen.', '하루가 어땠는지 묻고, 끝까지 들으세요.'],
      [
        'Do the chore someone else always ends up doing.',
        '늘 다른 사람이 하던 집안일을 대신 하세요.',
      ],
      [
        'Let your favorite person pick the movie. No sighing.',
        '영화는 제일 좋아하는 사람이 고르게 하세요. 한숨은 쉬지 말고요.',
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
        'start',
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
      [
        'Give your own project the first free hour.',
        '비는 첫 한 시간을 내 프로젝트에 쓰세요.',
        'start',
      ],
      ['Say your idea out loud, in one sentence.', '내 아이디어를 한 문장으로 말해 보세요.'],
      ['Write the first page. Only the first.', '첫 쪽을 쓰세요. 첫 쪽만요.', 'start'],
      ['Sketch your idea on paper first.', '아이디어를 종이에 먼저 그려 보세요.'],
      ['Give your project a name.', '내 프로젝트에 이름을 붙이세요.'],
      ['Pick one idea and drop the other two.', '아이디어는 하나만 고르고 둘은 버리세요.'],
      [
        'Fix the weakest part of your project first.',
        '내 프로젝트에서 제일 약한 부분부터 고치세요.',
        'start',
      ],
    ],
    free: [
      [
        'Finish one thing you started months ago.',
        '몇 달 전에 시작한 것 하나를 끝내세요.',
        'start',
      ],
      ['Post the photo you keep looking at.', '자꾸 들여다보던 그 사진을 올리세요.', 'grown'],
      ['Give two whole hours to your own thing.', '두 시간을 통째로 내가 하고 싶던 것에 쓰세요.'],
      ['Cook, draw or build something new.', '새로운 걸 요리하거나 그리거나 만드세요.', 'start'],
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
      ['Ask the quiet expert in the room.', '조용히 있는 고수에게 물어보세요.'],
      ['Ask a friend, “Who do you know who…?”', '“혹시 아는 사람 있어?” 하고 물어보세요.'],
      ['Tell someone what you’re looking for.', '무엇을 찾고 있는지 누군가에게 말하세요.'],
      ['Ask someone to take half of your list.', '할 일 절반을 맡아 달라고 하세요.'],
      ['Ask for directions instead of guessing.', '짐작하지 말고 길을 물어보세요.'],
    ],
    free: [
      ['Get someone to help you with the heavy thing.', '무거운 건 같이 들자고 하세요.'],
      ['Ask somebody else to cook.', '요리는 다른 사람에게 부탁하세요.'],
      ['Ask someone good at it to show you once.', '잘하는 사람에게 한 번만 보여 달라고 하세요.'],
      ['Call the person who always knows how.', '늘 방법을 아는 그 사람에게 전화하세요.'],
      ['Ask a friend to pick the place.', '어디로 갈지 친구에게 골라 달라고 하세요.'],
      ['Ask for a ride.', '태워 달라고 하세요.'],
    ],
  },
  // No reason of its own: something small.
  small: { week: SMALL_DO, free: SMALL_DO },
  // Getting things done.
  things: {
    week: [
      [
        'Check off three small things before lunch.',
        '점심 전에 작은 일 세 가지를 끝내세요.',
        'small',
        'early',
      ],
      ['Make the call you’ve moved to “tomorrow.”', '“내일”로 미뤄 온 그 전화를 거세요.', 'begin'],
      ['Answer your three oldest messages.', '제일 오래된 메시지 세 개에 답하세요.', 'close'],
      ['Return the thing you keep meaning to return.', '돌려줘야지 하던 그걸 돌려주세요.', 'begin'],
      ['Empty the one drawer you never open.', '절대 안 여는 그 서랍을 비우세요.', 'tidy'],
      [
        'Take the thing by the door where it belongs.',
        '현관에 둔 그 물건을 갈 곳에 갖다 놓으세요.',
        'begin',
      ],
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
      [
        'Fix the small thing that bugs you every day.',
        '날마다 거슬리던 작은 걸 고치세요.',
        'hands',
      ],
      ['Throw out the pens that don’t write.', '안 나오는 펜을 다 버리세요.', 'tidy'],
      [
        'Finish the thing you always leave at 90%.',
        '늘 90%에서 멈추던 그걸 끝내세요.',
        'close',
        'start',
      ],
    ],
  },
  // Keeping promises. Under-19s read these for the school sign as well.
  duty: {
    week: [
      ['Do the thing you promised, first.', '약속한 일을 제일 먼저 하세요.', 'word'],
      ['Be ten minutes early.', '10분 일찍 가세요.', 'plan'],
      ['Fill out the form you’ve been putting off.', '미뤄 둔 그 서류를 쓰세요.', 'forms', 'start'],
      ['Give a clear yes or a clear no.', '된다, 안 된다를 분명히 말하세요.', 'firm'],
      ['Follow the instructions, step by step.', '설명서대로 한 단계씩 하세요.', 'forms'],
      ['Write down what you said you’d do.', '하겠다고 한 걸 적어 두세요.', 'word'],
    ],
    free: [
      ['Bring what you said you’d bring.', '가져오기로 한 걸 챙겨 가세요.', 'word'],
      ['Be the one who says where and when.', '어디서 몇 시에 볼지 먼저 정하세요.', 'lead'],
      ['Keep the one plan you made.', '잡아 둔 약속 하나를 지키세요.', 'plan'],
      ['Write the thank-you note you owe.', '밀린 감사 인사를 쓰세요.', 'word'],
      [
        'Do the favor you said you’d do “sometime.”',
        '“언제 한번” 해 준다던 그 일을 해 주세요.',
        'word',
      ],
      ['Say clearly when you have to leave.', '몇 시에 가야 하는지 분명히 말하세요.', 'firm'],
    ],
  },
  // Learning and being looked after.
  learn: {
    week: [
      ['Read ten pages, phone in another room.', '휴대폰은 딴 방에 두고 열 쪽만 읽으세요.', 'read'],
      [
        'Ask somebody older how they got started.',
        '처음에 어떻게 시작했는지 나이 많은 분께 물어보세요.',
        'listen',
      ],
      ['Take notes by hand for once.', '한 번쯤은 손으로 받아 적으세요.', 'stick'],
      ['Watch a how-to video, then try it once.', '방법 영상을 하나 보고 따라 해 보세요.', 'stick'],
      [
        'Look up the word you always pretend to know.',
        '아는 척하던 그 말을 찾아보세요.',
        'curious',
      ],
      ['Write down one thing you didn’t know.', '몰랐던 것 하나를 적어 두세요.', 'stick'],
    ],
    free: [
      ['Read on the couch until lunch.', '점심때까지 소파에서 책을 읽으세요.', 'read', 'early'],
      [
        'Go to the museum you always walk past.',
        '늘 지나치기만 하던 박물관에 가 보세요.',
        'curious',
        'open',
      ],
      ['Read the book before you see the movie.', '영화 보기 전에 책부터 읽으세요.', 'read'],
      [
        'Ask someone older for their best story.',
        '나이 많은 분께 제일 재미있는 얘기를 들려 달라고 하세요.',
        'listen',
      ],
      [
        'Learn one song, one dish or one card trick.',
        '노래든 요리든 카드 마술이든 하나만 배우세요.',
        'stick',
      ],
    ],
  },
  // The reader’s own element: friends.
  friends: {
    week: [
      ['Take a friend along, wherever you go.', '어디를 가든 친구와 같이 가세요.', 'both'],
      ['Be the first to text the group.', '단톡방에 먼저 말을 거세요.', 'first'],
      [
        'Send a friend the thing that made you laugh.',
        '웃긴 걸 보면 친구에게 바로 보내세요.',
        'get',
      ],
      ['Cheer for someone out loud.', '누군가를 소리 내서 응원하세요.', 'glad'],
      [
        'Ask a friend how the big thing went.',
        '친구에게 그 큰일은 어떻게 됐는지 물어보세요.',
        'first',
      ],
      ['Meet a friend at your usual place.', '늘 가던 그곳에서 친구를 만나세요.', 'alike'],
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
      ['Order one big dish and share it.', '큰 요리 하나를 시켜서 나눠 드세요.', 'both', 'open'],
      ['Ask a friend over, mess and all.', '집이 어질러졌어도 친구를 부르세요.', 'get'],
      ['Celebrate a friend for no reason.', '아무 이유 없이 친구를 축하해 주세요.', 'glad'],
    ],
  },
  // Saying what you think.
  talk: {
    week: [
      ['Say your idea while everyone’s still there.', '다들 있을 때 내 생각을 말하세요.', 'group'],
      ['Tell your good story at lunch.', '점심때 그 재미있는 얘기를 하세요.', 'quick', 'early'],
      [
        'Write the message you’ve been drafting in your head.',
        '머릿속으로만 쓰던 메시지를 쓰세요.',
        'out',
        'start',
      ],
      ['Be the first to ask a question.', '제일 먼저 질문하세요.', 'ask'],
      ['Send a voice note instead of a text.', '문자 대신 음성 메시지를 보내세요.', 'quick'],
      [
        'Say what you really think of the plan.',
        '그 계획을 어떻게 생각하는지 솔직히 말하세요.',
        'mean',
      ],
    ],
    free: [
      [
        'Tell the story your friends always ask for.',
        '친구들이 늘 해 달라는 그 얘기를 하세요.',
        'quick',
      ],
      ['Sing in the car. Loud.', '차에서 노래하세요. 크게요.', 'out'],
      [
        'Teach somebody the thing you’re good at.',
        '잘하는 것 하나를 누군가에게 가르쳐 주세요.',
        'teach',
      ],
      [
        'Give the speech you practice in the shower.',
        '샤워하면서 연습하던 그 말을 진짜로 하세요.',
        'mean',
        'start',
      ],
      [
        'Say what you’d like to do before anyone asks.',
        '묻기 전에 뭘 하고 싶은지 먼저 말하세요.',
        'ask',
      ],
    ],
  },
}

/**
 * Days with the sun: a step that needs a good day, taken from real life (a deadline, a landlord, a hard talk).
 * When they are used up, DO_LINES follow.
 */
export const GOOD_LINES: Table<ActTopic, 'do'> = {
  small: { week: ANY_GOOD, free: ANY_GOOD },
  // The work sign and the day’s animal go together.
  work: {
    week: [
      ['Ask for more time on the deadline.', '마감을 늦춰 달라고 하세요.', 'grown'],
      ['Send the proposal.', '그 제안서를 보내세요.', 'grown'],
      ['Ask for the meeting you want.', '원하는 회의를 잡아 달라고 하세요.', 'grown'],
      [
        'Present it yourself. Don’t hand it to someone else.',
        '발표는 남에게 넘기지 말고 직접 하세요.',
      ],
    ],
    free: [],
  },
  // The sign of the birth day (love) and the day’s animal go together.
  people: {
    week: [
      ['Ask someone out to dinner.', '누군가에게 저녁 먹자고 하세요.', 'late'],
      ['Say what you’d like more of, kindly.', '더 있었으면 하는 걸 다정하게 말하세요.'],
      ['Pick the dates for a trip for two.', '둘이 갈 여행 날짜를 정하세요.', 'grown'],
      ['Say “I like you” first.', '“좋아해”라고 먼저 말하세요.'],
    ],
    free: [
      ['Make time for one person, phones off.', '휴대폰은 끄고 한 사람과 시간을 보내세요.'],
      ['Say the nice thing you only think.', '속으로만 하던 칭찬을 말로 하세요.'],
      ['Introduce someone you like to your friends.', '좋아하는 사람을 친구들에게 소개하세요.'],
      ['Go on a real date, good shoes and all.', '좋은 신발을 신고 제대로 데이트하세요.', 'grown'],
    ],
  },
  // The family sign and the day’s animal go together.
  home: {
    week: [
      ['Plan one family trip. Pick the dates.', '가족 여행을 하나 잡으세요. 날짜까지요.'],
      ['Ask your family for the help you need.', '가족에게 필요한 도움을 부탁하세요.'],
      [
        'Call the relative you haven’t called in a year.',
        '1년 넘게 전화 안 한 친척에게 전화하세요.',
        'grown',
      ],
      [
        'Ask the wisest one at home for advice.',
        '집안에서 제일 지혜로운 사람에게 조언을 구하세요.',
      ],
    ],
    free: [
      [
        'Visit the relative you haven’t seen in a year.',
        '1년 넘게 못 본 친척을 찾아가세요.',
        'grown',
      ],
      ['Ask your family for the help you need.', '가족에게 필요한 도움을 부탁하세요.'],
      ['Ask about the family story nobody tells.', '아무도 안 해 주던 집안 얘기를 물어보세요.'],
      ['Cook one big meal, everybody helping.', '다 같이 거들어서 큰 상을 차리세요.'],
    ],
  },
  // The project sign and the day’s animal go together.
  making: {
    week: [
      ['Show it to someone who could use it.', '내가 만든 걸 써 줄 만한 사람에게 보여 주세요.'],
      ['Pick the day your project goes public.', '내 프로젝트를 공개할 날을 정하세요.'],
      ['Ask someone to join your project.', '내 프로젝트를 같이 하자고 하세요.'],
      ['Give your project two evenings a week.', '내 프로젝트에 일주일에 이틀 저녁을 정해 주세요.'],
    ],
    free: [
      ['Finish the first version, rough edges and all.', '거칠어도 첫 완성본을 끝내세요.'],
      ['Ask someone to join your project.', '내 프로젝트를 같이 하자고 하세요.'],
      ['Set up a corner just for making things.', '만들기만 하는 곳을 한구석에 정하세요.'],
      ['Let a real person try it out.', '다른 사람에게 한번 써 보게 하세요.'],
    ],
  },
  // The day’s animal is one of the two helper animals.
  help: {
    week: [
      ['Ask for the introduction.', '그 사람을 소개해 달라고 하세요.'],
      ['Ask for the exception. Nicely.', '한 번만 예외로 해 달라고 부탁하세요.'],
      ['Ask someone to put in a good word for you.', '나를 좋게 말해 달라고 부탁하세요.'],
      ['Ask for the extra time you need.', '필요한 시간을 더 달라고 하세요.'],
    ],
    free: [
      ['Ask a neighbor to lend a hand.', '이웃에게 도와 달라고 하세요.'],
      ['Ask for the introduction.', '그 사람을 소개해 달라고 하세요.'],
      ['Ask three friends to help you move one thing.', '친구 셋에게 같이 옮겨 달라고 하세요.'],
      ['Ask the question you thought was too small.', '너무 사소한가 싶던 그걸 물어보세요.'],
    ],
  },
  // Getting things done.
  things: {
    week: [
      ['Get the paperwork signed.', '서류에 서명까지 받으세요.', 'close', 'grown'],
      [
        'Book the trip, the table or the repair.',
        '여행이든 식당이든 수리든 예약하세요.',
        'begin',
        'grown',
      ],
      ['Hand it in, even if it’s early.', '일찍 끝났어도 바로 내세요.', 'close'],
      ['Do the hardest thing on your list first.', '목록에서 제일 어려운 것부터 하세요.', 'begin'],
    ],
    free: [
      ['Fix it or give it away. Decide now.', '고치든 남 주든 지금 정하세요.', 'tidy'],
      [
        'Build the shelf that’s still in the box.',
        '아직 상자 안에 있는 그 선반을 조립하세요.',
        'hands',
      ],
      ['Plan the trip, day by day.', '여행 계획을 하루씩 짜세요.', 'close'],
      ['Do the job you keep moving to next weekend.', '주말마다 미뤄 온 그 일을 하세요.', 'begin'],
    ],
  },
  // Keeping promises.
  duty: {
    week: [
      ['Set the date and tell everyone.', '날짜를 정하고 모두에게 알리세요.', 'plan'],
      ['Turn down the thing you never wanted.', '처음부터 하기 싫던 그 일을 거절하세요.', 'firm'],
      ['Hand in the form with the deadline.', '마감이 있는 그 서류를 내세요.', 'forms'],
      ['Put your name down for it.', '하겠다고 이름을 올리세요.', 'lead'],
    ],
    free: [
      ['Set the date and tell everyone.', '날짜를 정하고 모두에게 알리세요.', 'plan'],
      [
        'Show up for the one who always shows up for you.',
        '늘 와 주던 그 사람에게 이번엔 내가 가세요.',
        'word',
      ],
      [
        'Agree on one house rule everybody can keep.',
        '모두 지킬 수 있는 집안 규칙 하나를 정하세요.',
        'firm',
      ],
      [
        'Say you’ll host, and name the date.',
        '우리 집에서 모이자고 하고 날짜까지 말하세요.',
        'lead',
        'grown',
      ],
    ],
  },
  // Learning and being looked after.
  learn: {
    week: [
      ['Ask for feedback on something you made.', '내가 만든 것에 의견을 달라고 하세요.', 'listen'],
      ['Practice for the test or the interview.', '시험이든 면접이든 연습하세요.', 'stick'],
      ['Read the small print you always skip.', '늘 넘기던 작은 글씨를 읽으세요.', 'read'],
      [
        'Ask the expert your one real question.',
        '전문가에게 제일 궁금한 걸 하나 물어보세요.',
        'curious',
      ],
    ],
    free: [
      ['Practice for the test or the interview.', '시험이든 면접이든 연습하세요.', 'stick'],
      ['Go and see a place you’ve only read about.', '글로만 보던 곳에 직접 가 보세요.', 'curious'],
      [
        'Ask someone wise what they would do.',
        '현명한 사람에게 그분이라면 어떻게 할지 물어보세요.',
        'listen',
      ],
      ['Take the tour you always skip.', '늘 건너뛰던 안내 해설을 들으세요.', 'listen', 'open'],
    ],
  },
  // The reader’s own element: friends.
  friends: {
    week: [
      ['Ask a friend to do it with you.', '친구에게 같이 하자고 하세요.', 'both'],
      ['Ask a friend to introduce you.', '친구에게 나를 소개해 달라고 하세요.', 'get'],
      ['Write to the friend you lost touch with.', '연락이 끊긴 그 친구에게 글을 쓰세요.', 'first'],
      ['Bring two groups of friends together.', '두 모임의 친구들을 한자리에 부르세요.', 'both'],
    ],
    free: [
      ['Plan the trip with friends, dates and all.', '친구들과 여행 날짜까지 정하세요.', 'both'],
      ['Go to the party you’d usually skip.', '평소라면 안 갈 모임에 가세요.', 'first'],
      [
        'Introduce two friends who’d like each other.',
        '잘 맞을 것 같은 두 친구를 소개해 주세요.',
        'alike',
      ],
      ['Stay one more hour with your friends.', '친구들과 한 시간만 더 있다 오세요.', 'both'],
    ],
  },
  // Saying what you think.
  talk: {
    week: [
      ['Pitch the idea you’ve been sitting on.', '묵혀 둔 그 아이디어를 제안하세요.', 'group'],
      ['Have the hard talk you keep putting off.', '미뤄 온 그 어려운 얘기를 하세요.', 'mean'],
      ['Ask to meet the person who decides.', '결정하는 사람에게 만나자고 하세요.', 'ask'],
      [
        'Explain the plan to everyone in five minutes.',
        '모두에게 그 계획을 5분 안에 설명하세요.',
        'teach',
      ],
    ],
    free: [
      [
        'Ask the question you’ve been carrying around.',
        '내내 마음에 두던 그 질문을 하세요.',
        'mean',
      ],
      ['Have the hard talk you keep putting off.', '미뤄 온 그 어려운 얘기를 하세요.', 'out'],
      [
        'Invite the one you’ve been wanting to meet.',
        '만나 보고 싶던 그 사람을 초대하세요.',
        'ask',
      ],
      ['Stand up and say a few words.', '일어나서 한마디 하세요.', 'group'],
    ],
  },
}

export const LEAVE_LINES: Table<Exclude<ActTopic, 'help'>, 'leave'> = {
  work: {
    week: [
      ['Don’t answer the work chat after dinner.', '저녁 먹은 뒤에는 업무 채팅에 답하지 마세요.'],
      ['Don’t argue at work. Write it down first.', '일터에서 다투지 마세요. 먼저 적어 두세요.'],
      ['Don’t take on one more job at work.', '일터에서 일을 하나 더 맡지 마세요.'],
      [
        'Don’t send the long work email. Save it.',
        '긴 업무 메일은 보내지 마세요. 저장만 해 두세요.',
      ],
      ['Don’t redo a coworker’s part.', '동료가 맡은 부분을 다시 하지 마세요.'],
      ['Don’t read work messages before breakfast.', '아침 먹기 전에 업무 메시지를 읽지 마세요.'],
      ['Don’t stay late just to look busy.', '바빠 보이려고 늦게까지 남지 마세요.'],
      ['Don’t promise your boss a date yet.', '상사에게 날짜부터 약속하지 마세요.'],
    ],
    free: [],
  },
  people: {
    week: [
      ['Don’t have the big talk over text.', '중요한 얘기를 문자로 하지 마세요.'],
      ['Don’t bring up old stories to win.', '이기려고 옛날얘기를 꺼내지 마세요.'],
      ['Don’t read too much into a short reply.', '짧은 답장에 너무 마음 쓰지 마세요.'],
      ['Don’t ask “Are you mad at me?” twice.', '“나한테 화났어?”를 두 번 묻지 마세요.'],
      ['Don’t say “I’m fine” if you’re not.', '괜찮지 않으면서 “괜찮아” 하지 마세요.'],
      ['Don’t text back while you’re annoyed.', '짜증 난 채로 답장하지 마세요.'],
      [
        'Don’t give advice when someone just wants to talk.',
        '그냥 들어 달라는데 해결책부터 내지 마세요.',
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
      [
        'Don’t show up at your family’s door unannounced.',
        '가족 집에 말없이 찾아가지 마세요.',
        'grown',
      ],
      ['Don’t stay with the family all day.', '가족 집에 하루 종일 있지는 마세요.', 'grown'],
      ['Don’t do all the family chores by yourself.', '집안일을 혼자 다 하지 마세요.'],
      ['Don’t rearrange somebody else’s kitchen.', '남의 부엌을 내 식으로 바꾸지 마세요.'],
      ['Don’t answer “So when are you going to…?”', '“너는 언제 할 거니?”에 대답하지 마세요.'],
      ['Don’t bring up politics over dessert.', '디저트 먹다가 정치 얘기를 꺼내지 마세요.'],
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
      ['Don’t touch your project for one day.', '하루는 내 프로젝트에 손대지 마세요.'],
      ['Don’t judge what you made last week.', '지난주에 만든 걸 평가하지 마세요.'],
      ['Don’t turn your hobby into homework.', '취미를 숙제로 만들지 마세요.'],
      ['Don’t get more supplies for your project yet.', '내 프로젝트 재료를 벌써 더 사지 마세요.'],
      ['Don’t explain your project at dinner.', '저녁 먹으면서 내 프로젝트를 설명하지 마세요.'],
      ['Don’t stay up late over your project.', '내 프로젝트 하느라 늦게까지 깨어 있지 마세요.'],
    ],
  },
  // A day to take it easy, whatever the part of life.
  small: { week: SMALL_LEAVE, free: SMALL_LEAVE },
  // Errands that pile up.
  things: {
    week: [
      ['Don’t start five errands at once.', '볼일 다섯 개를 한꺼번에 시작하지 마세요.', 'many'],
      ['Don’t squeeze in one more stop.', '들를 곳을 하나 더 끼워 넣지 마세요.', 'full'],
      ['Don’t rush the last ten minutes.', '마지막 10분을 서두르지 마세요.', 'rush'],
      ['Don’t promise anything by tomorrow.', '내일까지 된다고 약속하지 마세요.', 'rush'],
      ['Don’t put ten things on the list.', '목록에 열 가지를 적지 마세요.', 'full'],
      ['Don’t clean up after everyone.', '모두의 뒷정리까지 하지 마세요.', 'over'],
    ],
    free: [
      ['Don’t put four things in one afternoon.', '한 오후에 네 가지를 넣지 마세요.', 'full'],
      ['Don’t clean out the whole garage.', '창고를 통째로 치우지 마세요.', 'over'],
      ['Don’t run every errand in one go.', '볼일을 한 번에 다 보려 하지 마세요.', 'many'],
      [
        'Don’t go to a third store for one thing.',
        '그거 하나 찾자고 세 번째 가게까지 가지 마세요.',
        'over',
        'open',
      ],
      ['Don’t say you’ll “just quickly” do it.', '“이것만 잠깐” 하면서 시작하지 마세요.', 'rush'],
    ],
  },
  // Duties that pile up.
  duty: {
    week: [
      ['Don’t say yes to one more thing.', '하나 더 하겠다고 하지 마세요.', 'yes'],
      ['Don’t raise your hand just because it’s quiet.', '조용하다고 먼저 손들지 마세요.', 'yes'],
      ['Don’t skip lunch to get it done.', '끝내겠다고 점심을 거르지 마세요.', 'push'],
      ['Don’t do what somebody else promised.', '남이 하기로 한 일까지 하지 마세요.', 'others'],
      ['Don’t take on a task that isn’t yours.', '내 일이 아닌 일을 맡지 마세요.', 'others'],
      ['Don’t go just because everyone else is going.', '다들 간다고 따라가지 마세요.', 'should'],
    ],
    free: [
      ['Don’t turn the day into a to-do list.', '하루를 할 일 목록으로 만들지 마세요.', 'push'],
      ['Don’t be the one who plans it all.', '혼자 다 계획하지 마세요.', 'others'],
      ['Don’t go only because you feel you should.', '가야 할 것 같아서 가지는 마세요.', 'should'],
      ['Don’t pack your day off with favors.', '쉬는 날을 남의 부탁으로 채우지 마세요.', 'yes'],
      ['Don’t answer every message right away.', '메시지마다 바로 답하지 마세요.', 'push'],
    ],
  },
  // Overthinking.
  learn: {
    week: [
      [
        'Don’t ask five people the same question.',
        '같은 질문을 다섯 사람에게 하지 마세요.',
        'more',
      ],
      [
        'Don’t read one more review. Pick one.',
        '후기를 하나 더 읽지 마세요. 그냥 고르세요.',
        'more',
        'start',
      ],
      ['Don’t wait until you feel ready.', '준비됐다고 느낄 때까지 기다리지 마세요.', 'wait'],
      [
        'Don’t lie in bed going over the same thing.',
        '누워서 같은 생각을 또 하지 마세요.',
        'circles',
      ],
      ['Don’t reread what you already sent.', '이미 보낸 글을 다시 읽지 마세요.', 'into'],
      ['Don’t write another list of pros and cons.', '장단점 목록을 또 만들지 마세요.', 'wait'],
    ],
    free: [
      [
        'Don’t think about it on the couch. Walk.',
        '소파에서 고민하지 마세요. 걸으세요.',
        'circles',
      ],
      [
        'Don’t scroll until you find a better idea.',
        '더 좋은 게 나올 때까지 휴대폰만 넘기지 마세요.',
        'more',
      ],
      [
        'Don’t guess what a text meant. Ask.',
        '문자가 무슨 뜻일까 짐작하지 마세요. 물어보세요.',
        'into',
      ],
      [
        'Don’t replay last week’s talk in your head.',
        '지난주에 한 얘기를 머릿속에서 되풀이하지 마세요.',
        'circles',
      ],
      ['Don’t research a trip all afternoon.', '여행 정보만 오후 내내 찾지 마세요.', 'more'],
      ['Don’t save the good stuff for later.', '좋은 걸 나중으로 아끼지 마세요.', 'wait'],
    ],
  },
  // The reader’s own element: rivals.
  friends: {
    week: [
      ['Don’t turn a chat into a contest.', '얘기를 경쟁으로 만들지 마세요.', 'contest'],
      [
        'Don’t say yes just to keep up with others.',
        '남들 따라서 하겠다고 하지 마세요.',
        'compare',
      ],
      [
        'Don’t answer a friend’s story with a bigger one.',
        '친구 얘기를 더 센 얘기로 받지 마세요.',
        'contest',
      ],
      ['Don’t compare. Close the app.', '비교하지 마세요. 앱을 닫으세요.', 'compare'],
      ['Don’t fight for the last word.', '마지막 말을 하려고 다투지 마세요.', 'right'],
      ['Don’t keep count of who did what.', '누가 뭘 했는지 점수 매기지 마세요.', 'fair'],
    ],
    free: [
      ['Don’t play to win. It’s just a game.', '이기려고 하지 마세요. 게임일 뿐이에요.', 'contest'],
      ['Don’t split the bill down to the cent.', '동전까지 나눠 계산하지 마세요.', 'fair', 'grown'],
      [
        'Don’t compare your weekend with a friend’s.',
        '내 주말을 친구의 주말과 비교하지 마세요.',
        'compare',
      ],
      ['Don’t argue about the rules of the game.', '게임 규칙을 두고 다투지 마세요.', 'right'],
      ['Don’t say you did it first.', '“내가 먼저 해 봤어” 하지 마세요.', 'contest'],
    ],
  },
  // Too much talk.
  talk: {
    week: [
      ['Don’t correct people in front of others.', '남들 앞에서 틀린 걸 짚지 마세요.', 'pick'],
      ['Don’t answer before the question is over.', '질문이 끝나기 전에 대답하지 마세요.', 'fast'],
      [
        'Don’t send the joke you had to read twice.',
        '두 번 읽어 본 그 농담은 보내지 마세요.',
        'more',
      ],
      ['Don’t explain it a third time.', '세 번째로 또 설명하지 마세요.', 'long'],
      ['Don’t tell everyone before it’s settled.', '정해지기 전에 말하고 다니지 마세요.', 'slip'],
      ['Don’t fill every silence.', '조용한 순간을 말로 다 채우지 마세요.', 'long'],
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
    ],
  },
}

/** Only on the one best day of a month: one bigger step. Taken in turn by month. */
export const BEST_LINES: Table<ActTopic, 'do'> = {
  small: { week: ANY_BEST, free: ANY_BEST },
  work: {
    week: [
      ['Tell your boss what you really want.', '상사에게 정말 원하는 걸 말하세요.', 'grown'],
      ['Ask for the project you want.', '하고 싶은 일을 맡겨 달라고 하세요.'],
      ['Say at work what you’d like to do next.', '다음에 하고 싶은 일을 일터에서 말하세요.'],
    ],
    free: [],
  },
  people: {
    week: [
      [
        'Ask the person you like best on a date.',
        '제일 좋아하는 사람에게 데이트하자고 하세요.',
        'grown',
      ],
      ['Tell one person what they mean to you.', '한 사람에게 얼마나 소중한지 말해 주세요.'],
      ['Keep the evening free for one person.', '저녁 시간은 한 사람을 위해 비워 두세요.', 'late'],
    ],
    free: [
      [
        'Ask one person, “What would you love to do?”',
        '한 사람에게 “제일 하고 싶은 게 뭐야?” 하고 물으세요.',
      ],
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
      [
        'Ask your family what they’d love to do together.',
        '가족에게 다 같이 뭘 하고 싶은지 물어보세요.',
      ],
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
        'Do the part of your project you love most.',
        '내 프로젝트에서 제일 좋아하는 부분을 하세요.',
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
      ['Ask the one person who can really help.', '정말 도와줄 수 있는 그 사람에게 부탁하세요.'],
    ],
    free: [
      ['Ask for the big favor, the one you keep putting off.', '계속 미뤄 온 그 큰 부탁을 하세요.'],
      ['Ask the one person who can really help.', '정말 도와줄 수 있는 그 사람에게 부탁하세요.'],
      ['Ask three people to help with one big job.', '세 사람에게 큰일 하나를 도와 달라고 하세요.'],
    ],
  },
  things: {
    week: [
      ['Do the one big chore you’ve been dodging.', '피해 다니던 그 큰일 하나를 하세요.', 'begin'],
      [
        'Finish the thing that’s been 90% done for weeks.',
        '몇 주째 90%인 그 일을 끝내세요.',
        'close',
      ],
      [
        'Settle the thing you keep saying you’ll settle.',
        '정리해야지 하던 그 일을 정리하세요.',
        'close',
      ],
    ],
    free: [
      ['Do the one big chore you’ve been dodging.', '피해 다니던 그 큰일 하나를 하세요.', 'begin'],
      [
        'Clear the room you keep the door closed on.',
        '문 닫아 두고 지내던 그 방을 치우세요.',
        'tidy',
      ],
      [
        'Finish the thing that’s been 90% done for weeks.',
        '몇 주째 90%인 그 일을 끝내세요.',
        'close',
      ],
    ],
  },
  duty: {
    week: [
      [
        'Keep the promise people stopped asking about.',
        '다들 더는 묻지 않는 그 약속을 지키세요.',
        'word',
      ],
      ['Be the one who takes the lead.', '앞장서는 사람이 되어 보세요.', 'lead'],
      ['Say yes to being in charge.', '책임을 맡겠다고 하세요.', 'lead'],
    ],
    free: [
      [
        'Keep the promise people stopped asking about.',
        '다들 더는 묻지 않는 그 약속을 지키세요.',
        'word',
      ],
      ['Be the one who gets everybody there.', '다 같이 모이게 만드는 사람이 되어 보세요.', 'lead'],
      ['Make one promise, and write the date down.', '약속 하나를 하고 날짜를 적으세요.', 'word'],
    ],
  },
  learn: {
    week: [
      ['Join the class you keep reading about.', '자꾸 찾아보던 그 수업을 신청하세요.', 'curious'],
      [
        'Ask the best person you know to teach you.',
        '아는 사람 중 제일 잘하는 사람에게 배우세요.',
        'stick',
      ],
      ['Finish the book you never finish.', '늘 끝까지 못 읽던 그 책을 다 읽으세요.', 'read'],
    ],
    free: [
      ['Finish the book you never finish.', '늘 끝까지 못 읽던 그 책을 다 읽으세요.', 'read'],
      [
        'Ask the best person you know to teach you.',
        '아는 사람 중 제일 잘하는 사람에게 배우세요.',
        'listen',
      ],
      [
        'Pick one thing to learn, and take the first lesson.',
        '배우고 싶은 걸 하나 골라서 첫 수업을 들으세요.',
        'stick',
      ],
    ],
  },
  friends: {
    week: [
      [
        'Call the friend you keep meaning to call.',
        '늘 전화해야지 하던 그 친구에게 전화하세요.',
        'first',
      ],
      ['Start the thing you two always talk about.', '둘이 늘 말만 하던 그걸 시작하세요.', 'both'],
      ['Go and see the friend you miss.', '보고 싶은 그 친구를 만나러 가세요.', 'first'],
    ],
    free: [
      [
        'Call the friend you keep meaning to call.',
        '늘 전화해야지 하던 그 친구에게 전화하세요.',
        'first',
      ],
      ['Start the thing you two always talk about.', '둘이 늘 말만 하던 그걸 시작하세요.', 'both'],
      ['Go and see the friend you miss.', '보고 싶은 그 친구를 만나러 가세요.', 'first'],
    ],
  },
  talk: {
    week: [
      ['Put your idea in front of people.', '내 생각을 사람들 앞에 내놓으세요.', 'group'],
      [
        'Say it out loud, to the one who should hear it.',
        '들어야 할 그 사람에게 소리 내서 말하세요.',
        'mean',
      ],
      [
        'Tell one person the story you’ve never told.',
        '한 번도 안 한 그 얘기를 한 사람에게 들려주세요.',
        'out',
      ],
    ],
    free: [
      [
        'Say it out loud, to the one who should hear it.',
        '들어야 할 그 사람에게 소리 내서 말하세요.',
        'mean',
      ],
      [
        'Tell one person the story you’ve never told.',
        '한 번도 안 한 그 얘기를 한 사람에게 들려주세요.',
        'out',
      ],
      [
        'Tell a group the story you tell best.',
        '여럿 앞에서 제일 자신 있는 얘기를 하세요.',
        'group',
      ],
    ],
  },
}

/** Lines that would argue with each other in one window: what to leave → what never stands beside it. */
export const NOT_TOGETHER: Readonly<Record<string, readonly string[]>> = {
  'Don’t show your draft yet.': [
    'Show your work before it’s perfect.',
    'Send the proposal.',
    'Present it yourself. Don’t hand it to someone else.',
    'Ask someone to look it over before you send it.',
    'Ask for feedback on something you made.',
    'Say your idea while everyone’s still there.',
    'Hand it in, even if it’s early.',
  ],
  'Don’t touch your project for one day.': [
    'Finish the thing you always leave at 90%.',
    'Ask for feedback on something you made.',
    'Do the hardest thing on your list first.',
  ],
  'Don’t give yourself a new deadline.': ['Set the date and tell everyone.'],
  'Don’t explain your project at dinner.': ['Say your idea while everyone’s still there.'],
  'Don’t have the big talk over text.': ['Write the message you’ve been drafting in your head.'],
  'Don’t plan somebody else’s whole day.': [
    'Be the one who says where and when.',
    'Plan one family trip. Pick the dates.',
    'Plan the trip, day by day.',
  ],
  'Don’t cancel at the last minute.': ['Turn down the thing you never wanted.'],
  'Don’t squeeze in one more stop.': ['Drop by family and help with one small thing.'],
  'Don’t clean up after everyone.': [
    'Do the chore someone else always ends up doing.',
    'Do one thing at home nobody asked you to.',
  ],
  'Don’t say yes to one more thing.': [
    'Do one thing at home nobody asked you to.',
    'Do the chore someone else always ends up doing.',
    'Drop by family and help with one small thing.',
  ],
  'Don’t do what somebody else promised.': [
    'Do the chore someone else always ends up doing.',
    'Do one thing at home nobody asked you to.',
  ],
  'Don’t take on a task that isn’t yours.': [
    'Do the chore someone else always ends up doing.',
    'Do one thing at home nobody asked you to.',
  ],
  'Don’t pack your day off with favors.': [
    'Do one thing at home nobody asked you to.',
    'Drop by family and help with one small thing.',
  ],
  'Don’t raise your hand just because it’s quiet.': [
    'Be the first to ask a question.',
    'Say your idea while everyone’s still there.',
  ],
  'Don’t turn the day into a to-do list.': [
    'Do all your errands before lunch.',
    'Check off three small things before lunch.',
  ],
  'Don’t be the one who plans it all.': [
    'Plan the trip, day by day.',
    'Plan one family trip. Pick the dates.',
    'Get the group together. Four is enough.',
  ],
  'Don’t answer every message right away.': [
    'Answer your three oldest messages.',
    'Do the two-minute thing right now.',
  ],
  'Don’t finish the whole season in one night.': ['Go to bed one episode earlier.'],
  'Don’t start a show with eight seasons.': ['Go to bed one episode earlier.'],
  'Don’t say yes before you’ve checked the date.': ['Say yes to the next invitation.'],
  'Don’t research a trip all afternoon.': ['Plan the trip, day by day.'],
  'Don’t tell everyone before it’s settled.': [
    'Set the date and tell everyone.',
    'Pick the day your project goes public.',
  ],
  'Don’t post at midnight.': ['Post the photo you keep looking at.'],
}
