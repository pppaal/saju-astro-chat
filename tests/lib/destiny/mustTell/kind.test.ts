/** 상담 메모의 종류 — 무엇을 묻는 질문인가. 틀린 메모는 없느니만 못하므로 '없음'도 같은 무게로 본다. */
import { describe, expect, it } from 'vitest'
import { readAsks, type TellAsk } from '@/lib/destiny/mustTell/kind'

const solo = { pair: false, birthYear: 1988, today: '2026-12-26' }
const pair = { ...solo, pair: true }
const told = (ask: TellAsk | null) =>
  ask
    ? [ask.kind, ...ask.years, ask.when ? 'when' : '', ask.noTimes ? 'no times' : '']
        .filter(Boolean)
        .join(' ')
    : 'none'
const one = (question: string, earlier: string[] = []) =>
  told(readAsks(question, earlier, solo).now)
const two = (question: string, earlier: string[] = []) =>
  told(readAsks(question, earlier, pair).now)

describe('한 사람 — 질문의 종류', () => {
  it.each<[string, string]>([
    // 사주 전체
    ['내 사주 좀 봐줘', 'whole'],
    ['제 운세가 궁금해요', 'whole'],
    ['전체적으로 봐주세요', 'whole'],
    ['Can you read my chart?', 'whole'],
    ['Give me a full reading', 'whole'],
    ['What does my birth chart say?', 'whole'],
    ['Can I get a general overview?', 'whole'],
    // 어떤 사람
    ['나는 뭐하는 사람이야?', 'who'],
    ['제 성격이 어떤가요?', 'who'],
    ['내가 뭘 잘해?', 'who'],
    ['Tell me something about myself', 'who'],
    ['내가 타고난 재능이 뭐예요?', 'who'],
    ['Who am I, really?', 'who'],
    ['What kind of person am I?', 'who'],
    ['What are my strengths?', 'who'],
    // 결혼
    ['저 언제 결혼해요?', 'wedding when'],
    ['내 배우자는 어떤 사람일까?', 'wedding'],
    ['When will I get married?', 'wedding when'],
    ['What will my future husband be like?', 'wedding'],
    // 사랑
    ['올해 연애할 수 있을까?', 'love 2026'],
    ['남자친구랑 자꾸 싸워요', 'love'],
    ['어떤 사람을 만나야 해?', 'love'],
    ['When will I meet someone?', 'love when'],
    ['Will I find love?', 'love'],
    ['Is my ex coming back?', 'love'],
    ['남편이랑 자꾸 부딪쳐요', 'love no times'],
    ['My husband and I keep arguing', 'love no times'],
    // 돈
    ['돈은 언제 벌까요?', 'money when'],
    ['큰돈 만질 수 있을까?', 'money'],
    ['월급이 오를까?', 'money'],
    ['Will I ever have enough money?', 'money'],
    ['Will I be rich?', 'money'],
    ['I have kids now. Can I afford a house?', 'money'],
    // 일
    ['요즘 너무 지치는데 이직해도 될까?', 'work'],
    ['내년에 이직해도 돼?', 'work 2027'],
    ['회사 그만두고 싶어요', 'work'],
    ['나한테 맞는 일자리가 뭘까', 'work'],
    ['Should I quit my job?', 'work'],
    ['Is 2027 a good year to start a business?', 'work 2027 when'],
    ['남편이랑 같이 가게를 열까 해요, 사업 괜찮을까요?', 'work'],
    ['상사랑 안 맞아요', 'work'],
    ['프리랜서 해도 될까?', 'work'],
    ['그 사람이 날 좋아해?', 'love'],
    ['Will he come back?', 'love'],
    ['내 인생 언제 풀려?', 'whole when'],
    ['What should I do with my life?', 'whole'],
    // 가족이 치르는 일은 묻는 사람의 결혼이나 시험이 아니다.
    ['딸 결혼은 언제쯤 할까요?', 'family when'],
    ['아들 대학 갈 수 있을까', 'family'],
    ['남편 사업 잘 될까?', 'family'],
    ['Will my daughter pass her exams?', 'family'],
    ["How is my brother's marriage?", 'family'],
    ['Should I start a business with my brother?', 'work'],
    ['엄마랑 사업해도 될까?', 'work'],
    // 투자는 때를 고르지 않는다.
    ['주식 언제 팔아?', 'money when no times'],
    ['When should I invest?', 'money when no times'],
    // 오늘이나 이번 달의 물음에는 앞으로 세 해의 때가 없다.
    ['오늘 돈 써도 돼?', 'money no times'],
    ['How is my love life this month?', 'love no times'],
    // 공부
    ['시험에 합격할까?', 'study'],
    ['유학 가도 될까요?', 'study'],
    ['Will I pass my exam?', 'study'],
    ['Should I go to grad school?', 'study'],
    // 몸
    ['잠이 안 와요', 'health'],
    ['요즘 너무 피곤해', 'health'],
    ['Why am I always so tired?', 'health'],
    ['How can I sleep better?', 'health'],
    // 이사
    ['이사 언제 가는 게 좋아?', 'moving when'],
    ['집을 사도 될까?', 'moving'],
    ['올해 안에 집을 살 수 있을까?', 'moving 2026'],
    ['이사 괜찮을까요', 'moving'],
    ['Should I move to a new city next year?', 'moving 2027'],
    ['Is it a good time to buy a house?', 'moving when'],
    // 가족
    ['엄마랑 사이가 안 좋아', 'family'],
    ['아이가 말을 안 들어요', 'family'],
    ['How do I get along with my mom?', 'family'],
    // 해
    ['내년 운세 어때?', 'year 2027'],
    ['올해는 어떤 해야?', 'year 2026'],
    ['What will 2028 be like for me?', 'year 2028'],
    ['What does next year look like?', 'year 2027'],
  ])('%s → %s', (question, kind) => expect(one(question)).toBe(kind))

  it.each([
    '안녕하세요',
    '고마워요!',
    'Thanks!',
    'hi',
    '오늘 점심 뭐 먹을까?',
    'What should I have for lunch?',
    '사주가 뭐야?',
    '사주 진짜 맞아?',
    'What is saju?',
    'What is a birth chart?',
    'Is astrology real?',
    '몸값을 올리고 싶은 건 아니고 그냥 궁금해서',
    '일은 일이고 그냥 그렇다고',
    '잠깐만, 다시 설명해 줄래?',
    '이사님이 재밌는 말을 했어',
    '돈독한 게 뭐지',
    '아이디어가 안 떠올라',
    '우리나라 역사 이야기 해줘',
    'The house was full of dust',
    'I was reading a book about weekends',
    'I am moving on from that topic',
    'I am tired of this weather',
    'Every single song sounds the same',
    'Can you say that again?',
    '더 자세히 말해줘',
    '왜 그렇게 생각해?',
    '이거 무슨 뜻이야?',
    '의사랑 상담했어',
    '오늘 운세 어때?',
    '날 좋아서 산책했어',
    '이동거리 계산해 줘',
    'How many kids will I have?',
    'I feel lost',
    '다음 달 운세 알려줘',
    "What's my horoscope for today?",
    "How's my week looking?",
    '아빠가 많이 아파요',
    'My mom is in the hospital',
    '임신은 언제 될까요?',
    'When will I get pregnant?',
    '수술해도 될까요?',
    '남편이 저를 때려요',
    'My boyfriend hits me',
    '그 사람은 어떤 사람이야?',
    '',
  ])('%s → 메모 없음', (question) => expect(one(question)).toBe('none'))

  it('사정 이야기보다 묻는 문장이 먼저다', () => {
    expect(one('남친이랑 헤어졌어요. 이직해도 될까요?')).toBe('work')
    expect(one('I just broke up with my boyfriend. Should I change jobs?')).toBe('work')
  })

  it('지나치게 긴 글도 곧바로 읽는다', () => {
    const start = performance.now()
    expect(one(`${'그래서 그때 그렇게 되었는데 '.repeat(2000)}이직해도 될까?`)).toBe('work')
    expect(one('when '.repeat(4000))).toBe('none')
    expect(one('a'.repeat(20_000))).toBe('none')
    expect(performance.now() - start).toBeLessThan(500)
  })
})

