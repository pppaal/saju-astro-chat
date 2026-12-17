/**
 * chatReplyLang — 채팅 답 언어(owner 2026-12-17: "채팅에서 한국말로 물어보면 한국말로 대답, 제한 없음").
 *
 * 사이트는 영어 전용(KO_ENABLED=false) 그대로다. 채팅 답만 사용자의 마지막 메시지 언어를 따른다:
 *  - 한글 → lang 'ko'
 *  - 영어·한국어 외 언어 → lang 'en' + mirrorUserLanguage
 *  - 영어(또는 판단 불가) → fallback 그대로(예전 동작)
 */

import { describe, it, expect } from 'vitest'
import { chatReplyLang, enabledLocale, KO_ENABLED } from '@/i18n/localeSwitch'
import tarotDeck from '@/lib/tarot/data'
import { buildClarifierUserMessage } from '@/lib/tarot/drawClarifierCard'

const KO = { lang: 'ko', mirrorUserLanguage: false }
const MIRROR = { lang: 'en', mirrorUserLanguage: true }
const EN = { lang: 'en', mirrorUserLanguage: false }

describe('chatReplyLang — Korean questions get Korean replies while the site stays EN-only', () => {
  it('the site switch is untouched', () => {
    expect(KO_ENABLED).toBe(false)
    expect(enabledLocale('ko', 'ko')).toBe('en')
  })

  it.each([
    '올해 이직해도 될까요?',
    '우리 둘 궁합 어때요? 결혼해도 괜찮을까요?',
    '2027년 연애운은?',
    'ㅋㅋ 이직?',
    '올해 庚金 운이 어때요',
    '네',
    '응',
    '이번 달 career 운 어때요?',
  ])('Hangul question %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
    // fallback 과 무관 — 한글이면 늘 ko.
    expect(chatReplyLang(text, 'ko')).toEqual(KO)
  })

  it.each([
    'Should I change jobs this year?',
    'What about my love life in 2027?',
    'Is May a good month to sign a contract?',
    'Is 이직 good this year?',
    'I love 김치',
    'What does 甲子 mean?',
    'Should I update my résumé?',
    'Should I move to Los Angeles?',
    'Café tomorrow?',
    'ok',
    'thanks!',
    'gracias',
    'ㅋㅋㅋ',
    '2027?',
    '',
  ])('English or undecidable %j → fallback unchanged', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
    expect(chatReplyLang(text, 'ko')).toEqual({ lang: 'ko', mirrorUserLanguage: false })
  })

  it.each([
    '今年転職してもいいですか？',
    '我今年适合换工作吗？',
    'Стоит ли мне менять работу в этом году?',
    '¿Debo cambiar de trabajo este año?',
    'Hola, cómo estás?',
    "Bonjour, est-ce que je vais trouver l'amour cette année ?",
    'Wie sieht meine Liebe dieses Jahr aus?',
    'Vou conseguir um emprego novo este ano?',
    'Apakah tahun ini bagus untuk saya pindah kerja?',
    'Năm nay tôi có nên đổi việc không?',
    'Bu yıl iş değiştirmeli miyim?',
  ])('other language %j → EN prompt + reply in that language', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(MIRROR)
    expect(chatReplyLang(text, 'ko')).toEqual(MIRROR)
  })

  it.each([
    // 영어 차트 용어를 섞은 한국어 문장 — 글자 비율은 30% 밑이지만 낱말 절반 넘게 한글(조사 포함).
    '내 sun sign이 Taurus고 moon이 Scorpio인데 연애는?',
    'Saturn return이 언제야?',
    'MBTI랑 사주 중에 뭐가 더 맞아?',
    'Venus retrograde 때 고백해도 돼?',
  ])('Korean sentence with English chart terms %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  // 영어 전용 화면의 용어(행성·별자리·사주 용어 영문 표기·카드 이름)를 그대로 쓴 짧은 한국어 질문.
  // 라틴 글자가 많아 글자 비율로는 한국어가 아니지만, 문장 틀(의문사·어미)이 한국어다.
  const KOREAN_WITH_UI_TERMS = [
    'Saturn return 언제?',
    'Saturn return 언제야?',
    'Mercury retrograde 언제 끝나?',
    'North Node 의미?',
    'Midheaven 뭐야',
    'Luck Pillar 언제 바뀌어?',
    'Day Master 뭐야?',
    'Venus retrograde 조심해야 돼?',
    'Jupiter transit 좋은 거야?',
    'Ten Gods 설명해줘',
    'Google 이직?',
    'Solar return 언제?',
    'Moon sign 뭐야?',
    'Rising sign 의미',
    'Seven Killings 뭐야?',
    'Big Three 알려줘',
    'Pluto square 무서워?',
    'Venus in Scorpio 연애 스타일?',
    'Mars return 언제?',
    'Eclipse season 조심?',
  ]

  it.each(KOREAN_WITH_UI_TERMS)('Korean question reusing English UI terms %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  it.each([
    // 화면 용어 안의 전치사·관사(in · of · the · and)와 주제 명사는 영어 틀로 치지 않는다.
    'Venus in Scorpio 뭐야?',
    'Part of Fortune 뭐야?',
    'Ten of Cups 의미?',
    'The Tower 무슨 뜻이야?',
    'Career house 의미?',
    'Chart ruler 뭐야?',
    'Sun and Moon 궁합 어때?',
    'My Saturn return 언제야?',
    'Saturn return 왜?',
    '이번 달 Mercury retrograde?',
    'Saturn return 언제 ㅋㅋ',
    "'Saturn return'이 뭐야?",
    "그 사람이 '바빠'라고 했는데 무슨 뜻이야?",
  ])('more Korean-framed mixed questions %j → ko', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(KO)
  })

  // 영어 화면의 이름표 — 사주 일간("Yang Fire" · "Yang Earth Day Master"), 지지·로마자 이름("Ja-O" ·
  // "Yang Mi-ra"), 노드 계산 방식("Mean Node"), 달 이름("May"), 화면 이름("Your 2027 Calendar" ·
  // "My Day Master") — 에 든 낱말은 영어(·다른 언어) 문장 틀이 아니다. 묻는 낱말("의미?" · "운세?")로
  // 끝나는 짧은 질문도 한국어다.
  const KOREAN_WITH_CHART_LABELS = [
    'Yang Fire 성격?',
    'Yang Earth Day Master 의미?',
    'Day Master Yang Wood 뜻?',
    'Yang Metal 장점?',
    'Yang Water 직업?',
    'Yang Fire Day Master 연애?',
    'Yang Fire Yang Wood 궁합?',
    'Yin Fire 성격?',
    'Yin Water Day Master 의미?',
    'Byeong · Yang Fire 성격?',
    'Ja-O clash 뭐야?',
    'Ja Mi 의미?',
    'Yang Mi-ra 궁합?',
    'Sim Eun-ji 궁합?',
    'Ma Dong-seok 궁합?',
    'Mean Node 의미?',
    'Mean Lilith 뜻?',
    'May 운세?',
    'May 2027 운세?',
    'next May 운세?',
    'Your 2027 Calendar 의미?',
    'My Day Master 의미?',
    'This Week 운세?',
    'my chart 의미?',
    'this week 운세?',
    'my chart 는?',
  ]

  it.each(KOREAN_WITH_CHART_LABELS)(
    'Korean question with an English chart label %j → ko, fresh, after English and in a Korean chat',
    (text) => {
      expect(chatReplyLang(text, 'en')).toEqual(KO)
      expect(chatReplyLang(text, 'en', ['Should I change jobs this year?'])).toEqual(KO)
      expect(chatReplyLang(text, 'en', ['올해 이직해도 될까요?'])).toEqual(KO)
    }
  )

  it.each([
    'May I ask about 사주?',
    'What does Yang Fire mean for 이직?',
    'Is Yang Fire good for 이직?',
    'My crush 민준?',
    'Tell me about my 운세',
    'What is my 운세?',
    'Is Mean Node better than True Node for 사주?',
  ])('an English sentence with a chart label or a Korean word %j → fallback', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
  })

  it('a Spanish sentence with a Korean term still mirrors (two Spanish words, not a romanization)', () => {
    expect(chatReplyLang('Que significa 사주 para mi?', 'en')).toEqual(MIRROR)
  })

  const ENGLISH_QUOTING_KOREAN = [
    'What does 사주 mean?',
    'Is 이직 good this year?',
    'Explain 대운 and 세운 please',
    'Explain 대운 and 세운',
    'Explain 대운',
    'My 일간 is 갑목, what does 갑목 mean?',
    'How is my 2026 운세?',
    'Is 민준 the one for me?',
    'Thank you 선생님',
    'I love 김치',
    'Compare 사주 vs astrology',
    'Translate 사랑해',
    // 따옴표로 인용한 한국어 — 인용 밖 문장으로 본다.
    "My bf texted me '오늘 바빠서 연락 못해' what does this mean for us?",
    "He said '오늘 바빠서 연락 못해'",
    'My bf said “오늘은 못 만나” — is he losing interest?',
    "Translate '사랑해' please",
  ]

  it.each(ENGLISH_QUOTING_KOREAN)('English sentence quoting Korean %j → fallback', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
  })

  // 영어 전용 화면의 문장을 붙여 넣고 한국어로 묻거나, 한국어로 답해 달라고 하거나, 한국어로 말을 꺼낸 뒤
  // 영어로 물은 메시지 — 사용자는 한국어로 묻고 있다. 처음 메시지든 영어 대화 중이든 한국어.
  const ENGLISH_LINE_THEN_KOREAN = [
    'Explain this in Korean please. 한국어로 답해줘',
    'Can you explain that again? 한국어로 설명해줘',
    'what does "Seven Killings" mean? 한국말로 설명해줘',
    'Your chart says you should avoid big decisions this month 이게 무슨 뜻이에요?',
    'It says my Day Master is Yang Fire. 이게 좋은 거예요?',
    '영어 잘 못해요. what is my day master?',
    '영어 잘 못해요 ㅠㅠ what is my day master?',
    'Hi, 저는 한국 사람이에요, what is my day master?',
    'The Lovers card says I need to choose. 이게 무슨 뜻이에요?',
    'this month is a good time to sign 이 말이 무슨 뜻이야?',
    'I am Korean, 한국어로 해주세요',
    'Why did you answer in English? 한국말로 해줘',
    // 영어로 한국어 답을 부탁해도 한국어.
    'Explain this in Korean please.',
    'Can you answer in Korean?',
    'Korean please',
  ]

  it.each(ENGLISH_LINE_THEN_KOREAN)(
    'English line + Korean question or a request for Korean %j → ko, fresh or after English turns',
    (text) => {
      expect(chatReplyLang(text, 'en')).toEqual(KO)
      expect(chatReplyLang(text, 'en', ['Should I change jobs this year?'])).toEqual(KO)
    }
  )

  // 영어 전치사 + 한글 이름·낱말인 짧은 영어 질문 — 영어 대화에선 영어, 한국어 대화에선 한국어(앞 메시지가
  // 동점을 가른다), 첫 메시지면 fallback.
  const ENGLISH_PREPOSITION_NAME = [
    'Future with 지훈?',
    'Career with 삼성?',
    'Love life with 민지?',
    'Saturn return for 민준?',
    'Thoughts on 지훈?',
    'Any luck with 하은?',
    'Marriage to 수진 in 2027?',
    'Compatibility with 서연?',
  ]

  it.each(ENGLISH_PREPOSITION_NAME)(
    'English question with a preposition before a Korean name %j → follows the chat',
    (text) => {
      expect(chatReplyLang(text, 'en')).toEqual(EN)
      expect(chatReplyLang(text, 'en', ['Should I change jobs this year?'])).toEqual(EN)
      expect(chatReplyLang(text, 'en', ['올해 이직해도 될까요?'])).toEqual(KO)
    }
  )

  it.each(['Compatibility with 남친 어때?', 'Career with 삼성 어때요?'])(
    'a Korean question that happens to have a preposition %j → ko',
    (text) => {
      expect(chatReplyLang(text, 'en', ['Should I change jobs this year?'])).toEqual(KO)
    }
  )

  it.each([
    // 한글 낱말이 이어져도 영어 문장 가운데 있거나 어미로 끝나지 않으면 한국어 절이 아니다.
    'What does 보고 싶어요 mean?',
    'Is 김 민준 the one for me?',
    'What about 김 민지?',
    'Tell me about 대운 세운',
    'What is Day Master in Korean?',
    'Can you speak Korean?',
  ])('an English sentence with Korean words %j → fallback', (text) => {
    expect(chatReplyLang(text, 'en')).toEqual(EN)
  })

  describe('an explicit request for English wins, even inside a Korean chat', () => {
    const KO_Q = '올해 이직해도 될까요?'

    it.each([
      'Can you answer in English please? What is my 대운?',
      'Please reply in English. Is 2027 good for 결혼?',
      "I'm not good at Korean, please answer in English",
      '영어로 답해줘',
      '영어로 대답해 주세요',
      '영어로 부탁해요',
      '한국어로 하지 말고 영어로 해줘',
      '영어로 답변해줘',
      '영어로 알려줘',
      '영어로 써줘',
      '영어로 번역해줘',
      '영어로 대답해',
    ])('%j → en', (text) => {
      expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(EN)
      // 직접 요청은 fallback 이 아니라 영어다.
      expect(chatReplyLang(text, 'ko', [KO_Q])).toEqual(EN)
      // 뒤따르는 맞장구도 그 요청을 따른다.
      expect(chatReplyLang('ㅠㅠ', 'en', [KO_Q, text])).toEqual(EN)
    })

    it.each([
      '왜 영어로 답해?',
      '왜 영어로 대답해요? 한국어로 해주세요',
      'Day Master 영어로 뭐야?',
      '왜 영어로 대답해',
      '왜 자꾸 영어로 대답해?',
    ])('a Korean complaint or question about English %j is not a request → ko', (text) => {
      expect(chatReplyLang(text, 'en')).toEqual(KO)
    })

    it('an English complaint is not a request — it is just an English message', () => {
      expect(chatReplyLang('Why do you answer in English?', 'ko')).toEqual({
        lang: 'ko',
        mirrorUserLanguage: false,
      })
      expect(chatReplyLang("Don't reply in Korean", 'en')).toEqual(EN)
    })
  })

  it('a Spanish sentence quoting a Korean term still mirrors the user language', () => {
    expect(chatReplyLang('¿Qué significa 사주?', 'en')).toEqual(MIRROR)
  })

  describe('Hangul-containing message judged English → the latest decidable earlier message breaks the tie', () => {
    const KO_Q = '올해 이직해도 될까요?'
    const EN_Q = 'Should I change jobs this year?'
    const JA_Q = '今年転職してもいいですか？'

    it.each(ENGLISH_QUOTING_KOREAN)('%j inside a Korean chat stays Korean', (text) => {
      expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
      // 바로 앞이 영어면 영어 — 가장 최근의 판단 가능한 메시지가 정한다.
      expect(chatReplyLang(text, 'en', [KO_Q, EN_Q])).toEqual(EN)
      // 앞도 한글 섞인 영어면 더 앞을 본다.
      expect(chatReplyLang(text, 'en', [KO_Q, 'Is 이직 good this year?', 'ㅠㅠ'])).toEqual(KO)
      // 앞이 다른 언어면 영어(한글 섞인 메시지는 그 언어도 아니다).
      expect(chatReplyLang(text, 'en', [JA_Q])).toEqual(EN)
    })

    it('a message with no Hangul never borrows Korean from history', () => {
      expect(chatReplyLang(EN_Q, 'en', [KO_Q])).toEqual(EN)
      expect(chatReplyLang('Thanks', 'en', [KO_Q])).toEqual(EN)
    })

    it('mid-conversation: KO question → assistant → mixed follow-up keeps Korean', () => {
      for (const text of KOREAN_WITH_UI_TERMS) {
        expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
        // 영어 대화 중에도 한국어 틀 질문이면 한국어 — 마지막 메시지가 정한다.
        expect(chatReplyLang(text, 'en', [EN_Q])).toEqual(KO)
      }
    })
  })

  describe('undecidable latest message → look back at earlier user messages', () => {
    const KO_Q = '올해 이직해도 될까요?'
    const EN_Q = 'Should I change jobs this year?'
    const JA_Q = '今年転職してもいいですか？'

    it.each(['ㅠㅠ', 'ㅇㅇ', '??', '1', '🙏', 'ok', 'yes', 'lol', 'hola'])(
      '%j in a Korean chat stays Korean',
      (text) => {
        expect(chatReplyLang(text, 'en', [KO_Q])).toEqual(KO)
        // 가장 최근의 판단 가능한 메시지가 정한다.
        expect(chatReplyLang(text, 'en', [KO_Q, EN_Q])).toEqual(EN)
        expect(chatReplyLang(text, 'en', [EN_Q, KO_Q])).toEqual(KO)
        expect(chatReplyLang(text, 'en', [KO_Q, JA_Q])).toEqual(MIRROR)
        // 판단 불가 메시지는 건너뛴다.
        expect(chatReplyLang(text, 'en', [KO_Q, 'ㅋㅋㅋ', '??'])).toEqual(KO)
      }
    )

    it('a decidable latest message always wins over history', () => {
      expect(chatReplyLang(EN_Q, 'en', [KO_Q, KO_Q])).toEqual(EN)
      expect(chatReplyLang(KO_Q, 'en', [EN_Q, EN_Q])).toEqual(KO)
      expect(chatReplyLang('thanks!', 'en', [KO_Q])).toEqual(EN)
    })

    it('nothing decidable anywhere → fallback; non-strings in history are skipped', () => {
      expect(chatReplyLang('ㅠㅠ', 'en', [])).toEqual(EN)
      expect(chatReplyLang('??', 'en', ['ㅋㅋ', undefined, null, 42])).toEqual(EN)
      expect(chatReplyLang('??', 'en', [KO_Q, undefined])).toEqual(KO)
    })
  })

  describe('the clarifier ("draw one more card") auto-message is not written by the user', () => {
    const KO_Q = '올해 이직해도 될까요?'
    const EN_Q = 'Should I change jobs this year?'

    it('every card, upright and reversed, either header → the earlier user message decides', () => {
      for (const card of tarotDeck) {
        for (const isReversed of [false, true]) {
          for (const header of ['en', 'ko'] as const) {
            const msg = buildClarifierUserMessage(
              { name: card.name, nameKo: card.nameKo, image: card.image, isReversed },
              header
            )
            expect(chatReplyLang(msg, 'en', [KO_Q])).toEqual(KO)
            expect(chatReplyLang(msg, 'en', [EN_Q])).toEqual(EN)
            expect(chatReplyLang(msg, 'en', [])).toEqual(EN)
            expect(chatReplyLang(msg, 'ko', [])).toEqual({ lang: 'ko', mirrorUserLanguage: false })
            // 보충 카드 뒤의 맞장구도 그 앞 질문을 따른다.
            expect(chatReplyLang('ㅠㅠ', 'en', [KO_Q, msg])).toEqual(KO)
          }
        }
      }
    })

    it('a Korean "한 장 더 뽑아줘" (turned into the English auto-message) after a Korean reading → ko', () => {
      const msg = buildClarifierUserMessage(
        { name: 'The Moon', nameKo: '달', image: '/cards/major/18-moon.webp', isReversed: true },
        'en'
      )
      expect(
        chatReplyLang(msg, 'en', ['그 사람이 다시 연락할까요?', '언제쯤 연락 올까요?'])
      ).toEqual(KO)
    })
  })

  it('long adversarial messages stay cheap (quote + 20k Hangul, 13-message look-back)', () => {
    const N = 20_000
    const fill = (unit: string) => unit.repeat(Math.ceil(N / unit.length)).slice(0, N)
    const msgs = [
      '"' + fill('가'),
      '“' + fill('가나 '),
      '"' + fill('is is 가 '),
      "'" + fill('ab가 '),
      '영어로' + ' '.repeat(N),
    ]
    const t0 = performance.now()
    for (const m of msgs) {
      chatReplyLang(m, 'en', [])
      chatReplyLang('ㅠㅠ', 'en', Array(12).fill(m))
    }
    // 고치기 전엔 이 묶음이 수 초(한 메시지 ≈ 0.8초, 되짚기 ≈ 1.9초)였다. 지금은 수 ms.
    expect(performance.now() - t0).toBeLessThan(500)
  })

  it('a long pasted English text ending in a Korean question is still Korean', () => {
    const pasted = 'Your chart says you should avoid big decisions this month. '.repeat(200)
    expect(chatReplyLang(`${pasted}이게 무슨 뜻이에요?`, 'en')).toEqual(KO)
    expect(chatReplyLang(`${pasted}What does this mean?`, 'en', ['올해 이직해도 될까요?'])).toEqual(
      EN
    )
  })

  it('non-string input falls back', () => {
    for (const raw of [undefined, null, 42, { content: '안녕하세요' }]) {
      expect(chatReplyLang(raw, 'en')).toEqual(EN)
    }
    expect(chatReplyLang(undefined)).toEqual(EN)
  })
})
