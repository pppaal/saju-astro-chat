import { describe, expect, it } from 'vitest'
import {
  ackFor,
  allAskBacks,
  askBackFor,
  OWN_ACK,
  OWN_LABEL,
  SKIP_ACK,
  SKIP_LABEL,
  toldInWords,
} from '@/lib/tarot/table/askBack'
import { seatsFor } from '@/lib/tarot/table/seats'
import {
  justThisOne,
  kindOf,
  topicOf,
  twoQuestionsIn,
  type QuestionKind,
} from '@/lib/tarot/table/topic'
import type { Pair } from '@/lib/tarot/table/types'

const KINDS: ReadonlyArray<readonly [string, QuestionKind]> = [
  ['Should I stay in this job or start looking?', 'stayOrGo'],
  ['Is it time to quit?', 'stayOrGo'],
  ['이 회사 계속 다닐까 이직할까', 'stayOrGo'],
  ['Will I get the promotion?', 'work'],
  ['면접 잘 볼 수 있을까요?', 'work'],
  ['Will my ex reach out?', 'love'],
  ['Does he still think about me?', 'love'],
  ['헤어진 남자친구한테 연락이 올까?', 'love'],
  ['Will I meet someone this year?', 'single'],
  ['새로운 인연을 만날 수 있을까요?', 'single'],
  ['Why does money always feel tight?', 'money'],
  ['돈이 왜 이렇게 안 모일까', 'money'],
  ['Should I move to Chicago?', 'choice'],
  ['서울이 나을까 아니면 부산이 나을까', 'choice'],
  ['이사 가도 될까요?', 'choice'],
  ['Will things get easier?', 'outcome'],
  ['Will I pass the exam?', 'outcome'],
  ['Will it work out with this person?', 'love'],
  ['How can I save more?', 'money'],
  ['What should I focus on this month?', 'open'],
  ['Tell me something I need to hear', 'open'],
  ['', 'open'],
  // 연인이 아닌 사람이나 반려동물 이야기에 "두 분은 어떤 사이예요? 헤어졌어요" 라고 물으면 안 된다.
  ['My dad and I don’t talk. Should I call him?', 'choice'],
  ['Does my mom love me?', 'open'],
  ['Will my dog be okay? She’s old', 'outcome'],
  ['Is my best friend mad at me? She won’t answer', 'outcome'],
  ['My boss hates me. Is he going to fire me?', 'work'],
  ['엄마랑 화해할 수 있을까?', 'outcome'],
  ['친구가 연락이 없는데 걔는 왜 그럴까?', 'open'],
  ['I’m in love with my best friend. Does he know?', 'love'],
  ['My parents don’t like my girlfriend. Should I break up?', 'love'],
  ['남자친구랑 잘 될까요?', 'love'],
  ['오빠가 나를 좋아할까?', 'love'],
  // 사랑 낱말처럼 보이지만 아닌 말
  ['I’d love to know if I’ll get the job', 'work'],
  ['I love my job but the pay is bad. Should I stay?', 'stayOrGo'],
  ['Should I trust my business partner?', 'choice'],
  ['What’s the best date to launch my shop?', 'open'],
  ['How do I love myself more?', 'open'],
  // 두 갈래처럼 보이지만 아닌 말
  ['How do I tell my parents I’m gay?', 'open'],
  ['Will I pass my driving test, yes or no?', 'outcome'],
  ['Will I get the apartment or not?', 'outcome'],
  ['Should I move? How do I even decide?', 'choice'],
  // 상대가 없는 사랑 질문에는 "둘 사이" 자리를 쓰지 않는다.
  ['When will I get married?', 'single'],
  ['내년에 결혼할 수 있을까요?', 'single'],
  ['Who is my soulmate?', 'single'],
  ['Is he my soulmate?', 'love'],
  ['Will I find love this year?', 'single'],
  ['올해 연애할 수 있을까?', 'single'],
  ['Is my marriage over?', 'love'],
  ['I have a date on Friday. How will it go?', 'love'],
  ['Will we get back together?', 'love'],
  ['Why am I always broke?', 'money'],
  // 떠난 사람, 많이 아픈 사람 이야기는 다른 낱말보다 먼저다.
  ['I lost my dad this year. How do I go on?', 'open'],
  ['My husband passed away in May. Will I love again?', 'open'],
  ['Should I put my dog down?', 'open'],
]

