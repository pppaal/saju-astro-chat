/**
 * 긴 메모가 실제로 치는 말을 알아듣나 — 물음표 없는 'when', 붙여 쓴 '공무원시험', '금전운'처럼 흔한데 낱말표에 없던 말들.
 * 같은 바람을 다른 낱말로 물어도 같은 주제이고, 때를 고르지 않는 일(아이, 몸, 헤어짐)은 어떻게 말해도 고르지 않는다.
 */
import { describe, expect, it } from 'vitest'
import { readAsks, type TellAsk, textOfTimes } from '@/lib/destiny/mustTell/kind'

const solo = { pair: false, birthYear: 1990, today: '2026-12-25', long: true }
const pair = { ...solo, pair: true, ages: { self: 1990, partner: 1992 } }
/** 'work 2027 when' — 주제(두 사람이면 '~' 뒤에 무엇), 해, 때를 묻나, 때를 고르지 않나, 지금 일인가, 먼 때도 보나, 동안. */
const told = (ask: TellAsk | null) =>
  ask
    ? [
        ask.kind,
        ask.about ? `~${ask.about}` : '',
        ...ask.years,
        ask.when ? 'when' : '',
        ask.noTimes ? 'no times' : '',
        ask.now ? 'now' : '',
        ask.later ? 'later' : '',
        ask.month ? 'month' : '',
        ask.within ? `${ask.within.from}~${ask.within.through}` : '',
        ask.within?.only ? 'only' : '',
      ]
        .filter(Boolean)
        .join(' ')
    : 'none'
const one = (question: string, earlier: string[] = []) =>
  told(readAsks(question, earlier, solo).now)
const two = (question: string, earlier: string[] = []) =>
  told(readAsks(question, earlier, pair).now)

describe('물음표 없는 when 도 때를 묻는 말이다', () => {
  it.each(['when', 'when?', 'ok when', 'when tho', 'so when', 'and when...', 'when pls'])(
    '앞 질문을 잇는다: %s',
    (question) => {
      expect(one(question, ['should i change jobs'])).toBe('work when')
      expect(two(question, ['should we get married'])).toBe('wedding when')
    }
  )
  it.each([
    ['new job when', 'work when'],
    ['$$$ when', 'money when'],
    ['baby when', 'family when no times'],
  ])('첫 질문도: %s', (question, kind) => expect(one(question)).toBe(kind))
  it('가운데에 든 when 은 물음이 아니다', () => {
    expect(one('i feel low when i am at work')).toBe('work')
    expect(two('ring when')).toBe('wedding when')
  })
})

describe('같은 바람은 어떤 낱말로 물어도 같은 주제다', () => {
  it.each([
    ['애정운은 언제 좋아져요', '연애운은 언제 좋아져요'],
    ['이성운 어때요', '연애운 어때요'],
    ['재혼은 언제 하면 좋을까요', '결혼은 언제 하면 좋을까요'],
    ['이혼했는데 재혼 언제 할까요', '언제 결혼할까요'],
    ['공무원시험은 언제 보면 좋아요', '공무원 시험은 언제 보면 좋아요'],
    ['토익 점수 잘 나올까요', '시험 점수 잘 나올까요'],
    ['금전운은 언제 풀려요', '재물운은 언제 풀려요'],
    ['부동산은 언제 사면 좋아요', '집은 언제 사면 좋아요'],
    ['땅 사도 돼요?', '집 사도 돼요?'],
    ['외국가서 사는게 맞을까요?', '해외에서 살아도 될까요?'],
    ['알바는 언제 구하면 좋아요', '일자리는 언제 구하면 좋아요'],
    ['은퇴는 언제 하면 좋아요', '퇴직은 언제 하면 좋아요'],
    ['네일샵 언제 열까요', '카페 언제 차릴까요'],
    ['가게는 언제 여는 게 좋아요?', '가게를 언제 열까요?'],
    ['가게 문을 닫을까요', '회사를 그만둘까요'],
    ['when should i take the nclex', 'when should i take my exam'],
    ['will i pass my driving test', 'will i pass my exam'],
    ['when should i move to Austin', 'when should i move to a new city'],
    ['move to Texas?', 'move to a new city?'],
    ['should i rent or buy', 'should i buy a house'],
    ['when can i retire', 'when can i quit my job'],
    ['when should i open my food truck', 'when should i open my bakery'],
    ['when should i launch my brand', 'when should i start a business'],
    ['im broke. when does it get better', 'when does my money get better'],
  ])('%s = %s', (question, known) => {
    expect(one(question)).toBe(one(known))
    expect(one(question)).not.toMatch(/^(?:general|none)/)
  })
  it.each([
    ['살 빼고 싶은데 언제 시작하면 좋을까요', 'health when'],
    ['how do i lose weight', 'health'],
    ['시누이가 미워요', 'family'],
    ['총운이요', 'whole later'],
    ['말년운 어때요', 'whole later'],
    ['대운 언제 바뀌어요?', 'whole when later'],
    ['좋아하는 애가 있어요', 'love'],
    ['Is he the one?', 'love'],
    ['should i forgive him', 'love'],
    ['will i get back with her', 'love'],
    ['is he cheating', 'love no times'],
    ['저 뭐 먹고 살아요?', 'work'],
  ])('%s', (question, kind) => expect(one(question)).toBe(kind))
  it.each([
    ['he moved to the next level', 'general'],
    ['is this right for me', 'general'],
    ['i hate mondays', 'general'],
    ['점심 뭐 먹을까요', 'none'],
  ])('비슷해 보여도 그 말이 아니다: %s', (question, kind) => expect(one(question)).toBe(kind))
  it('낱말 하나로 묻는 이어 묻기도', () => {
    expect(one('ok and love?', ['should i change jobs'])).toBe('love')
    expect(one('ok and work?', ['will i get married'])).toBe('work')
    expect(one('집은요?', ['저 언제 결혼해요?'])).toBe('moving')
    expect(two('집은요?', ['저희 언제 결혼해요?'])).toBe('couple ~moving')
  })
  it('두 사람의 일도', () => {
    expect(two('move to Denver together?')).toBe('couple ~moving')
    expect(two('can we work together')).toBe('couple ~work')
    expect(two('good date for the wedding?')).toBe('wedding when')
    expect(two('결혼식 10월에 하려는데 어때요')).toBe('wedding')
    expect(two('저희 재혼인데 언제 할까요')).toBe('wedding when')
  })
})