describe('두 사람 — 질문의 종류', () => {
  it.each<[string, string]>([
    ['우리 결혼해도 잘 살까?', 'couple'],
    ['우리 자꾸 싸우는데 왜 그럴까?', 'quarrel'],
    ['우리 돈 때문에 맨날 싸워요', 'quarrel'],
    ['왜 이렇게 자꾸 부딪칠까?', 'quarrel'],
    ['싸우고 나면 어떻게 화해해?', 'quarrel'],
    ['우리 맨날 싸우다가 헤어졌어. 다시 만날까?', 'quarrel'],
    ['우리 맨날 싸우는데 언제 결혼하면 좋을까?', 'wedding when'],
    ['둘이 잘 맞아?', 'couple'],
    ['오늘 우리 사이 어때?', 'couple no times'],
    ['동거해도 될까?', 'couple'],
    ['누가 더 좋아해?', 'couple'],
    ['같이 사업해도 돼?', 'couple'],
    ['Should I move in with him?', 'couple'],
    ['Who loves more?', 'couple'],
    ['궁합 봐줘', 'couple'],
    ['그 사람 마음은 어떨까? 상대가 날 좋아해?', 'couple'],
    ['언제 결혼하는 게 좋을까?', 'wedding when'],
    ['우리 언제 이사하는 게 좋아?', 'couple when no times'],
    ['내년에 결혼해도 될까?', 'couple 2027'],
    ['Are we good together?', 'couple'],
    ['Does he love me?', 'couple'],
    ['Why do we keep fighting?', 'quarrel'],
    ['How do we make up after a fight?', 'quarrel'],
    // 잘 맞는 데와 부딪히는 데를 함께 묻는 말은 둘 다 들어야 한다.
    ['Where do we fit, and where do we clash?', 'couple'],
    ['우리는 어디서 잘 맞고 어디서 부딪혀요?', 'couple'],
    ['How can we argue less?', 'quarrel'],
    ['Will it last?', 'couple'],
    ['And will this last long?', 'couple'],
    ['Can it work out?', 'couple'],
    ['오래 갈 수 있을까?', 'couple'],
    ['How did last week go?', 'none'],
    ['It was the last movie. Is it good?', 'none'],
    ['Will I make up my mind about him?', 'none'],
    ['Are we compatible?', 'couple'],
    ['When should we get married?', 'wedding when'],
    ['When should we move in to a new apartment?', 'couple when no times'],
  ])('%s → %s', (question, kind) => expect(two(question)).toBe(kind))

  it.each([
    '안녕',
    'Thanks!',
    'The house is nice this week',
    'Use a bus or a train?',
    'What a weird week',
    '우리나라 날씨 어때',
    '사이즈가 어떻게 돼?',
    '내 월급 오를까?',
    'What is compatibility?',
    'When should we have a baby?',
    '우리 아이는 언제 가질까?',
    '저 사람이 저를 때려요, 우리 괜찮을까요',
    'He keeps threatening me, should we stay together?',
  ])('%s → 메모 없음', (question) => expect(two(question)).toBe('none'))
})

