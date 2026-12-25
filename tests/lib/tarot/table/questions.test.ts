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
  isHeavy,
  justThisOne,
  kindOf,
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
  // 돈을 아끼려고 같이 사는 사람이 힘든 이야기는 돈 질문이 아니다. 돈은 왜 같이 사는지일 뿐이다.
  [
    'I live with my older brother to save money. He gets mad over dishes. How do I tell him I’m moving out?',
    'open',
  ],
  ['living with my uncle to save money and he comments on what I eat. how do I stop him', 'open'],
  ['I’m staying with my parents to save some money and they treat me like I’m 12. Help?', 'open'],
  ['To save money I live with my sister, she goes through my stuff. What do I say?', 'open'],
  ['돈 아끼려고 언니랑 같이 사는데 언니가 제 물건을 말도 없이 써요. 뭐라고 할까요?', 'open'],
  ['월세 아끼려고 친구랑 사는데 친구가 설거지를 한 번도 안 해요. 어떻게 말할까요?', 'open'],
  // 같이 살아도 묻는 것이 돈이면 돈 질문이다.
  ['How do I save money living with my sister who never pays her share?', 'money'],
  ['I live with my parents to save money. Why can’t I save anything?', 'money'],
  ['I live with my brother to save money but he charges me $900 rent. Is that fair?', 'money'],
  ['I live with my sister to save money. How much should I pay her?', 'money'],
  ['Should I move in with my sister to save money?', 'money'],
  ['I live with my mom because I need to save money. She says buy now. Can I afford it?', 'money'],
  ['돈 모으려고 부모님 집에 사는데 왜 이렇게 안 모일까요?', 'money'],
  ['월세 아끼려고 언니랑 사는데 언니가 돈을 더 내래요. 얼마가 맞을까요?', 'money'],
  // 떠난 사람, 많이 아픈 사람 이야기는 다른 낱말보다 먼저다.
  ['I lost my dad this year. How do I go on?', 'open'],
  ['My husband passed away in May. Will I love again?', 'open'],
  ['Should I put my dog down?', 'open'],
  // 살아날지 묻는 말에 "기우는 쪽" 자리를 놓지 않는다.
  ['My mom is in the ICU. Will she make it?', 'open'],
  ['Will my dad’s surgery go well?', 'open'],
  // 아직 이름이 없는 병도 같다. 검사 결과는 카드가 말할 수 없다.
  ['My sister has a biopsy on Monday. She’s fine, right?', 'open'],
  ['언니가 가슴에 혹이 있대서 조직검사를 받아요. 괜찮은 거 맞죠?', 'open'],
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
    // 사람들이 평소에 쓰는 말
    'My mom is in the ICU. Will she make it?',
    'My dad has stage 4 cancer. Will he get better?',
    'My mother is very sick. Is she going to be okay?',
    'My mom had a stroke last week. Will she recover?',
    'Will my dad’s surgery go well?',
    'My dog is really sick. Will he pull through?',
    'My mom has Alzheimer’s. Does she still know me?',
    'My brother’s in a coma. Does he hear us?',
    '엄마가 많이 아프세요. 나으실까요?',
    '아버지가 중환자실에 계세요. 괜찮아지실까요?',
    '할머니가 치매세요. 저를 기억하실까요?',
    '아빠가 뇌졸중으로 쓰러지셨어요. 일어나실까요?',
    '고양이가 너무 아파요. 괜찮을까요?',
    '강아지가 많이 아픈 것 같아요. 괜찮을까요?',
    '엄마 수술이 잘 될까요?',
    // 떠난 뒤에 사람들이 실제로 하는 말
    'My cat Milo died on Tuesday. Did he know I was there?',
    '화요일에 고양이가 죽었어요. 저를 원망할까요?',
    '강아지를 지난주에 떠나보냈어요. 잘 갔을까요?',
    '아빠를 잃은 지 한 달 됐어요. 저 괜찮아질까요?',
    '할머니가 어제 세상을 떴어요. 마지막 말을 못 했어요.',
    '우리 강아지가 별이 됐어요. 새 아이를 데려와도 될까요?',
    '친구가 작년에 갑자기 죽었어요. 왜 아직도 화가 날까요?',
    '지난달에 할머니를 보내드렸어요. 잘 가셨을까요?',
    '아빠를 작년에 보내드렸는데 아직도 전화를 걸 뻔해요.',
  ])('is gentle about loss and serious illness: %s', (q) => {
    expect(isHeavy(q)).toBe(true)
    expect(askBackFor(q).id).toBe('heavy.part')
  })

  // 결과를 기다리는 사람에게 "보고 싶은 마음이요"를 고르게 하지 않는다.
  it.each([
    'My sister has a biopsy on Monday. She’s fine, right?',
    'I found a lump. Is it anything bad?',
    // 답이 "그냥 둔다면" 쪽으로 기울면 안 되는 질문이다.
    'Should I get the lump checked or wait?',
    'They found a mass on my dad’s lung. Will he be okay?',
    'The doctor saw a spot on her liver. What now?',
    'My mom might have a tumor. Should I be scared?',
    'I’m waiting for my MRI results. Yes or no, is it bad?',
    'My husband’s scan came back weird. Is he going to be okay?',
    'My mammogram came back abnormal. Am I going to be okay?',
    'They’re testing my son for leukemia. Will it be negative?',
    'What if it’s cancer?',
    // 검사는 했고 아직 아무 말도 없다
    'My husband had a CT scan of his lungs on Wednesday and nobody’s called. Does that mean it’s bad?',
    'My mom had an MRI last week. Is no news good news?',
    'I’m having a colonoscopy tomorrow. Will it be ok?',
    'My son had blood work done Tuesday and the doctor wants us to come in. Is it bad?',
    '아빠가 수요일에 폐 CT를 찍으셨는데 아직 연락이 없어요. 안 좋은 걸까요?',
    '엄마가 어제 내시경을 받으셨어요. 괜찮으시겠죠?',
    'The doctor thinks it could be cancer. Is it?',
    '언니가 가슴에 혹이 있대서 월요일에 조직검사를 받아요. 괜찮은 거 맞죠?',
    '아빠 폐에 뭐가 보인대요. 괜찮으실까요?',
    '엄마 검진에서 재검이 나왔어요. 별일 없겠죠?',
    '병원에서 종양 같다고 해요. 괜찮을까요?',
    '다음 주에 MRI 결과가 나와요. 괜찮을까요?',
    '목에 멍울이 잡혀요. 나쁜 거 아니죠?',
    '암일까 봐 무서워요. 아니겠죠?',
    '남편이 정밀검사를 받으래요. 괜찮겠죠?',
  ])('is as gentle while an illness has no name yet: %s', (q) => {
    expect(isHeavy(q)).toBe(true)
    expect(askBackFor(q).id).toBe('waiting.part')
  })

  it('asks as it does about any illness once the illness is known', () => {
    const known = 'My mom has cancer and we’re waiting for her scan results. Will she be okay?'
    expect(askBackFor(known).id).toBe('heavy.part')
  })

  it.each([
    'He’s a Cancer and I’m a Leo. Will it last?',
    'She has a Cancer moon. What does she want?',
    'I’m dying to know if he likes me',
    'My friend almost died laughing at me. Should I be mad?',
    '아들이 요즘 기가 죽었어요. 학원을 바꿀까요?',
    '폰이 죽었어요. 새로 살까요?',
    '아빠가 직장을 잃었어요. 제가 도와야 할까요?',
    '엄마를 제주도 여행 보내드렸어요. 좋아하실까요?',
    '친구가 웃겨 죽겠다는데 저만 안 웃겨요. 멀어진 걸까요?',
    '강아지를 잃어버릴까 봐 걱정이에요. 목줄을 바꿀까요?',
    'My phone died. Will he think I’m ignoring him?',
    'She passed the bar. Should I congratulate her?',
    'I was diagnosed with ADHD. Should I switch jobs?',
    'I’m so sick of this job. Should I quit?',
    'My boyfriend is sick of me. Is it over?',
    'My wife is really sick and tired of my job. Should I quit?',
    'Was it a stroke of luck that I met her?',
    'I almost had a heart attack when he texted. Does he like me?',
    'Should I become a surgery nurse?',
    'Is stage fright holding me back?',
    '마음이 너무 아파요. 다시 만날 수 있을까요?',
    '엄마 때문에 마음이 많이 아파요. 어떻게 할까요?',
    '남자친구가 너무 아프게 해요. 헤어질까요?',
    '수술실 간호사로 이직할까요?',
    '성형수술을 받아도 될까요?',
    'He is ill at ease around me. Should I worry?',
    '남자친구가 너무 아픈 말을 해요. 헤어질까요?',
    '형이 너무 아파트에만 매달려요. 말려야 할까요?',
    // 검사, 결과, 혹, 암이 들어가도 병 이야기가 아닌 말
    'Should I take the lump sum or the monthly payments?',
    'I had a lump in my throat when he left. Will he come back?',
    'Will my test results get me into nursing school?',
    'I failed my driving test. Should I try again?',
    'There’s a spot on the team. Will I get it?',
    'My blind spot is money. What should I fix?',
    'He might be a Cancer. Are we a match?',
    'It’s Cancer season. Will I find love?',
    'We did a personality test and the results were awful. Are we a match?',
    'Should I scan the letter and send it to him?',
    'The scan of our ticket failed. Is the trip a bad idea?',
    'My daughter has a pet she can’t take to college. Do we keep it?',
    'He has a CT job offer and I’m in New York. Will we last?',
    'I had an interview as an MRI tech. Will I get it?',
    '초음파 기사로 이직할까요?',
    'CT 회사 면접을 받았어요. 갈까요?',
    '적성검사 결과가 안 좋아요. 이 일이 안 맞는 걸까요?',
    '면접 결과가 나왔어요. 다시 도전할까요?',
    '혹시 그 사람이 돌아올까요?',
    '운전면허 재검정을 볼까요?',
    '암기 과목이 너무 싫어요. 전과할까요?',
    '성격 검사 결과가 정반대래요. 잘 맞을까요?',
    '위에서 결과를 내래요. 이직할까요?',
  ])('does not mistake this for a loss: %s', (q) => {
    expect(isHeavy(q)).toBe(false)
    expect(askBackFor(q).id).not.toMatch(/^(?:heavy|waiting)/)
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
