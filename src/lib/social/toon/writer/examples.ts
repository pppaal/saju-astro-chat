// src/lib/social/toon/writer/examples.ts
//
// Finished comics the writer learns from: one for every kind, all three series. They are real ToonScripts
// (a test runs them through every check), and the prompt prints them exactly as the model must answer.

import type { ToonScript } from '../types'

export interface ToonExample {
  /** why it works, for the writer */
  why: string
  script: ToonScript
  fact: string
  threads: string
}

export const TOON_EXAMPLES: readonly ToonExample[] = [
  {
    why: 'The cover shows the one everybody fears, and he waves. Then a scream, manners, a long worry, a silence, two short lines. The card keeps its true meaning (change), and the change is a password that we can read on his list.',
    script: {
      format: 'strip',
      series: 'tarot',
      title: 'Death has one small thing',
      hook: 'I DREW DEATH',
      cover: { ground: 'night', actors: [{ who: 'death', face: 'happy', arms: 'wave' }] },
      panels: [
        {
          scene: 'card',
          ground: 'red',
          card: 13,
          actor: { who: 'jess', face: 'panic', arms: 'hands_up' },
          lines: [{ who: 'jess', text: 'NO. No no no no.', voice: 'shout' }],
        },
        {
          scene: 'stage',
          ground: 'cream',
          place: 'bed',
          actors: [
            { who: 'death', face: 'calm', arms: 'wave' },
            { who: 'jess', face: 'shock' },
          ],
          lines: [
            { who: 'death', text: 'Everybody screams.' },
            { who: 'death', text: 'It means change.' },
          ],
        },
        {
          scene: 'close',
          ground: 'pink',
          actor: { who: 'jess', face: 'worried' },
          lines: [{ who: 'jess', text: 'What change? My job? My ex? My HAIR?' }],
        },
        {
          scene: 'close',
          ground: 'night',
          actor: { who: 'death', face: 'deadpan', look: 'us' },
          lines: [],
        },
        {
          scene: 'stage',
          ground: 'sand',
          actors: [
            {
              who: 'death',
              face: 'calm',
              arms: 'hold',
              prop: 'note',
              propText: '1234',
            },
            { who: 'jess', face: 'dead_inside' },
          ],
          lines: [{ who: 'death', text: 'Your password.' }],
        },
      ],
    },
    fact: "True thing: the Death card almost never means death. It means something is over. '1234' has been over since 2014.",
    threads:
      'drew the death card, screamed, said sorry. he was very polite about it. he would like to talk about my password.',
  },
  {
    why: 'Four words everybody fears, and she is asleep. We know more than the house does. The last line is about milk.',
    script: {
      format: 'strip',
      series: 'animals',
      title: 'The Goat sends a message',
      hook: 'WE NEED TO TALK',
      cover: { ground: 'red', actors: [{ who: 'goat', face: 'calm' }] },
      panels: [
        {
          scene: 'chat',
          ground: 'sand',
          title: 'HOUSE (12)',
          me: 'goat',
          messages: [
            { who: 'goat', text: 'hey everyone' },
            { who: 'goat', text: 'we need to talk' },
          ],
        },
        {
          scene: 'stage',
          ground: 'night',
          place: 'bed',
          actors: [{ who: 'goat', face: 'sleepy', arms: 'hold', prop: 'pillow' }],
          lines: [],
          sfx: 'ZZZ',
        },
        {
          scene: 'stage',
          ground: 'pink',
          place: 'couch',
          actors: [
            { who: 'rat', face: 'panic' },
            { who: 'rabbit', face: 'cry' },
            { who: 'monkey', face: 'suspicious' },
          ],
          lines: [
            { who: 'rat', text: 'She KNOWS.' },
            { who: 'rabbit', text: "I'm so sorry!" },
            { who: 'monkey', text: 'Knows about which one?' },
          ],
        },
        {
          scene: 'chat',
          ground: 'blue',
          title: 'HOUSE (12)',
          me: 'goat',
          messages: [
            { who: 'monkey', text: 'ok fine. the couch was me' },
            { who: 'ox', text: 'I touched the thermostat.' },
            { who: 'dragon', text: 'I read it. I always read it.' },
            { who: 'pig', text: 'the cake was already open' },
          ],
        },
        {
          scene: 'close',
          ground: 'green',
          actor: { who: 'goat', face: 'deadpan', arms: 'hold', prop: 'mug' },
          lines: [{ who: 'goat', text: "We're out of milk." }],
        },
      ],
    },
    fact: 'The Ox wrote the rule about the thermostat. It is rule 12. He has asked for some privacy.',
    threads:
      'the goat typed "we need to talk" and fell asleep. eleven roommates confessed to things she had never heard of.',
  },
  {
    why: 'One picture. A big excuse against one small, exact detail. He could only know it if he was there.',
    script: {
      format: 'spot',
      series: 'sky',
      title: 'Mercury has read the draft',
      hook: 'MERCURY MADE ME DO IT',
      panel: {
        scene: 'stage',
        ground: 'night',
        place: 'stars',
        actors: [
          { who: 'max', face: 'worried', arms: 'phone', prop: 'phone' },
          { who: 'mercury', face: 'deadpan', arms: 'hold', prop: 'list' },
        ],
        lines: [
          { who: 'max', text: 'Mercury made me text her.' },
          { who: 'mercury', text: 'You fixed two typos first.' },
        ],
      },
    },
    fact: 'True thing: Mercury never moves backward. It only looks that way from here. The text, on the other hand, was sent.',
    threads: 'blamed mercury for the 1 am text. he has the draft. he has all four drafts.',
  },
  {
    why: 'Everybody knows the polite sentence. The other half is another person, much louder.',
    script: {
      format: 'spot',
      series: 'sky',
      title: 'No worries if not',
      hook: 'NO WORRIES IF NOT!',
      panel: {
        scene: 'split',
        ground: 'cream',
        halves: [
          {
            label: 'WHAT I WROTE',
            ground: 'green',
            actor: { who: 'max', face: 'grin', arms: 'wave' },
            line: 'No worries if not!',
          },
          {
            label: 'WHAT I MEANT',
            ground: 'red',
            actor: { who: 'mars', face: 'angry', arms: 'hands_up' },
            line: 'WORRIES. SO MANY WORRIES.',
          },
        ],
      },
    },
    fact: 'Max has now written "no worries" nine times in one day. Mercury has counted, and he is worried.',
    threads: '"no worries if not" is the loudest sentence in the english language.',
  },
  {
    why: 'Twelve text messages, one voice for all. Each line can only belong to this one animal, and every line sounds different.',
    script: {
      format: 'twelve',
      series: 'animals',
      title: 'How your animal says sorry',
      hook: 'HOW YOUR ANIMAL SAYS SORRY',
      kind: 'text',
      star: 'dragon',
      starLine: 'I forgive you for noticing.',
      starFace: 'calm',
      lines: {
        rat: { text: "Here's a coupon.", face: 'smug' },
        ox: { text: 'Noted. Rule 31.', face: 'deadpan' },
        tiger: { text: 'I SAID SORRY!!!', face: 'angry' },
        rabbit: { text: 'sorry sorry sorry', face: 'cry' },
        dragon: { text: "You're welcome.", face: 'smug' },
        snake: { text: 'typing...', face: 'suspicious' },
        horse: { text: 'Sorry! Gotta run!', face: 'happy' },
        goat: { text: 'sorry, was asleep', face: 'sleepy' },
        monkey: { text: 'The Dog did it.', face: 'grin' },
        rooster: { text: '*I apologize', face: 'calm' },
        dog: { text: "I'm at your door.", face: 'worried' },
        pig: { text: 'I made you soup.', face: 'love' },
      },
    },
    fact: 'The Rabbit was not even in the room when it happened. He has apologized eleven times.',
    threads:
      'twelve ways to say sorry, and only one of them is an actual apology. born in 1995 or 1983? that was you. thank you for the soup.',
  },
  {
    why: 'Three answers, three people, each caught at something else. Nobody is told what is going to happen.',
    script: {
      format: 'pick',
      series: 'tarot',
      title: 'Why are you still awake',
      hook: 'WHY ARE YOU STILL AWAKE?',
      question: 'PICK ONE. NOT THAT ONE.',
      cards: [
        {
          card: 9,
          answer: 'Quiet at last. You refuse to sleep through it.',
          actor: { who: 'hermit', face: 'smug', arms: 'hold', prop: 'lantern' },
        },
        {
          card: 18,
          answer: 'One sentence you said in 2016. Nobody else remembers it.',
          actor: { who: 'moon', face: 'worried' },
        },
        {
          card: 15,
          answer: '"One more episode." You said that three episodes ago.',
          actor: { who: 'devil', face: 'grin', arms: 'shrug' },
        },
      ],
    },
    fact: 'The Moon card is about things that look bigger at night. That sentence from 2016, for example.',
    threads:
      'it is 1 am and your brain would like to discuss something you said to a coworker in 2016.',
  },
  {
    why: 'Three panels and out. We read the box and the page number, so the time that passes needs no picture of its own. The question at the end is the whole joke, and he does not see a problem.',
    script: {
      format: 'strip',
      series: 'sky',
      title: 'Some assembly',
      hook: "WE DON'T NEED THE MANUAL",
      cover: {
        ground: 'yellow',
        actors: [
          { who: 'mars', face: 'smug' },
          { who: 'max', face: 'worried' },
        ],
      },
      panels: [
        {
          scene: 'stage',
          ground: 'green',
          place: 'door',
          actors: [{ who: 'mars', face: 'grin', arms: 'hold', prop: 'box', propText: 'SHELF' }],
          lines: [{ who: 'mars', text: 'Ten minutes!', voice: 'shout' }],
        },
        {
          scene: 'stage',
          ground: 'cream',
          actors: [
            {
              who: 'max',
              face: 'suspicious',
              arms: 'hold',
              prop: 'note',
              propText: 'PAGE 1 OF 64',
            },
            { who: 'mars', face: 'angry', arms: 'crossed' },
          ],
          lines: [
            { who: 'max', text: 'It says two people.' },
            { who: 'mars', text: "I'm two people." },
          ],
        },
        {
          scene: 'stage',
          ground: 'blue',
          actors: [
            { who: 'mars', face: 'happy' },
            { who: 'max', face: 'dead_inside' },
          ],
          lines: [
            { who: 'box', text: 'Five hours later' },
            { who: 'mars', text: 'Done!' },
            { who: 'max', text: 'Why does the shelf have a door?' },
          ],
        },
      ],
    },
    fact: 'There were eleven screws left over. Mars says those are the spares.',
    threads:
      'it came with a tiny wrench, four extra screws and the end of a conversation we will not have again.',
  },
]