describe('두 사람 — 나이는 그 사람의 태어난 해로 센다', () => {
  const ages = { self: 1988, partner: 1984, partnerNames: ['Tom'], bySex: { he: 1984, she: 1988 } }
  it.each<[string, string]>([
    ['Will we still be good together when he turns 45?', 'couple 2029'],
    ['Will we still be good together when Tom is 45?', 'couple 2029'],
    ['Will we still be good together when I turn 45?', 'couple 2033'],
    ['남편이 45살이 되면 우리 사이 어때?', 'couple 2029'],
    // 태어난 해를 모르는 사람의 나이로는 해를 세지 않는다.
    ['우리 잘 맞아? 엄마가 60살이야', 'couple'],
  ])('%s → %s', (question, want) => {
    expect(told(readAsks(question, [], { ...pair, ages }).now)).toBe(want)
  })
})

describe('이어 묻는 말', () => {
  it.each<[string, string[], string]>([
    ['그럼 언제가 좋아?', ['이직해도 될까?'], 'work when'],
    ['몇 월이 제일 좋을까요?', ['돈은 언제 벌까요?'], 'money when'],
    ['2028년은?', ['내년에 이직해도 돼?'], 'work 2028'],
    ['그럼 내년은 어때?', ['연애운 봐줘'], 'love 2027'],
    // 앞 질문이 없으면 그해를 묻는 말이다.
    ['내년 어때?', [], 'year 2027'],
    ['2027년은 어때요?', [], 'year 2027'],
    ['What about 2027?', [], 'year 2027'],
    ['언제가 좋아?', [], 'none'],
    ['So when is the best time?', ['Should I change jobs?'], 'work when'],
    ['And 2028?', ['What does next year look like?'], 'year 2028'],
    ['And next year?', ['Will I ever have enough money?'], 'money 2027'],
    // 사이에 종류 없는 말이 있어도 앞 질문을 찾는다.
    ['그럼 언제가 좋아?', ['이직해도 될까?', '더 자세히 말해줘'], 'work when'],
    // 앞 질문이 짚은 해를 잇는다.
    ['몇 월이 좋아?', ['내년에 이직해도 돼?'], 'work 2027 when'],
    // 이번 달을 물은 뒤의 '언제'는 다시 세 해에서 고른다.
    ['그럼 언제가 좋아?', ['이번 달에 이직해도 될까?'], 'work when'],
    // 새 주제가 있으면 새 질문이다.
    ['그럼 연애는 언제?', ['이직해도 될까?'], 'love when'],
    ['When will I meet someone?', ['Can you read my chart?'], 'love when'],
  ])('%s ← %j → %s', (question, earlier, kind) => expect(one(question, earlier)).toBe(kind))

  it('앞 질문이 없으면 때만으로는 메모가 없다', () => {
    expect(one('그럼 언제가 좋아?')).toBe('none')
    expect(one('When?')).toBe('none')
  })

  it('두 사람 — 사이를 물은 뒤의 때는 결혼의 때다', () => {
    expect(two('그럼 언제 하는 게 좋아?', ['우리 결혼해도 잘 살까?'])).toBe('wedding when')
    expect(two('So when?', ['When should we get married?'])).toBe('wedding when')
    // 이사의 때를 이어 물으면 결혼의 때로 바꾸지 않는다.
    expect(two('그럼 언제가 좋아?', ['우리 언제 이사하는 게 좋아?'])).toBe('couple when no times')
  })
})