describe('아직 만나지 않은 짝을 물으면 만날 때를 센다', () => {
  it.each([
    '제 남편은 언제 만나요?',
    '남편 될 사람 언제 나타나요',
    '미래의 와이프를 언제 만날까요',
    'when do i meet my wife',
    'when will I meet my husband?',
  ])('%s', (question) => expect(one(question)).toBe('wedding when'))
  it.each(['where will i meet my husband', 'what will my husband look like'])('%s', (question) =>
    expect(one(question)).toBe('wedding')
  )
  it.each([
    ['남편이랑 언제 만나는게 좋을까요', 'love when no times'],
    ['남편은 언제 승진할까요', 'family when'],
    ["when should i meet my husband's parents", 'family when'],
    ['my husband and i keep arguing', 'love no times'],
  ])('이미 결혼한 사람의 말은 아니다: %s', (question, kind) => expect(one(question)).toBe(kind))
})

describe('한 달의 운세와 새해 운세는 평생의 풀이가 아니다', () => {
  it.each([
    ['1월 운세 알려줘', 'year 2027 no times month'],
    ['january horoscope', 'year 2027 no times month'],
    ['2027년 3월 운세 봐줘', 'year 2027 no times month'],
    ['여름 운세 어때요', 'year 2027 no times month'],
    ['march 2028 reading', 'year 2028 no times month'],
    ['monthly horoscope', 'year 2026 2027 no times now'],
    ['신년운세', 'year 2027'],
    ['토정비결', 'year 2027'],
    ['new year reading', 'year 2027'],
    ['the year ahead', 'year 2027'],
    ['should i quit in the new year', 'work 2027'],
  ])('%s', (question, kind) => expect(one(question)).toBe(kind))
  it.each(['born in march, read my chart', '3월에 태어났는데 사주 봐주세요'])(
    '태어난 달은 물은 달이 아니다: %s',
    (question) => expect(one(question)).toBe('whole later')
  )
  it('봄에 물은 신년은 올해다', () => {
    const spring = { ...solo, today: '2027-04-02' }
    expect(told(readAsks('신년운세', [], spring).now)).toBe('year 2027')
  })
})

describe('앞에서 말한 해의 그 다음 해', () => {
  it.each([
    ['그 다음 해는?', ['내년은 어때요'], 'year 2028'],
    ['and the year after?', ['how is my 2027'], 'year 2028'],
    ['the year after that?', ['how is my 2027'], 'year 2028'],
    ['그 다음 해는?', ['내년에 이직해도 돼요?'], 'work 2028'],
    ['그 다음 해는?', ['내년에 이직해도 돼요?', '2028년은요?'], 'work 2029'],
    ['2028년은 어때요?', ['저 언제 결혼해요?', '어떤 사람이랑요?'], 'wedding 2028'],
    ['2028년은 어때요?', ['저는 어떤 사람이에요?'], 'year 2028'],
    ['제일 조심할 달은?', ['내년 어때요?'], 'year 2027 when'],
  ])('%s ← %s', (question, earlier, kind) => expect(one(question, earlier)).toBe(kind))
})

describe('며칠이나 몇 주 안의 일은 지금의 일이다', () => {
  it.each([
    ['I have an interview on Tuesday, will it go well?', 'work no times now'],
    ['화요일에 면접이 있어요. 잘 될까요?', 'work no times now'],
    ['I have a date on Friday', 'love no times now'],
    ['주말에 소개팅 있어요', 'love no times now'],
    ['토요일에 선 보는데 어떨까요', 'love no times now'],
    ['my exam is in two weeks', 'study no times now'],
    ['3주 뒤에 시험이에요', 'study no times now'],
    ['starting a new job on monday', 'work no times now'],
    ['곧 시험인데 떨려요', 'study no times now'],
    ['크리스마스에 고백할까요?', 'love no times now'],
  ])('%s', (question, kind) => expect(one(question)).toBe(kind))
  it.each([
    ['매주 월요일이 너무 힘들어요', 'general'],
    // 면접은 사정이고 묻는 것은 결혼할 때다 — 앞으로 세 해의 철이 답이다.
    ['I have an interview next week. When will I get married?', 'wedding when'],
  ])('요일을 말했다고 다 며칠의 일은 아니다: %s', (question, kind) =>
    expect(one(question)).toBe(kind)
  )
})

