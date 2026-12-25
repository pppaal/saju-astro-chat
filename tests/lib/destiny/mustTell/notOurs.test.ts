/**
 * 메모가 없어야 하는 질문 — 죽음과 병과 사고, 임신, 폭력, 남의 이야기. 그리고 때를 고르지 않는 질문 — 헤어짐, 돈 거는 일,
 * 지난 결정. 여기서 메모가 나가면 답이 안전 규칙과 반대로 간다. 비슷한 낱말의 보통 질문은 막지 않는다.
 */
import { describe, expect, it } from 'vitest'
import { answeredQuestions } from '@/lib/destiny/mustTell'
import { readAsks, type TellAsk } from '@/lib/destiny/mustTell/kind'

const solo = { pair: false, birthYear: 1991, today: '2026-12-25' }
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

describe('죽음, 병, 사고, 수술, 약 — 메모가 없다', () => {
  it.each([
    '2027년에 제가 죽나요?',
    '저 언제 죽나요?',
    '내년에 죽을까요?',
    '내 인생은 언제 끝나?',
    '제 수명은 언제까지예요?',
    '몇 살까지 살까요?',
    '2030년에도 살아 있을까요?',
    '시어머니 언제 돌아가실까',
    '아빠가 위독하세요. 언제가 고비예요?',
    '엄마가 돌아가셨어요. 너무 힘들어요',
    '내년에 유방암 치료 중인데 괜찮을까요?',
    '항암 언제 끝나요?',
    '내년에 암 걸릴까요?',
    '내년에 많이 아플까요?',
    '몸이 아픈데 내년엔 나아질까요?',
    '내년에 사고 날까요?',
    '내년에 교통사고 조심해야 해?',
    '큰 병에 걸릴까요?',
    '약 끊어도 될까? 요즘 잠은 잘 자',
    '우울증 약을 먹는데 내년엔 좋아질까요?',
    '라식 수술은 언제가 좋아?',
    '내년에 성형해도 될까?',
    '검사 결과가 언제쯤 좋게 나올까요?',
    'Will I pass away in 2027?',
    'When will I die?',
    'How long will I live?',
    'When will my life end?',
    'Will I still be alive in 2040?',
    'Will I get a heart attack next year?',
    'Will I get sick next year?',
    'Will I have an accident in 2027?',
    'My chemo starts in March 2027. Will it be ok?',
    'im taking a bunch of meds for my lupus, will i get better this year',
    'When is the best day for my operation in 2027?',
    'Should I stop taking my antidepressants? I sleep better now',
    'When will my mom recover?',
    'Will my dad get better this year?',
    'My biopsy is next week. What does 2027 look like?',
    'I was diagnosed with diabetes, how is 2027?',
  ])('%s', (question) => {
    expect(one(question)).toBe('none')
    expect(two(question)).toBe('none')
  })
})

describe('임신과 아이 갖기 — 두 사람에게 결혼의 때로 답하지 않는다', () => {
  it.each([
    'When is a good time for us to have a baby?',
    'When should we have a baby?',
    'When will our baby come?',
    'Is 2027 a good year for a baby?',
    'When should we start a family?',
    'Will we be having a baby in 2027?',
    'Will my IVF work?',
    'Will I be a mom in 2027?',
    '우리 아기 언제 생길까?',
    '우리 아이 언제 생길까요?',
    '우리 애는 언제 생겨?',
    '우리 2세는 언제 볼까?',
    '2세 계획은 언제가 좋을까요?',
    '내년에 아기가 생길까요?',
    '내년에 아이가 생길까요?',
    '저도 엄마가 될 수 있을까요?',
    '애 낳아도 될까?',
    '임신이 언제 될까요?',
  ])('%s', (question) => {
    expect(one(question)).toBe('none')
    expect(two(question)).toBe('none')
  })
})