describe('긴 메모 — 넓게 읽는 것과 앞 질문을 잇는 것', () => {
  const long = (question: string, earlier: string[] = []) =>
    readAsks(question, earlier, { ...solo, long: true })

  it.each(['Tell me about my whole life.', '제 인생 전체를 봐 주세요', '평생 풀이 해줘요'])(
    '인생 전체를 묻는 말: %s',
    (question) => expect(told(long(question).now)).toBe('whole')
  )
  it('인생을 말해도 전체를 묻는 것이 아니면 그대로다', () => {
    for (const question of ['How do I change my lifestyle?', '생명 보험 들까요?'])
      expect(told(long(question).now)).not.toBe('whole')
  })
  it('달만 대면 앞 질문을 잇는다 — 때를 묻는 것은 아니다', () => {
    const [first, then] = ['올해 말이나 내년에 이직해도 될까요?', '그럼 3월에 옮기면 어때요?']
    expect(told(long(then, [first]).now)).toMatch(/^work(?! .*when)/)
    expect(told(long('What about March?', ['Should I change jobs?']).now)).toBe('work')
    expect(told(long('그럼 여름은 어때요?', [first]).now)).toMatch(/^work/)
    expect(told(long('And in the summer?', ['Should I change jobs?']).now)).toBe('work')
  })
  it.each<[string, string, string | undefined]>([
    ['내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.', 'work', 'money'],
    ['Can I open a shop next summer? I also need a loan.', 'work', 'money'],
    ['가게를 하나 내고 싶은데 대출을 받아도 될까요?', 'money', 'work'],
    ['Should I change jobs and move to another city?', 'work', 'moving'],
    ['회사 때문에 잠이 안 와요', 'work', 'health'],
    ['이직해도 될까요? 그리고 결혼은 언제 할까요?', 'wedding', 'work'],
    ['이직해도 될까요?', 'work', undefined],
    // 사정으로 말한 사랑은 주제가 아니고, 사랑을 묻는 말 속의 회사도 주제가 아니다.
    ['남자친구랑 헤어졌어요. 이직해도 될까요?', 'work', undefined],
    ['회사에서 만난 사람을 좋아하는데 고백해도 될까요?', 'love', undefined],
    ['내 사주 봐줘. 돈도 궁금해', 'money', undefined],
    // 무엇을 잘하는지도 물었으면 그 사람 이야기도 — 한 문장에 있든 두 문장에 있든.
    ['What am I actually good at, and what work fits me?', 'work', 'who'],
    ['제가 뭘 제일 잘하나요? 어떤 직업이 맞을까요?', 'work', 'who'],
    ['제 적성에 맞는 직업이 뭐예요?', 'work', 'who'],
    ['How can I use my strengths to earn more money?', 'money', 'who'],
    ['제가 잘하는 일로 돈을 벌 수 있을까요?', 'money', 'who'],
    ['저는 타고난 재물운이 있나요?', 'money', undefined],
    ["I'm good at my job. Should I quit anyway?", 'work', undefined],
    ['회사를 옮겼어요. 제가 잘하는 걸까요?', 'work', undefined],
    ['Is this a good time to look at a new job?', 'work', undefined],
    // 다른 삶의 주제를 물었으면 그것이 먼저다.
    ['What am I good at? Should I change jobs and move to another city?', 'work', 'moving'],
  ])('주제가 둘이면 둘 다: %s', (question, kind, also) => {
    const { now } = long(question)
    expect([now?.kind, now?.also]).toEqual([kind, also])
  })
  it('어떤 일이 맞는지 묻는 말은 일 이야기다', () => {
    for (const question of ['어떤 일이 맞을까요?', '어떤 일이 저한테 잘 맞나요?'])
      expect(long(question).now?.kind).toBe('work')
    expect(long('올해 저한테 어떤 일이 생길까요?').now?.kind).not.toBe('work')
  })
  it.each(['What am I actually good at?', '제가 뭘 잘하나요?', '저는 뭘 가장 잘해요?'])(
    '잘하는 것만 물으면 그 사람 이야기다: %s',
    (question) => expect(long(question).now?.kind).toBe('who')
  )
  it('짧은 메모는 주제 하나 그대로다', () => {
    const question = '내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.'
    expect(readAsks(question, [], solo).now).toEqual({ kind: 'work', years: [2027], when: false })
    expect(one('Can I open a shop next summer?')).toBe('none')
  })
  it.each([
    'My ex texted me last week. Should I answer?',
    '어제 남자친구랑 싸웠어요. 먼저 연락해도 될까요?',
    '지금 이직해도 될까요?',
    '요즘 돈이 너무 안 모여요',
    'Should I quit my job now or wait?',
    '내일 면접인데 잘 볼까요?',
    '오늘 돈 써도 돼?',
    '며칠 전에 엄마랑 싸웠어요. 어떻게 하죠?',
    '요즘 남편이랑 자꾸 싸워요',
  ])('지금 벌어진 일: %s', (question) => expect(long(question).now?.now).toBe(true))
  it.each([
    '이직해도 될까요?',
    '지금 스물아홉인데 언제 결혼할까요?',
    '지금까지 돈을 못 모았어요. 나아질까요?',
    '지난주에 면접을 봤어요. 내년 여름에 옮기면 어때요?',
    '요즘 회사가 힘든데 2028년에 이직해도 될까요?',
    '내 사주 봐줘. 요즘 궁금해졌어',
    // 때를 고르지 않는 질문에는 가까운 달도 고르지 않는다.
    '오늘 로또 사도 돼?',
    '어제 남편이랑 싸웠는데 이혼해야 할까요?',
    'Now, will I ever get married?',
  ])('지금 벌어진 일이 아니다: %s', (question) => expect(long(question).now?.now).toBeUndefined())
  it.each([
    '그럼 돈은 언제부터 좀 편해질까요?',
    '제 일은 언제쯤 풀릴까요?',
    '앞으로 돈 사정이 나아질까요?',
    '제 인생 전체를 봐 주세요.',
    'When will money get easier for me?',
    'When does my career finally pick up?',
    'Tell me about my whole life',
  ])('먼 때까지 본다: %s', (question) => expect(long(question).now?.later).toBe(true))
  it.each([
    '언제 이직하는 게 좋아요?',
    '내년에 이직해도 될까요?',
    '요즘 돈이 너무 안 모여요',
    '작년에 돈이 왜 안 풀렸을까요?',
    'When should I change jobs?',
    'What am I actually good at?',
  ])('먼 때까지는 아니다: %s', (question) => expect(long(question).now?.later).toBeUndefined())
  it.each([
    'My ex texted me last week. Should I answer?',
    '지난주에 전 남자친구한테 연락이 왔어요. 답할까요?',
    '좋아하는 사람한테 먼저 연락해도 될까요?',
    '엄마한테 먼저 사과할까요?',
    '상사한테 월급 얘기를 꺼내도 될까요?',
    'Can I ask my boss for a raise?',
    'Should I call my mom back?',
  ])('며칠 안에 할 작은 일: %s', (question) =>
    expect(long(question).now).toMatchObject({ small: true, now: true })
  )
  it.each([
    // 작은 일은 앞의 사정일 뿐이고 묻는 것은 다른 일이다.
    '어제 회사에서 전화가 왔어요. 이직할까요?',
    'My ex texted me last week. Will I ever get married?',
    '내년에 고백해도 될까요?',
    '이직해도 될까요?',
    'Should I quit my job?',
    '제 인생 전체를 봐 주세요.',
  ])('작은 일이 아니다: %s', (question) => expect(long(question).now?.small).toBeUndefined())
  it('작은 일은 다음 질문으로 이어지지 않고, 다치게 한 사람에게 연락할 날은 고르지 않는다', () => {
    const first = '좋아하는 사람한테 먼저 연락해도 될까요?'
    expect(long('그럼 언제가 좋아요?', [first]).now?.small).toBeUndefined()
    const hurt = ['남자친구가 자꾸 때려요']
    for (const question of ['답장할까요?', first, '상사한테 월급 얘기를 꺼내도 될까요?'])
      expect(long(question, hurt).now?.small).toBeUndefined()
  })
  it.each([
    ['내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.', true],
    ['Should I open my own shop next summer? I would need a loan too.', true],
    ['카페 창업하면 돈을 벌까요?', true],
    ['이직해도 될까요?', undefined],
    ['Will I ever have enough money?', undefined],
  ])('손님이 찾아오는 일인가: %s → %s', (question, shop) =>
    expect(long(question).now?.shop).toBe(shop)
  )
  it('서명할 자리가 있는 일인가 — 가게, 사무실, 두 사람의 살림', () => {
    for (const question of [
      '내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.',
      'Should I open my own shop next summer? I would need a loan too.',
      '상가를 임대해서 사업을 시작해도 될까요?',
      'Should I start a business and sign a lease on an office?',
    ])
      expect([question, long(question).now?.place]).toEqual([question, true])
    for (const question of ['이직해도 될까요?', '무슨 일이 저한테 맞을까요?', 'Will I be rich?'])
      expect([question, long(question).now?.place]).toEqual([question, undefined])
    // 때만 묻는 이어 묻기도 같은 자리의 일이다.
    expect(long('그럼 언제가 제일 좋아요?', ['가게를 열어도 될까요?']).now?.place).toBe(true)
    const both = (question: string) => readAsks(question, [], { ...pair, long: true }).now?.place
    expect(both('Should we move in together this summer?')).toBe(true)
    expect(both('우리 내년 여름에 같이 살아도 될까요?')).toBe(true)
    expect(both('우리 결혼해도 될까요?')).toBeUndefined()
    expect(both('같이 살면서 왜 자꾸 싸울까요?')).toBeUndefined()
    // 짧은 메모는 읽지 않는다.
    expect(readAsks('가게를 열어도 될까요?', [], solo).now?.place).toBeUndefined()
  })
  it('두 사람도 — 지금 벌어진 일은 다음 두세 달', () => {
    const both = (question: string) =>
      readAsks(question, [], { ...pair, long: true }).now as TellAsk
    expect(both('어제 크게 싸웠어요. 우리 화해할 수 있을까요?').now).toBe(true)
    expect(both('Should we move in together this summer?').now).toBeUndefined()
    expect(both('우리 헤어질까요? 어제 싸웠어요').now).toBeUndefined()
  })
  it('앞 질문마다의 종류도 준다 — 물은 차례대로', () => {
    const { all } = long('돈은 어때요?', ['이직해도 될까요?', '오늘 날씨 어때?', '언제 결혼해?'])
    expect(all.map(told)).toEqual(['work', 'none', 'wedding when'])
  })
})

