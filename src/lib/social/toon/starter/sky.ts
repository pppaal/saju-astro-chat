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
        title: 'Proofreading',
        hook: 'I SENT IT TO EVERYONE',
        format: 'strip',
        cover: {
          ground: 'yellow',
          actors: [{ who: 'max', face: 'shock', arms: 'hold', prop: 'laptop' }],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'red',
            place: 'office',
            actors: [
              { who: 'max', face: 'panic', arms: 'hands_up' },
              { who: 'mercury', face: 'deadpan' },
            ],
            lines: [{ who: 'max', text: 'MERCURY! UNSEND IT!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            actors: [
              { who: 'mercury', face: 'suspicious', arms: 'crossed' },
              { who: 'max', face: 'worried' },
            ],
            lines: [
              { who: 'mercury', text: 'Did you read it before you sent it?' },
              { who: 'max', text: 'No.' },
            ],
          },
          {
            scene: 'close',
            ground: 'green',
            actor: { who: 'mercury', face: 'deadpan', look: 'us' },
            lines: [{ who: 'mercury', text: 'And after?' }],
          },
          {
            scene: 'stage',
            ground: 'night',
            actors: [{ who: 'max', face: 'dead_inside' }],
            lines: [{ who: 'max', text: 'Nineteen times.', voice: 'whisper' }],
          },
        ],
      },
      igCaption:
        'Mercury would like to add that he got the email too. Everybody got the email.\n\nYou and that one person: destinypal.com/compatibility/free',
      threadsText: 'nobody has ever read an email as carefully as the one they just sent.',
      tags: ['astrology', 'webcomic', 'relatablecomics', 'comicstrip', 'mercuryretrograde'],
      altText:
        'Comic: Proofreading. Title: "I SENT IT TO EVERYONE" with Max, shocked, with a laptop Picture 1: Max, in a panic, hands in the air; Mercury, with a straight face, at the office. Max (shouts): "MERCURY! UNSEND IT!" Picture 2: Mercury, suspicious, arms crossed; Max, worried. Mercury: "Did you read it before you sent it?" Max: "No." Picture 3: Close-up: Mercury, with a straight face. Mercury: "And after?" Picture 4: Max, staring into nothing. Max (whispers): "Nineteen times."',
    },
  },
  {
    day: 2,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Gold medal',
        hook: 'HOW WAS YOGA?',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'green',
          place: 'rays',
          actors: [{ who: 'mars', face: 'grin', arms: 'hold', prop: 'medal' }],
          lines: [{ who: 'mars', text: 'I RELAXED FIRST!', voice: 'shout' }],
        },
      },
      igCaption:
        "The teacher told him it isn't a competition. Mars says that's what second place says.\n\nMercury approves this link: destinypal.com/compatibility/free",
      threadsText:
        'took mars to a yoga class. he asked where they keep the scores. he brought the medal himself.',
      tags: ['astrology', 'webcomic', 'astrologyhumor', 'astrologymemes'],
      altText:
        'Comic: Gold medal. Title: "HOW WAS YOGA?" One picture: Mars, with a big grin, with a gold medal. Mars (shouts): "I RELAXED FIRST!"',
    },
  },
  {
    day: 3,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'Two stops',
        hook: 'I MET MY HUSBAND',
        format: 'strip',
        cover: {
          ground: 'blue',
          actors: [
            { who: 'venus', face: 'grin' },
            { who: 'saturn', face: 'deadpan' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'pink',
            actors: [
              { who: 'venus', face: 'love' },
              { who: 'saturn', face: 'deadpan' },
            ],
            lines: [{ who: 'venus', text: 'He held the door for me. ME.' }],
          },
          {
            scene: 'close',
            ground: 'yellow',
            actor: { who: 'venus', face: 'happy', look: 'up' },
            lines: [{ who: 'venus', text: "We'll have a porch. And a dog named Biscuit." }],
          },
          {
            scene: 'stage',
            ground: 'night',
            actors: [
              { who: 'venus', face: 'cry' },
              { who: 'saturn', face: 'suspicious' },
            ],
            lines: [
              { who: 'box', text: 'Two stops later' },
              { who: 'venus', text: "It's over. We grew apart." },
            ],
          },
          {
            scene: 'stage',
            ground: 'sand',
            place: 'bus',
            actors: [{ who: 'saturn', face: 'deadpan', look: 'us' }],
            lines: [{ who: 'saturn', text: "Ma'am. I drive the bus." }],
          },
        ],
      },
      igCaption:
        'Venus has now broken up with two bus drivers, a barista and a very polite automatic door.\n\nTwo people, two charts: destinypal.com/compatibility/free',
      threadsText: 'we were together for two stops. i got the window seat. he kept biscuit.',
      tags: ['astrology', 'webcomic', 'comicstrip', 'zodiacsigns'],
      altText:
        'Comic: Two stops. Title: "I MET MY HUSBAND" with Venus, with a big grin; Saturn, with a straight face Picture 1: Venus, with hearts in the eyes; Saturn, with a straight face. Venus: "He held the door for me. ME." Picture 2: Close-up: Venus, happy. Venus: "We\'ll have a porch. And a dog named Biscuit." Picture 3: Venus, crying; Saturn, suspicious. Caption: "Two stops later" Venus: "It\'s over. We grew apart." Picture 4: Saturn, with a straight face, on the bus. Saturn: "Ma\'am. I drive the bus."',
    },
  },
  {
    day: 4,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'One lemon',
        hook: 'I SENT HIM FOR ONE LEMON',
        format: 'strip',
        cover: {
          ground: 'red',
          actors: [
            { who: 'max', face: 'dead_inside' },
            { who: 'jupiter', face: 'grin' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'yellow',
            place: 'kitchen',
            actors: [
              { who: 'max', face: 'calm' },
              { who: 'jupiter', face: 'happy' },
            ],
            lines: [
              { who: 'max', text: "One lemon. That's all." },
              { who: 'jupiter', text: 'One lemon!' },
            ],
          },
          {
            scene: 'stage',
            ground: 'blue',
            place: 'door',
            actors: [
              { who: 'jupiter', face: 'grin', arms: 'hold', prop: 'box', propText: 'KAYAK' },
            ],
            lines: [{ who: 'jupiter', text: 'They had a SALE!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            actors: [
              { who: 'max', face: 'deadpan' },
              { who: 'jupiter', face: 'happy' },
            ],
            lines: [
              { who: 'max', text: 'On lemons?' },
              { who: 'jupiter', text: 'On kayaks.' },
            ],
          },
          {
            scene: 'stage',
            ground: 'green',
            actors: [
              { who: 'max', face: 'suspicious' },
              { who: 'jupiter', face: 'calm' },
            ],
            lines: [
              { who: 'max', text: 'And the lemon?' },
              { who: 'jupiter', text: 'What lemon?' },
            ],
          },
        ],
      },
      igCaption:
        'True thing: Jupiter is the largest planet. It explains the garage.\n\nBring two birthdays: destinypal.com/compatibility/free',
      threadsText:
        'went in for one thing. came out with nine things. the one thing was not one of them.',
      tags: ['astrology', 'webcomic', 'astrologymemes', 'relatablecomics'],
      altText:
        'Comic: One lemon. Title: "I SENT HIM FOR ONE LEMON" with Max, staring into nothing; Jupiter, with a big grin Picture 1: Max, calm; Jupiter, happy, in the kitchen. Max: "One lemon. That\'s all." Jupiter: "One lemon!" Picture 2: Jupiter, with a big grin, with a box that says "KAYAK", at the front door. Jupiter (shouts): "They had a SALE!" Picture 3: Max, with a straight face; Jupiter, happy. Max: "On lemons?" Jupiter: "On kayaks." Picture 4: Max, suspicious; Jupiter, calm. Max: "And the lemon?" Jupiter: "What lemon?"',
    },
  },
  {
    day: 5,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'The commercial',
        hook: 'WHY ARE YOU CRYING?',
        format: 'strip',
        cover: {
          ground: 'night',
          actors: [
            { who: 'moon', face: 'worried' },
            { who: 'max', face: 'shock' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'green',
            place: 'couch',
            actors: [
              { who: 'max', face: 'calm' },
              { who: 'moon', face: 'cry' },
            ],
            lines: [
              { who: 'max', text: 'Is it the movie?' },
              { who: 'moon', text: 'The commercial.' },
            ],
          },
          {
            scene: 'close',
            ground: 'blue',
            actor: { who: 'moon', face: 'cry' },
            lines: [{ who: 'moon', text: 'For paper towels.' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            actors: [
              { who: 'moon', face: 'worried' },
              { who: 'max', face: 'suspicious' },
            ],
            lines: [
              { who: 'moon', text: 'There was only one roll left.' },
              { who: 'max', text: 'So?' },
            ],
          },
          {
            scene: 'stage',
            ground: 'night',
            place: 'couch',
            actors: [
              { who: 'max', face: 'cry' },
              { who: 'moon', face: 'cry' },
            ],
            lines: [{ who: 'max', text: 'All ALONE?' }],
          },
        ],
      },
      igCaption:
        "True thing: the Moon moves on to a new star sign about every two and a half days. That's the slow part of her.\n\nYou and that one person: destinypal.com/compatibility/free",
      threadsText:
        'the movie was two hours and four people lost everything. i cried at the ad with the paper towels.',
      tags: ['astrology', 'webcomic', 'zodiacsigns', 'astrologyhumor'],
      altText:
        'Comic: The commercial. Title: "WHY ARE YOU CRYING?" with The Moon, worried; Max, shocked Picture 1: Max, calm; The Moon, crying, on the couch. Max: "Is it the movie?" The Moon: "The commercial." Picture 2: Close-up: The Moon, crying. The Moon: "For paper towels." Picture 3: The Moon, worried; Max, suspicious. The Moon: "There was only one roll left." Max: "So?" Picture 4: Max, crying; The Moon, crying, on the couch. Max: "All ALONE?"',
    },
  },
  {
    day: 6,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'The schedule',
        hook: 'FINALLY! VACATION!',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'blue',
          actors: [
            { who: 'max', face: 'dead_inside', arms: 'hold', prop: 'suitcase' },
            { who: 'saturn', face: 'deadpan', arms: 'hold', prop: 'list', propText: '7:05 FUN' },
          ],
          lines: [
            { who: 'max', text: 'When do we relax?' },
            { who: 'saturn', text: 'At 2:15. You missed it.' },
          ],
        },
      },
      igCaption:
        'The next free slot is Thursday. It is called "spontaneous".\n\nMercury approves this link: destinypal.com/compatibility/free',
      threadsText:
        'every group trip has one person with a list, and everybody makes fun of the list, and nobody else knows where the hotel is.',
      tags: ['astrology', 'webcomic', 'relatablecomics', 'comicstrip'],
      altText:
        'Comic: The schedule. Title: "FINALLY! VACATION!" One picture: Max, staring into nothing, with a suitcase; Saturn, with a straight face, with a list that says "7:05 FUN". Max: "When do we relax?" Saturn: "At 2:15. You missed it."',
    },
  },
  {
    day: 7,
    series: 'sky',
    post: {
      script: {
        series: 'sky',
        title: 'The alibi',
        hook: "THIS IS MERCURY'S FAULT",
        format: 'strip',
        cover: {
          ground: 'pink',
          actors: [
            { who: 'max', face: 'angry', arms: 'point' },
            { who: 'mercury', face: 'dead_inside' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'green',
            actors: [{ who: 'max', face: 'panic', arms: 'hands_up' }],
            lines: [{ who: 'max', text: 'The printer! My hair! TUESDAY!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'sand',
            actors: [
              { who: 'mercury', face: 'deadpan', arms: 'hold', prop: 'suitcase' },
              { who: 'max', face: 'suspicious' },
            ],
            lines: [
              { who: 'mercury', text: "I've been at the airport." },
              { who: 'max', text: 'Since when?' },
              { who: 'mercury', text: 'Since May.' },
            ],
          },
          {
            scene: 'stage',
            ground: 'blue',
            actors: [
              { who: 'max', face: 'worried' },
              { who: 'mercury', face: 'calm' },
            ],
            lines: [{ who: 'max', text: 'Then who ruined EVERYTHING?' }],
          },
          {
            scene: 'stage',
            ground: 'red',
            place: 'rays',
            actors: [{ who: 'sun', face: 'grin', arms: 'wave' }],
            lines: [{ who: 'sun', text: 'OH! ME! PICK ME!', voice: 'shout' }],
          },
        ],
      },
      igCaption:
        'The Sun has no idea what he is confessing to. He just heard his name coming.\n\nTwo people, two charts: destinypal.com/compatibility/free',
      threadsText:
        'blamed a planet for the printer. the planet has an alibi. the printer has a lawyer.',
      tags: ['astrology', 'webcomic', 'astrologyhumor', 'astrologymemes', 'mercuryretrograde'],
      altText:
        'Comic: The alibi. Title: "THIS IS MERCURY\'S FAULT" with Max, angry, pointing; Mercury, staring into nothing Picture 1: Max, in a panic, hands in the air. Max (shouts): "The printer! My hair! TUESDAY!" Picture 2: Mercury, with a straight face, with a suitcase; Max, suspicious. Mercury: "I\'ve been at the airport." Max: "Since when?" Mercury: "Since May." Picture 3: Max, worried; Mercury, calm. Max: "Then who ruined EVERYTHING?" Picture 4: The Sun, with a big grin, waving. The Sun (shouts): "OH! ME! PICK ME!"',
    },
  },
]