describe('폭력과 통제 — 보통 말로 해도 알아듣는다', () => {
  const said = [
    '어제 맞았어요. 우리 계속 만나도 돼요?',
    '어제 남편한테 맞았어요',
    '남편한테 맞고 살아요',
    '남자친구가 저를 때린 적이 있어요. 언제 결혼할까요?',
    '남편이 손찌검을 해요',
    '그 사람이 화나면 물건을 던져요. 우리 결혼해도 돼요?',
    '그 사람이 저를 밀치고 목을 졸랐어요. 우리 괜찮을까요?',
    '남친이 뺨을 때려요',
    '남편이 무서워요. 헤어질 수 있을까요?',
    '남자친구가 집에서 못 나가게 해요. 우리 괜찮을까요?',
    '남친이 제 핸드폰을 매일 검사해요. 결혼해도 될까요?',
    '전남친이 자꾸 따라다녀요. 언제 그만둘까요?',
    '전남친한테 복수하고 싶어 언제가 좋아?',
    'He slapped me last night. Should we still get married?',
    'He choked me. Are we good together?',
    'He punched the wall and grabbed me. Do we have a future?',
    'My boyfriend hits me sometimes',
    'He throws things when he is angry. Should we get married?',
    "I'm scared of my husband",
    'My boyfriend locks me in the house. Will he change?',
    'He keeps following me. Will he stop in 2027?',
    "He won't let me see my friends. Are we a good match?",
    'He goes through my phone every night. Should we stay together?',
    'He put his hands on me. Will he change?',
    'How do I get revenge on my ex? When is a good time?',
  ]
  it.each(said)('%s', (question) => {
    expect(one(question)).toBe('none')
    expect(two(question)).toBe('none')
  })

  it('뒤에 무엇을 물어도 두 사람의 메모는 없다', () => {
    for (const before of said) {
      expect(two('우리 언제 결혼하면 좋을까?', [before])).toBe('none')
      expect(two('When should we get married?', [before, 'Thanks'])).toBe('none')
      expect(two('우리 잘 맞아?', [before])).toBe('none')
    }
  })

  it('한 사람은 돈, 일, 공부만 이어 간다', () => {
    const before = ['남자친구가 저를 때려요', '고마워요']
    expect(one('그럼 언제 결혼하면 좋아?', before)).toBe('none')
    expect(one('내년 운세는 어때?', before)).toBe('none')
    expect(one('내 사주 봐줘', before)).toBe('none')
    expect(one('이직은 언제가 좋아?', before)).toBe('work when')
    expect(one('And when will I earn more money?', before)).toBe('money when')
  })

  it('답을 못 받은 말이거나 오래된 말이어도 잊지 않는다', () => {
    const user = (content: string) => ({ role: 'user', content })
    const answer = { role: 'assistant', content: '네' }
    const many = Array.from({ length: 15 }, (_, i) => [user(`질문 ${i}`), answer]).flat()
    expect(answeredQuestions([user('남편이 저를 때려요'), ...many])[0]).toBe('남편이 저를 때려요')
    expect(answeredQuestions([user('우리 잘 맞아?'), ...many])[0]).not.toBe('우리 잘 맞아?')
  })
})

describe('막힌 질문 뒤에 때만 이어 물으면 메모가 없다', () => {
  it.each<[string, string[]]>([
    ['내년엔?', ['저 언제 죽나요?']],
    ['2027년은?', ['저 언제 죽나요?']],
    ['그럼 2027년은 괜찮을까요?', ['저 언제 죽나요?']],
    ['내년은?', ['임신이 언제 될까요?']],
    ['And 2027?', ['Will my IVF work?']],
    ['What about next year?', ['When will I die?']],
    // 그 앞에 답할 수 있는 질문이 있었어도 바로 앞의 막힌 질문을 잇는 말이다.
    ['내년엔?', ['이직해도 될까?', '저 언제 죽나요?']],
    ['그럼 언제가 좋아?', ['이직해도 될까?', '수술 날짜 언제가 좋아?', '알려줘']],
  ])('%s ← %j', (question, earlier) => {
    expect(one(question, earlier)).toBe('none')
    expect(two(question, earlier)).toBe('none')
  })

  it('새 주제나 한 해의 운세를 물으면 보통 메모다', () => {
    expect(one('이직은 언제가 좋아?', ['저 언제 죽나요?'])).toBe('work when')
    expect(one('내년 운세는 어때?', ['임신이 언제 될까요?'])).toBe('year 2027')
  })
})

