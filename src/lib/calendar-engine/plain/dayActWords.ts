/**
 * What a line to do or to leave may ask, what it needs, and which effects of an element it may name. The lines
 * themselves stand in dayActLines.ts, sorted by the thirteen kinds of days.
 *
 * They are small examples we wrote for a kind, not facts of the chart (the how page says so). So every line is
 * an order, never a forecast. Rules for a new line:
 *  - it belongs to its kind: whoever reads it could name the kind, and it stands under no other one. A line of
 *    a kind that saju reads from an element may name its effect (a key of KIND_EFFECTS), so that line and
 *    reason belong together;
 *  - it asks for something a person can do that day, never for a feeling ("tell them what they mean to you");
 *  - a line to leave starts with "Don’t" ("-지 마세요"): the sign in front of it stands for a don't;
 *  - no "today": the same line is read on other days and in a calendar file;
 *  - `week` lines are for working days, `free` lines for weekends and holidays (no office, no "next week":
 *    a holiday can be a Monday);
 *  - no job title, partner or child is assumed, and no quarrel either ("the old fight", "make up with …"):
 *    nothing we compute shows one; nothing about money or health (honestyViolations);
 *  - two lines that can meet in one month never say nearly the same thing;
 *  - no event is assumed that nobody told us about ("the good news"), and no line fills the whole day: the
 *    best hours stand beside it;
 *  - "they" and "them" only after the person has been named in the same line: nobody lives with "them";
 *  - at most 54 letters, so the bold line stays within two lines on a phone.
 */
import { LINES } from './dayActLines'
import type { KindId } from './plainTypes'

export type ThemeTopic = 'talk' | 'things' | 'duty' | 'learn' | 'friends'

/**
 * `open`: needs a shop or a library, left out when they are shut. `grown`: left out for under-19s, `young`: only
 * for them (school). `early`, `late`: a line for the first or the last part of a day, left out when the best
 * hours are at the other end. `start`: means "start now" or "push on", left out on a day to take it easy.
 * `meet`: said in a meeting or in class, left out on a working day whose animal is against the birth-month sign
 * (work, or school). `hard`: a talk somebody may not like, left out on a day on which the reader argues easily
 * (family, work, love) and on Christmas and the like: a day with such a line is a day for a hard talk
 * (dayPurpose.ts). `chore`: left out on a day to take it easy and on Christmas and the like. `finish`: getting
 * the own thing done, left out on a day whose animal is against the birth-hour sign (own projects).
 */