const SAMPLES = KINDS.map(([q]) => q)
const hangul = /[가-힣]/

function expectPair(pair: Pair) {
  expect(pair.en.trim()).toBe(pair.en)
  expect(pair.en).not.toBe('')
  expect(pair.en).not.toMatch(hangul)
  expect(pair.ko).toMatch(hangul)
}

describe('what kind of question it is', () => {
  it.each(KINDS)('%s → %s', (question, kind) => {
    expect(kindOf(question)).toBe(kind)
  })

  it('gives every kind one of the five topics', () => {
    const topics = SAMPLES.map(topicOf)
    expect(new Set(topics)).toEqual(new Set(['work', 'love', 'money', 'choice', 'general']))
  })
})

describe('two questions in one message', () => {
  it('splits only when there really are two', () => {
    expect(twoQuestionsIn('Will he text me? And should I quit my job?')).toEqual([
      'Will he text me?',
      'Should I quit my job?',
    ])
    expect(twoQuestionsIn('이직해도 될까요? 그리고 남자친구랑 잘 될까요?')).toEqual([
      '이직해도 될까요?',
      '남자친구랑 잘 될까요?',
    ])
    expect(twoQuestionsIn('Should I quit my job and will I find another one')).not.toBeNull()
  })

  it.each([
    'Should I stay in this job or start looking?',
    'Will he text me??',
    'Really? Will he text me?',
    '정말? 연락이 올까?',
    'I moved and started over. What should I hear?',
    // 앞의 질문에 기대는 말은 다른 질문이 아니다.
    'Should I stay? Or should I go?',
    'Is he losing interest? What should I do?',
    'Should I move to Austin? I have an offer there. Is it worth it?',
    'Is it time? Should I quit my job?',
    'Will I get into grad school? And how do I pay for it?',
    'Is he my soulmate? Yes or no?',
    '남을까? 아니면 떠날까?',
    '그 사람이 멀어진 걸까? 어떻게 해야 할까?',
    '',
  ])('leaves one question alone: %s', (q) => {
    expect(twoQuestionsIn(q)).toBeNull()
  })

  it('keeps an either-or together when a second question follows', () => {
    expect(twoQuestionsIn('Should I stay? Or should I go? Will he text me?')).toEqual([
      'Should I stay? Or should I go?',
      'Will he text me?',
    ])
  })

  it('offers only the questions, and keeps the story for whichever is picked', () => {
    const q = 'He stopped texting me. Does he still care? I also hate my job. Should I quit?'
    expect(twoQuestionsIn(q)).toEqual(['Does he still care?', 'Should I quit?'])
    expect(justThisOne(q, 0)).toBe('He stopped texting me. I also hate my job. Does he still care?')
    expect(justThisOne(q, 1)).toBe('He stopped texting me. I also hate my job. Should I quit?')
    expect(justThisOne('Should I quit my job and will I find another one', 1)).toBe(
      'Will I find another one?'
    )
    expect(justThisOne('Will he text me?', 1)).toBe('Will he text me?')
  })
})

describe('seatsFor', () => {
  it('gives as many different seats as cards, in both languages, every time the same', () => {
    for (const q of SAMPLES) {
      for (const n of [1, 2, 3, 4, 5, 6, 7]) {
        const seats = seatsFor(q, n)
        expect(seats).toHaveLength(n)
        expect(new Set(seats.map((s) => s.id)).size).toBe(n)
        expect(new Set(seats.map((s) => s.name.en)).size).toBe(n)
        expect(new Set(seats.map((s) => s.name.ko)).size).toBe(n)
        seats.forEach((s) => [s.name, s.pick].forEach(expectPair))
        expect(seatsFor(q, n)).toEqual(seats)
      }
    }
  })

  it('answers the question that was asked', () => {
    const names = (q: string, n: number) => seatsFor(q, n).map((s) => s.name.en)
    expect(names('Should I stay in this job or start looking?', 3)).toEqual([
      'If you stay',
      'If you look',
      'What tips it',
    ])
    expect(names('Should I stay in this job or start looking?', 1)).toEqual(['What tips it'])
    expect(names('Will my ex reach out?', 2)).toEqual(['Your side', 'What helps now'])
  })

  // 카드는 서버가 뽑는다. "당신이 고른 카드"라고 말하면 거짓말이 된다.
  it('never says the person chose the card', () => {
    for (const q of SAMPLES) {
      for (const s of seatsFor(q, 7)) expect(s.pick.en).not.toMatch(/you (?:chose|picked)/i)
    }
  })

  it('survives odd counts', () => {
    expect(seatsFor('x', 0)).toHaveLength(1)
    expect(seatsFor('x', NaN)).toHaveLength(1)
    expect(seatsFor('x', 99)).toHaveLength(7)
  })
})

