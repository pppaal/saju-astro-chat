// src/lib/social/toon/starter/sky.ts
//
// First week, series "sky": the planets and Max.
// Plain data with type imports only: the routes that read the pack must not pull in the writer.
// tests/lib/social/toon/starter.test.ts runs every comic through the same checks as a written one.

import type { StarterToon } from './types'

export const SKY_WEEK: readonly StarterToon[] = [
  {
    day: 1,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'To everyone',
        hook: 'I SENT IT TO EVERYONE',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'red',
            place: 'office',
            actors: [{ who: 'max', face: 'panic', arms: 'hands_up' }],
            lines: [{ who: 'max', text: 'MERCURY! FIX IT!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            place: 'office',
            actors: [
              { who: 'mercury', face: 'deadpan', arms: 'hold', prop: 'list' },
              { who: 'max', face: 'worried' },
            ],
            lines: [
              { who: 'mercury', text: 'Did you read it before you sent it?' },
              { who: 'max', text: 'No.' },
            ],
          },
          {
            scene: 'close',
            ground: 'sand',
            actor: { who: 'mercury', face: 'suspicious', look: 'us' },
            lines: [{ who: 'mercury', text: 'And after?' }],
          },
          {
            scene: 'close',
            ground: 'pink',
            actor: { who: 'max', face: 'worried', look: 'left' },
            lines: [],
          },
          {
            scene: 'close',
            ground: 'night',
            actor: { who: 'max', face: 'dead_inside', look: 'us' },
            lines: [{ who: 'max', text: 'Nineteen times.' }],
          },
        ],
      },
      igCaption:
        'Mercury would like to add that he got the email too. Everybody got the email.\n\nYou and that one person, free: destinypal.com/compatibility/free',
      threadsText: 'nobody has ever read an email as carefully as the one they just sent.',
      tags: ['astrology', 'webcomic', 'relatablecomics', 'comicstrip', 'mercuryretrograde'],
      altText:
        'Comic: To everyone. Title: "I SENT IT TO EVERYONE" Picture 1: Max, in a panic, hands in the air, at the office. Max (shouts): "MERCURY! FIX IT!" Picture 2: Mercury, with a straight face, with a list; Max, worried, at the office. Mercury: "Did you read it before you sent it?" Max: "No." Picture 3: Close-up: Mercury, suspicious. Mercury: "And after?" Picture 4: Close-up: Max, worried. Nobody says a word. Picture 5: Close-up: Max, staring into nothing. Max: "Nineteen times."',
    },
  },
  {
    day: 2,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Mars does yoga',
        hook: 'HOW WAS YOGA?',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'green',
          place: 'rays',
          actors: [{ who: 'mars', face: 'grin', arms: 'hands_up' }],
          lines: [{ who: 'mars', text: 'I WON.', voice: 'shout' }],
        },
      },
      igCaption:
        "The teacher told him it isn't a competition. Mars says that's what second place says.\n\nMercury approves this link: destinypal.com/compatibility/free",
      threadsText: 'took mars to a yoga class. he asked where they keep the scores.',
      tags: ['astrology', 'webcomic', 'astrologyhumor', 'astrologymemes'],
      altText:
        'Comic: Mars does yoga. Title: "HOW WAS YOGA?" One picture: Mars, with a big grin, hands in the air. Mars (shouts): "I WON."',
    },
  },
  {
    day: 3,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Two stops',
        hook: 'HE HELD THE DOOR',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'sand',
            place: 'street',
            actors: [
              { who: 'venus', face: 'love' },
              { who: 'saturn', face: 'deadpan' },
            ],
            lines: [{ who: 'venus', text: 'He held the door for me. ME.' }],
          },
          {
            scene: 'close',
            ground: 'pink',
            actor: { who: 'venus', face: 'love', look: 'up' },
            lines: [{ who: 'venus', text: "We'll have a porch. And a dog named Biscuit." }],
          },
          { scene: 'title', ground: 'night', big: 'TWO STOPS LATER' },
          {
            scene: 'close',
            ground: 'green',
            actor: { who: 'venus', face: 'cry' },
            lines: [{ who: 'venus', text: "It's over. We grew apart." }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            place: 'street',
            actors: [
              { who: 'venus', face: 'cry' },
              { who: 'saturn', face: 'deadpan', look: 'us' },
            ],
            lines: [{ who: 'saturn', text: "He's the bus driver." }],
          },
        ],
      },
      igCaption:
        'Venus has now broken up with two bus drivers, a barista and a very polite automatic door.\n\nTwo charts, one free look: destinypal.com/compatibility/free',
      threadsText: 'we were together for two stops. i got the window seat. he kept biscuit.',
      tags: ['astrology', 'webcomic', 'comicstrip', 'zodiacsigns'],
      altText:
        'Comic: Two stops. Title: "HE HELD THE DOOR" Picture 1: Venus, with hearts in the eyes; Saturn, with a straight face, in the street. Venus: "He held the door for me. ME." Picture 2: Close-up: Venus, with hearts in the eyes. Venus: "We\'ll have a porch. And a dog named Biscuit." Picture 3: Big letters: "TWO STOPS LATER". Picture 4: Close-up: Venus, crying. Venus: "It\'s over. We grew apart." Picture 5: Venus, crying; Saturn, with a straight face, in the street. Saturn: "He\'s the bus driver."',
    },
  },
  {
    day: 4,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Which one',
        hook: 'I START MONDAY',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'sand',
          actors: [
            { who: 'max', face: 'grin' },
            { who: 'saturn', face: 'deadpan', arms: 'hold', prop: 'calendar' },
          ],
          lines: [
            { who: 'max', text: 'For real this time.' },
            { who: 'saturn', text: 'Which Monday?' },
          ],
        },
      },
      igCaption:
        'Saturn has written down every Monday Max has ever mentioned. The list has tabs.\n\nFree chart check for two: destinypal.com/compatibility/free',
      threadsText: 'monday has been informed. monday says it has heard this one.',
      tags: ['astrology', 'webcomic', 'astrologymemes', 'relatablecomics'],
      altText:
        'Comic: Which one. Title: "I START MONDAY" One picture: Max, with a big grin; Saturn, with a straight face, with a calendar. Max: "For real this time." Saturn: "Which Monday?"',
    },
  },
  {
    day: 5,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Good talk',
        hook: 'I ONLY SAID GOOD MORNING',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'cream',
            place: 'kitchen',
            actors: [
              { who: 'moon', face: 'happy' },
              { who: 'max', face: 'happy', arms: 'wave' },
            ],
            lines: [
              { who: 'max', text: 'Good morning!' },
              { who: 'moon', text: 'It IS! I feel amazing!' },
            ],
          },
          {
            scene: 'close',
            ground: 'sand',
            actor: { who: 'moon', face: 'suspicious' },
            lines: [{ who: 'moon', text: 'Why? What did you hear?' }],
          },
          {
            scene: 'close',
            ground: 'pink',
            actor: { who: 'moon', face: 'cry' },
            lines: [{ who: 'moon', text: "You didn't say it yesterday." }],
          },
          {
            scene: 'close',
            ground: 'red',
            actor: { who: 'moon', face: 'angry' },
            lines: [{ who: 'moon', text: "DON'T TALK TO ME.", voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'green',
            place: 'kitchen',
            actors: [
              { who: 'moon', face: 'calm', arms: 'drink', prop: 'mug' },
              { who: 'max', face: 'dead_inside' },
            ],
            lines: [{ who: 'moon', text: 'Good talk.' }],
          },
        ],
      },
      igCaption:
        "True thing: the Moon moves to a new star sign about every two and a half days. That's the slow part of her.\n\nYou and that one person, free: destinypal.com/compatibility/free",
      threadsText: 'said good morning. got four seasons and a finale. it was 7:15.',
      tags: ['astrology', 'webcomic', 'zodiacsigns', 'astrologyhumor'],
      altText:
        'Comic: Good talk. Title: "I ONLY SAID GOOD MORNING" Picture 1: The Moon, happy; Max, happy, waving, in the kitchen. Max: "Good morning!" The Moon: "It IS! I feel amazing!" Picture 2: Close-up: The Moon, suspicious. The Moon: "Why? What did you hear?" Picture 3: Close-up: The Moon, crying. The Moon: "You didn\'t say it yesterday." Picture 4: Close-up: The Moon, angry. The Moon (shouts): "DON\'T TALK TO ME." Picture 5: The Moon, calm, with a mug; Max, staring into nothing, in the kitchen. The Moon: "Good talk."',
    },
  },
  {
    day: 6,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'No plans',
        hook: 'NO PLANS THIS WEEKEND',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'green',
          place: 'couch',
          actors: [
            { who: 'max', face: 'happy' },
            { who: 'jupiter', face: 'love', arms: 'phone', prop: 'phone' },
          ],
          lines: [
            { who: 'max', text: 'Just me and this couch.' },
            { who: 'jupiter', text: "They're bringing karaoke!", voice: 'shout' },
          ],
        },
      },
      igCaption:
        'Max had one plan. It was "no plans". Jupiter found nine people to share it with.\n\nMercury approves this link: destinypal.com/compatibility/free',
      threadsText:
        'told jupiter my weekend was empty. he said "not anymore!" like it was good news.',
      tags: ['astrology', 'webcomic', 'relatablecomics', 'comicstrip'],
      altText:
        'Comic: No plans. Title: "NO PLANS THIS WEEKEND" One picture: Max, happy; Jupiter, with hearts in the eyes, with a phone, on the couch. Max: "Just me and this couch." Jupiter (shouts): "They\'re bringing karaoke!"',
    },
  },
  {
    day: 7,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Some honest work',
        hook: 'CLASSIC MERCURY',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'sand',
            place: 'office',
            actors: [{ who: 'max', face: 'panic', arms: 'phone', prop: 'phone' }],
            lines: [{ who: 'max', text: 'I said "love you, bye" to my BOSS.' }],
          },
          {
            scene: 'chat',
            ground: 'red',
            title: 'MERCURY',
            me: 'max',
            messages: [
              { who: 'max', text: 'what did you DO' },
              { who: 'mercury', text: "I'm on vacation." },
              { who: 'mercury', text: 'Since Monday.' },
            ],
          },
          {
            scene: 'close',
            ground: 'cream',
            actor: { who: 'max', face: 'dead_inside', look: 'us' },
            lines: [],
          },
          {
            scene: 'close',
            ground: 'night',
            actor: { who: 'max', face: 'shock', look: 'us' },
            lines: [{ who: 'max', text: 'So it was never Mercury.' }],
          },
          {
            scene: 'stage',
            ground: 'pink',
            actors: [
              { who: 'max', face: 'angry', arms: 'point' },
              { who: 'venus', face: 'shock' },
            ],
            lines: [{ who: 'max', text: 'IT WAS VENUS!', voice: 'shout' }],
          },
        ],
      },
      igCaption:
        'Mercury was told on the beach. He asked to have it in writing.\n\nTwo charts, one free look: destinypal.com/compatibility/free',
      threadsText: "did some honest work on myself and found out it's somebody else's fault.",
      tags: ['astrology', 'webcomic', 'astrologyhumor', 'astrologymemes', 'mercuryretrograde'],
      altText:
        'Comic: Some honest work. Title: "CLASSIC MERCURY" Picture 1: Max, in a panic, with a phone, at the office. Max: "I said "love you, bye" to my BOSS." Picture 2: A phone, chat "MERCURY", the phone of Max. Max: "what did you DO" Mercury: "I\'m on vacation." Mercury: "Since Monday." Picture 3: Close-up: Max, staring into nothing. Nobody says a word. Picture 4: Close-up: Max, shocked. Max: "So it was never Mercury." Picture 5: Max, angry, pointing; Venus, shocked. Max (shouts): "IT WAS VENUS!"',
    },
  },
]
