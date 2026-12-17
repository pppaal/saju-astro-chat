// src/lib/auth/loginPrompt.ts
//
// 로그인 유도 모달(LoginRequiredModal)이 '어디서 막혔는지'에 맞춰 보여줄 카피.
// 클라이언트 번들 안전(순수 함수·상수만).
//
// 각 주장은 코드로 확인한 것만 쓴다:
//  - "질문은 저장해 뒀어요" + "로그인하면 바로 답이 이어져요"
//    · counselor: destiny-counselor onSendBlocked 가 savePendingChat('destiny') 후 로그인
//      모달을 띄우고, 401 경로도 useCounselorChat 드래프트 effect 가 미답변 질문을 저장한다.
//      로그인 후 같은 브라우저로 돌아오면 Chat 이 드래프트를 복원하고 queueResumeText 로
//      자동 재전송한다(src/lib/chat/pendingChat.ts, TTL 2시간).
//    · compatibility: useCompatCounselorChat beforeSend/드래프트가 두 사람 + 질문을 저장,
//      counselor/page.tsx 가 복원 후 자동 재전송.
//    · tarot: 질문은 콜백 URL(?question=)이나 savePendingChat('tarot')에 남고, 로그인 후
//      autostart 로 같은 리딩이 다시 시작된다(답이 아니라 '리딩으로 돌아감'만 약속).
//    · tarot_cards: 비로그인으로 카드를 다 고른 뒤 — 고른 자리·덱·질문이 콜백 URL
//      (?picks=&deck=&question=, lib/tarot/pendingPicks.ts)에 실려, 로그인 후 같은 자리로
//      리딩이 이어진다(useTarotGame 이 picks 를 복원해 바로 뽑기를 다시 부른다).
//  - 인앱 브라우저(인스타·스레드 등)에서는 구글 로그인이 외부 브라우저로 넘어가며
//    localStorage·쿼리가 따라가지 않으므로 '저장됨/바로 이어짐'을 약속하지 않는다.
//  - 보너스 액수·기한은 signupBonus.ts(creditService 거울), '질문 N개'는 1 크레딧 = 상담
//    질문 1개일 때만 쓴다(creditCosts.ts).
//  - 보너스는 새 계정에만(creditService.initializeUserCredits — UserCredits 행이 없을 때 1회).
//    모달은 세션이 만료된 기존 사용자에게도 뜨므로 '가입하면'으로만 말하고, '로그인하면 바로
//    답'도 약속하지 않는다(크레딧 0 인 기존 사용자는 답 대신 크레딧 안내를 본다) — 로그인하면
//    저장한 질문을 대신 보내 준다는 것까지만.

import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'

export type LoginPromptContext = 'counselor' | 'tarot' | 'tarot_cards' | 'compatibility' | 'generic'

// 401 을 낸 API 경로 → 맥락. 여기 없는 경로는 'generic'(저장·이어짐 약속 없음).
// tarot 은 prefetch 만: TarotChatScreen 이 그 401 에서 질문을 저장하고 로그인 후 이어간다.
// interpret-stream 등 리딩 중 401 은 전역 모달이 쿼리 없는 경로로 돌아가 질문이 남지 않는다.
const API_CONTEXTS: ReadonlyArray<readonly [string, LoginPromptContext]> = [
  ['/api/counselor/realtime', 'counselor'],
  ['/api/compatibility/counselor', 'compatibility'],
  ['/api/tarot/prefetch', 'tarot'],
]

export function loginContextForApiPath(url: string): LoginPromptContext {
  const path = url.split('?')[0]
  for (const [route, ctx] of API_CONTEXTS) {
    if (path === route || path.endsWith(route)) return ctx
  }
  return 'generic'
}

export interface LoginPromptCopy {
  title: string
  body: string
  /** 작은 글씨 — 가입 크레딧 유효 기간. */
  note: string
}

