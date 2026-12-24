// Every word of the couple pages that the text machine does not write: the form, the windows, the
// headlines of the parts. What must be true word for word is in coupleReport/notices.ts.
import type { Question } from '@/components/site/Questions'
import type { SiteLocale } from '@/components/site/links'
import { COUPLE_NOTICES as N } from '@/lib/compatibility/coupleReport/notices'
import type { CoupleKind } from '@/lib/compatibility/coupleReport/types'
import { REFEREE_CREDITS, REFERRER_CREDITS } from '@/lib/referral/rewards'

const en = {
  /* ---------------------------------------------------------------- form -- */
  title: 'Korean compatibility test by birthday',
  lead: `${N.formLine.en} Free, no sign-up.`,
  /** The name of the form, for screen readers only. */
  formName: 'Two birthdays',
  formNameInvited: 'The missing half',
  yourBirthday: 'Your birthday',
  theirBirthday: 'Their birthday',
  birthdayAria: 'Month, day, year',
  mask: 'MM / DD / YYYY',
  name: 'First name',
  yourName: 'Your first name, optional',
  theirName: 'Their first name, optional',
  nameEmpty: 'optional',
  /** Under a birthday when the fold below holds more: "With 10:34 PM, Boston." */
  withMore: (more: string) => `With ${more}.`,
  ask: 'What are you two?',
  kinds: {
    dating: 'Dating',
    married: 'Married',
    crush: 'A crush',
    friends: 'Friends or family',
  } satisfies Record<CoupleKind, string>,
  read: 'Read the two of us',
  reading: 'Reading the two of you',
  /** Under the pen line, only when it takes longer than a moment. */
  readingHow: 'Letters first, then planets',
  notKept: N.notKept.en as string,
  /** For the friend. The sender's birthday is kept: this page needs it. */
  notKeptInvited: 'We don’t keep your birthday.',
  more: 'Add birth times or cities',
  moreText:
    'Two dates are enough. A birth time can add a line about money or moods, so skip it if you’re only guessing. A city makes the time exact. It matters most for a birth outside the mainland US.',
  yours: 'You',
  theirs: 'The other one',
  time: 'Birth time',
  city: 'Birth city',
  cityExample: 'Chicago',
  cityPick: 'Pick the city from the list, so we get the time zone right.',
  cities: 'Cities',
  saved: 'Pick somebody you saved',
  savedWho: 'People you saved',
  savedChoose: 'Choose one',
  savedNone: 'You haven’t saved anybody yet.',
  letThemAdd: 'Don’t know their birthday? Let them\u00a0add\u00a0it.',
  wrong: {
    empty: 'Type your birthday first: month, day, year.',
    emptyTheirs: 'Type their birthday: month, day, year.',
    unfinished: 'Finish the birthday: month, day, year.',
    month: (month: number) =>
      `There’s no month ${month}. Start with the month, like 03 / 14 / 1992.`,
    day: (month: string, days: number) => `${month} has ${days} days. Check the day.`,
    old: 'We can read birthdays from 1900 on. Check the year.',
    future: 'That day hasn’t happened yet. Check the year.',
    kind: 'Tap one, so we know how to write it.',
    city: 'Pick the city from the list, or leave the field empty.',
  },
  failed: {
    title: 'That didn’t work',
    text: 'We couldn’t read the two of you just now. Everything you typed is still here.',
    offline: 'You’re offline. Everything you typed is still here, so try again once you’re back.',
    busy: 'That was a lot of readings at once. Wait a few minutes, then try again.',
    again: 'Try again',
  },
  asFriends: 'Read it as friends or family',

  /* -------------------------------------------------- example and questions -- */
  exampleTitle: 'What you get',
  noScore: N.noScore.en as string,
  exampleLabel: 'Example, two made-up people',
  exampleRest:
    'Yours also tells you what ends the argument, which days are good for you both, and the one text that works on them.',
  questionsTitle: 'Good to know',
  questions: [
    {
      id: 'what',
      title: 'What is a Korean compatibility test?',
      answer: [
        N.gunghap.en,
        'Saju turns a birth date into letters for wood, fire, earth, metal and water. A reader looks at how two sets of letters get along. We do that by fixed rules in code, add the planets of both birth charts, and tell you where each line comes from.',
      ],
    },
    {
      id: 'last',
      title: 'Will it tell us if we’ll last?',
      answer: [
        'No, and we don’t pretend it can. It describes how the two of you decide, text and argue. What you make of it is up to you.',
      ],
    },
    {
      id: 'time',
      title: 'What if I don’t know the birth time?',
      answer: [
        'Leave it out. Two dates are enough. The report skips what only a birth time can tell, and says so at the end.',
      ],
    },
    {
      id: 'friends',
      title: 'Is it only for couples?',
      answer: [
        'No. Tap “Friends or family” and there’s no romance in it. It works the same for two women, two men, sisters or a friend from school, and the report never asks for anybody’s gender.',
      ],
    },
    {
      id: 'birthdays',
      title: 'What happens to the birthdays?',
      answer: [
        'We use them to write the report and don’t keep them. When you make a link to send, we keep the finished text and any names you typed for 90 days. The window with your link also has a button to delete it.',
        'If you let the other person add their own birthday, we keep yours for up to 90 days, because their page needs it.',
      ],
    },
  ] as readonly Question[],

  /* ------------------------------------------------------- came by invite -- */
  invitedTitle: (name: string | null) =>
    name ? `${name} is in. Add your birthday.` : 'They’re in. Add your birthday.',
  invitedLead: 'Your birthday is the missing half. The report is free, and there’s no sign-up.',
  invitedOpening: 'Opening your link',
  inviteGone:
    'That link no longer works. Links last 90 days, and the sender can delete them sooner. You can still type both birthdays here.',
  inviteFailed: 'We couldn’t open your link just now.',
  /** The small picture of an invite in a chat. Its headline is `invitedTitle`. */
  inviteCard: {
    title: 'One birthday is in. Add yours.',
    text: 'It takes a minute. How the two of you decide, text and argue. Free, no sign-up.',
    alt: 'Two cards side by side. One shows a flower in ink, the other one is still empty.',
  },

  /* ------------------------------------------------------- report -- */
  alsoRare: 'Also rare',
  inShort: 'You two, in short',
  pulls: 'What wins each of you over',
  winsOver: (name: string) => `What wins ${name} over`,
  keeps: (name: string) => `What keeps ${name}`,
  canText: (name: string) => `You can text ${name}`,
  /** On the reader's own card. The text itself is only on the other one's page. */
  textOnYou: (name: string) => `There’s one text that works on you. It’s on ${name}’s page.`,
  week: 'A normal week',
  weekCrush: 'Before you write',
  tap: N.tap.en as string,
  /** Under a reason: opens the old names and the rule. */
  how: 'How we know',
  /** Under the argument, as soon as something is ticked. */
  right: (n: number, m: number) => `${n} of ${m} right.`,
  sameList: (other: string) => `${other} gets the same list. What you ticked goes along.`,
  askHowMany: (other: string) => `Ask ${other} how many`,
  says: (name: string) => `${name} says`,
  hears: (name: string) => `${name} hears`,
  endsIt: 'What ends it',
  canSay: (name: string) => `${name} can say`,
  note: 'One text to send',
  noteTo: (name: string) => `From you to ${name}`,
  /** A friend reads it and is asked what to do. */
  noteBetween: (from: string, to: string) => `From ${from} to ${to}`,
  copy: 'Copy it',
  copied: 'Copied',
  copyFailed: 'Your browser didn’t let us copy. Hold your finger on the text instead.',
  dates: 'Dates for the two of you',
  moreDates: 'Later dates',
  datesCrush: 'When to ask',
  datesLoading: 'Comparing both your calendars, day by day',
  datesFailed: 'The dates didn’t load.',
  counselor: 'Ask our AI counselor about you two',
  counselorButton: 'Ask this question',
  counselorPrice: N.counselorPrice.en as string,
  /** The counselor needs one more thing than the report does. */
  forCounselor: {
    title: 'One thing for the counselor',
    text: 'In saju, a man and a woman born on the same day go through their ten-year periods in opposite directions. This report doesn’t use them. The counselor does.',
    woman: 'Woman',
    man: 'Man',
    missing: 'Tap one of the two.',
    go: 'Go to the counselor',
  },
  again: 'Read it with somebody else',
  againFriends: N.restOfTheGroup.en as string,
  change: 'Change the birthdays',
  basis: 'Where this comes from',
  leftOut: 'What we left out',

  /* --------------------------------------------------------------- sending -- */
  sendToFriend: N.sendToFriend.en as string,
  linkKept: {
    twoNames: N.link.en as string,
    oneName: N.linkOneName.en as string,
    noName: N.linkNoName.en as string,
    crush: N.linkCrush.en as string,
    crushNoName: N.linkCrushNoName.en as string,
    again: N.linkAgain.en as string,
  },
  /** One tap away under it, and the question says what for. */
  birthdaysInLink: 'Can somebody work out our birthdays?',
  linkMore: N.linkMore.en as string,
  friendMessage: 'A page that has never met us wrote this. Does it sound like us?',
  send: {
    title: 'Ready to send',
    making: 'Making your link',
    wait: 'One moment',
    share: 'Send it',
    copy: 'Copy message and link',
    copied: 'Copied. Paste it in your chat.',
    failed: 'We couldn’t make the link just now. Try again in a moment.',
    remove: 'Delete this link',
    removed: N.deleted.en as string,
    removeFailed: 'We couldn’t delete the link just now. Try again in a moment.',
    close: 'Done',
    cancel: 'Not now',
  },

  /* ---------------------------------------------------------- let them add -- */
  invite: {
    title: 'Let them add their birthday',
    text: 'You type yours now. They open your link and type theirs, and the report is there.',
    kept: N.invite.en as string,
    make: 'Make the link',
    making: 'Making your link',
    ready: 'Your link is ready',
    message: 'I put my birthday in. Add yours and find out which of us really decides.',
    under18:
      'You need to be 18 or older to make this link. You can still type both birthdays here.',
    failed: 'We couldn’t make the link just now. Try again in a moment.',
  },

  /* ---------------------------------------------- the last row, for members -- */
  credits: {
    title: 'Invite a friend, get credits',
    rule: `When a friend signs up through your link and buys credits for the first time, you get ${REFERRER_CREDITS} credits and they get ${REFEREE_CREDITS}.`,
    button: 'Get your invite link',
    copied: 'Your invite link is copied.',
    copyYourself: (url: string) => `Your invite link: ${url}`,
    failed: 'We couldn’t get your invite link. Please try again.',
    offline: 'You’re offline. Try again once you’re back.',
    message: {
      title: 'DestinyPal invite',
      text: 'I read my birthday the Korean way here. Yours is free, too.',
    },
  },

  /* -------------------------------------------- the picture of the argument -- */
  argumentPicture: {
    /** On the picture itself. */
    saying: 'One of us says',
    hearing: 'The other hears',
    question: 'Which one are you?',
    from: 'Read from two birthdays',
    share: 'Share this picture',
    save: 'Save this picture',
    note: 'No names, no birthdays on it.',
    toStory: 'Make it story size',
    toPost: 'Make it post size',
    toHeadline: 'Use your headline instead',
    failed: 'We couldn’t draw the picture on this phone. A screenshot of this part works, too.',
    alt: (says: string, hears: string) =>
      `A picture to share. One of us says: ${says} The other hears: ${hears}`,
  },

  /* ----------------------------------------------- the picture of the headline -- */
  picture: {
    title: 'Your picture',
    toArgument: 'Use the argument instead',
    lead: 'For your story or feed. No birthdays on it.',
    story: 'Story',
    post: 'Post',
    names: 'Put our first names on it',
    namesNote: 'Only if you’re both fine with it.',
    share: 'Share the picture',
    save: 'Save the picture',
    drawing: 'Drawing your picture',
    failed:
      'We couldn’t draw the picture on this phone. A screenshot of the top of the page works, too.',
    alt: (line: string) => `A picture to share. It says: ${line}`,
    /** On the picture itself, small, at the bottom. */
    site: (address: string) => `Free at ${address}`,
    /** On the picture, when the sentence can't stand there without names. */
    kicker: 'Korean compatibility',
  },

  /* ----------------------------------------------------- behind a sent link -- */
  shared: {
    /** A friend of the two reads it, not one of the two. */
    friendTop: 'A friend made this from two birthdays.',
    friendTap: 'We’ve never met these two. Tap what you’ve seen them do.',
    wrongDate: 'Wrong date?',
    wrongDateLink: 'Put in the right one',
    reply: 'Send it back',
    replyPlain: 'I read ours. Which ones did you tick?',
    replyDisputed: (n: number, m: number, line: string) =>
      `I say ${n} of ${m}. You ticked “${line}” Explain.`,
    /** The sender's ticks came along behind the "#" of the address. */
    theirs: (sender: string) =>
      `${sender} went through the same list. Tick yours first, then look.`,
    showTheirs: (sender: string) => `Show me ${sender}’s`,
    both: 'You both say',
    onlyOne: (name: string) => `Only ${name} says`,
    onlyYou: 'Only you say',
    replyFriend: 'I read yours. Now I want one, too.',
    replyFriendTicks: (n: number, m: number) => `I read yours. ${n} of ${m} are true.`,
    again: 'Read it with somebody else',
    mine: 'Try it with your own two birthdays',
    aboutYou: N.aboutYou.en as string,
    aboutYouLink: 'Contact us',
    free: 'Two birthdays, one minute. Free, no sign-up.',
  },
}