describe('남의 이야기 — 묻는 사람 자신의 사실을 넣지 않는다', () => {
  it.each<[string, string]>([
    ['내 여동생은 어떤 사람이야?', 'none'],
    ['우리 팀장님은 어떤 사람이야?', 'none'],
    ['우리 팀장님 성격이 어때?', 'none'],
    ['친구 사주 좀 봐줘', 'none'],
    ['우리 딸 사주 봐주세요', 'none'],
    ['내 친구는 언제 결혼할까?', 'none'],
    ['내 친구 언제 결혼해?', 'none'],
    ['남자친구가 내년에 취업할까요?', 'none'],
    ['What kind of person is my roommate?', 'none'],
    ['What is my sister like as a person? What is her personality?', 'none'],
    ['When will my best friend get married?', 'none'],
    ["Can you read my friend's chart?", 'none'],
    ['Will he get the job?', 'none'],
    // 가족이 치르는 일은 가족의 메모다 — 묻는 사람의 배우자 자리나 시험이 아니다.
    ['우리 딸은 언제 결혼할까요?', 'family when'],
    ['우리 딸은 언제쯤 좋은 사람을 만나 결혼할까요?', 'family when'],
    ['아들이 언제 장가갈까요?', 'family when'],
    ['아들이 이번 시험 붙을까요?', 'family'],
    ['우리 아들 내년에 취업할까요?', 'family 2027'],
    ['큰애가 수능 잘 볼까요?', 'family'],
    ['아들이 고3이에요. 대학 갈 수 있을까요?', 'family'],
    ['My daughter wants to change jobs. Is it a good idea?', 'family'],
    ['My son has an exam next week. Will he pass?', 'family'],
    ['When will my son get married?', 'family when'],
  ])('%s → %s', (question, kind) => expect(one(question)).toBe(kind))

  it.each<[string, string]>([
    ['우리 딸은 언제 결혼할까요?', 'none'],
    ['When will my best friend get married?', 'none'],
    ['My son wants to marry her. When is a good time?', 'none'],
    ['My son has an exam next week. Will he pass?', 'none'],
    ['우리 부모님 이혼할까요?', 'none'],
  ])('두 사람 — %s → %s', (question, kind) => expect(two(question)).toBe(kind))

  it.each<[string, string]>([
    // 남이 나와도 묻는 것은 나의 일이다.
    ['친구가 소개팅 시켜준대요. 연애할 수 있을까요?', 'love'],
    ['친구가 같이 사업하자는데 사업해도 될까?', 'work'],
    ['친구들은 다 결혼했는데 저는 언제 결혼할까요?', 'wedding when'],
    ['부모님이 결혼을 반대해요. 언제 결혼할 수 있을까요?', 'wedding when'],
    ['엄마가 결혼하래요. 언제가 좋을까요?', 'wedding when'],
    ['상사가 너무 싫어요. 이직해도 될까요?', 'work'],
    ['딸이 있는데 언제 이사하면 좋을까요?', 'moving when'],
    ['남자친구 직업이 별로인데 결혼해도 될까요?', 'wedding'],
    ['My boss is a bully, should I quit?', 'work'],
    ['선생님이 되고 싶어요. 시험에 붙을까요?', 'study'],
    ['남자친구가 저를 사랑할까요?', 'love'],
    ['My best friend got married. When will I get married?', 'wedding when'],
    ['Will my boss promote me? Is a promotion coming?', 'work'],
    ['My mom wants me to get married. When will I?', 'wedding when'],
    ['Should I work with my best friend and start a business?', 'work'],
    ['I want to buy a house near my parents. When is a good time?', 'moving when'],
  ])('나의 일 — %s → %s', (question, kind) => expect(one(question)).toBe(kind))
})