export type ActNeed =
  | 'open'
  | 'grown'
  | 'young'
  | 'early'
  | 'late'
  | 'start'
  | 'meet'
  | 'hard'
  | 'chore'
  | 'finish'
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
      // No line of the table asks for a start this big: only the list of days does (dayPurpose.ts).
      going: ['It’s easier to get going', '시작하기가 쉬워요'],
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
      plan: ['It’s easier to stick to a plan', '계획대로 하기가 쉬워요'],
      forms: ['Rules and forms are less of a pain', '규칙이나 서류가 덜 귀찮아요'],
      // Only for the list of days (a job interview, dayPurpose.ts): no line of paperwork speaks of people.
      firm: ['It’s easier to be clear with people', '분명하게 말하기가 쉬워요'],
    },
    leave: {
      heavy: ['Rules and forms are more of a pain', '규칙이나 서류가 더 귀찮게 느껴지기 쉬워요'],
      print: ['Small print gets tiring fast', '작은 글씨가 금방 지루해지기 쉬워요'],
      // Only for the list of days, as above.
      judged: ['It’s easy to feel judged', '남의 눈이 신경 쓰이기 쉬워요'],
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

type EffectOf<T extends ThemeTopic> =
  | keyof (typeof THEME_WHY)[T]['do']
  | keyof (typeof THEME_WHY)[T]['leave']
export type EffectKey = { [T in ThemeTopic]: EffectOf<T> }[ThemeTopic]
/** Any line, for the picker. */
export type ActRow = readonly [en: string, ko: string, ...tags: string[]]

interface Effects {
  theme: ThemeTopic
  do: readonly string[]
  leave: readonly string[]
}
/**
 * The kinds saju reads from the element of the day, and which effects of it belong to the kind: "It’s easier to
 * be clear with people" is no reason for paperwork. Projects are read from an element only without a birth time.
 */
export const KIND_EFFECTS: Readonly<Partial<Record<KindId, Effects>>> = {
  friends: {
    theme: 'friends',
    do: ['alike', 'first', 'both', 'glad', 'get'],
    leave: ['contest', 'compare', 'right', 'fair'],
  },
  talk: {
    theme: 'talk',
    do: ['quick', 'mean', 'ask', 'group', 'teach', 'out'],
    leave: ['more', 'fast', 'pick', 'long', 'slip'],
  },
  chores: {
    theme: 'things',
    do: ['small', 'begin', 'close', 'tidy', 'hands'],
    leave: ['many', 'full', 'rush', 'over'],
  },
  project: {
    theme: 'things',
    do: ['hands', 'begin', 'close'],
    leave: ['many', 'rush', 'over'],
  },
  paper: { theme: 'duty', do: ['plan', 'forms'], leave: ['heavy', 'print'] },
  study: {
    theme: 'learn',
    do: ['stick', 'read', 'listen', 'curious'],
    leave: ['circles', 'wait', 'into', 'more'],
  },
}
export const effectsOf = (kind: KindId, side: 'do' | 'leave'): readonly string[] =>
  KIND_EFFECTS[kind]?.[side] ?? []
/** The effect a line names. null: a line without one, whatever the reason of the day is. */
export const effectOf = (kind: KindId | 'any', side: 'do' | 'leave', row: ActRow): string | null =>
  kind === 'any' ? null : (row.slice(2).find((t) => effectsOf(kind, side).includes(t)) ?? null)
export const themeWhy = (topic: ThemeTopic, side: 'do' | 'leave', key: string): Two =>
  (THEME_WHY[topic][side] as Readonly<Record<string, Two>>)[key]

/** Lines that would argue with each other in one window: what to leave → what never stands beside it. */
export const NOT_TOGETHER: Readonly<Record<string, readonly string[]>> = {
  'Don’t show your draft yet.': [
    'Show your work before it’s perfect.',
    'Send the proposal.',
    'Give the presentation yourself.',
    'Ask someone to look it over first.',
    'Say your idea while everyone’s there.',
    'Hand it in, even if it’s early.',
    'Show your teacher what you’re working on.',
  ],
  'Don’t give yourself a new deadline.': [
    'Set the date and tell everyone.',
    'Put three dates on your calendar.',
  ],
  'Don’t explain your project at dinner.': ['Say your idea while everyone’s there.'],
  'Don’t have the big talk over text.': [
    'Write the message that’s in your head.',
    'Make the call you’ve moved to “tomorrow.”',
  ],
  'Don’t plan somebody else’s whole day.': [
    'Tell your friends where and when.',
    'Plan the trip, day by day.',
  ],
  'Don’t squeeze in one more stop.': [
    'Do the thing you promised, first.',
    'Eat lunch in a part of town new to you.',
  ],
  'Don’t clean up after everyone.': ['Help family with one small thing.'],
  'Don’t say yes to one more thing.': [
    'Say yes to being in charge.',
    'Help family with one small thing.',
  ],
  'Don’t pack your day off with favors.': [
    'Help family with one small thing.',
    'Do the favor you promised a friend.',
  ],
  'Don’t turn the day into a to-do list.': ['Write the whole week on the fridge.'],
  'Don’t be the one who plans it all.': [
    'Tell your friends where and when.',
    'Plan the trip, day by day.',
    'Set the date and tell everyone.',
    'Get the group together. Four is enough.',
  ],
  'Don’t answer every message right away.': [
    'Answer your three oldest messages.',
    'Answer the email that needs a decision.',
    'Do the two-minute thing right now.',
  ],
  'Don’t watch a whole season in one night.': ['Go to bed one episode earlier.'],
  'Don’t start a show with eight seasons.': ['Go to bed one episode earlier.'],
  'Don’t say yes before you check the date.': ['Say yes to the next invitation.'],
  'Don’t say yes just because friends do.': ['Say yes to the next invitation.'],
  'Don’t tell everyone before it’s settled.': [
    'Set the date and tell everyone.',
    'Pick the day your project goes public.',
    'At work, say what you just finished.',
  ],
  'Don’t start a big topic at the door.': ['Give a clear yes or a clear no.'],
  'Don’t correct people in front of others.': ['Raise your hand once in class.'],
  'Don’t join one more club.': ['Put your name down for a club.'],
  'Don’t get another textbook yet.': ['Go to the library and stay an hour.'],
  'Don’t plan the whole month at once.': ['Pick the dates for a trip.'],
  'Don’t make plans for the next month yet.': [
    'Pick the dates for a trip.',
    'Set a date to see your family.',
    'Set the date and tell everyone.',
    'Put the whole month on one calendar.',
    'Set a date for what you look forward to.',
  ],
  'Don’t plan anything after dinner.': [
    'Text one person, “Want to get dinner?”',
    'Keep the evening free for one person.',
    'Invite one relative to dinner.',
    'Give your project two evenings a week.',
    'Go see the sunset from somewhere new.',
  ],
  'Don’t share big news. Pick another day.': [
    'Set the date and tell everyone.',
    'Pick the day your project goes public.',
    'Tell your boss what you really want.',
    'Tell one person what’s bothering you.',
  ],
  'Don’t stay out late on a date.': ['Stay one more hour with your friends.'],
  'Don’t try the recipe with twenty steps.': [
    'Cook, draw or build something new.',
    'Cook one big meal, everybody helping.',
  ],
  'Don’t give advice nobody asked for.': ['Teach somebody the thing you’re good at.'],
  'Don’t argue at work. Write it down first.': ['Say what you really think of the plan.'],
  'Don’t tidy your desk for an hour first.': ['Clear every form off your desk.'],
  'Don’t do all the family chores alone.': [
    'Do the one big chore you’ve been dodging.',
    'Do the chore you keep putting off.',
  ],
  'Don’t book the first thing you see.': [
    'Book a tee time or a court.',
    'Get on the first train that looks good.',
  ],
}

/** Single lines to leave that argue with the kind of a day although they stand under another one. */
const GO = ['Don’t go if it only feels like a duty.', '가야 할 것 같아서 가지는 마세요.']
const GO_TOO = ['Don’t go just because everyone goes.', '다들 간다고 따라가지 마세요.']
/**
 * By the kind of the line to do: the lines to leave that never stand beside it, and that keep any other day off
 * the list for the same thing (dayPurpose.ts). EN and KO.
 */
export const ARGUES: Readonly<Partial<Record<KindId | 'any', readonly string[]>>> = {
  date: [...GO, ...GO_TOO],
  family: [...GO, ...GO_TOO],
  friends: [...GO, ...GO_TOO],
  travel: [...GO, ...GO_TOO],
  favor: ['Don’t ask five people the same question.', '같은 질문을 다섯 사람에게 하지 마세요.'],
  project: [
    'Don’t take on one more job at work.',
    '일터에서 일을 하나 더 맡지 마세요.',
    'Don’t say yes to one more thing.',
    '하나 더 하겠다고 하지 마세요.',
    'Don’t take on a task that isn’t yours.',
    '내 일이 아닌 일을 맡지 마세요.',
  ],
}

/** The lines that ask for a hard talk (EN and KO): a day that carries one is a day for it (dayPurpose.ts). */
export const SPEAKS_UP: ReadonlySet<string> = new Set(
  [LINES.talk.do, LINES.talk.good, LINES.talk.best]
    .flatMap((t) => Object.values(t).flat() as readonly ActRow[])
    .flatMap((row) => (row.includes('hard') ? [row[0], row[1]] : []))
)