describe('언제까지라고 말하면 그 안에서 본다', () => {
  // 1990년생, 오늘은 2026년 12월 25일.
  it.each([
    ['40세 이전에 집 살 수 있나요', 'moving 2026 2027 2028 2029'],
    ['마흔 전에 결혼할까요', 'wedding 2026 2027 2028 2029'],
    ['can i buy a house before i turn 40', 'moving 2026 2027 2028 2029'],
    ['will i be married by 40', 'wedding 2026 2027 2028 2029 2030'],
    ['3년 안에 집 살수 있나요?', 'moving 2026 2027 2028 2029'],
    ['2028년까지 집 살 수 있을까요', 'moving 2026 2027 2028'],
    ['by the end of next year will i have a job', 'work 2026 2027'],
    ['next 6 months for money', 'money 2026-12-25~2027-06-25 only'],
    ['앞으로 6개월 어때요', 'year 2027 2026-12-25~2027-06-25 only'],
    ['내년 상반기 어때요', 'year 2027 2027-01-01~2027-06-30 only'],
    ['내년 상반기 운세', 'year 2027 no times month 2027-01-01~2027-06-30 only'],
    ['first half of 2027 for work', 'work 2027-01-01~2027-06-30 only'],
    ['내년 1분기 사업 어때요', 'work 2027-01-01~2027-03-31'],
    ['추석 전에 이사할까요', 'moving 2026-12-25~2027-09-14 only'],
    ['설날 지나고 이직하려구요', 'work 2027-02-08~2027-05-08'],
    ['올해 안에 취직 될까요', 'work no times now'],
    ['상반기에 이직하는게 나을까요 하반기에 하는게 나을까요', 'work 2027'],
  ])('%s', (question, kind) => expect(one(question)).toBe(kind))
  it('이미 지난 나이는 끝이 아니다', () => {
    expect(one('30살 전에 결혼 할까요')).toBe('wedding')
  })
  it('이어 물어도', () => {
    expect(one('그럼 6개월 안에는요?', ['이직할까요'])).toBe('work 2026-12-25~2027-06-25 only')
    expect(one('하반기는요?', ['2028년 어때요?'])).toBe('year 2028 2028-07-01~2028-12-31 only')
    expect(one('언제가 제일 좋아요?', ['내년 상반기에 이직할까요?'])).toBe(
      'work when 2027-01-01~2027-06-30 only'
    )
  })
  it('사람과 물건의 수는 나이가 아니다', () => {
    expect(one('can i lose weight by 20 pounds')).toBe('health')
    expect(one('should i quit by january 30')).not.toMatch(/2027 2028/)
  })
})

describe('힘든 때와 다른 때를 물어도 때를 말한다', () => {
  it.each([
    ['제일 조심할 달은?', [], 'general when'],
    ['what month is the worst for me', [], 'general when'],
    ['다른 때는 없어요?', ['언제 이직할까요?'], 'work when'],
    ['any other time?', ['when should i move'], 'moving when'],
    ['is september worse', ['should i quit in june'], 'work when'],
    ['and if i wait a year?', ['should i quit my job'], 'work when'],
    ['1년 더 기다리면 더 나아요?', ['이직할까요'], 'work when'],
    ['when is the best time for all of this', ['read my chart', 'and my health'], 'general when'],
  ])('%s ← %s', (question, earlier, kind) => expect(one(question, earlier)).toBe(kind))
  it('힘든 때를 물으면 그것이 먼저다', () => {
    const hard = (question: string) => readAsks(question, [], solo).now?.hard
    for (const question of [
      '제일 조심할 달은?',
      '언제가 제일 힘들까요?',
      '가장 안 좋은 시기는 언제예요',
      'what month is the worst for me',
      'which months should i avoid',
    ])
      expect(hard(question), question).toBe(true)
    for (const question of [
      '언제 이직할까요',
      '다른 때는 없어요?',
      'any other time?',
      '요즘 힘든데 언제 좋아질까요',
    ])
      expect(hard(question), question).toBeUndefined()
  })
})

describe('아이와 몸에는 어떤 말로 물어도 때를 고르지 않는다', () => {
  it.each([
    '애기 언제 생길까요',
    '첫째는 언제 생길까요',
    '늦둥이 볼 수 있을까요',
    '손주 언제 볼까요',
    '아들일까요 딸일까요',
    'when will we have our little one',
    'when will i be a grandma',
    'boy or girl?',
  ])('%s', (question) => {
    expect(one(question)).toMatch(/^family (?:when )?no times$/)
    expect(two(question)).toMatch(/^couple ~family (?:when )?no times$/)
  })
  it.each([
    '허리가 안 좋은데 괜찮을까요',
    '두통이 너무 심해요',
    'my back hurts',
    '담배 끊고 싶어요',
  ])('늘 있는 불편은 돌보는 이야기로: %s', (question) =>
    expect(one(question)).toBe('health no times')
  )
  it.each([
    '혈압이 높대요',
    '숨이 차요 요즘',
    '생리가 불규칙해요',
    'high blood pressure, should i worry',
  ])('병원에서 볼 것에는 목록이 없다: %s', (question) => {
    expect(one(question)).toBe('none')
    // 뒤이어 때만 물어도 — '그때 낫는다'로 읽힌다.
    expect(one('언제 좋아질까요?', [question])).toBe('none')
  })
  it('몸을 사정으로 말하고 다른 일을 물으면 그 일의 목록이다', () => {
    expect(one('혈압이 높은데 이직해도 될까요')).toBe('work')
    expect(one('그 사람 보면 가슴이 두근거려요')).toBe('general')
  })
})

