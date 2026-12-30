// src/lib/social/toon/starter/animals.ts
//
// First week, series "animals": the twelve animals.
// Plain data with type imports only: the routes that read the pack must not pull in the writer.
// tests/lib/social/toon/starter.test.ts runs every comic through the same checks as a written one.

import type { StarterToon } from './types'

export const ANIMALS_WEEK: readonly StarterToon[] = [
  {
    day: 1,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'Search history',
        hook: "YOUR ANIMAL'S 2 AM SEARCH",
        format: 'twelve',
        lines: {
          rat: { text: 'coupon from 2009 valid', face: 'smug' },
          ox: { text: 'laminator near me OPEN NOW', face: 'deadpan' },
          tiger: { text: 'HOW TO WHISPER', face: 'grin' },
          rabbit: { text: 'can a chair be mad at me', face: 'worried' },
          dragon: { text: 'me', face: 'smug' },
          snake: { text: 'neighbor new car HOW', face: 'suspicious' },
          horse: { text: 'is 5 am sleeping in', face: 'happy' },
          goat: { text: 'jobs but lying down', face: 'sleepy' },
          monkey: { text: 'glue off ceiling fast', face: 'panic' },
          rooster: { text: 'report typo on menu', face: 'angry' },
          dog: { text: 'why is everyone asleep', face: 'cry' },
          pig: { text: 'is soup a drink', face: 'calm' },
        },
        kind: 'search',
        star: 'tiger',
        starLine: 'AM I DOING IT?',
        starFace: 'grin',
      },
      igCaption:
        'The Tiger has read eleven articles about whispering. Out loud. The whole house can do it now.\n\nMore about the year of the Goat: destinypal.com/2027',
      threadsText:
        'nobody has ever looked up anything normal at 2 am. mine was "can you return a plant".',
      tags: ['chinesezodiac', 'webcomic', 'relatablecomics', 'comicstrip', 'yearofthegoat'],
      altText:
        'Comic: Search history. Title: "YOUR ANIMAL\'S 2 AM SEARCH" Two pictures, six animals each. What each of them types into a search bar: The Rat: "coupon from 2009 valid" The Ox: "laminator near me OPEN NOW" The Tiger: "HOW TO WHISPER" The Rabbit: "can a chair be mad at me" The Dragon: "me" The Snake: "neighbor new car HOW" The Horse: "is 5 am sleeping in" The Goat: "jobs but lying down" The Monkey: "glue off ceiling fast" The Rooster: "report typo on menu" The Dog: "why is everyone asleep" The Pig: "is soup a drink" Next picture: The Tiger, with a big grin: "AM I DOING IT?"',
    },
  },
  {
    day: 2,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The thermostat',
        hook: 'WHO TOUCHED THE THERMOSTAT?',
        format: 'strip',
        cover: {
          ground: 'red',
          actors: [{ who: 'tiger', face: 'angry' }],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'blue',
            place: 'kitchen',
            actors: [
              { who: 'tiger', face: 'panic', arms: 'hold', prop: 'thermostat', propText: '84' },
            ],
            lines: [{ who: 'tiger', text: 'NOBODY LEAVES THIS HOUSE!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            actors: [
              { who: 'rabbit', face: 'cry' },
              { who: 'tiger', face: 'suspicious' },
            ],
            lines: [
              { who: 'rabbit', text: 'It was me!' },
              { who: 'tiger', text: 'REALLY?' },
              { who: 'rabbit', text: "No! But I'm so sorry!" },
            ],
          },
          {
            scene: 'stage',
            ground: 'green',
            actors: [
              { who: 'rat', face: 'smug', arms: 'phone', prop: 'phone' },
              { who: 'tiger', face: 'grin' },
            ],
            lines: [
              { who: 'rat', text: 'I have a photo.' },
              { who: 'tiger', text: 'SHOW EVERYBODY!', voice: 'shout' },
            ],
          },
          {
            scene: 'stage',
            ground: 'yellow',
            place: 'kitchen',
            actors: [
              { who: 'tiger', face: 'shock', arms: 'hold', prop: 'thermostat', propText: '84' },
            ],
            lines: [],
            photo: '3:12 AM',
          },
          {
            scene: 'stage',
            ground: 'night',
            actors: [
              { who: 'rat', face: 'smug', arms: 'phone', prop: 'phone' },
              { who: 'tiger', face: 'dead_inside' },
            ],
            lines: [{ who: 'tiger', text: 'Delete it.', voice: 'whisper' }],
          },
        ],
      },
      igCaption:
        'The photo has been deleted. The other four are for sale.\n\nThe Ox has checked this page twice: destinypal.com/2027',
      threadsText:
        'every house has one person who guards the thermostat and one person who touches it at 3 am. we saved on people.',
      tags: ['chinesezodiac', 'webcomic', 'zodiacmemes', 'koreanastrology'],
      altText:
        'Comic: The thermostat. Title: "WHO TOUCHED THE THERMOSTAT?" with The Tiger, angry Picture 1: The Tiger, in a panic, with the thermostat that says "84", in the kitchen. The Tiger (shouts): "NOBODY LEAVES THIS HOUSE!" Picture 2: The Rabbit, crying; The Tiger, suspicious. The Rabbit: "It was me!" The Tiger: "REALLY?" The Rabbit: "No! But I\'m so sorry!" Picture 3: The Rat, very pleased with herself, with a phone; The Tiger, with a big grin. The Rat: "I have a photo." The Tiger (shouts): "SHOW EVERYBODY!" Picture 4: A photo, stamped "3:12 AM": The Tiger, shocked, with the thermostat that says "84", in the kitchen. Picture 5: The Rat, very pleased with herself, with a phone; The Tiger, staring into nothing. The Tiger (whispers): "Delete it."',
    },
  },
  {
    day: 3,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The surprise',
        hook: 'HE HAS NO IDEA',
        format: 'spot',
        panel: {
          scene: 'chat',
          ground: 'green',
          title: "TIGER'S SURPRISE PARTY",
          me: 'monkey',
          messages: [
            { who: 'dog', text: "I've been hiding since noon!" },
            { who: 'tiger', text: 'HIDING FROM WHO' },
            { who: 'monkey', text: 'who added the tiger' },
            { who: 'ox', text: "Everybody gets added. It's a rule." },
            { who: 'tiger', text: 'WHAT TIME AM I SURPRISED' },
          ],
        },
      },
      igCaption:
        'The party is still on. The Tiger is practicing his surprised face. The neighbors have seen it.\n\nYour birth year lives here too: destinypal.com/2027',
      threadsText:
        'nobody has ever kept a surprise in a group chat. the chat is where surprises go to get a calendar invite.',
      tags: ['chinesezodiac', 'webcomic', 'comicstrip', 'zodiacanimals'],
      altText:
        'Comic: The surprise. Title: "HE HAS NO IDEA" One picture: A phone, chat "TIGER\'S SURPRISE PARTY", the phone of the Monkey. The Dog: "I\'ve been hiding since noon!" The Tiger: "HIDING FROM WHO" The Monkey: "who added the tiger" The Ox: "Everybody gets added. It\'s a rule." The Tiger: "WHAT TIME AM I SURPRISED"',
    },
  },
  {
    day: 4,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The handover',
        hook: 'TRAINING MY REPLACEMENT',
        format: 'strip',
        cover: {
          ground: 'yellow',
          actors: [
            { who: 'horse', face: 'worried' },
            { who: 'goat', face: 'sleepy' },
          ],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'green',
            actors: [
              { who: 'horse', face: 'happy', arms: 'hold', prop: 'list', propText: 'PLAN 2027' },
              { who: 'goat', face: 'calm' },
            ],
            lines: [
              { who: 'box', text: 'Korean zodiac: after the Horse, the Goat runs the year.' },
              { who: 'horse', text: 'We run at five!' },
              { who: 'goat', text: 'From what?' },
            ],
          },
          {
            scene: 'close',
            ground: 'red',
            actor: { who: 'horse', face: 'panic', look: 'us' },
            lines: [{ who: 'horse', text: 'And at six we MEET about the run!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'cream',
            actors: [
              { who: 'goat', face: 'sleepy' },
              { who: 'horse', face: 'shock' },
            ],
            lines: [{ who: 'goat', text: "What if we don't?" }],
          },
          {
            scene: 'stage',
            ground: 'blue',
            place: 'couch',
            actors: [
              { who: 'horse', face: 'suspicious' },
              { who: 'goat', face: 'calm' },
            ],
            lines: [
              { who: 'horse', text: 'What IS this thing?' },
              { who: 'goat', text: 'A couch.' },
            ],
          },
        ],
      },
      igCaption:
        'The zodiac year changes hands at Lunar New Year: February 6 in the US, February 7 in Korea. The Goat has asked if it can be after her nap.\n\nWhat the Goat has planned: destinypal.com/2027',
      threadsText: 'the horse has run this whole year. nobody asked where to.',
      tags: ['chinesezodiac', 'webcomic', 'koreanastrology', 'relatablecomics', 'yearofthegoat'],
      altText:
        'Comic: The handover. Title: "TRAINING MY REPLACEMENT" with The Horse, worried; The Goat, half asleep Picture 1: The Horse, happy, with a list that says "PLAN 2027"; The Goat, calm. Caption: "Korean zodiac: after the Horse, the Goat runs the year." The Horse: "We run at five!" The Goat: "From what?" Picture 2: Close-up: The Horse, in a panic. The Horse (shouts): "And at six we MEET about the run!" Picture 3: The Goat, half asleep; The Horse, shocked. The Goat: "What if we don\'t?" Picture 4: The Horse, suspicious; The Goat, calm, on the couch. The Horse: "What IS this thing?" The Goat: "A couch."',
    },
  },
  {
    day: 5,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'Texts back',
        hook: 'HOW YOUR ANIMAL TEXTS BACK',
        format: 'twelve',
        lines: {
          rat: { text: "I knew you'd ask. No.", face: 'smug' },
          ox: { text: 'Dear friend, (1 of 6)', face: 'calm' },
          tiger: { text: 'WHO IS THIS', face: 'angry' },
          rabbit: { text: 'sorry! typing! sorry!', face: 'panic' },
          dragon: { text: 'This is his assistant.', face: 'smug' },
          snake: { text: "So who's Kevin?", face: 'suspicious' },
          horse: { text: "can't talk! uphill!", face: 'happy' },
          goat: { text: "yes i'd lovezzzzzzzz", face: 'sleepy' },
          monkey: { text: "oops. don't read that", face: 'worried' },
          rooster: { text: "*you're", face: 'deadpan' },
          dog: { text: 'YES!!! To what?', face: 'grin' },
          pig: { text: 'look at this sandwich', face: 'love' },
        },
        kind: 'text',
        star: 'snake',
        starLine: 'Relax. I only told four people.',
        starFace: 'smug',
      },
      igCaption:
        'The Rooster has ended four group chats with one asterisk. He was right every time.\n\nMore about the year of the Goat: destinypal.com/2027',
      threadsText:
        'i have read it, thought about it for two days and answered it beautifully in my head. so we are good.',
      tags: ['chinesezodiac', 'webcomic', 'zodiacanimals', 'zodiacmemes', 'yearofthegoat'],
      altText:
        'Comic: Texts back. Title: "HOW YOUR ANIMAL TEXTS BACK" Two pictures, six animals each. The message each of them sends: The Rat: "I knew you\'d ask. No." The Ox: "Dear friend, (1 of 6)" The Tiger: "WHO IS THIS" The Rabbit: "sorry! typing! sorry!" The Dragon: "This is his assistant." The Snake: "So who\'s Kevin?" The Horse: "can\'t talk! uphill!" The Goat: "yes i\'d lovezzzzzzzz" The Monkey: "oops. don\'t read that" The Rooster: "*you\'re" The Dog: "YES!!! To what?" The Pig: "look at this sandwich" Next picture: The Snake, very pleased with herself: "Relax. I only told four people."',
    },
  },
  {
    day: 6,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The cake',
        hook: 'HAPPY BIRHTDAY',
        format: 'strip',
        cover: {
          ground: 'pink',
          actors: [{ who: 'rooster', face: 'shock', look: 'up' }],
        },
        panels: [
          {
            scene: 'stage',
            ground: 'yellow',
            place: 'party',
            actors: [
              { who: 'pig', face: 'happy', arms: 'hold', prop: 'cake', propText: 'HAPPY BIRHTDAY' },
              { who: 'rooster', face: 'happy' },
            ],
            lines: [
              { who: 'pig', text: 'I made you a cake!' },
              { who: 'pig', text: 'I did the writing, too!' },
            ],
          },
          {
            scene: 'close',
            ground: 'cream',
            actor: { who: 'rooster', face: 'dead_inside', look: 'down' },
            lines: [],
          },
          {
            scene: 'stage',
            ground: 'green',
            actors: [
              { who: 'pig', face: 'worried' },
              { who: 'rooster', face: 'grin' },
            ],
            lines: [
              { who: 'pig', text: "You don't like it?" },
              { who: 'rooster', text: "It's perfect." },
            ],
          },
          {
            scene: 'stage',
            ground: 'night',
            place: 'kitchen',
            actors: [
              { who: 'goat', face: 'sleepy' },
              { who: 'rooster', face: 'panic', arms: 'hold', prop: 'cake', propText: 'HAPPY BIRT' },
            ],
            lines: [
              { who: 'box', text: 'Later that night' },
              { who: 'goat', text: 'Are you editing the cake?' },
              { who: 'rooster', text: 'T. THEN H.', voice: 'shout' },
            ],
          },
        ],
      },
      igCaption:
        'The Pig thinks the cake was always like that. Nobody will ever tell him.\n\nThe Ox has checked this page twice: destinypal.com/2027',
      threadsText: 'someone made me a cake from scratch, with love, and i saw one thing. one.',
      tags: ['chinesezodiac', 'webcomic', 'relatablecomics', 'comicstrip', 'yearofthegoat'],
      altText:
        'Comic: The cake. Title: "HAPPY BIRHTDAY" with The Rooster, shocked Picture 1: The Pig, happy, with a birthday cake that says "HAPPY BIRHTDAY"; The Rooster, happy, at a party. The Pig: "I made you a cake!" The Pig: "I did the writing, too!" Picture 2: Close-up: The Rooster, staring into nothing. Nobody says a word. Picture 3: The Pig, worried; The Rooster, with a big grin. The Pig: "You don\'t like it?" The Rooster: "It\'s perfect." Picture 4: The Goat, half asleep; The Rooster, in a panic, with a birthday cake that says "HAPPY BIRT", in the kitchen. Caption: "Later that night" The Goat: "Are you editing the cake?" The Rooster (shouts): "T. THEN H."',
    },
  },
  {
    day: 7,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The trash',
        hook: 'I WAS GONE FOR TWO MINUTES',
        format: 'spot',
        panel: {
          scene: 'stage',
          ground: 'yellow',
          place: 'door',
          actors: [
            { who: 'ox', face: 'deadpan' },
            { who: 'dog', face: 'cry', arms: 'hands_up' },
          ],
          lines: [
            { who: 'ox', text: 'I took out the trash.' },
            { who: 'dog', text: 'YOU CAME BACK!', voice: 'shout' },
          ],
        },
      },
      igCaption:
        'The Dog has written a song about it. It has eleven verses. The trash is the villain.\n\nYour birth year lives here too: destinypal.com/2027',
      threadsText:
        'nobody will ever be as happy about anything as my dog is about me finding the mailbox and returning.',
      tags: ['chinesezodiac', 'webcomic', 'zodiacmemes', 'koreanastrology'],
      altText:
        'Comic: The trash. Title: "I WAS GONE FOR TWO MINUTES" One picture: The Ox, with a straight face; The Dog, crying, hands in the air, at the front door. The Ox: "I took out the trash." The Dog (shouts): "YOU CAME BACK!"',
    },
  },
]
