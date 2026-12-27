/**
 * 긴 메모가 실제로 치는 말을 알아듣나 — 물음표 없는 'when', 붙여 쓴 '공무원시험', '금전운'처럼 흔한데 낱말표에 없던 말들.
 * 같은 바람을 다른 낱말로 물어도 같은 주제이고, 때를 고르지 않는 일(아이, 몸, 헤어짐)은 어떻게 말해도 고르지 않는다.
 */
import { describe, expect, it } from 'vitest'
import { readAsks, type TellAsk } from '@/lib/destiny/mustTell/kind'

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
    ['I have an interview next week. When will I get married?', 'wedding when now'],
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