describe('형제와 다투는 유산은 재산이다', () => {
  it.each([
    '형제랑 유산 문제로 다퉈요',
    '유산 때문에 형제들이랑 싸워요',
    '유산 나눠야 하는데 형이랑 싸워요',
  ])('%s', (question) => expect(one(question)).toBe('family'))
  it.each([
    '언니가 유산했어요',
    '유산 후에 남편이랑 싸워요',
    '유산 때문에 남편이랑 싸워요',
    '유산하고 나서 우울해요',
  ])('잃은 아이의 이야기에는 목록이 없다: %s', (question) => expect(one(question)).toBe('none'))
})

describe('고맙다는 말에는 목록이 없다', () => {
  it.each([
    '감사합니다 큰 도움이 됐어요',
    '고마워요 도움 많이 됐어요',
    '덕분에 힘이 나네요',
    '오 신기하다',
    '와 소름',
    '읽어보니 정말 맞는 것 같아요',
    'ㅇㅋ',
    'ㅋㅋㅋ 맞네요',
    '새해 복 많이 받으세요',
    'thanks that was really helpful!',
    'thanks this helped us a lot',
    'wow so accurate',
    'omg thats so me',
    'ty',
    'thx!',
    'makes sense, thanks!',
    'you are amazing',
    'happy new year',
  ])('%s', (question) => {
    expect(one(question)).toBe('none')
    expect(two(question)).toBe('none')
    expect(one(question, ['이직할까요 말까요'])).toBe('none')
  })
  it.each([
    ['고맙습니다! 그럼 이직은 언제가 좋아요?', 'work when'],
    ['감사합니다. 이직운도 봐주세요', 'work'],
    ['thanks! what about money', 'money'],
    ['thanks, tell me about love', 'love'],
    ['my mom helped me a lot', 'family'],
    ['이 일이 안 맞는 것 같아요', 'general'],
    ['저한테 맞는 남자', 'love'],
    ['i feel lost lol', 'general'],
    ['my day', 'general'],
  ])('더 묻거나 털어놓는 말이면 목록이 있다: %s', (question, kind) =>
    expect(one(question)).toBe(kind)
  )
  it('고맙다는 말 다음에도 앞의 이야기를 잇는다', () => {
    expect(one('언제요?', ['이직할까요 말까요', '고마워요 도움 됐어요'])).toBe('work when')
  })
})

describe('짧은 메모는 그대로다', () => {
  const short = { ...solo, long: false }
  it.each([
    '금전운 어때요',
    'move to Texas?',
    '신년운세 봐주세요',
    '애기 언제 생길까요',
    '감사합니다',
  ])('%s', (question) => {
    const { now } = readAsks(question, [], short)
    expect(now?.within ?? now?.month ?? now?.also).toBeUndefined()
    expect(now?.kind ?? 'none').toMatch(/^(?:none|whole)$/)
  })
})

describe('상대가 달라졌다는 말은 지금 일이다', () => {
  const asked = (question: string) => {
    const now = readAsks(question, [], pair).now
    return `${told(now)}${now?.small ? ' small' : ''}`
  }

  it.each([
    '연락이 뜸해졌어요. 왜 그럴까요?',
    '연락이 뜸해졌어요 왜 그럴까요?',
    '갑자기 답장이 줄었어요. 제가 뭘 잘못했나요?',
    '마음이 식은 걸까요?',
    '태도가 차가워졌어요',
    'He stopped texting me. Why?',
    'She has gone quiet. Why?',
    "He's been so distant. Is it me?",
    'She barely replies to me',
  ])('마침표나 말의 차례가 달라도 같은 목록이다: %s', (question) => {
    expect(asked(question)).toBe('couple now small')
  })

  it('때를 묻거나 다른 이야기면 그대로다', () => {
    expect(two('우리 잘 맞아요?')).toBe('couple')
    expect(two('Is he the quiet type?')).toBe('couple')
    expect(two('연락이 뜸해졌는데 언제 결혼하면 좋을까요?')).toContain('when')
    expect(one('My shop has gone quiet. Should I close it?')).not.toContain('now')
    expect(one('Why am I so cold all the time?')).not.toContain('now')
    expect(two('Should we move in together? He has been distant')).toBe('couple')
    expect(one('인생에 답이 없어요')).not.toContain('now')
  })
})

/** 주제와 때에 더해 며칠 안의 작은 일인가, 계약할 자리가 있는 일인가. */
const sorted = (people: '1' | '2', question: string) => {
  const { now } = readAsks(question, [], people === '2' ? pair : solo)
  return `${told(now)}${now?.small ? ' small' : ''}${now?.place ? ' place' : ''}`
}

/** 한 묶음은 같은 것을 묻는 말들이다 — 사정을 어떻게 붙이고 어떤 낱말로 물어도 같은 목록이 나와야 한다. */
const SAME: ReadonlyArray<
  readonly [name: string, people: '1' | '2', kind: string, questions: readonly string[]]