describe('askBackFor', () => {
  it('always has 3 to 4 short answers in both languages, and unique ids', () => {
    expect(new Set(allAskBacks.map((a) => a.id)).size).toBe(allAskBacks.length)
    for (const back of allAskBacks) {
      expectPair(back.question)
      expect(back.options.length).toBeGreaterThanOrEqual(3)
      expect(back.options.length).toBeLessThanOrEqual(4)
      expect(new Set(back.options.map((o) => o.id)).size).toBe(back.options.length)
      for (const o of back.options) {
        expectPair(o.label)
        expectPair(o.ack)
        expect(o.label.en.length).toBeLessThanOrEqual(32)
      }
    }
    ;[SKIP_LABEL, SKIP_ACK, OWN_LABEL, OWN_ACK].forEach(expectPair)
  })

  it('does not ask what the question already told us', () => {
    expect(askBackFor('Does he like me?').id).toBe('love.stand')
    expect(askBackFor('Will my ex reach out?').id).toBe('love.want')
    expect(askBackFor('Why does money always feel tight?').id).toBe('money.first')
    expect(askBackFor('Should I take the loan or save?').id).not.toMatch(/^love/)
    expect(askBackFor('').id).toBe('open.today')
  })

  // "아빠가 돌아가셨어요"에 "어느 쪽으로 기울어요?"라고 되물으면 안 된다.
  it.each([
    'I lost my dad this year. How do I go on?',
    'My grandma passed last month. Is she at peace?',
    'Should I put my dog down?',
    'My mom has cancer. Will she be okay?',
    '엄마가 작년에 돌아가셨어요. 잘 계실까요?',
    '강아지를 안락사 시켜야 할까요?',
  ])('is gentle about loss and serious illness: %s', (q) => {
    expect(askBackFor(q).id).toBe('heavy.part')
  })

  it.each([
    'He’s a Cancer and I’m a Leo. Will it last?',
    'She has a Cancer moon. What does she want?',
    'I’m dying to know if he likes me',
    'My phone died. Will he think I’m ignoring him?',
    'She passed the bar. Should I congratulate her?',
    'I was diagnosed with ADHD. Should I switch jobs?',
  ])('does not mistake this for a loss: %s', (q) => {
    expect(askBackFor(q).id).not.toBe('heavy.part')
  })

  it.each([
    ['When will I get married?', 'love.someone'],
    ['How’s my love life looking?', 'love.someone'],
    ['Will I ever find someone?', 'single.hard'],
    ['Should I text my ex on Christmas?', 'choice.lean'],
    ['Should I move in with my boyfriend?', 'choice.lean'],
    ['Should I leave my husband?', 'stayOrGo.lean'],
    ['Should I stay? Or should I go?', 'stayOrGo.lean'],
    ['Will we get back together?', 'love.want'],
    ['How do I get over him?', 'love.want'],
    ['We’ve been talking for 3 months. Is he serious?', 'love.want'],
    ['Should I text him first?', 'love.stand'],
  ])('%s → %s', (q, id) => {
    expect(askBackFor(q).id).toBe(id)
  })

  it('turns the answer into words for the reader', () => {
    const askId = 'stayOrGo.lean'
    expect(toldInWords({ kind: 'option', askId, optionId: 'go' }, 'en')).toEqual({
      asked: 'If nobody else had a say, which way would you lean?',
      told: 'I’d go',
    })
    expect(toldInWords({ kind: 'own', askId, text: '  my mom is ill ' }, 'ko')?.told).toBe(
      'my mom is ill'
    )
    expect(toldInWords({ kind: 'skip', askId }, 'en')).toBeNull()
    expect(toldInWords({ kind: 'option', askId, optionId: 'nope' }, 'en')).toBeNull()
    expect(toldInWords(null, 'en')).toBeNull()
    expect(ackFor({ kind: 'option', askId, optionId: 'go' }).en).toMatch(/^You’d go/)
    expect(ackFor(null)).toEqual(SKIP_ACK)
  })
})
