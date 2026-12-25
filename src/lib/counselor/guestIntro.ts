// src/lib/counselor/guestIntro.ts
//
// 비로그인 방문자가 상담사 페이지(운명·궁합)에 처음 들어왔을 때 빈 채팅 자리에 보여 줄
// 짧은 안내 — "무엇을 해 주는지 · 어떻게 진행되는지 · 예시 질문". 로그인 모달을 진입 즉시
// 띄우지 않고(FX-02), 질문을 먼저 쓰게 한 뒤 보낼 때만 가입을 묻는 흐름과 짝이다.
// 클라이언트 번들 안전(순수 함수·상수만). ko/en 짝 — KO 가 다시 켜지면 그대로 쓴다.
//
// 주장은 코드로 확인한 것만:
//  - 보낼 때 묻는 순서: 운명 = 질문 → 생년 정보(BirthInfoModal) → 가입(loginPromptCopy
//    'counselor'), 궁합 = 질문 → 두 사람 정보(picker) → 가입('compatibility').
//  - 가입 보너스 액수는 signupBonus.ts(creditService 거울), '질문 N개'는 1 크레딧 = 질문 1개일
//    때만(creditCosts.ts) — loginPrompt.ts 와 같은 규칙. 새 계정에만 주므로 'New accounts'.

import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

export type GuestIntroKind = 'destiny' | 'compat'

export interface GuestIntroCopy {
  /** 큰 한 줄 — 무엇을 물을 수 있는지. */
  headline: string
  /** 무엇으로 읽는지(사주 + 점성) 한 줄. */
  how: string
  /** 진행 순서 3단계(질문 → 정보 → 무료 가입). */
  steps: [string, string, string]
  /** 작은 글씨 — 가입 보너스(새 계정 한정). */
  note: string
  /** 예시 질문 — 누르면 입력창에만 채운다(자동 전송 없음). */
  examplesLabel: string
  examples: string[]
  /** 궁합 — 두 사람 입력 폼을 여는 버튼. 운명은 없음. */
  action?: string
}

export function guestIntroCopy(kind: GuestIntroKind, locale: 'ko' | 'en'): GuestIntroCopy {
  const ko = locale === 'ko'
  const n = SIGNUP_BONUS_CREDITS
  const perQuestion =
    kind === 'compat' ? CREDIT_COSTS.compatibilityTurn : CREDIT_COSTS.counselorTurn
  const note =
    perQuestion === 1
      ? ko
        ? `새로 가입하면 질문 ${n}개가 무료예요. 카드 등록은 필요 없어요.`
        : `New accounts get ${n} questions free. No card needed.`
      : ko
        ? `새로 가입하면 ${n} 크레딧을 드려요. 카드 등록은 필요 없어요.`
        : `New accounts get ${n} free credits. No card needed.`

  if (kind === 'compat') {
    return {
      headline: ko ? '두 사람에 대해 무엇이든 물어보세요' : 'Ask anything about the two of you',
      how: ko
        ? '두 사람의 사주와 별자리 차트를 나란히 놓고 읽어, 쉬운 말로 풀어 드려요.'
        : 'We read both people’s saju (Korean four pillars) and birth charts side by side, then explain it in plain words.',
      steps: ko
        ? ['질문을 적어요', '두 사람의 생년월일·시간·도시를 넣어요', '무료로 가입하고 답을 받아요']
        : [
            'Type your question',
            'Add both people’s birth date, time and city',
            'Sign up free to get your answer',
          ],
      note,
      examplesLabel: ko ? '이런 걸 물어봐요' : 'Try asking',
      examples: ko
        ? [
            '우리는 어디서 잘 맞고 어디서 부딪혀요?',
            '덜 싸우려면 어떻게 해야 해요?',
            '올해 우리 관계는 어떻게 흘러가요?',
          ]
        : [
            'Where do we fit, and where do we clash?',
            'How can we argue less?',
            'What does this year hold for us?',
          ],
      action: ko ? '두 사람 정보 넣기' : 'Add the two of you',
    }
  }

  return {
    headline: ko
      ? '사랑·일·돈·타이밍, 무엇이든 물어보세요'
      : 'Ask about love, work, money or timing',
    how: ko
      ? '당신의 사주와 별자리 차트를 함께 읽어, 쉬운 말로 답해 드려요.'
      : 'We read your saju (Korean four pillars) and your birth chart together, then answer in plain words.',
    steps: ko
      ? ['질문을 적어요', '생년월일·시간·도시를 넣어요', '무료로 가입하고 답을 받아요']
      : [
          'Type your question',
          'Add your birth date, time and city',
          'Sign up free to get your answer',
        ],
    note,
    examplesLabel: ko ? '이런 걸 물어봐요' : 'Try asking',
    examples: ko
      ? [
          '올해 나는 어디에 힘을 줘야 해요?',
          '지금 이직해도 괜찮을까요?',
          '연애할 때 나는 어떤 사람이에요?',
        ]
      : [
          'What should I focus on this year?',
          'Is now a good time to change jobs?',
          'What am I like in relationships?',
        ],
  }
}
