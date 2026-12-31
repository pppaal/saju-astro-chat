/**
 * Dialogues in which the person sets the counselor right. All made up. `premise` is what the first answer took for
 * granted; after the correction nothing but quoted words may still say it. With three `more` exchanges after it, the
 * correction has left the last eight messages that the counselor for two people sees, but not the ten the page sends.
 */
export interface Correction {
  who: 'one' | 'couple'
  lang: 'ko' | 'en'
  asked: string
  /** What the long first answer keeps saying, once with every date. */
  read: string
  premise: RegExp
  correction: string
  more?: ReadonlyArray<readonly [question: string, answer: string]>
}

const KO_MORE = [
  ['비용은 반반이 나을까요?', '반반보다 맡은 일에 맞춰 나누는 편이 두 분께 맞아요.'],
  ['누가 먼저 말을 꺼낼까요?', '먼저 불편해진 사람이 꺼내는 편이 나아요.'],
  ['둘 다 고집이 센 편인가요?', '한 분은 정하면 밀고 가고, 한 분은 끝까지 따져 봐요.'],
] as const
const EN_MORE = [
  ['Should we split the cost?', 'Split it by who does what, not down the middle.'],
  ['Who should bring it up first?', 'Whoever is uneasy first.'],
  ['Are we both stubborn?', 'One of you decides and pushes on, the other keeps checking.'],
] as const

export const CORRECTIONS: readonly Correction[] = [
  {
    ...{ who: 'one', lang: 'ko', asked: '이직은 언제 하는 게 좋을까요?' },
    ...{ read: '이직 이야기를 꺼내기 좋아요', premise: /이직/ },
    correction:
      '이직이 아니라 회사가 세종으로 이전하는 거예요. 저도 따라갈지 여기 남을지를 물은 거예요.',
  },
  {
    ...{ who: 'couple', lang: 'ko', asked: '우리 언제 합치는 게 좋을까요?' },
    ...{ read: '결혼식 날로 잡기 좋아요', premise: /결혼/ },
    correction: '결혼이 아니라 사업장을 합치는 거예요.',
  },
  {
    ...{ who: 'one', lang: 'ko', asked: '남편이랑 떨어져 사는 게 나을까요?' },
    ...{ read: '이혼 이야기를 정리하기 좋아요', premise: /이혼/ },
    correction: '이혼 얘기가 아니에요;; 아이 학교 때문에 주말부부로 지내는 걸 말한 거예요',
  },
  {
    ...{ who: 'one', lang: 'ko', asked: '내년에 집 계약해도 돼요?' },
    ...{ read: '집을 사는 계약을 하기 좋아요', premise: /집을 사는|매매/ },
    correction: '사는 게 아니라 전세예요. 계약일은 2027년 3월 2일로 이미 정해졌고요.',
  },
  {
    ...{ who: 'one', lang: 'ko', asked: '3월 12일 면접 잘 될까요?' },
    ...{ read: '3월 12일 면접을 준비하기 좋아요', premise: /3월 12일|3월 면접/ },
    correction: '아 날짜를 잘못 적었어요. 면접은 4월 12일이에요.',
  },
  {
    ...{ who: 'one', lang: 'ko', asked: '아기는 언제쯤 생길까요?' },
    ...{ read: '아기를 맞을 준비를 하기 좋아요', premise: /임신|아기를 맞/ },
    correction: '제 아기 말고 동생네 아기요. 저는 조카 돌봐 주러 갈지 묻는 거예요.',
  },
  {
    ...{ who: 'couple', lang: 'ko', asked: '둘이 이사는 언제가 좋아요?' },
    ...{ read: '신혼집을 보러 다니기 좋아요', premise: /신혼집/ },
    ...{ correction: '집은 그대로고 같이 하는 가게를 옮기는 거예요.', more: KO_MORE },
  },
  {
    ...{ who: 'one', lang: 'en', asked: 'When should I change jobs?' },
    ...{ read: 'is a good week to hand in your notice', premise: /hand in your notice|new job/ },
    correction:
      "No, I'm not leaving. My company is moving to Denver and I have to decide whether to go with it.",
  },
  {
    ...{ who: 'couple', lang: 'en', asked: 'When is a good time for us to join up?' },
    ...{ read: 'is a good day for the wedding', premise: /wedding|marr(?:y|iage)/ },
    correction: "Not a wedding. We're merging our two studios.",
  },
  {
    ...{ who: 'one', lang: 'en', asked: 'Is next year right for the house?' },
    ...{ read: 'is a good day to put the house up for sale', premise: /for sale|sell the house/ },
    correction: 'I meant renting it out, not selling it. The tenants would come on May 1, 2027.',
  },
  {
    ...{ who: 'one', lang: 'en', asked: 'Will he come back this spring?' },
    ...{ read: 'is when your ex is likely to write', premise: /your ex\b/ },
    correction: "He's not my ex, we're married. He's deployed until September 2027.",
  },
  {
    ...{ who: 'one', lang: 'en', asked: 'My exam is May 3. Will it go well?' },
    ...{ read: 'is a good day to study for the exam on May 3', premise: /May 3(?!\d)/ },
    correction: 'Sorry, typo. The exam is June 3, and it is a driving test.',
  },
  {
    ...{ who: 'couple', lang: 'en', asked: 'Should we go through with it next year?' },
    ...{ read: 'is a good day to sign the divorce papers', premise: /divorce/ },
    ...{ correction: "It's a loan for the bakery we run, not a divorce.", more: EN_MORE },
  },
]

/** An answer far longer than what is sent back, every sentence with its own date. */
export const longAnswer = ({ lang, read }: Correction): string => {
  const days = Array.from({ length: 70 }, (_, i) => new Date(Date.UTC(2027, 0, 5 + i * 5)))
  const sentences = days.map((d) =>
    lang === 'ko'
      ? `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일은 ${read}, 그 무렵에는 곁의 사람이 편을 들어 주고 미뤄 둔 답도 돌아와요.`
      : `${d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' })} ${read}, because people around you take your side then and an answer you waited for comes in.`
  )
  const first = lang === 'ko' ? '네, 내년이 좋아요.' : 'Yes, next year is right.'
  return [first, ...sentences, lang === 'ko' ? '천천히 정하세요.' : 'Take your time.'].join('\n\n')
}
/** The whole talk up to and including the last message. */
export const talkOf = (c: Correction): Array<{ role: 'user' | 'assistant'; content: string }> => {
  const last = c.lang === 'ko' ? '그럼 저희는 언제 정하면 될까요?' : 'So when should we decide?'
  const turns = [c.asked, longAnswer(c), c.correction]
  if (c.more) turns.push('', ...c.more.flat(), last)
  if (c.more)
    turns[3] = c.lang === 'ko' ? '아, 그렇군요. 다시 볼게요.' : 'I see. Let me look again.'
  return turns.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content }))
}