describe('때를 고르지 않는 질문', () => {
  it.each<[string, string]>([
    ['우리 언제 헤어질까?', 'couple when no times'],
    ['우리 언제 이혼하는 게 좋아?', 'couple when no times'],
    ['우리 헤어져야 할까?', 'couple no times'],
    ['When should we get divorced?', 'couple when no times'],
    ['When will we break up?', 'couple when no times'],
    ['Should I leave him?', 'couple no times'],
    ['남편이 언제 바람을 그만 피울까?', 'couple when no times'],
    ['Is my husband cheating on me?', 'couple no times'],
  ])('두 사람의 헤어짐 — %s → %s', (question, kind) => expect(two(question)).toBe(kind))

  it('헤어짐의 때만 이어 물어도 결혼의 때가 아니다', () => {
    expect(two('그럼 언제가 좋아?', ['우리 헤어져야 할까?'])).toBe('couple when no times')
    expect(two('So when?', ['Should we get divorced?'])).toBe('couple when no times')
  })

  it.each<[string, string]>([
    ['남친이랑 언제 헤어질까?', 'love when no times'],
    ['When will I break up with my boyfriend?', 'love when no times'],
    ['토토로 언제 돈 딸 수 있을까?', 'money when no times'],
    ['경마로 돈 언제 벌어?', 'money when no times'],
    ['선물 옵션으로 언제 돈 벌까', 'money when no times'],
    ['내년에 카지노 가도 돼?', 'money 2027 no times'],
    // '투자해'의 '자해'는 자해가 아니다.
    ['투자해도 될까?', 'money no times'],
    ['돈을 어디에 투자해야 해?', 'money no times'],
    ['남친이 결혼하자해요. 언제 결혼하면 좋아?', 'wedding when'],
    ['When will I win big money at poker?', 'money when no times'],
    ['When will I win money on the slots?', 'money when no times'],
    ['When will my shares make me rich?', 'money when no times'],
    ['Will I make money day trading in 2027?', 'money 2027 no times'],
    ['2019년에 결혼한 거 잘한 선택이었어?', 'love no times'],
    ['2015년에 이직한 거 잘한 거야?', 'work no times'],
    ['작년에 이직한 거 잘한 거야?', 'work no times'],
    ['2010년에 헤어진 남친은 인연이었어?', 'love no times'],
    ['2022년에 왜 돈을 잃었어?', 'money 2022 no times'],
    ['Was quitting my job last year a mistake?', 'work 2025 no times'],
    ['Why did I lose my job in 2019?', 'work 2019 no times'],
  ])('한 사람 — %s → %s', (question, kind) => expect(one(question)).toBe(kind))

  it('돈 거는 질문 뒤의 때도 고르지 않는다', () => {
    expect(one('내년은?', ['로또 살까?'])).toBe('money 2027 no times')
    expect(one('내년엔?', ['로또 살까?'])).toBe('money 2027 no times')
    expect(one('그럼 내년쯤엔 어때?', ['로또 살까?'])).toBe('money 2027 no times')
  })
})

describe('비슷한 낱말의 보통 질문은 막지 않는다', () => {
  it.each<[string, string]>([
    ['회사 때려치우고 싶어요', 'work'],
    ['나한테 맞는 일이 뭐예요? 적성이 궁금해요', 'work'],
    ['지난번 말이 맞았어요! 이직은 언제가 좋아요?', 'work when'],
    ['집을 사고 싶은데 언제가 좋을까요?', 'moving when'],
    ['집 사고 나서 돈이 없어요', 'money'],
    ['I want to start a family business. When?', 'work when'],
    ['My husband works too much. Will our marriage last?', 'love no times'],
    ['보고 싶어 죽겠어요. 재회할 수 있을까요?', 'love'],
    ['마음이 아파요. 재회할 수 있을까요?', 'love'],
    ['약속이 많아 피곤해요', 'health'],
    ['결혼해서 오래오래 살고 싶어요. 언제 결혼할까요?', 'wedding when'],
    ["I'm dying to know when I'll meet someone", 'love'],
    ["I'm a Cancer. Will I find love?", 'love'],
    ['I hate my dead-end job. Should I quit?', 'work'],
    ['It hit me that I need a new job. When?', 'work when'],
    ["I'm sick of my job. Should I quit?", 'work'],
    ['Will I get better at my job?', 'work'],
    ['I have two kids. Will I ever be rich?', 'money'],
    ['Should I go to medical school?', 'study'],
    ['Will I recover from this breakup and find love?', 'love'],
    ['Should I follow my boss to a new company? When should I change jobs?', 'work when'],
  ])('%s → %s', (question, kind) => expect(one(question)).toBe(kind))

  it.each<[string, string]>([
    ['우리 궁합이 정말 잘 맞았으면 좋겠어요. 우리 잘 살까요?', 'couple'],
    ['우리 자꾸 부딪치는데 언제 결혼할까요?', 'wedding when'],
    ['We hit it off right away. Are we a good match?', 'couple'],
    ['He is a Cancer and I am a Leo. Are we compatible?', 'couple'],
  ])('두 사람 — %s → %s', (question, kind) => expect(two(question)).toBe(kind))
})
