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
        cover: {
          ground: 'night',
          actors: [
            { who: 'hermit', face: 'panic' },
            { who: 'death', face: 'panic' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'yellow',
            actors: [{ who: 'jess', face: 'worried', arms: 'hold', prop: 'card' }],
            lines: [{ who: 'jess', text: 'Cards. Does he miss me?' }],
          },
          {
            scene: 'stage',
            ground: 'night',
            place: 'stars',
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
            actor: { who: 'jess', face: 'grin' },
            lines: [{ who: 'jess', text: "The Fool! He's a fool for ME!" }],
          },
          {
            scene: 'close',
            ground: 'green',
            actor: { who: 'death', face: 'deadpan', look: 'us' },
            lines: [{ who: 'death', text: "Fine. Send me. I'm THE END." }],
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
        'Comic: Whatever she draws. Title: "HIDE! SHE\'S SHUFFLING!" with The Hermit, in a panic; Death, in a panic Picture 1: Jess, worried, with a card. Jess: "Cards. Does he miss me?" Picture 2: The Hermit, with a straight face; The Fool, with a big grin. The Hermit: "You go. Tell her no." The Fool: "On it!" Picture 3: The tarot card The Fool, and Jess, with a big grin. Jess: "The Fool! He\'s a fool for ME!" Picture 4: Close-up: Death, with a straight face. Death: "Fine. Send me. I\'m THE END." Picture 5: Jess, with hearts in the eyes; Death, staring into nothing. Jess: "Death means change!" Jess (shouts): "HE\'S CHANGED!"',
    },
  },
  {
    day: 2,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Norway',
        hook: "I QUIT! I'M MOVING TO NORWAY!",
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'yellow',
          place: 'kitchen',
          actors: [
            { who: 'jess', face: 'cry' },
            { who: 'empress', face: 'calm', arms: 'hold', prop: 'sandwich' },
          ],
          lines: [{ who: 'empress', text: 'You skipped lunch.' }],
        },
      },
      igCaption:
        'The Empress is the card for care and comfort. In real life that is mostly sandwiches.\n\nThe card of the day lives here: destinypal.com/tarot/daily',
      threadsText: 'it was 3:40 pm. i had eaten one mint and made four life decisions.',
      tags: ['tarot', 'webcomic', 'dailytarot', 'tarotcards'],
      altText:
        'Comic: Norway. Title: "I QUIT! I\'M MOVING TO NORWAY!" One picture: Jess, crying; The Empress, calm, with a sandwich, in the kitchen. The Empress: "You skipped lunch."',
    },
  },
  {
    day: 3,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'She knew',
        hook: 'WHERE ARE MY KEYS?',
        format: 'strip',
        cover: {
          ground: 'pink',
          actors: [
            { who: 'jess', face: 'panic' },
            { who: 'priestess', face: 'calm' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'sand',
            actors: [
              { who: 'jess', face: 'worried' },
              { who: 'priestess', face: 'calm' },
            ],
            lines: [
              { who: 'jess', text: 'Have you seen my keys?' },
              { who: 'priestess', text: 'Yes.' },
            ],
          },
          {
            scene: 'close',
            ground: 'night',
            actor: { who: 'priestess', face: 'smug', look: 'us' },
            lines: [{ who: 'priestess', text: "They're very close." }],
          },
          {
            scene: 'stage',
            ground: 'green',
            place: 'couch',
            actors: [{ who: 'jess', face: 'shock', arms: 'hold', prop: 'key' }],
            lines: [{ who: 'box', text: 'Forty minutes later' }],
          },
          {
            scene: 'stage',
            ground: 'red',
            actors: [
              { who: 'jess', face: 'angry', arms: 'hold', prop: 'key' },
              { who: 'priestess', face: 'calm' },
            ],
            lines: [
              { who: 'jess', text: 'How long have you KNOWN?' },
              { who: 'priestess', text: 'Since before you lost them.' },
            ],
          },
        ],
      },
      igCaption:
        "The High Priestess also knows where the other sock is. She's waiting for you to ask nicely. She still won't say it.\n\nOne card a day: destinypal.com/tarot/daily",
      threadsText: 'looked for my keys for forty minutes with the hand that was holding my keys.',
      tags: ['tarot', 'webcomic', 'comicstrip', 'tarotreading'],
      altText:
        'Comic: She knew. Title: "WHERE ARE MY KEYS?" with Jess, in a panic; The High Priestess, calm Picture 1: Jess, worried; The High Priestess, calm. Jess: "Have you seen my keys?" The High Priestess: "Yes." Picture 2: Close-up: The High Priestess, very pleased with herself. The High Priestess: "They\'re very close." Picture 3: Jess, shocked, with a bunch of keys, on the couch. Caption: "Forty minutes later" Picture 4: Jess, angry, with a bunch of keys; The High Priestess, calm. Jess: "How long have you KNOWN?" The High Priestess: "Since before you lost them."',
    },
  },
  {
    day: 4,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Number 412',
        hook: 'NOW SERVING NUMBER 9',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'blue',
          place: 'office',
          actors: [
            { who: 'hanged', face: 'happy', arms: 'hold', prop: 'note', propText: 'No. 412' },
          ],
          lines: [{ who: 'hanged', text: 'Almost.' }],
        },
      },
      igCaption:
        'True thing: in tarot the Hanged Man stands for the pause. He has brought a book. He is on book six.\n\nYour card is waiting. It has time: destinypal.com/tarot/daily',
      threadsText:
        'took a number. sat down. i know the people in the waiting room now. we have a softball team.',
      tags: ['tarot', 'webcomic', 'tarotcards', 'relatablecomics'],
      altText:
        'Comic: Number 412. Title: "NOW SERVING NUMBER 9" One picture: The Hanged Man, happy, with a sheet of paper that says "No. 412", at the office. The Hanged Man: "Almost."',
    },
  },
  {
    day: 5,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Icebreaker',
        hook: 'TELL US A FUN FACT',
        format: 'strip',
        cover: {
          ground: 'green',
          actors: [{ who: 'death', face: 'panic', look: 'us' }],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'yellow',
            place: 'office',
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
            ground: 'blue',
            actors: [
              { who: 'tower', face: 'calm' },
              { who: 'death', face: 'worried' },
            ],
            lines: [
              { who: 'tower', text: 'I fell apart on the way here.' },
              { who: 'death', text: "Oh no. I'm next.", voice: 'think' },
            ],
          },
          {
            scene: 'close',
            ground: 'black',
            actor: { who: 'death', face: 'dead_inside', look: 'down' },
            lines: [{ who: 'death', text: 'I scrapbook.', voice: 'whisper' }],
          },
          {
            scene: 'stage',
            ground: 'pink',
            actors: [
              { who: 'fool', face: 'happy' },
              { who: 'death', face: 'grin' },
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
        'nobody has ever had a hobby, a personality or a last name in the ten seconds before their turn.',
      tags: ['tarot', 'webcomic', 'tarotreading', 'dailytarot'],
      altText:
        'Comic: Icebreaker. Title: "TELL US A FUN FACT" with Death, in a panic Picture 1: The Empress, happy; The Fool, with a big grin, at the office. The Empress: "One fun fact each!" The Fool: "I own ONE shoe!" Picture 2: The Tower, calm; Death, worried. The Tower: "I fell apart on the way here." Death (thinks): "Oh no. I\'m next." Picture 3: Close-up: Death, staring into nothing. Death (whispers): "I scrapbook." Picture 4: The Fool, happy; Death, with a big grin. The Fool: "Can we SEE it?" Death: "It\'s in the car."',
    },
  },
  {
    day: 6,
    series: 'tarot',
    post: {
      script: {
        series: 'tarot',
        title: 'Who you are in the group chat',
        hook: 'WHO ARE YOU IN THE GROUP CHAT?',
        format: 'pick',
        question: "PICK ONE. DON'T ARGUE.",
        cards: [
          {
            card: 0,
            answer: 'You wrote "on my way!" from the shower.',
            actor: { who: 'fool', face: 'happy' },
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
        "The Hermit did write once, in 2023. It was 'ok'. People still talk about it.\n\nThe card of the day lives here: destinypal.com/tarot/daily",
      threadsText:
        'every group chat has three people: the one who muted it, the one who ends it, and the one who is "five minutes away".',
      tags: ['tarot', 'webcomic', 'relatablecomics', 'comicstrip'],
      altText:
        'Comic: Who you are in the group chat. Title: "WHO ARE YOU IN THE GROUP CHAT?" Question: "PICK ONE. DON\'T ARGUE." Three cards face down, then one picture each: Card 1: The Fool. The Fool, happy. "You wrote "on my way!" from the shower." Card 2: The Hermit. The Hermit, very pleased with himself. "You muted it in 2022. Nobody has noticed." Card 3: Death. Death, calm. "You wrote "haha yeah." Nobody has written since."',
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
        cover: {
          ground: 'sand',
          actors: [
            { who: 'queen', face: 'suspicious' },
            { who: 'jess', face: 'worried', arms: 'hold', prop: 'essay' },
          ],
        },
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
            ground: 'yellow',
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
        'The Queen of Swords edits for free. Nobody has asked her twice.\n\nOne card a day: destinypal.com/tarot/daily',
      threadsText: 'she took my four paragraphs and gave me back my evening.',
      tags: ['tarot', 'webcomic', 'dailytarot', 'tarotcards'],
      altText:
        'Comic: Four paragraphs. Title: "IS THIS TEXT TOO LONG?" with The Queen of Swords, suspicious; Jess, worried, with a phone with one endless message Picture 1: Jess, worried, with a phone; The Devil, with a big grin, in bed. Jess: "It\'s four paragraphs." The Devil: "It\'s not long. It\'s HONEST." Picture 2: Close-up: The Queen of Swords, with a straight face. The Queen of Swords: "Phone." Picture 3: The Queen of Swords, suspicious, with a phone; Jess, in a panic. The Queen of Swords: "Out. Out. Out. Oh, OUT." Picture 4: Jess, shocked, with a phone. Jess: "It\'s EMPTY." Picture 5: Close-up: The Queen of Swords, very pleased with herself. The Queen of Swords: "Send it."',
    },
  },
]
