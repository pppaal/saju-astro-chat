// src/lib/social/reach/words.ts
//
// Every sentence of the written posts (texts.ts). Written by hand, no AI: what is true comes from our own tables, what
// stands here is one plain sentence for the reader next to it. No question, no link, no price, no promise.

import type { ToonAnimal } from '../toon/types'
import type { SIGN_NAMES } from '../toon/writer/brief'
import type { YearRelation } from '../series'

/**
 * The year 2027 for the twelve animals. `fits` is the relation of the animal to the year in our engine (series.ts
 * yearRelations): when the engine says something else, the sentence is not used.
 */
export const YEAR_LINES: Record<
  ToonAnimal,
  { fits: YearRelation['relation']; line: (starts: string) => string }
> = {
  rat: {
    fits: 'hai',
    line: (starts) =>
      `The Goat year ${starts}. For a Rat it takes some patience. Say things plainly, then say them once more.`,
  },
  ox: {
    fits: 'chung',
    line: (starts) =>
      `The Goat year ${starts}. For an Ox it means changes. Finish the old list, write the new one in pencil.`,
  },
  tiger: {
    fits: 'geuk-out',
    line: (starts) =>
      `The Goat year ${starts}, and you set the pace. One thing at a time, and it stays a steady year.`,
  },
  rabbit: {
    fits: 'samhap',
    line: (starts) =>
      `The Goat year ${starts}, an easier one for a Rabbit, most of all in plans you share with others.`,
  },
  dragon: {
    fits: 'bihwa',
    line: (starts) =>
      `The Goat year ${starts}, a steady one for a Dragon and for the thing you started two years ago.`,
  },
  snake: {
    fits: 'seng-out',
    line: (starts) =>
      `The Goat year ${starts}. You give more than you get in it, so keep one evening a week for you.`,
  },
  horse: {
    fits: 'yukhap',
    line: (starts) =>
      `The Goat year ${starts}, an easier one for a Horse. Help is there, so let people help.`,
  },
  goat: {
    fits: 'same',
    line: (starts) =>
      `Your own year ${starts}: you, only louder. Before the big decisions, ask one other person.`,
  },
  monkey: {
    fits: 'seng-in',
    line: (starts) =>
      `The Goat year ${starts}, a supportive one for you. When somebody offers help, do not joke it away.`,
  },
  rooster: {
    fits: 'seng-in',
    line: (starts) =>
      `The Goat year ${starts} with some support for you. Somebody else can hold the list for once.`,
  },
  dog: {
    fits: 'xing',
    line: (starts) =>
      `The Goat year ${starts}. For a Dog it takes patience with forms. Get it in writing and you can relax.`,
  },
  pig: {
    fits: 'samhap',
    line: (starts) =>
      `The Goat year ${starts}, an easier one for a Pig, most of all in groups. You may book the table.`,
  },
}

