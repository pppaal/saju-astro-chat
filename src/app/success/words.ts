import type { SiteLocale } from '@/components/site/links'
import type { CreditPackType } from '@/lib/config/pricing'

/** waiting: the credits are on their way. arrived: they are there. timeout: it takes unusually long. */
export type PaymentPhase = 'waiting' | 'arrived' | 'timeout'

interface SuccessWords {
  waiting: { title: string; text: string }
  arrived: { title: string; added: (credits: number) => string; text: string }
  timeout: { title: string; text: string }
  balance: (credits: number) => string
  facts: { pack: string; order: string; receipt: string }
  packs: Record<CreditPackType, string>
  credits: (n: number) => string
  back: string
  home: string
  support: string
  mail: { subject: string; order: string; none: string; body: string }
  noPayment: { title: string; text: string; packs: string; question: string }
}

export const SUCCESS_WORDS: Record<SiteLocale, SuccessWords> = {
  en: {
    waiting: {
      title: 'Processing your payment',
      text: 'Your credits show up here by themselves, usually within a few seconds.',
    },
    arrived: {
      title: 'Payment complete',
      added: (credits) => `+${credits} credits added to your account`,
      text: 'Your payment went through.',
    },
    timeout: {
      title: 'Confirming your payment',
      text: 'This takes longer than usual. Once the receipt is in your inbox, your credits usually follow within a minute. If they don’t, reload this page or write to us.',
    },
    balance: (credits) => `You have ${credits} credits now.`,
    facts: { pack: 'Pack', order: 'Order', receipt: 'Receipt by email' },
    packs: {
      starter: 'Starter',
      mini: 'Mini',
      standard: 'Standard',
      plus: 'Plus',
      mega: 'Mega',
      ultimate: 'Ultimate',
    },
    credits: (n) => `${n} credits`,
    back: 'Back to where you were',
    home: 'Go home',
    support: 'Contact support',
    mail: {
      subject: 'Payment confirmation request',
      order: 'Order ref',
      none: '(none)',
      body: '[Please describe the issue]',
    },
    noPayment: {
      title: 'No payment to confirm here',
      text: 'This page shows right after checkout. If you just bought credits, they’re added to your account automatically. Sign in and you’ll see them in your profile.',
      packs: 'See credit packs',
      question: 'Questions about a payment?',
    },
  },
  ko: {
    waiting: {
      title: '결제를 처리하고 있어요',
      text: '크레딧은 보통 몇 초 안에 여기에 저절로 나타나요.',
    },
    arrived: {
      title: '결제 완료',
      added: (credits) => `계정에 +${credits} 크레딧이 들어왔어요`,
      text: '결제가 정상 처리되었어요.',
    },
    timeout: {
      title: '결제를 확인하고 있어요',
      text: '평소보다 오래 걸리고 있어요. 영수증 이메일이 도착했다면 보통 1분 안에 반영돼요. 안 보이면 새로고침하거나 저희에게 알려 주세요.',
    },
    balance: (credits) => `지금 ${credits}크레딧이 있어요.`,
    facts: { pack: '구매한 팩', order: '주문 번호', receipt: '영수증 이메일' },
    packs: {
      starter: '스타터',
      mini: '미니',
      standard: '스탠다드',
      plus: '플러스',
      mega: '메가',
      ultimate: '얼티밋',
    },
    credits: (n) => `${n}크레딧`,
    back: '보던 곳으로 돌아가기',
    home: '홈으로',
    support: '고객센터 문의',
    mail: {
      subject: '결제 확인 요청',
      order: '주문번호',
      none: '(없음)',
      body: '[문제 설명을 적어주세요]',
    },
    noPayment: {
      title: '여기서 확인할 결제가 없어요',
      text: '이 화면은 결제를 마친 직후에 떠요. 방금 크레딧을 샀다면 계정에 자동으로 들어가요. 로그인하면 프로필에서 볼 수 있어요.',
      packs: '크레딧 팩 보기',
      question: '결제에 대해 궁금한 점이 있나요?',
    },
  },
}