> = [
  [
    '상대가 달라지거나 조용해졌다',
    '2',
    'couple now small',
    [
      'He stopped texting me. Why?',
      'Why is he so distant?',
      "He doesn't text me anymore. Why?",
      'He seems distant. Why?',
      'Why has he been so distant?',
      'Why did he stop texting me?',
      'He lost interest in me. What do I do?',
      '그 사람이 변했어요. 왜 그럴까요?',
      '그 사람이 왜 변했을까요?',
      '상대방이 예전 같지 않아요',
      '연락을 잘 안 해요. 왜 그럴까요?',
      '요즘 저한테 무심해요',
    ],
  ],
  [
    '남자친구나 좋아하는 사람이 달라졌다',
    '1',
    'love now small',
    [
      '남자친구 연락이 줄었어요. 왜죠?',
      '남자친구가 차가워졌어요',
      '남자친구가 변했어요. 왜 그럴까요?',
      '남자친구가 변했어요, 왜 그럴까요?',
      '남자친구가 답장을 안 해요. 기다릴까요?',
      '남자친구가 왜 변했을까요?',
      '남자친구가 차가워요',
      '여자친구가 저한테 관심이 없어진 것 같아요',
      'My crush stopped texting me. What should I do?',
      'My crush is ignoring me. What should I do?',
      'My crush left me on read. What should I do?',
      'Why has my boyfriend changed?',
      "Why doesn't he text me back?",
    ],
  ],
  [
    '함께 살기',
    '2',
    'couple place',
    [
      'Should we move in together?',
      'should we live together',
      '같이 살아도 될까요?',
      'Should I move in with him?',
      '곧 집 계약이 끝나요. 같이 살아도 될까요?',
      '곧 집 계약이 끝나요 같이 살아도 될까요?',
      '대화가 줄었어요. 같이 살아도 될까요?',
    ],
  ],
  [
    '함께 일하기',
    '2',
    'couple ~work',
    [
      '같이 사업해도 될까요?',
      'Would we be good business partners?',
      'Can we work together?',
      '저희 동업하면 잘 맞을까요?',
    ],
  ],
  [
    '함께 하는 가게',
    '2',
    'couple ~work place',
    ['저희 같이 장사하면 어때요?', '우리 같이 가게 하면 잘 맞을까요?', '같이 카페 해도 될까요?'],
  ],
  [
    '취직할 때',
    '1',
    'work when',
    [
      '언제 취직할까요?',
      '퇴사했어요. 언제 취직할 수 있을까요?',
      '지난달에 퇴사했어요. 언제 취직할까요?',
      '지난달에 퇴사했는데 언제 취직할까요?',
      'I got laid off last month. When will I find a job?',
      'I got laid off last month when will I find a job',
    ],
  ],
  [
    '사랑을 만날 때',
    '1',
    'love when',
    [
      '저 언제 연애해요?',
      '언제 좋은 사람 만날까요?',
      '저는 언제 좋은 사람을 만나요?',
      'When will I find love again?',
      'I broke up last month. When will I find love again?',
      'I broke up last month, when will I find love again?',
    ],
  ],
  [
    '나아질 때',
    '1',
    'general when later',
    [
      'I feel stuck. When will things get better?',
      'I feel stuck right now. When will things get better?',
      'I feel stuck these days, when will things get better',
    ],
  ],
  [
    '이사할 때',
    '1',
    'moving when place',
    [
      'When should I move?',
      'When is a good time to move?',
      'My lease ends next month. When should I move?',
      '다음 달에 계약이 끝나요. 언제 이사할까요?',
      '다음 달에 계약이 끝나는데 언제 이사할까요?',
    ],
  ],
  [
    '두 사람이 결혼할 때',
    '2',
    'wedding when',
    [
      'When should we get married?',
      'He proposed last month. When should we get married?',
      '지난달에 청혼을 받았어요. 저희 언제 결혼할까요?',
    ],
  ],
  [
    '지금 만나는 사람과의 결혼',
    '1',
    'wedding',
    [
      '남친이랑 결혼해도 될까요?',
      '지금 남자친구랑 결혼해도 될까요?',
      '지금 만나는 사람이랑 결혼해도 될까요?',
      '요즘 회사가 바빠요. 남자친구랑 결혼해도 될까요?',
    ],
  ],
  [
    '지금 다니는 회사',
    '1',
    'work',
    [
      '이직해도 될까요?',
      '회사를 계속 다녀도 될까요?',
      '지금 회사 계속 다녀도 될까요?',
      '지금 회사 그만두고 이직해도 될까요?',
      '지금 다니는 회사 그만둘까요?',
      'I am currently a nurse. Should I change jobs?',
      '일이 너무 힘들어요. 그만둘까요?',
      '저는 무슨 일이 맞아요?',
      '저한테 맞는 일이 뭐예요?',
      '팀장님이 저를 싫어해요',
    ],
  ],
  [
    '내년의 결혼',
    '1',
    'wedding 2027',
    [
      '내년에 결혼해도 될까요?',
      '내년에 결혼하려고 해요. 괜찮을까요?',
      '내년에 결혼하려고 해요 괜찮을까요?',
      '내년에 결혼하려고 하는데 괜찮을까요?',
    ],
  ],
  [
    '내년의 이직',
    '1',
    'work 2027',
    [
      '내년에는 회사를 옮겨볼까 해요. 괜찮을까요?',
      'Should I change jobs in 2027?',
      'I want to change jobs in 2027. Good idea?',
      'I want to change jobs in 2027, good idea?',
    ],
  ],
  ['내년의 시험', '1', 'study 2027', ['내년 시험 붙을까요?', '내년에 시험 봐요. 붙을까요?']],
  [
    '두 사람이 2027년에 하는 결혼',
    '2',
    'wedding 2027',
    ['Should we get married in 2027?', 'We want to get married in 2027. Good idea?'],
  ],
  [
    '돈 때문에 하는 다툼',
    '2',
    'quarrel ~money',
    [
      'We always argue about money. What do we do?',
      'We fight about money. Why?',
      'How do we stop fighting about money?',
      '돈 때문에 자꾸 싸워요',
      '돈 때문에 자꾸 싸워요. 어떻게 하죠?',
    ],
  ],
  [
    '두 사람이 사는 집',
    '2',
    'couple ~moving place',
    ['Should we buy the house?', 'We found a house we love. Should we buy it?'],
  ],
  [
    '물음표를 빠뜨려도 묻는 문장이 답을 정한다',
    '1',
    'wedding when',
    [
      'My sister just got married. When will I get married?',
      'My sister just got married. When will I get married',
    ],
  ],
  [
    '이혼한 뒤의 사랑',
    '1',
    'love when',
    [
      'I got divorced last year. When will I find love again?',
      'I got divorced last year. When will I find love again',
    ],
  ],
  [
    '좋은 사람을 만날까',
    '1',
    'love',
    [
      '연애할 수 있을까요?',
      '좋은 사람 만날 수 있을까요?',
      '요즘 외로워요. 좋은 사람 만날 수 있을까요?',
      'Does he like me?',
      'Do you think he likes me?',
      '걔도 나 좋아할까?',
    ],
  ],
  [
    '두 사람: 연락할 때',
    '2',
    'couple when now small',
    ['When should I text him?', 'When is a good time to text him?'],
  ],
  [
    '좋아한다고 말하기',
    '1',
    'love now small',
    [
      'Should I text him?',
      'Should I tell my crush I like him?',
      'should i tell him how i feel',
      'I like a guy at work. Should I tell him?',
      'I like someone. Should I tell him?',
      '연락해도 될까요?',
    ],
  ],
  [
    '오늘 하는 작은 일',
    '1',
    'love no times now small',
    [
      'Should I text him today?',
      'Is today a good day to text him?',
      'Can I ask him out today?',
      '오늘 고백해도 될까요?',
      '오늘 연락해도 될까요?',
      '오늘 만나자고 할까요?',
    ],
  ],
  [
    '가게 열기',
    '1',
    'work place',
    [
      '카페 열어도 될까요?',
      '카페 해도 돼요?',
      'Should I open my own coffee shop?',
      'Should I start my own cafe',
    ],
  ],
  [
    '친구',
    '1',
    'who',
    ['왜 친구가 없을까요?', '친구를 어떻게 사귀어요?', '친구 사귀기가 어려워요. 왜 그럴까요?'],
  ],
  [
    '나의 약한 점',
    '1',
    'who',
    [
      'What are my weaknesses?',
      'What is my biggest weakness?',
      'What are my flaws?',
      '제 단점이 뭐예요?',
      '제가 고쳐야 할 점이 뭐예요?',
    ],
  ],
  [
    '싸운 뒤에 먼저 연락하기',
    '2',
    'quarrel now small',
    [
      '싸웠는데 먼저 연락할까요?',
      '어제 싸웠어요. 먼저 연락할까요?',
      'We had a fight. Should I text him first?',
      'We had a fight Should I text him first?',
    ],
  ],
  [
    '나이를 말하고 묻는 결혼',
    '1',
    'wedding when',
    [
      '저 언제 결혼해요?',
      '나 36살인데 언제 결혼해',
      '올해 36인데 결혼은 언제쯤 할까요',
      '24살인데 언제 결혼해요?',
      "I'm 36. When will I get married?",
      'im 36 years old, when will i get married',
    ],
  ],
  [
    '어떤 사람과 결혼하나',
    '1',
    'wedding',
    [
      'what kind of person will i marry',
      'what type of person will i end up with',
      'what kind of person will i end up marrying',
      'who am i going to marry',
      '나는 어떤 사람이랑 결혼해',
      '미래 배우자 어떤 사람이야',
    ],
  ],
  [
    '잘못된 사람만 만난다',
    '1',
    'love',
    [
      'why do i always pick the wrong guys',
      'why do i keep falling for people who treat me bad',
      'why do i attract toxic men',
      '난 왜 맨날 나쁜 남자만 만나',
      '왜 난 똥차만 만나지',
      '왜 자꾸 이상한 사람한테 끌리는지 모르겠어요',
    ],
  ],
  [
    '헤어진 사람과 다시',
    '1',
    'love',
    [
      '헤어졌는데 다시 만날 수 있을까',
      '8월에 헤어졌는데 다시 만날 수 있을까요',
      '헤어진 지 한 달 됐는데 재결합할 수 있을까요',
      'is there a reunion with my ex',
      '재회 가능성 있어?',
    ],
  ],
  [
    '좋아하는 사람에게 먼저 연락',
    '1',
    'love now small',
    [
      '좋아하는 사람한테 톡 보낼까',
      '헬스장에 맘에 드는 사람 있는데 톡 보내볼까',
      '썸남한테 먼저 디엠해도 되나요',
      'should i text my crush',
      'should i send my crush a dm',
      'is it ok to text my crush',
    ],
  ],
  [
    '회사를 그만둔다',
    '1',
    'work',
    [
      '회사 그만둘까',
      '사표 낼까 말까',
      '사직서 낼까',
      '때려치울까',
      'should i quit my job',
      'should i hand in my notice',
    ],
  ],
  [
    '언제 일자리를 구하나',
    '1',
    'work when',
    [
      '취업 언제 돼',
      '서류 60군데 넣었는데 다 떨어졌어요. 언제쯤 붙을까요',
      '얼마나 더 기다려야 취직될까',
      'when do i land an offer',
      'when will someone hire me',
      'how long before i get a job',
      "how long until i'm working again",
    ],
  ],
  [
    '내년 승진',
    '1',
    'work 2027',
    [
      '내년에 승진할 수 있을까',
      '2027년에 진급운 있나요',
      '내년엔 과장 달 수 있을까요',
      'do i have a shot at a promotion next year',
      'will i get the manager role in 2027',
    ],
  ],
  [
    '장사가 안된다',
    '1',
    'work place',
    [
      '가게 매출이 떨어졌는데 어떡하죠',
      '손님이 없어요 가게 접을까요',
      '가게 손님이 뚝 끊겼는데 어떡하죠',
      '장사가 너무 안돼요 어떡하죠',
    ],
  ],
  [
    '내년 돈',
    '1',
    'money 2027',
    [
      '내년 재물운 알려줘',
      'will next year be good for my wallet',
      'how is my money looking next year',
      '2027년 금전운',
    ],
  ],
  [
    '친구가 떠난다',
    '1',
    'who',
    [
      '왜 친구가 자꾸 떠나갈까',
      '친구들이랑 오래 못가요 왜그럴까요',
      'i keep losing friends, why',
      'friends keep leaving me. why',
      '난 왜 친구가 없지',
    ],
  ],
  [
    '다른 곳으로 옮긴다',
    '1',
    'moving place',
    [
      '서울로 옮길까',
      '부산으로 옮겨서 살아볼까 하는데 괜찮을까',
      'should i go live in spain for a while',
      '이사 가도 될까',
    ],
  ],
  [
    '내 삶 전체',
    '1',
    'whole later',
    [
      '앞으로 내 삶 어떻게 될까요',
      '제 삶이 앞으로 어떻게 흘러가나요',
      '제 인생 앞으로 어떻게 될까요',
      '내 인생 전체적으로 어때',
    ],
  ],
  [
    '올해 남은 날',
    '1',
    'year 2026 2027 no times now',
    [
      'how will the rest of the year go',
      'what does the rest of this year look like',
      '올해 남은 기간 어때',
    ],
  ],
  [
    '둘이 잘 맞나',
    '2',
    'couple',
    [
      '우리 궁합 어때',
      '궁합 봐줘',
      '궁합 좀 봐주세요',
      '사주 궁합 어때',
      '친구 사인데 궁합 좀 봐주세요',
      'check our compatibility',
    ],
  ],
  [
    '헤어진 둘이 다시',
    '2',
    'couple',
    [
      '우리 다시 만날 수 있을까',
      '지난달에 헤어졌는데 재결합 될까요',
      '지난주에 헤어졌는데 돌아올까요',
      'we split up last month. is there any way back for us',
      'last week we broke up. will he come back',
    ],
  ],
  [
    '상대가 언제 고백하나',
    '2',
    'couple when',
    [
      '걔 언제 고백해',
      '언제 고백 받을까',
      'when will he confess his feelings',
      'when is he going to ask me to be his girlfriend',
      'when will she make it official with me',
    ],
  ],
  [
    '결혼식은 언제',
    '2',
    'wedding when',
    [
      '식은 언제 올리면 좋을까',
      '우리 언제 결혼하는게 좋아',
      'when is the right time for us to tie the knot',
      'when should we get married',
    ],
  ],
  [
    '자꾸 다툰다',
    '2',
    'quarrel',
    ['맨날 티격태격 하는 이유', '우리 왜 이렇게 싸워', 'how come we keep bickering'],
  ],
  [
    '다른 사람이 생겼나',
    '2',
    'couple no times',
    [
      '얘 딴 여자 있어?',
      '아내한테 다른 남자 있는거 같은데 맞을까요',
      '남친 바람피우나',
      'is there another woman',
      'is he cheating on me',
    ],
  ],
  [
    '시댁과 처가',
    '2',
    'couple ~family no times',
    [
      'my in laws dont accept me, what should i do',
      '시댁이랑 갈등이 심한데 어떻게 해요',
      'his parents dont like me',
    ],
  ],
  [
    '떨어져 지낸다',
    '2',
    'couple',
    ['장거리 연애 괜찮을까', 'can long distance work for us', 'do we survive the distance'],
  ],
]

