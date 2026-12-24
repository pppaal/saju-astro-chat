/** A short made-up text in the form the check hands over, for the screens around it. */
import type { AiReport, StoredAi, TextDay } from '@/lib/destiny/twoReports/ai/types'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July']
  .concat(['August', 'September', 'October', 'November', 'December'])
  .map((name, at) => ({ month: at + 1, name }))

const EN: AiReport = {
  title: 'Half of it was never yours to carry',
  opening: ['You begin 2027 with a list in your head and end it with a list on paper.'],
  overview: {
    heading: 'Six dates to keep',
    lines: [
      { when: 'March 16', text: 'the day to ask at work.' },
      { when: 'August 10 to 24', text: 'the most sensitive weeks. Go slowly.' },
      { when: null, text: 'Everything else can wait.' },
    ],
  },
  parts: [
    {
      heading: 'The talk, and the turn',
      paragraphs: [
        'It\'s a weeknight. You put the cloth down and say: "I need to tell you something, and I\'m not angry."',
        'Your neighbor says "go," and you go.',
      ],
    },
    { heading: 'From feeling to paper', paragraphs: ['Write it down on August 3.'] },
  ],
  months: {
    heading: 'The twelve months',
    lead: ['One line for each.'],
    rows: MONTHS.map(({ month, name }) => ({
      month,
      text:
        month === 1 ? 'Say it early: "I would like to talk on Sunday."' : `What ${name} is for.`,
    })),
  },
  after: [
    { heading: 'What is sure and what is not', paragraphs: ['The dates are sure.', 'Go on.'] },
  ],
}

const KO: AiReport = {
  title: '딴짓이 길이 되는 해',
  opening: ['2027년은 놀러 간 자리에서 일과 사람을 같이 얻는 해로 읽어요.'],
  overview: {
    heading: '한눈에 보는 날짜',
    lines: [{ when: '3월 16일(화)', text: '일에서 원하는 것을 말하기 좋은 날' }],
  },
  parts: [
    {
      heading: '일이 먼저 움직여요',
      paragraphs: [
        '이렇게 말해 볼 수 있어요. "앞으로는 제 역할로 정해 주시면 좋겠어요." 천천히 하세요.',
      ],
    },
  ],
  months: {
    heading: '열두 달',
    lead: [],
    rows: MONTHS.map(({ month }) => ({ month, text: `${month}번째 달에 할 일이에요.` })),
  },
  after: [{ heading: '확실한 것과 아닌 것', paragraphs: ['날짜는 계산한 것이라 확실해요.'] }],
}

/** Only the longer text names this day. */
export const EXTRA: TextDay = {
  date: '2027-03-16',
  to: null,
  month: 3,
  kind: 'work',
  tone: 'ask',
  title: { en: 'Ask at work', ko: '일에서 부탁하기' },
  note: { en: 'Say what you want to do next.', ko: '다음에 하고 싶은 일을 말하세요.' },
}

export const aiSample = (over: Partial<Pick<StoredAi, 'lang' | 'version'>> = {}): StoredAi => ({
  lang: 'en',
  version: 'single',
  text: over.lang === 'ko' ? KO : EN,
  days: [EXTRA],
  tableMonths: [],
  ...over,
})
