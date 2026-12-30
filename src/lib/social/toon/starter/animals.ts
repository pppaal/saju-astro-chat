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
        title: "Your animal's search at 2 AM",
        hook: "YOUR ANIMAL'S 2 AM SEARCH",
        format: 'twelve',
        lines: {
          rat: { text: 'coupon from 2009 valid', face: 'smug' },
          ox: { text: 'laminate rules at home', face: 'calm' },
          tiger: { text: 'HOW TO WHISPER', face: 'worried' },
          rabbit: { text: 'can a chair be upset', face: 'cry' },
          dragon: { text: 'me', face: 'smug' },
          snake: { text: 'neighbor new car HOW', face: 'suspicious' },
          horse: { text: 'is 5 am sleeping in', face: 'grin' },
          goat: { text: 'can a boss nap', face: 'sleepy' },
          monkey: { text: 'glue off ceiling fast', face: 'panic' },
          rooster: { text: 'where to report typos', face: 'deadpan' },
          dog: { text: 'why is everyone asleep', face: 'shock' },
          pig: { text: 'is soup a breakfast', face: 'love' },
        },
        star: 'tiger',
        starLine: 'AM I DOING IT?',
        starFace: 'grin',
      },
      igCaption:
        'The Tiger has read eleven articles about whispering. Out loud. The whole house can do it now.\n\nThe year of the Goat, free: destinypal.com/2027',
      threadsText:
        "born in 1988 or 2000? you're the dragon. you searched your own name again at 2 am. no new results. you have complained.",
      tags: ['chinesezodiac', 'webcomic', 'relatablecomics', 'comicstrip', 'yearofthegoat'],
      altText:
        'Comic: Your animal\'s search at 2 AM. Title: "YOUR ANIMAL\'S 2 AM SEARCH" One picture, twelve small faces: The Rat: "coupon from 2009 valid" The Ox: "laminate rules at home" The Tiger: "HOW TO WHISPER" The Rabbit: "can a chair be upset" The Dragon: "me" The Snake: "neighbor new car HOW" The Horse: "is 5 am sleeping in" The Goat: "can a boss nap" The Monkey: "glue off ceiling fast" The Rooster: "where to report typos" The Dog: "why is everyone asleep" The Pig: "is soup a breakfast" Next picture: The Tiger, with a big grin: "AM I DOING IT?"',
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
        panels: [
          {
            scene: 'stage',
            ground: 'pink',
            place: 'kitchen',
            actors: [{ who: 'tiger', face: 'angry', arms: 'hands_up' }],
            lines: [{ who: 'tiger', text: 'NOBODY LEAVES THIS HOUSE!', voice: 'shout' }],
          },
          {
            scene: 'stage',
            ground: 'sand',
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
              { who: 'rat', text: 'I have a photo. 3:12 AM.' },
              { who: 'tiger', text: 'SHOW EVERYBODY!', voice: 'shout' },
            ],
          },
          {
            scene: 'close',
            ground: 'cream',
            actor: { who: 'tiger', face: 'shock', look: 'left' },
            lines: [],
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
        'The photo has been deleted. The other four are for sale.\n\nFree, and the Ox has checked it: destinypal.com/2027',
      threadsText:
        'every house has one person who guards the thermostat and one person who touches it at 3 am. we saved on people.',
      tags: ['chinesezodiac', 'webcomic', 'zodiacmemes', 'koreanastrology'],
      altText:
        'Comic: The thermostat. Title: "WHO TOUCHED THE THERMOSTAT?" Picture 1: The Tiger, angry, hands in the air, in the kitchen. The Tiger (shouts): "NOBODY LEAVES THIS HOUSE!" Picture 2: The Rabbit, crying; The Tiger, suspicious. The Rabbit: "It was me!" The Tiger: "REALLY?" The Rabbit: "No! But I\'m so sorry!" Picture 3: The Rat, very pleased with herself, with a phone; The Tiger, with a big grin. The Rat: "I have a photo. 3:12 AM." The Tiger (shouts): "SHOW EVERYBODY!" Picture 4: Close-up: The Tiger, shocked. Nobody says a word. Picture 5: The Rat, very pleased with herself, with a phone; The Tiger, staring into nothing. The Tiger (whispers): "Delete it."',
    },
  },
  {
    day: 3,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'How your animal texts back',
        hook: 'HOW YOUR ANIMAL TEXTS BACK',
        format: 'twelve',
        lines: {
          rat: { text: "I knew you'd ask. No.", face: 'smug' },
          ox: { text: 'Dear friend, (1 of 6)', face: 'calm' },
          tiger: { text: 'WHO IS THIS', face: 'angry' },
          rabbit: { text: 'sorry!! (4 sec later)', face: 'panic' },
          dragon: { text: 'Seen 9:02 AM', face: 'deadpan' },
          snake: { text: 'typing since Tuesday', face: 'suspicious' },
          horse: { text: '9 min of wind noise', face: 'grin' },
          goat: { text: "yes i'd lovezzzzzzzz", face: 'sleepy' },
          monkey: { text: "oops. don't read that", face: 'worried' },
          rooster: { text: "*you're", face: 'smug' },
          dog: { text: 'YES!!! To what?', face: 'happy' },
          pig: { text: 'photo of a sandwich', face: 'love' },
        },
        star: 'rooster',
        starLine: 'I sent your birthday card back. With corrections.',
        starFace: 'happy',
      },
      igCaption:
        'The Rooster has ended four group chats with one asterisk. He was right every time.\n\nYour birth year lives here too: destinypal.com/2027',
      threadsText:
        "born in 1993 or 2005? you're the rooster. you read this whole post looking for a mistake. their isn't one.",
      tags: ['chinesezodiac', 'webcomic', 'comicstrip', 'zodiacanimals', 'yearofthegoat'],
      altText:
        'Comic: How your animal texts back. Title: "HOW YOUR ANIMAL TEXTS BACK" One picture, twelve small faces: The Rat: "I knew you\'d ask. No." The Ox: "Dear friend, (1 of 6)" The Tiger: "WHO IS THIS" The Rabbit: "sorry!! (4 sec later)" The Dragon: "Seen 9:02 AM" The Snake: "typing since Tuesday" The Horse: "9 min of wind noise" The Goat: "yes i\'d lovezzzzzzzz" The Monkey: "oops. don\'t read that" The Rooster: "*you\'re" The Dog: "YES!!! To what?" The Pig: "photo of a sandwich" Next picture: The Rooster, happy: "I sent your birthday card back. With corrections."',
    },
  },
  {
    day: 4,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'What is this',
        hook: 'YOUR DAY STARTS AT 5 AM',
        format: 'strip',
        panels: [
          {
            scene: 'stage',
            ground: 'sand',
            actors: [
              { who: 'horse', face: 'grin', arms: 'hold', prop: 'list' },
              { who: 'goat', face: 'sleepy' },
            ],
            lines: [
              { who: 'horse', text: 'Your new job! We run at 5.' },
              { who: 'horse', text: 'At 6 we MEET about the run!' },
            ],
          },
          {
            scene: 'close',
            ground: 'pink',
            actor: { who: 'goat', face: 'deadpan', look: 'us' },
            lines: [{ who: 'goat', text: "What if we don't?" }],
          },
          {
            scene: 'close',
            ground: 'red',
            actor: { who: 'horse', face: 'shock', look: 'us' },
            lines: [],
          },
          {
            scene: 'stage',
            ground: 'green',
            place: 'couch',
            actors: [
              { who: 'horse', face: 'love' },
              { who: 'goat', face: 'sleepy' },
            ],
            lines: [
              { who: 'horse', text: 'What IS this?' },
              { who: 'goat', text: 'A couch.' },
            ],
          },
        ],
      },
      igCaption:
        "The Horse runs the house until Lunar New Year, February 6. Then it's the Goat's turn. The couch is ready.\n\nWhat the Goat has planned, free: destinypal.com/2027",
      threadsText:
        'the horse sat down for the first time since last february. he asked if it has other settings.',
      tags: ['chinesezodiac', 'webcomic', 'koreanastrology', 'relatablecomics', 'yearofthegoat'],
      altText:
        'Comic: What is this. Title: "YOUR DAY STARTS AT 5 AM" Picture 1: The Horse, with a big grin, with a list; The Goat, half asleep. The Horse: "Your new job! We run at 5." The Horse: "At 6 we MEET about the run!" Picture 2: Close-up: The Goat, with a straight face. The Goat: "What if we don\'t?" Picture 3: Close-up: The Horse, shocked. Nobody says a word. Picture 4: The Horse, with hearts in the eyes; The Goat, half asleep, on the couch. The Horse: "What IS this?" The Goat: "A couch."',
    },
  },
  {
    day: 5,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'The surprise party',
        hook: 'HE HAS NO IDEA',
        format: 'spot',
        panel: {
          scene: 'chat',
          ground: 'red',
          title: "TIGER'S SURPRISE PARTY",
          me: 'monkey',
          messages: [
            { who: 'monkey', text: 'ok so he has NO idea' },
            { who: 'dog', text: "I've been hiding since noon!" },
            { who: 'tiger', text: 'HIDING FROM WHO' },
            { who: 'monkey', text: 'who added the tiger' },
            { who: 'ox', text: 'Rule 9. Everybody gets added.' },
            { who: 'tiger', text: "I'M NOT CRYING" },
          ],
        },
      },
      igCaption:
        "The party is still on. The Tiger has promised to act surprised. He's practicing. The neighbors know.\n\nThe year of the Goat, free: destinypal.com/2027",
      threadsText:
        'planning a surprise party in the group chat is easy. step one: look at who is in the group chat.',
      tags: ['chinesezodiac', 'webcomic', 'zodiacanimals', 'zodiacmemes'],
      altText:
        'Comic: The surprise party. Title: "HE HAS NO IDEA" One picture: A phone, chat "TIGER\'S SURPRISE PARTY", the phone of the Monkey. The Monkey: "ok so he has NO idea" The Dog: "I\'ve been hiding since noon!" The Tiger: "HIDING FROM WHO" The Monkey: "who added the tiger" The Ox: "Rule 9. Everybody gets added." The Tiger: "I\'M NOT CRYING"',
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
        panels: [
          {
            scene: 'stage',
            ground: 'pink',
            place: 'party',
            actors: [
              { who: 'pig', face: 'love', arms: 'hold', prop: 'cake' },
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
            place: 'party',
            actors: [
              { who: 'pig', face: 'worried' },
              { who: 'rooster', face: 'grin' },
            ],
            lines: [
              { who: 'pig', text: "You don't like it?" },
              { who: 'rooster', text: "It's perfect." },
            ],
          },
          { scene: 'title', ground: 'black', big: '2:40 AM' },
          {
            scene: 'stage',
            ground: 'night',
            place: 'kitchen',
            actors: [
              { who: 'goat', face: 'sleepy' },
              { who: 'rooster', face: 'panic', arms: 'hold', prop: 'cake' },
            ],
            lines: [
              { who: 'goat', text: 'Are you editing the cake?' },
              { who: 'rooster', text: 'T. THEN H.', voice: 'shout' },
            ],
          },
        ],
      },
      igCaption:
        'The Pig thinks the cake was always like that. Nobody will ever tell him.\n\nFree, and the Ox has checked it: destinypal.com/2027',
      threadsText:
        'the card said "your the best". the rooster read it out loud and said "you\'re". that is what love sounds like.',
      tags: ['chinesezodiac', 'webcomic', 'relatablecomics', 'comicstrip', 'yearofthegoat'],
      altText:
        'Comic: The cake. Title: "HAPPY BIRHTDAY" Picture 1: The Pig, with hearts in the eyes, with a birthday cake; The Rooster, happy, at a party. The Pig: "I made you a cake!" The Pig: "I did the writing, too!" Picture 2: Close-up: The Rooster, staring into nothing. Nobody says a word. Picture 3: The Pig, worried; The Rooster, with a big grin, at a party. The Pig: "You don\'t like it?" The Rooster: "It\'s perfect." Picture 4: Big letters: "2:40 AM". Picture 5: The Goat, half asleep; The Rooster, in a panic, with a birthday cake, in the kitchen. The Goat: "Are you editing the cake?" The Rooster (shouts): "T. THEN H."',
    },
  },
  {
    day: 7,
    series: 'animals',
    post: {
      script: {
        series: 'animals',
        title: 'How your animal leaves a party',
        hook: 'HOW YOUR ANIMAL LEAVES A PARTY',
        format: 'twelve',
        lines: {
          rat: { text: 'With your leftovers', face: 'smug' },
          ox: { text: '9:00. As agreed.', face: 'deadpan' },
          tiger: { text: "I'M GOING! (he stays)", face: 'grin' },
          rabbit: { text: 'sorry! bye! sorry!', face: 'worried' },
          dragon: { text: 'And then it was over.', face: 'smug' },
          snake: { text: 'Was she ever here?', face: 'calm' },
          horse: { text: 'On foot. 9 miles.', face: 'happy' },
          goat: { text: 'Asleep on the coats', face: 'sleepy' },
          monkey: { text: 'In your shoes', face: 'grin' },
          rooster: { text: 'At dawn. Fresh.', face: 'calm' },
          dog: { text: 'Still saying goodbye', face: 'cry' },
          pig: { text: 'With a plate for you', face: 'love' },
        },
        star: 'goat',
        starLine: 'Best party ever. How was it?',
        starFace: 'sleepy',
      },
      igCaption:
        'Nobody could leave before noon. She was on all the coats.\n\nYour birth year lives here too: destinypal.com/2027',
      threadsText:
        "the monkey went home in your shoes. the rabbit has already apologized for it. the rabbit wasn't there.",
      tags: ['chinesezodiac', 'webcomic', 'zodiacmemes', 'koreanastrology', 'yearofthegoat'],
      altText:
        'Comic: How your animal leaves a party. Title: "HOW YOUR ANIMAL LEAVES A PARTY" One picture, twelve small faces: The Rat: "With your leftovers" The Ox: "9:00. As agreed." The Tiger: "I\'M GOING! (he stays)" The Rabbit: "sorry! bye! sorry!" The Dragon: "And then it was over." The Snake: "Was she ever here?" The Horse: "On foot. 9 miles." The Goat: "Asleep on the coats" The Monkey: "In your shoes" The Rooster: "At dawn. Fresh." The Dog: "Still saying goodbye" The Pig: "With a plate for you" Next picture: The Goat, half asleep: "Best party ever. How was it?"',
    },
  },
]