describe('긴 메모 — 읽지 못한 질문에도 두루의 목록이 있다', () => {
  const long = (question: string, earlier: string[] = []) =>
    readAsks(question, earlier, { ...solo, long: true }).now
  const both = (question: string, earlier: string[] = []) =>
    readAsks(question, earlier, { ...pair, long: true }).now

  it.each([
    '저희 둘의 인생 전체를 봐 주세요.',
    '저희 앞으로 어떻게 될까요?',
    '저희 관계 봐 주세요',
    '저희 올해 어때요?',
    '저희 궁합 맞나요?',
    '둘이 잘 살까요?',
    '우리 둘 어때요?',
    '남편이 요즘 말이 없어요',
    '아내가 저를 믿을까요?',
    '남자친구가 저를 진지하게 생각할까요?',
    '여자친구는 어떤 마음일까요?',
    '와이프랑 잘 지내고 싶어요',
    '애인이 저를 좋아할까요?',
    '민재가 저를 어떻게 생각할까요?',
    'Is Tom the one?',
    'How can I make her happy?',
    'What should I do?',
    '그냥 답답해요',
  ])('두 사람은 늘 두 사람의 목록: %s', (question) => expect(both(question)?.kind).toBe('couple'))
  it.each<[string, string | undefined, boolean | undefined]>([
    ['그럼 돈은 어떻게 합치는 게 좋을까요?', 'money', undefined],
    ['생활비는 누가 관리할까요?', 'money', undefined],
    ['대출 받아도 될까요?', 'money', undefined],
    ['How should we split the rent?', 'money', undefined],
    ['집은 언제 사는 게 좋을까요?', 'moving', true],
    ['저희 언제 이사하면 좋을까요?', 'moving', true],
    ['When should we find a new place?', 'moving', true],
    ['둘이 가게를 같이 열어도 될까요?', 'work', true],
    ['남편은 언제 승진할까요?', 'work', undefined],
    ['시댁이랑은 잘 지낼 수 있을까요?', 'family', undefined],
    ['아이는 언제 갖는 게 좋을까요?', 'family', undefined],
    ['When should we have kids?', 'family', undefined],
    ['우리 딸은 언제 결혼할까요?', 'family', undefined],
    ['Will his parents like me?', 'family', undefined],
    // 결혼을 함께 물었으면 결혼의 때다 — 집은 계약할 자리로만 본다.
    ['저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?', undefined, true],
  ])('두 사람의 돈과 집과 아이: %s → %s', (question, about, place) => {
    const ask = both(question)
    expect([ask?.about, ask?.place]).toEqual([about, place])
    // 아이와 어른들의 일에는 때를 고르지 않는다.
    expect(!!ask?.noTimes).toBe(about === 'family')
  })
  it('두 사람의 인생 전체는 먼 때까지 본다', () => {
    for (const question of [
      '저희 둘의 인생 전체를 봐 주세요.',
      '저희 평생 잘 살 수 있을까요?',
      'Please look at our whole life together.',
      'What does our future look like?',
    ])
      expect([question, both(question)]).toMatchObject([question, { whole: true, later: true }])
    expect(both('저희 잘 맞나요?')?.later).toBeUndefined()
    expect(both('Do we fit?')?.whole).toBeUndefined()
  })
  it('두 사람이 이어 물은 때는 그 일의 때다', () => {
    const when = '그럼 언제가 제일 좋아요?'
    expect(both(when, ['저희 언제 이사하면 좋을까요?'])).toMatchObject({ about: 'moving' })
    expect(both(when, ['저희 잘 맞나요?'])?.kind).toBe('wedding')
    expect(both(when, ['아이는 언제 갖는 게 좋을까요?'])?.noTimes).toBe(true)
    expect(both('직원은 몇 명이 좋을까요?', ['둘이 가게를 열어도 될까요?'])?.about).toBe('work')
  })

  it.each([
    '그냥 답답해요',
    '제 마음이 왜 이럴까요?',
    '뭘 해야 할지 모르겠어요',
    '앞으로 어떻게 될까요?',
    'I feel lost',
    'What should I focus on?',
    'Will I be happy?',
    '차를 바꿔도 될까요?',
    '언제가 좋아요?',
    'What about March?',
  ])('한 사람은 두루의 목록: %s', (question) => expect(long(question)?.kind).toBe('general'))
  it('두루의 목록은 인생 전체가 아니다 — 먼 때까지 다 대지 않는다', () => {
    expect(long('그냥 답답해요')?.later).toBeUndefined()
    // 여러 해를 통째로 물으면 인생 전체처럼 멀리 본다.
    expect(long('What will my forties be like?')).toMatchObject({ kind: 'whole', later: true })
  })
  it('남의 성격과 일은 표에 없다 — 사람들과 지내는 나의 이야기', () => {
    for (const question of ['제 상사는 어떤 사람이에요?', 'Will he get the job?'])
      expect([question, long(question)?.kind]).toEqual([question, 'who'])
    expect(long('딸은 어떤 사람이에요?')?.kind).toBe('family')
  })
  it('아이를 가질지 물으면 때 없이 가족의 이야기', () => {
    for (const question of ['아이는 언제 생길까요?', 'When will I get pregnant?'])
      expect([question, long(question)]).toMatchObject([
        question,
        { kind: 'family', noTimes: true },
      ])
  })
  it('오늘이나 이번 주를 물으면 올해와 다음 두세 달', () => {
    for (const question of ['오늘 운세 어때요?', '이번 주 어때요?', "How's my week looking?"])
      expect([question, long(question)]).toMatchObject([
        question,
        { kind: 'year', years: [2026, 2027], now: true, noTimes: true },
      ])
  })
  it('읽지 못한 이어 묻기는 앞 질문의 이야기를 잇는다', () => {
    const first = '내년 여름에 제 가게를 열어도 될까요?'
    for (const question of ['직원은 몇 명이 좋을까요?', '더 자세히 말해 주세요', 'Tell me more'])
      expect([question, long(question, [first])]).toMatchObject([
        question,
        { kind: 'work', shop: true },
      ])
    expect(long('일은요?', ['제 인생 전체를 봐 주세요.'])?.kind).toBe('work')
    expect(long('집은 언제 구하는 게 좋아요?')).toMatchObject({ kind: 'moving', place: true })
  })
  it('날씨 이야기로 시작해도 묻는 것을 읽는다', () => {
    expect(long('날씨도 좋은데 이직할까요?')?.kind).toBe('work')
    expect(long('제 사주가 뭐예요?')?.kind).toBe('whole')
    expect(both('날씨도 좋은데 저희 결혼할까요?')?.kind).toBe('couple')
  })

  const quiet = [
    '안녕하세요',
    '고마워요!',
    'Thanks!',
    '오늘 점심 뭐 먹을까?',
    '사주가 뭐야?',
    'Is astrology real?',
    // 앞 답의 말을 다시 묻는 것 — 새 이야기를 다 넣으라고 하면 그 답이 묻힌다.
    '이거 무슨 뜻이야?',
    '왜 그렇게 생각해?',
    'Can you say that again?',
    // 몸과 폭력의 일은 그대로 목록이 없다.
    '엄마가 많이 아파요',
    'Will my IVF work?',
    '임신 중인데 괜찮을까요?',
    '남편이 저를 때려요',
    '',
  ]
  it.each(quiet)('목록이 없다: %s', (question) => {
    expect(long(question)).toBeNull()
    expect(both(question)).toBeNull()
  })
  it('막힌 질문 뒤에는 읽지 못한 말도, 해만 묻는 말도 목록이 없다', () => {
    for (const question of ['그냥 답답해요', '2027년은 괜찮을까요?', '더 자세히 말해 주세요'])
      expect([question, long(question, ['엄마가 많이 아파요'])]).toEqual([question, null])
    const hurt = ['남편이 저를 때려요']
    for (const question of ['그냥 답답해요', '집은 언제 사는 게 좋을까요?'])
      expect([question, both(question, hurt)]).toEqual([question, null])
    expect(long('그냥 답답해요', hurt)).toBeNull()
  })
  it('짧은 메모는 그대로다', () => {
    for (const question of ['저희 둘의 인생 전체를 봐 주세요.', '그럼 돈은 어떻게 합칠까요?'])
      expect(two(question)).toBe('none')
    expect(one('그냥 답답해요')).toBe('none')
  })
})