export type CoupleWords = typeof en

const ko: CoupleWords = {
  title: '생일로 보는 무료 궁합',
  lead: `${N.formLine.ko} 무료이고 가입도 없어요.`,
  formName: '생일 두 개',
  formNameInvited: '남은 생일 하나',
  yourBirthday: '내 생일',
  theirBirthday: '상대 생일',
  birthdayAria: '연도, 월, 일',
  mask: 'YYYY / MM / DD',
  name: '이름',
  yourName: '내 이름, 안 써도 돼요',
  theirName: '상대 이름, 안 써도 돼요',
  nameEmpty: '안 써도 돼요',
  withMore: (more) => `${more}도 함께 봐요.`,
  ask: '두 분은 어떤 사이예요?',
  kinds: {
    dating: '연애 중',
    married: '부부',
    crush: '짝사랑',
    friends: '친구나 가족',
  },
  read: '우리 둘 풀이 보기',
  reading: '두 분을 읽고 있어요',
  readingHow: '사주 글자부터, 그다음은 별을 봐요',
  notKept: N.notKept.ko,
  notKeptInvited: '여기에 넣은 생일은 저장하지 않아요.',
  more: '태어난 시간이나 도시 더하기',
  moreText:
    '생일 두 개면 충분해요. 태어난 시간이 있으면 돈이나 기분 얘기가 더해질 때가 있어요. 짐작이라면 비워 두세요. 도시는 시간을 정확하게 해 줘요. 해외에서 태어났다면 꼭 넣어 주세요.',
  yours: '나',
  theirs: '상대',
  time: '태어난 시간',
  city: '태어난 도시',
  cityExample: '서울',
  cityPick: '목록에서 도시를 골라 주세요. 그래야 시간대가 맞아요.',
  cities: '도시',
  saved: '저장한 사람 고르기',
  savedWho: '저장한 사람들',
  savedChoose: '골라 주세요',
  savedNone: '아직 저장한 사람이 없어요.',
  letThemAdd: '상대 생일을 모르세요? 직접 넣게 해 주세요.',
  wrong: {
    empty: '먼저 내 생일을 적어 주세요. 연도, 월, 일 순서예요.',
    emptyTheirs: '상대 생일을 적어 주세요. 연도, 월, 일 순서예요.',
    unfinished: '생일을 끝까지 적어 주세요. 연도, 월, 일 순서예요.',
    month: (month) => `${month}월은 없어요. 1992 / 03 / 14처럼 연도부터 적어 주세요.`,
    day: (month, days) => `${month}은 ${days}일까지예요. 날짜를 확인해 주세요.`,
    old: '1900년 이후 생일부터 볼 수 있어요. 연도를 확인해 주세요.',
    future: '아직 오지 않은 날이에요. 연도를 확인해 주세요.',
    kind: '하나를 골라 주세요. 그래야 맞는 말로 써 드려요.',
    city: '목록에서 도시를 고르거나 칸을 비워 주세요.',
  },
  failed: {
    title: '잘 안 됐어요',
    text: '지금은 두 분의 풀이를 만들지 못했어요. 적은 내용은 그대로 있어요.',
    offline: '인터넷이 끊겼어요. 적은 내용은 그대로 있으니 연결되면 다시 눌러 주세요.',
    busy: '한꺼번에 너무 많이 만들었어요. 몇 분 뒤에 다시 눌러 주세요.',
    again: '다시 하기',
  },
  asFriends: '친구나 가족으로 보기',

  exampleTitle: '이런 글을 받아요',
  noScore: N.noScore.ko,
  exampleLabel: '예시, 지어낸 두 사람이에요',
  exampleRest:
    '두 분 글에는 그 다툼을 끝내는 말, 둘 다 좋은 날, 상대에게 통하는 문자 한 통도 있어요.',
  questionsTitle: '알아 두면 좋아요',
  questions: [
    {
      id: 'what',
      title: '궁합은 어떻게 보나요?',
      answer: [
        N.gunghap.ko,
        '사주는 태어난 날을 나무, 불, 흙, 쇠, 물의 글자로 바꿔요. 그리고 두 사람의 글자가 어떻게 어울리는지 봐요. 저희는 정해진 규칙대로 코드로 계산하고, 두 사람의 별자리도 함께 견줘요. 문장마다 어디서 나왔는지 적어 드려요.',
      ],
    },
    {
      id: 'last',
      title: '오래갈지도 알 수 있나요?',
      answer: [
        '아니요. 알 수 있는 척도 하지 않아요. 두 분이 어떻게 정하고, 연락하고, 다투는지를 적어 드려요. 그다음은 두 분의 몫이에요.',
      ],
    },
    {
      id: 'time',
      title: '태어난 시간을 모르면요?',
      answer: [
        '비워 두세요. 생일 두 개면 충분해요. 시간이 있어야만 알 수 있는 것은 빼고, 무엇을 뺐는지 끝에 적어 드려요.',
      ],
    },
    {
      id: 'friends',
      title: '연인만 볼 수 있나요?',
      answer: [
        '아니요. “친구나 가족”을 누르면 연애 이야기가 하나도 없어요. 여자 둘, 남자 둘, 자매, 학교 친구 모두 똑같이 볼 수 있고, 풀이를 볼 때 성별은 묻지 않아요.',
      ],
    },
    {
      id: 'birthdays',
      title: '생일은 어떻게 되나요?',
      answer: [
        '풀이를 만드는 데만 쓰고 저장하지 않아요. 보낼 링크를 만들면 완성된 글과 적어 주신 이름을 90일 동안 보관해요. 링크가 나오는 창에 지우는 버튼도 있어요.',
        '상대가 직접 생일을 넣게 하면 내 생일을 최대 90일 동안 보관해요. 상대의 화면에서 필요하기 때문이에요.',
      ],
    },
  ],

  invitedTitle: (name) =>
    name
      ? `${name} 님은 넣었어요. 이제 내 생일을 넣어 주세요.`
      : '상대는 넣었어요. 이제 내 생일을 넣어 주세요.',
  invitedLead: '내 생일만 넣으면 돼요. 풀이는 무료이고 가입도 없어요.',
  invitedOpening: '링크를 여는 중이에요',
  inviteGone:
    '이 링크는 더 이상 쓸 수 없어요. 링크는 90일 동안 열리고, 보낸 사람이 먼저 지울 수도 있어요. 여기에 생일 두 개를 직접 넣어도 돼요.',
  inviteFailed: '방금 링크를 열지 못했어요.',
  inviteCard: {
    title: '생일 하나는 들어 있어요. 이제 내 생일을 넣어 주세요.',
    text: '1분이면 돼요. 두 분이 어떻게 정하고, 연락하고, 다투는지 나와요. 무료이고 가입도 없어요.',
    alt: '카드 두 장이 나란히 있어요. 한 장에는 먹으로 그린 꽃이 있고, 한 장은 아직 비어 있어요.',
  },

  alsoRare: '이것도 드물어요',
  inShort: '두 분은 이래요',
  pulls: '서로 이런 데 끌려요',
  winsOver: (name) => `${name}이 끌리는 순간`,
  keeps: (name) => `${name}이 계속 좋아하는 순간`,
  canText: (name) => `${name}에게 보낼 문자`,
  textOnYou: (name) => `나한테 통하는 문자도 한 통 있어요. ${name} 화면에 나와요.`,
  week: '평범한 한 주',
  weekCrush: '연락하기 전에',
  tap: N.tap.ko,
  how: '어떻게 아나요',
  right: (n, m) => `${m}개 중에 ${n}개가 맞아요.`,
  sameList: (other) => `${other}도 같은 목록을 받아요. 내가 고른 것도 같이 가요.`,
  askHowMany: (other) => `${other}에게도 물어보기`,
  says: (name) => `${name}의 말`,
  hears: (name) => `${name}에게 들리는 말`,
  endsIt: '이 말이면 끝나요',
  canSay: (name) => `${name}이 할 말`,
  note: '보낼 문자 한 통',
  noteTo: (name) => `내가 ${name}에게`,
  noteBetween: (from, to) => `${from}이 ${to}에게`,
  copy: '복사하기',
  copied: '복사했어요',
  copyFailed: '브라우저가 복사를 막았어요. 글자를 길게 눌러 주세요.',
  dates: '두 분의 날짜',
  moreDates: '그 뒤의 날짜',
  datesCrush: '언제 물어보면 좋을까',
  datesLoading: '두 분의 달력을 하루씩 견주고 있어요',
  datesFailed: '날짜를 불러오지 못했어요.',
  counselor: 'AI 상담사에게 두 분 이야기 물어보기',
  counselorButton: '이 질문 하기',
  counselorPrice: N.counselorPrice.ko,
  forCounselor: {
    title: '상담사에게 하나만 더 알려 주세요',
    text: '사주에서는 같은 날 태어나도 10년마다 바뀌는 운이 남자와 여자에게 반대 방향으로 흘러요. 이 글에서는 쓰지 않았지만 상담사는 함께 봐요.',
    woman: '여자',
    man: '남자',
    missing: '둘 중 하나를 골라 주세요.',
    go: '상담사에게 가기',
  },
  again: '다른 사람과도 보기',
  againFriends: N.restOfTheGroup.ko,
  change: '생일 고치기',
  basis: '어디서 나온 말인가요',
  leftOut: '빼놓은 것',

  sendToFriend: N.sendToFriend.ko,
  linkKept: {
    twoNames: N.link.ko,
    oneName: N.linkOneName.ko,
    noName: N.linkNoName.ko,
    crush: N.linkCrush.ko,
    crushNoName: N.linkCrushNoName.ko,
    again: N.linkAgain.ko,
  },
  birthdaysInLink: '생일을 알아낼 수도 있나요?',
  linkMore: N.linkMore.ko,
  friendMessage: '우리를 만난 적도 없는 페이지가 쓴 글이야. 우리 같아?',
  send: {
    title: '보낼 준비가 됐어요',
    making: '링크를 만들고 있어요',
    wait: '잠시만요',
    share: '보내기',
    copy: '말과 링크 복사하기',
    copied: '복사했어요. 채팅창에 붙여 넣으세요.',
    failed: '지금은 링크를 만들지 못했어요. 잠시 뒤에 다시 눌러 주세요.',
    remove: '이 링크 지우기',
    removed: N.deleted.ko,
    removeFailed: '지금은 링크를 지우지 못했어요. 잠시 뒤에 다시 눌러 주세요.',
    close: '다 했어요',
    cancel: '나중에',
  },

  invite: {
    title: '상대가 직접 생일 넣기',
    text: '지금 내 생일을 넣어요. 상대가 링크를 열고 자기 생일을 넣으면 풀이가 나와요.',
    kept: N.invite.ko,
    make: '링크 만들기',
    making: '링크를 만들고 있어요',
    ready: '링크가 준비됐어요',
    message: '내 생일은 넣어 놨어. 네 것도 넣어 봐. 우리 둘 중에 누가 정하는지 나온대.',
    under18: '이 링크는 만 18세부터 만들 수 있어요. 여기에 생일 두 개를 직접 넣는 건 괜찮아요.',
    failed: '지금은 링크를 만들지 못했어요. 잠시 뒤에 다시 눌러 주세요.',
  },

  credits: {
    title: '친구 초대하고 크레딧 받기',
    rule: `친구가 내 링크로 가입해 처음 크레딧을 사면 나는 ${REFERRER_CREDITS}, 친구는 ${REFEREE_CREDITS} 크레딧을 받아요.`,
    button: '초대 링크 받기',
    copied: '초대 링크를 복사했어요.',
    copyYourself: (url) => `내 초대 링크: ${url}`,
    failed: '초대 링크를 만들지 못했어요. 다시 눌러 주세요.',
    offline: '인터넷이 끊겼어요. 연결되면 다시 눌러 주세요.',
    message: { title: 'DestinyPal 초대', text: '여기서 내 사주 봤어. 네 것도 무료야.' },
  },

  argumentPicture: {
    saying: '한 사람은 이렇게 말해요',
    hearing: '다른 사람은 이렇게 들어요',
    question: '여러분은 어느 쪽인가요?',
    from: '생일 두 개로 읽었어요',
    share: '이 그림 보내기',
    save: '이 그림 저장하기',
    note: '이름도 생일도 없어요.',
    toStory: '스토리 크기로 바꾸기',
    toPost: '게시물 크기로 바꾸기',
    toHeadline: '제목으로 만들기',
    failed: '이 휴대폰에서는 그림을 그리지 못했어요. 이 부분을 캡처해도 좋아요.',
    alt: (says, hears) =>
      `공유할 그림이에요. 한 사람은 이렇게 말해요: ${says} 다른 사람은 이렇게 들어요: ${hears}`,
  },

  picture: {
    title: '두 분의 그림',
    toArgument: '다툼으로 만들기',
    lead: '스토리나 피드에 올려 보세요. 생일은 들어가지 않아요.',
    story: '스토리',
    post: '게시물',
    names: '그림에 이름 넣기',
    namesNote: '두 분 모두 괜찮을 때만 넣어 주세요.',
    share: '그림 공유하기',
    save: '그림 저장하기',
    drawing: '그림을 그리고 있어요',
    failed: '이 휴대폰에서는 그림을 그리지 못했어요. 화면 맨 위를 캡처해도 좋아요.',
    alt: (line) => `공유할 그림이에요. 이렇게 쓰여 있어요: ${line}`,
    site: (address) => `${address}에서 무료로`,
    kicker: '생일로 보는 궁합',
  },

  shared: {
    friendTop: '친구가 생일 두 개로 만든 글이에요.',
    friendTap: '저희는 이 두 분을 만난 적이 없어요. 직접 본 걸 눌러 보세요.',
    wrongDate: '생일이 틀렸나요?',
    wrongDateLink: '맞는 생일 넣기',
    reply: '답장하기',
    replyPlain: '우리 거 읽었어. 넌 뭐 골랐어?',
    replyDisputed: (n, m, line) => `난 ${m}개 중에 ${n}개. 너 “${line}” 이거 골랐더라. 설명해 봐.`,
    theirs: (sender) => `${sender}도 같은 목록을 봤어요. 먼저 내 것을 고르고, 그다음에 보세요.`,
    showTheirs: (sender) => `${sender} 것 보기`,
    both: '둘 다 고른 것',
    onlyOne: (name) => `${name}만 고른 것`,
    onlyYou: '나만 고른 것',
    replyFriend: '너희 거 읽었어. 나도 해 봐야겠다.',
    replyFriendTicks: (n, m) => `너희 거 읽었어. ${m}개 중에 ${n}개가 맞아.`,
    again: '다른 사람과도 보기',
    mine: '내 생일로도 해 보기',
    aboutYou: N.aboutYou.ko,
    aboutYouLink: '문의하기',
    free: '생일 두 개, 1분이면 돼요. 무료이고 가입도 없어요.',
  },
}

export const COUPLE_WORDS: Record<SiteLocale, CoupleWords> = { en, ko }