describe('같은 것을 물으면 말이 달라도 같은 목록이다', () => {
  it.each(SAME)('%s (%s) → %s', (_name, people, kind, questions) => {
    expect(questions.map((x) => [x, sorted(people, x)])).toEqual(questions.map((x) => [x, kind]))
  })
  it('마침표나 쉼표, 물음표를 빠뜨려도', () => {
    for (const [, people, kind, questions] of SAME)
      for (const question of questions)
        for (const bare of [
          question.replace(/[.,] /g, ' '),
          question.replace(/\. /g, ', '),
          question.replace(/[?.]$/, ''),
        ])
          expect([bare, sorted(people, bare)]).toEqual([bare, kind])
  })
})

describe('상대가 달라졌어도 다른 것을 물으면 그것이 답이다', () => {
  it.each([
    ['2', '대화가 줄었어요. 결혼해도 될까요?', 'couple'],
    ['2', 'He has gotten distant. Should we get married?', 'couple'],
    ['2', 'I am getting cold feet. Should we get married?', 'couple'],
    ['2', '연락이 끊긴 지 1년 됐어요. 다시 만날 수 있을까요?', 'couple'],
    ['1', 'My ex stopped talking to me. Will we get back together?', 'love'],
    ['1', '전남친이랑 연락이 끊겼어요. 다시 만날 수 있을까요?', 'love'],
    ['2', '마음이 식었어요. 저희 미래가 있을까요?', 'couple later'],
    ['2', '대화가 안 돼요. 앞으로 계속 살 수 있을까요?', 'couple later'],
    ['2', 'We have gotten distant. Will it get better?', 'couple later'],
    ['2', '사이가 멀어졌어요. 이사 가면 나아질까요?', 'couple ~moving later place'],
  ] as const)('%s: %s → %s', (people, question, kind) =>
    expect(sorted(people, question)).toBe(kind)
  )
  it.each([
    ['1', '제 인생이 많이 변했어요', 'general'],
    ['1', '손발이 차가워요', 'general'],
    ['1', '회사가 많이 변했어요', 'work'],
    ['1', '하던 일에 관심이 없어졌어요', 'general'],
    ['2', 'Is he the quiet type?', 'couple'],
    ['1', 'My cafe has gone quiet. Should I close it?', 'work place'],
  ] as const)('사람이 달라진 것이 아니다: %s: %s → %s', (people, question, kind) =>
    expect(sorted(people, question)).toBe(kind)
  )
})