export function loginPromptCopy(
  context: LoginPromptContext,
  locale: 'ko' | 'en',
  opts: { inApp?: boolean } = {}
): LoginPromptCopy {
  const ko = locale === 'ko'
  const n = SIGNUP_BONUS_CREDITS
  const note = ko
    ? `가입 크레딧은 ${SIGNUP_BONUS_VALID_DAYS}일간 유효해요.`
    : `Free sign-up credits are valid for ${SIGNUP_BONUS_VALID_DAYS} days.`
  // 상담 질문 1개 = 1 크레딧일 때만 '질문 N개'라고 말한다.
  const counselorQuestionIsOneCredit = CREDIT_COSTS.counselorTurn === 1
  // 새 계정 한정 — '처음이면 / New here?' 로 기존 사용자에게 약속하지 않는다.
  const bonusFor = (perQuestion: number) =>
    perQuestion === 1
      ? ko
        ? `질문 ${n}개를 받아요`
        : `get ${n} questions on us`
      : ko
        ? `${n} 크레딧을 받아요`
        : `get ${n} free credits`

  const generic: LoginPromptCopy = {
    title: ko ? '로그인은 무료예요' : 'Sign in — it’s free',
    body: ko
      ? `새로 가입하면 ${n} 크레딧을 드려요.${counselorQuestionIsOneCredit ? ' 1 크레딧 = 상담 질문 1개.' : ''}`
      : `New accounts get ${n} free credits.${counselorQuestionIsOneCredit ? ' 1 credit = 1 counselor question.' : ''}`,
    note,
  }
  // 인앱 브라우저 — 로그인이 다른 브라우저로 넘어가 저장된 질문이 따라가지 않는다.
  if (opts.inApp || context === 'generic') return generic

  const savedTitle = ko ? '질문은 저장해 뒀어요' : 'Your question is saved'
  if (context === 'counselor') {
    const bonus = bonusFor(CREDIT_COSTS.counselorTurn)
    return {
      title: savedTitle,
      body: ko
        ? `처음이면 무료로 가입하고 ${bonus}. 로그인하면 저장한 질문을 바로 보내 드려요.`
        : `New here? Sign up free and ${bonus}. Once you’re signed in, we’ll send your question for you.`,
      note,
    }
  }
  if (context === 'compatibility') {
    const bonus = bonusFor(CREDIT_COSTS.compatibilityTurn)
    return {
      title: savedTitle,
      body: ko
        ? `처음이면 무료로 가입하고 ${bonus}. 두 사람 정보 그대로, 로그인하면 저장한 질문을 바로 보내 드려요.`
        : `New here? Sign up free and ${bonus}. Once you’re signed in, we’ll send your question for you, with both people still filled in.`,
      note,
    }
  }
  // tarot — 스프레드마다 1~2 크레딧이라 '질문'이 아니라 크레딧으로 말한다.
  const small = CREDIT_COSTS.tarotReading.small
  if (context === 'tarot_cards') {
    return {
      title: ko ? '고른 카드는 저장해 뒀어요' : 'Your cards are saved',
      body: ko
        ? `무료로 가입하고 리딩을 확인하세요. 새 계정엔 ${n} 크레딧을 드려요(1~3장 리딩은 ${small} 크레딧). 로그인하면 고른 카드로 바로 돌아와요.`
        : `Sign up free to see your reading. New accounts get ${n} free credits (a 1–3 card reading uses ${small}). We’ll bring you right back to your cards.`,
      note,
    }
  }
  return {
    title: savedTitle,
    body: ko
      ? `처음이면 무료로 가입하고 ${n} 크레딧을 받아요(1~3장 리딩은 ${small} 크레딧). 로그인하면 바로 리딩으로 돌아가요.`
      : `New here? Sign up free and get ${n} free credits (a 1–3 card reading uses ${small}). We’ll take you right back to your reading.`,
    note,
  }
}

/**
 * 리딩 화면 안에서(해석 스트림·후속 질문) 401 을 받았을 때 띄우는 한 줄 안내. 보너스 액수는
 * signupBonus.ts 를 따르고, 새 계정에만 주므로 '새로 가입하면'으로만 말한다.
 */
export function loginRequiredNotice(locale: 'ko' | 'en'): string {
  return locale === 'ko'
    ? `로그인이 필요해요. 새로 가입하면 ${SIGNUP_BONUS_CREDITS} 크레딧을 드려요.`
    : `Please sign in to continue. New accounts get ${SIGNUP_BONUS_CREDITS} free credits.`
}
