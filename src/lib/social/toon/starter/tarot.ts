// src/lib/social/toon/starter/tarot.ts
//
// First week, series "tarot": the people of the cards and Jess.
// Plain data with type imports only: the routes that read the pack must not pull in the writer.
// tests/lib/social/toon/starter.test.ts runs every comic through the same checks as a written one.

import type { StarterToon } from './types'

export const TAROT_WEEK: readonly StarterToon[] = [
  {
    day: 1,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Whatever she draws',
        hook: "HIDE! SHE'S SHUFFLING!",
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'night',
            place: 'stars',
            actors: [
              { who: 'hermit', face: 'panic' },
              { who: 'death', face: 'panic' },
            ],
            lines: [
              { who: 'off', text: 'Does he miss me?' },
              { who: 'hermit', text: 'Not this again.', voice: 'whisper' },
            ],
          },
          {
            scene: 'stage',
            ground: 'sand',
            actors: [
              { who: 'hermit', face: 'deadpan' },
              { who: 'fool', face: 'grin' },
            ],
            lines: [
              { who: 'hermit', text: 'You go. Tell her no.' },
              { who: 'fool', text: 'On it!' },
            ],
          },
          {
            scene: 'card',
            ground: 'pink',
            card: 0,
            actor: { who: 'jess', face: 'love' },
            lines: [{ who: 'jess', text: "The Fool! He's a fool for ME!" }],
          },
          {
            scene: 'close',
            ground: 'green',
            actor: { who: 'death', face: 'deadpan', look: 'us' },
            lines: [{ who: 'death', text: "Send me. I'm an ending." }],
          },
          {
            scene: 'stage',
            ground: 'red',
            actors: [
              { who: 'jess', face: 'love' },
              { who: 'death', face: 'dead_inside' },
            ],
            lines: [
              { who: 'jess', text: 'Death means change!' },
              { who: 'jess', text: "HE'S CHANGED!", voice: 'shout' },
            ],
          },
        ],
      },
      igCaption:
        'True thing: in tarot the Death card stands for change. He has never regretted that more.\n\nOne card. ONE. destinypal.com/tarot/daily',
      threadsText:
        'the cards have a meeting every night about who has to go up. the hermit has been "in the bathroom" since october.',
      tags: ['tarot', 'webcomic', 'relatablecomics', 'comicstrip'],
      altText:
        'Comic: Whatever she draws. Title: "HIDE! SHE\'S SHUFFLING!" Picture 1: The Hermit, in a panic; Death, in a panic. A voice: "Does he miss me?" The Hermit (whispers): "Not this again." Picture 2: The Hermit, with a straight face; The Fool, with a big grin. The Hermit: "You go. Tell her no." The Fool: "On it!" Picture 3: The tarot card The Fool, and Jess, with hearts in the eyes. Jess: "The Fool! He\'s a fool for ME!" Picture 4: Close-up: Death, with a straight face. Death: "Send me. I\'m an ending." Picture 5: Jess, with hearts in the eyes; Death, staring into nothing. Jess: "Death means change!" Jess (shouts): "HE\'S CHANGED!"',
    },
  },
  {
    day: 2,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Norway',
        hook: "I'M DONE WITH EVERYTHING",
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'pink',
          place: 'kitchen',
          actors: [
            { who: 'jess', face: 'cry' },
            { who: 'empress', face: 'calm', arms: 'drink', prop: 'mug' },
          ],
          lines: [
            { who: 'jess', text: "I'M MOVING TO NORWAY!", voice: 'shout' },
            { who: 'empress', text: 'You skipped lunch.' },
          ],
        },
      },
      igCaption:
        'The Empress is the card for care and comfort. In real life that is mostly soup.\n\nFree card of the day, no sign-up: destinypal.com/tarot/daily',
      threadsText:
        'was going to quit, move to norway and start over. it was 3:40 pm and i had eaten one mint.',
      tags: ['tarot', 'webcomic', 'dailytarot', 'tarotcards'],
      altText:
        'Comic: Norway. Title: "I\'M DONE WITH EVERYTHING" One picture: Jess, crying; The Empress, calm, with a mug, in the kitchen. Jess (shouts): "I\'M MOVING TO NORWAY!" The Empress: "You skipped lunch."',
    },
  },
  {
    day: 3,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Very close',
        hook: 'WHERE ARE MY KEYS?',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'sand',
            place: 'street',
            actors: [
              { who: 'jess', face: 'panic', arms: 'hold', prop: 'key' },
              { who: 'priestess', face: 'calm' },
            ],
            lines: [
              { who: 'jess', text: 'Have you seen my keys?' },
              { who: 'priestess', text: 'Yes.' },
            ],
          },
          {
            scene: 'stage',
            ground: 'pink',
            place: 'kitchen',
            actors: [
              { who: 'jess', face: 'worried', arms: 'hold', prop: 'key' },
              { who: 'priestess', face: 'smug' },
            ],
            lines: [
              { who: 'jess', text: 'WHERE?', voice: 'shout' },
              { who: 'priestess', text: 'Very close.' },
            ],
          },
          { scene: 'title', ground: 'black', big: '40 MINUTES LATER' },
          {
            scene: 'stage',
            ground: 'green',
            place: 'rays',
            actors: [{ who: 'jess', face: 'shock', arms: 'hold', prop: 'key', look: 'down' }],
            lines: [],
          },
          {
            scene: 'stage',
            ground: 'cream',
            place: 'couch',
            actors: [
              { who: 'jess', face: 'dead_inside', arms: 'hold', prop: 'key' },
              { who: 'priestess', face: 'calm', look: 'us' },
            ],
            lines: [
              { who: 'jess', text: 'How long have you known?' },
              { who: 'priestess', text: 'Forty minutes.' },
            ],
          },
        ],
      },
      igCaption:
        "The High Priestess also knows where the other sock is. She's waiting for you to ask nicely. She still won't say it.\n\nOne card a day, free: destinypal.com/tarot/daily",
      threadsText:
        'looked for my keys for forty minutes with my keys in my hand. the worst part is that somebody watched.',
      tags: ['tarot', 'webcomic', 'comicstrip', 'tarotreading'],
      altText:
        'Comic: Very close. Title: "WHERE ARE MY KEYS?" Picture 1: Jess, in a panic, with a key; The High Priestess, calm, in the street. Jess: "Have you seen my keys?" The High Priestess: "Yes." Picture 2: Jess, worried, with a key; The High Priestess, very pleased with herself, in the kitchen. Jess (shouts): "WHERE?" The High Priestess: "Very close." Picture 3: Big letters: "40 MINUTES LATER". Picture 4: Jess, shocked, with a key. Nobody says a word. Picture 5: Jess, staring into nothing, with a key; The High Priestess, calm, on the couch. Jess: "How long have you known?" The High Priestess: "Forty minutes."',
    },
  },
  {
    day: 4,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Such a shame',
        hook: 'THEY CANCELLED.',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'night',
          place: 'stars',
          actors: [{ who: 'hermit', face: 'love', arms: 'phone', prop: 'phone', look: 'us' }],
          lines: [{ who: 'hermit', text: 'Oh no.' }],
        },
      },
      igCaption:
        'True thing: the Hermit is the card for time alone. He would like to thank everybody who made this evening possible.\n\nYour card is waiting. It has time: destinypal.com/tarot/daily',
      threadsText: '"oh no!!" i typed, in pajamas since 5, soup already on.',
      tags: ['tarot', 'webcomic', 'tarotcards', 'relatablecomics'],
      altText:
        'Comic: Such a shame. Title: "THEY CANCELLED." One picture: The Hermit, with hearts in the eyes, with a phone. The Hermit: "Oh no."',
    },
  },
  {
    day: 5,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'One fun fact',
        hook: 'TELL US A FUN FACT',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'pink',
            place: 'party',
            actors: [
              { who: 'empress', face: 'happy' },
              { who: 'fool', face: 'grin' },
            ],
            lines: [
              { who: 'empress', text: 'One fun fact each!' },
              { who: 'fool', text: 'I own ONE shoe!' },
            ],
          },
          {
            scene: 'stage',
            ground: 'sand',
            place: 'party',
            actors: [
              { who: 'tower', face: 'worried' },
              { who: 'death', face: 'worried' },
            ],
            lines: [
              { who: 'tower', text: 'I fell over on the way here.' },
              { who: 'death', text: "Oh. I'm next.", voice: 'think' },
            ],
          },
          {
            scene: 'close',
            ground: 'black',
            actor: { who: 'death', face: 'worried', look: 'us' },
            lines: [],
          },
          {
            scene: 'close',
            ground: 'red',
            actor: { who: 'death', face: 'deadpan', look: 'us' },
            lines: [{ who: 'death', text: 'I scrapbook.' }],
          },
          {
            scene: 'stage',
            ground: 'green',
            place: 'party',
            actors: [
              { who: 'fool', face: 'love' },
              { who: 'death', face: 'love' },
            ],
            lines: [
              { who: 'fool', text: 'Can we SEE it?' },
              { who: 'death', text: "It's in the car." },
            ],
          },
        ],
      },
      igCaption:
        'There are nine volumes. Volume four is only ribbons.\n\nOne card. ONE. destinypal.com/tarot/daily',
      threadsText:
        'everybody was a little scared of him until he explained matte and glossy paper. for two hours. nobody went home.',
      tags: ['tarot', 'webcomic', 'tarotreading', 'dailytarot'],
      altText:
        'Comic: One fun fact. Title: "TELL US A FUN FACT" Picture 1: The Empress, happy; The Fool, with a big grin, at a party. The Empress: "One fun fact each!" The Fool: "I own ONE shoe!" Picture 2: The Tower, worried; Death, worried, at a party. The Tower: "I fell over on the way here." Death (thinks): "Oh. I\'m next." Picture 3: Close-up: Death, worried. Nobody says a word. Picture 4: Close-up: Death, with a straight face. Death: "I scrapbook." Picture 5: The Fool, with hearts in the eyes; Death, with hearts in the eyes, at a party. The Fool: "Can we SEE it?" Death: "It\'s in the car."',
    },
  },
  {
    day: 6,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Who you are in the group chat',
        hook: "PICK ONE. DON'T ARGUE.",
        format: 'pick',
        question: 'WHO ARE YOU IN THE GROUP CHAT?',
        cards: [
          {
            card: 0,
            answer: "You sent it to the wrong chat. You don't know yet.",
            actor: { who: 'fool', face: 'grin' },
          },
          {
            card: 9,
            answer: 'You muted it in 2022. Nobody has noticed.',
            actor: { who: 'hermit', face: 'smug' },
          },
          {
            card: 13,
            answer: 'You wrote "haha yeah." Nobody has written since.',
            actor: { who: 'death', face: 'calm' },
          },
        ],
      },
      igCaption:
        "The Hermit did write once, in 2023. It was 'ok'. People still talk about it.\n\nFree card of the day, no sign-up: destinypal.com/tarot/daily",
      threadsText:
        'every group chat has three people: the one who muted it, the one who ends it, and the one who just posted that in the work group.',
      tags: ['tarot', 'webcomic', 'relatablecomics', 'comicstrip'],
      altText:
        'Comic: Who you are in the group chat. Title: "PICK ONE. DON\'T ARGUE." Question: "WHO ARE YOU IN THE GROUP CHAT?" Three cards face down, then one picture each: Card 1: The Fool. The Fool, with a big grin. "You sent it to the wrong chat. You don\'t know yet." Card 2: The Hermit. The Hermit, very pleased with himself. "You muted it in 2022. Nobody has noticed." Card 3: Death. Death, calm. "You wrote "haha yeah." Nobody has written since."',
    },
  },
  {
    day: 7,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Four paragraphs',
        hook: 'IS THIS TEXT TOO LONG?',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'night',
            place: 'bed',
            actors: [
              { who: 'jess', face: 'worried', arms: 'phone', prop: 'phone' },
              { who: 'devil', face: 'grin' },
            ],
            lines: [
              { who: 'jess', text: "It's four paragraphs." },
              { who: 'devil', text: "It's not long. It's HONEST." },
            ],
          },
          {
            scene: 'close',
            ground: 'red',
            actor: { who: 'queen', face: 'deadpan', look: 'us' },
            lines: [{ who: 'queen', text: 'Phone.' }],
          },
          {
            scene: 'stage',
            ground: 'sand',
            actors: [
              { who: 'queen', face: 'suspicious', arms: 'phone', prop: 'phone' },
              { who: 'jess', face: 'panic' },
            ],
            lines: [{ who: 'queen', text: 'Out. Out. Out. Oh, OUT.' }],
          },
          {
            scene: 'stage',
            ground: 'pink',
            actors: [{ who: 'jess', face: 'shock', arms: 'phone', prop: 'phone' }],
            lines: [{ who: 'jess', text: "It's EMPTY." }],
          },
          {
            scene: 'close',
            ground: 'green',
            actor: { who: 'queen', face: 'smug', look: 'us' },
            lines: [{ who: 'queen', text: 'Send it.' }],
          },
        ],
      },
      igCaption:
        'The Queen of Swords edits for free. Nobody has asked her twice.\n\nOne card a day, free: destinypal.com/tarot/daily',
      threadsText: 'she took my four paragraphs and gave me back my evening.',
      tags: ['tarot', 'webcomic', 'dailytarot', 'tarotcards'],
      altText:
        'Comic: Four paragraphs. Title: "IS THIS TEXT TOO LONG?" Picture 1: Jess, worried, with a phone; The Devil, with a big grin, in bed. Jess: "It\'s four paragraphs." The Devil: "It\'s not long. It\'s HONEST." Picture 2: Close-up: The Queen of Swords, with a straight face. The Queen of Swords: "Phone." Picture 3: The Queen of Swords, suspicious, with a phone; Jess, in a panic. The Queen of Swords: "Out. Out. Out. Oh, OUT." Picture 4: Jess, shocked, with a phone. Jess: "It\'s EMPTY." Picture 5: Close-up: The Queen of Swords, very pleased with herself. The Queen of Swords: "Send it."',
    },
  },
]
