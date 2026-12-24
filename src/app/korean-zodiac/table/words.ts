/** What the table page says around the table. What stands on it and travels with it is in lib/zodiacYear/table.ts. */
import type { SiteLocale } from '@/components/site/links'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { guestList, isFull, TABLE_QUESTION, type Seats } from '@/lib/zodiacYear/table'
import type { YearAnimal } from '@/lib/zodiacYear/types'

interface TableWords {
  /** Nobody sits there yet. */
  start: { title: string; lead: string }
  /** Somebody sent it. */
  opened: { title: string; lead: (seats: Seats) => string }
  /** I said that I'm somebody else. */
  again: { title: string; lead: string }
  /** More people on one phone. */
  add: { title: string; lead: string; label: string; hint: string }
  year: {
    label: string
    hint: string
    short: string
    wrong: (first: number, last: number) => string
  }
  youAre: (me: YearAnimal) => string
  /** On a button, for somebody who names the animal instead of typing a year. */
  iAm: (animal: YearAnimal) => string
  early: {
    open: string
    text: (before: YearAnimal) => string
    check: string
  }
  notYou: string
  /** The sender, back at her own table. */
  sameSeat: string
  /** The sign on your own seat. */
  you: string
  picture: (seats: Seats) => string
  send: { own: string; back: string; note: string }
  /** own and back: the sentence with the link, for browsers without a share window. */
  copy: { own: string; back: string; link: string; done: string; byHand: string }
  /** For a guest: the next table is his own. */
  startOwn: string
  /** Over the lines of the other animals. */
  others: string
  addSomeone: string
  done: string
  satDown: (year: number, animal: YearAnimal) => string
  takeBack: string
  full: string
  about: string
  monthByMonth: (me: YearAnimal, year: number) => string
  lost: { title: string; text: string; button: string }
  meta: { title: string; cardTitle: string; description: string }
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

export const TABLE: Record<SiteLocale, TableWords> = {
  en: {
    start: {
      title: 'Which animals sit at your table?',
      lead: 'The Korean zodiac has the same twelve animals as the Chinese zodiac. Start with your own birth year.',
    },
    opened: {
      title: TABLE_QUESTION.en,
      lead: (seats) =>
        isFull(seats)
          ? 'All twelve seats at this table are taken. Type your birth year and start a table of your own.'
          : `${capital(guestList(seats).en)} ${seats.length === 1 ? 'sits' : 'sit'} at this table. Type your birth year and take your seat.`,
    },
    again: { title: TABLE_QUESTION.en, lead: 'Type your birth year again.' },
    add: {
      title: 'Who else sits here?',
      lead: 'Type a birth year, and they take a seat.',
      label: 'Their birth year',
      hint: 'Born in January or February, before the zodiac year began? Type the year before.',
    },
    year: {
      label: 'Your birth year',
      hint: 'Four digits, like 1988, and your animal appears. The year never leaves this device.',
      short: 'Type all four digits, like 1988.',
      wrong: (first, last) => `Type a year from ${first} to ${last}.`,
    },
    youAre: (me) => `You’re the ${ANIMAL_NAMES[me].en}.`,
    iAm: (animal) => `I’m the ${ANIMAL_NAMES[animal].en}`,
    early: {
      open: 'Born in January or February?',
      text: (before) =>
        `The zodiac year begins between late January and mid-February. Were you born before it began? Then you’re the ${ANIMAL_NAMES[before].en}.`,
      check: 'Check your day',
    },
    notYou: 'Not you?',
    sameSeat: 'Already at this table?',
    you: 'You',
    picture: (seats) =>
      seats.length > 0
        ? `At the table: ${guestList(seats).en}.`
        : 'The twelve zodiac animals around a table.',
    send: {
      own: 'Send it to family or friends',
      back: 'Send it back',
      note: 'You pick who gets it. The link holds only the animals, no names and no birth years. Every new seat makes a new link.',
    },
    copy: {
      own: 'Copy it for family or friends',
      back: 'Copy it to send back',
      link: 'Copy link',
      done: 'Copied. Paste it into a message.',
      byHand: 'Press and hold the link to copy it',
    },
    startOwn: 'Start your own table',
    others: 'Also at this table',
    addSomeone: 'Add someone',
    done: 'Done',
    satDown: (year, animal) => `${year} is the ${ANIMAL_NAMES[animal].en}.`,
    takeBack: 'Take back',
    full: 'All twelve seats are taken.',
    about: 'How the Korean zodiac works',
    monthByMonth: (me, year) => `The ${ANIMAL_NAMES[me].en} in ${year}, month by month`,
    lost: {
      title: 'We can’t find that table',
      text: 'The link may have been cut off on its way to you. You can start a table of your own.',
      button: 'Start a table',
    },
    meta: {
      title: 'Which zodiac animal are you?',
      cardTitle: 'Type your birth year and take your seat',
      description:
        'Twelve seats, twelve animals of the Korean zodiac. Type your birth year and see which one is yours. The year never leaves your device.',
    },
  },
  ko: {
    start: {
      title: '우리 자리엔 어떤 띠가 있을까요?',
      lead: '한국의 열두 띠는 중국의 열두 띠와 같은 동물이에요. 먼저 내가 태어난 해를 넣어 보세요.',
    },
    opened: {
      title: TABLE_QUESTION.ko,
      lead: (seats) =>
        isFull(seats)
          ? '이 자리는 열두 명이 다 찼어요. 태어난 해를 넣고 내 자리를 새로 시작해 보세요.'
          : `지금 이 자리: ${guestList(seats).ko}. 태어난 해를 넣고 함께 앉아 보세요.`,
    },
    again: { title: TABLE_QUESTION.ko, lead: '태어난 해를 다시 넣어 주세요.' },
    add: {
      title: '또 누가 앉을까요?',
      lead: '태어난 해를 넣으면 자리에 앉아요.',
      label: '그 사람이 태어난 해',
      hint: '1월이나 2월, 띠가 바뀌기 전에 태어났다면 앞 해를 넣으세요.',
    },
    year: {
      label: '내가 태어난 해',
      hint: '1988처럼 네 자리를 넣으면 내 띠가 나와요. 태어난 해는 이 기기 밖으로 나가지 않아요.',
      short: '1988처럼 네 자리를 모두 넣어 주세요.',
      wrong: (first, last) => `${first}년부터 ${last}년 사이의 해를 넣어 주세요.`,
    },
    youAre: (me) => `${ANIMAL_NAMES[me].ko}예요.`,
    iAm: (animal) => `${ANIMAL_NAMES[animal].ko}예요`,
    early: {
      open: '1월이나 2월에 태어났나요?',
      text: (before) =>
        `띠는 1월 말에서 2월 중순 사이에 바뀌어요. 바뀌기 전에 태어났다면 ${ANIMAL_NAMES[before].ko}예요.`,
      check: '날짜로 확인하기',
    },
    notYou: '아닌가요?',
    sameSeat: '이미 앉아 있었나요?',
    you: '나',
    picture: (seats) =>
      seats.length > 0
        ? `자리에 앉은 띠: ${guestList(seats).ko}.`
        : '둥글게 둘러앉은 열두 띠 동물.',
    send: {
      own: '가족이나 친구에게 보내기',
      back: '답장으로 보내기',
      note: '받을 사람은 직접 골라요. 링크에는 동물만 들어 있고, 이름이나 태어난 해는 없어요. 한 사람이 앉을 때마다 새 링크가 생겨요.',
    },
    copy: {
      own: '가족이나 친구에게 보낼 글 복사',
      back: '답장으로 보낼 글 복사',
      link: '링크 복사',
      done: '복사했어요. 메시지에 붙여 넣어 주세요.',
      byHand: '링크를 길게 눌러 복사해 주세요',
    },
    startOwn: '내 자리 새로 시작하기',
    others: '함께 앉은 띠',
    addSomeone: '한 사람 더 앉히기',
    done: '다 앉았어요',
    satDown: (year, animal) => `${year}년생은 ${ANIMAL_NAMES[animal].ko}예요.`,
    takeBack: '되돌리기',
    full: '열두 자리가 다 찼어요.',
    about: '한국의 열두 띠 알아보기',
    monthByMonth: (me, year) => `${year}년 ${ANIMAL_NAMES[me].ko}, 달마다 보기`,
    lost: {
      title: '그 자리를 찾을 수 없어요',
      text: '링크가 오는 길에 잘렸을 수 있어요. 내 자리를 새로 시작해 보세요.',
      button: '자리 시작하기',
    },
    meta: {
      title: '나는 무슨 띠일까요?',
      cardTitle: '태어난 해를 넣고 함께 앉아 보세요',
      description:
        '열두 자리, 열두 동물. 태어난 해를 넣으면 내 띠가 나와요. 태어난 해는 이 기기 밖으로 나가지 않아요.',
    },
  },
}