/** One sentence per card, the right way up and upside down. Index = number of the card (MAJOR_CARDS). */
export const CARD_LINES: ReadonlyArray<{ up: string; down: string }> = [
  {
    up: 'Do the new thing badly first. Good comes later.',
    down: 'Read the whole message before you answer it.',
  },
  {
    up: 'You can close the tutorial. You know enough to start.',
    down: 'Pick a day and a time, or stop telling people about it.',
  },
  {
    up: 'You asked three people because you did not like your own answer.',
    down: 'If you had to talk yourself into it twice, that was your answer.',
  },
  {
    up: 'Eat something warm today, and sit down while you eat it.',
    down: 'Everybody had lunch today because of you. Have some yourself.',
  },
  {
    up: 'One drawer. Not the whole house, just the one drawer.',
    down: 'Let somebody load the dishwasher wrong tonight.',
  },
  {
    up: 'Do it the way your grandmother did. She had her reasons.',
    down: 'You can leave out the step everybody says you need. Keep the receipt.',
  },
  {
    up: 'You know which one it is. You are only being polite to the other one.',
    down: 'Say your plan out loud this week. The other person has one, too.',
  },
  {
    up: 'You have one good hour in you today. Spend it on the thing you keep moving to tomorrow.',
    down: 'You have been busy all day. Write down what it was for.',
  },
  {
    up: 'Wait ten minutes before you answer that message. That is the whole trick.',
    down: 'You have done harder things on less sleep.',
  },
  {
    up: 'You may cancel tonight. Nobody needs a reason.',
    down: 'One answer to one person counts as going out today.',
  },
  {
    up: 'If this week has been slow, leave some room in the next one.',
    down: 'You can keep the old plan or you can keep your evening.',
  },
  {
    up: 'Say the short version. You have been practicing the long one in the shower.',
    down: '"I was just about to" is a nice sentence. Do the two minutes now.',
  },
  {
    up: 'Leave it for one night. It looks different after breakfast.',
    down: 'You have cleaned the kitchen twice. Open the document.',
  },
  {
    up: 'Delete one app or one old plan and enjoy the empty spot.',
    down: 'You can throw out the charger for the phone you had ten years ago.',
  },
  {
    up: 'Do half of the list, and do that half properly.',
    down: 'Close the tabs you have kept open since last month.',
  },
  {
    up: 'Put your phone in the other room for an hour and count how often you get up.',
    down: 'You said no to it yesterday. You can do yesterday again.',
  },
  {
    up: 'If a plan falls over today, at least you can stop holding it up.',
    down: 'You heard the noise in the car, too. Make the appointment.',
  },
  {
    up: 'Go to bed on time once. Half of it looks smaller in the morning.',
    down: 'Talk to yourself the way you talk to your dog.',
  },
  {
    up: 'Do not decide it after ten at night. Write it down and go to bed.',
    down: 'The thing you worry about has a phone number. Call it in the morning.',
  },
  {
    up: 'Wear the good shirt today. That is what it is for.',
    down: 'Do one thing today that is no use to anybody.',
  },
  {
    up: 'You know the one thing. It takes less time than the snooze button.',
    down: 'It has been on your list for five weeks. Do it first or cross it out.',
  },
  {
    up: 'Stop fixing it. Send it and take the evening off.',
    down: 'The last ten percent is one email. You know which one.',
  },
]

/** What the sign stands for in astrology, and two sentences for the evening. */
export const MOON_LINES: Record<
  (typeof SIGN_NAMES)[number],
  { means: string; lines: readonly [string, string] }
> = {
  Aries: {
    means: 'wanting it now',
    lines: [
      'If you snapped at somebody today, it may have been lunch. Eat, then answer.',
      'A good evening for the ten-minute version of the thing you keep putting off.',
    ],
  },
  Taurus: {
    means: 'comfort and staying put',
    lines: [
      'The sofa counts as a plan tonight.',
      'Cook the thing that takes an hour. Nobody has to come over.',
    ],
  },
  Gemini: {
    means: 'talk and messages',
    lines: [
      'You have three chats open and no idea where you told the joke already.',
      'Call instead of typing. It takes two minutes and you hear them laugh.',
    ],
  },
  Cancer: {
    means: 'home and feelings',
    lines: [
      'If you want to cancel and stay in, you picked the right evening.',
      'You may look at old photos. Twenty minutes, then bed.',
    ],
  },
  Leo: {
    means: 'being seen',
    lines: [
      'Tell somebody the good news you have been playing down all week.',
      'When somebody says something nice, the full answer is "thank you".',
    ],
  },
  Virgo: {
    means: 'order and small repairs',
    lines: [
      'Clean one thing properly and leave the rest as it is.',
      'The list in your head has eleven things on it. On paper it is six.',
    ],
  },
  Libra: {
    means: 'other people and fair shares',
    lines: [
      'You do not have to be the one who picks the restaurant again.',
      'Say "I don\'t mind" only if you don\'t mind. If you want tacos, say tacos.',
    ],
  },
  Scorpio: {
    means: 'looking under the surface',
    lines: [
      'You are going to look up one person you should not look up. One. Then put the phone away.',
      'If something sounded off today, ask about it. Guessing takes longer.',
    ],
  },
  Sagittarius: {
    means: 'wanting to be somewhere else',
    lines: [
      'Look at flights if you like. Stop before the part with the card number.',
      'Take a different way home. That counts as a trip.',
    ],
  },
  Capricorn: {
    means: 'work and duty',
    lines: [
      'Close the laptop on time. It opens again tomorrow.',
      'Fill in the boring form tonight and be smug about it all week.',
    ],
  },
  Aquarius: {
    means: 'friends and odd ideas',
    lines: [
      'Write to the friend you only send pictures to. Use a whole sentence.',
      'The strange idea from this morning is worth one page of notes.',
    ],
  },
  Pisces: {
    means: 'dreams and soft moods',
    lines: [
      'You may cry at a commercial tonight. It was a good commercial.',
      'Put on one old song and do nothing else while it plays.',
    ],
  },
}