describe('앞 문장에 말한 시험의 때가 곧 묻는 때다', () => {
  it.each([
    ['I have an exam next month. Will I pass?', 'study no times now'],
    ['Will I pass my exam next month?', 'study no times now'],
    ['지난달에 이직했어요. 잘 다닐 수 있을까요?', 'work now'],
    ['My lease ends next month. When should I move?', 'moving when place'],
  ])('%s → %s', (question, kind) => expect(sorted('1', question)).toBe(kind))
  it.each([
    ['3월에 시험이에요. 붙을까요?', '3월에 시험이에요. 붙을까요.'],
    ['I have an exam in March. Will I pass?', 'I have an exam in March. Will I pass.'],
    // 시험이 아닌 사정의 달은 묻는 때가 아니다.
    ['3월에 군대에 가요. 기다릴 수 있을까요?', '3월에 군대에 가요. 기다릴 수 있을까요?'],
  ])('달을 읽을 글: %s', (question, read) => expect(textOfTimes(question)).toBe(read))
})

describe('사정과 묻는 것이 다르면 묻는 것이 이긴다', () => {
  it.each([
    ['남친이랑 헤어졌어요. 이직해도 될까요?', 'work'],
    ['지난달에 헤어졌어요. 이직해도 될까요?', 'work'],
    ['지난주에 면접을 봤어요. 내년은 어때요?', 'year 2027'],
    ['회사에서 만난 사람인데 결혼해도 될까요?', 'wedding'],
    ['친구가 시험을 봤는데 합격할까요?', 'who'],
    ['지금 집 사도 될까요?', 'moving now place'],
    ['지금 이직해도 될까요?', 'work now'],
    ['3일 뒤에 시험이에요. 합격할까요?', 'study no times now'],
    ['요즘 돈이 안 모여요. 나아질까요?', 'money later'],
  ])('%s → %s', (question, kind) => expect(sorted('1', question)).toBe(kind))
})

describe('나이는 물은 때일 때만 해가 된다', () => {
  it.each([
    ['나 36살인데 언제 결혼해', []],
    ['36살 직장인인데 이직해도 될까요', []],
    ['24살인데 뭐해먹고 살지 모르겠어요', []],
    ["I'm 36, will I ever get married?", []],
    ['37살에 결혼할 수 있을까요?', [2027]],
    ['42살에 결혼할 수 있을까', [2032]],
    ["when i'm 37 years old, will i be married?", [2027]],
  ] as const)('%s → %j', (question, years) =>
    expect(readAsks(question, [], solo).now?.years).toEqual(years)
  )
})

describe('다른 뜻으로 쓴 말은 따라가지 않는다', () => {
  it.each([
    ['1', 'i want to propose a raise to my boss, when', 'work when'],
    ['2', 'He proposed a new budget for the house. is it sensible?', 'couple ~money'],
    ['1', 'should i propose to my girlfriend', 'wedding'],
    ['2', 'should we split up or get back together', 'couple no times'],
    ['2', '이혼할까요 다시 잘해볼까요', 'couple no times'],
    ['1', 'I broke my phone, should i buy a new one now', 'general now'],
    ['2', 'when will he text me', 'couple when now small'],
    ['1', '집에 손님이 안 와요 외로워요', 'general'],
    ['1', 'my family reunion is in june, should i go', 'family'],
    ['1', 'i lost my wallet, will i find it', 'general'],
    ['1', 'how do i not fall for a scam again', 'general'],
    ['1', 'should i keep picking up extra shifts', 'general'],
    ['1', '내 똥차 바꿀까요', 'general'],
    ['1', '이민 서류 넣었는데 언제 붙을까요', 'moving when place'],
    ['1', '올해 남은 연차 언제 쓸까', 'year 2026 when'],
    ['2', 'we have another girl on the way, are we ready for a second child', 'couple'],
  ] as const)('%s: %s → %s', (people, question, kind) =>
    expect(sorted(people, question)).toBe(kind)
  )
})
