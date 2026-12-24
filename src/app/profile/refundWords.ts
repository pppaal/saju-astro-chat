export interface RefundMessage {
  title: string
  text: string
}

/** What the profile says when a refund is asked for, done, or not possible. */
interface RefundWords {
  ask: (credits: number) => RefundMessage
  /** `amount` is what Stripe reports, already written in its currency. */
  done: (amount: string) => RefundMessage
  used: RefundMessage
  /** The friend bonus that came with the pack has been used. */
  bonusUsed: RefundMessage
  /** Somebody else got there first: another window, or a question being answered. */
  changed: RefundMessage
  tooLate: RefundMessage
  alreadyDone: RefundMessage
  tooOften: RefundMessage
  /** The credits are on hold and nobody knows yet whether the money left. Asking again finishes it. */
  unconfirmed: RefundMessage
  /** The connection broke: nobody here knows what the server did. */
  noAnswer: RefundMessage
  /** Everything else is ours to fix. */
  failed: RefundMessage
  /** One or two words beside a closed pack. */
  closed: Record<'open' | 'done' | 'ended', string>
}

export const REFUND_WORDS: Record<'en' | 'ko', RefundWords> = {
  en: {
    ask: (credits) => ({
      title: `Refund this pack of ${credits} credits?`,
      text: `The ${credits} credits come off your account. You get back everything you paid, the way you paid.`,
    }),
    done: (amount) => ({
      title: 'Your refund is on its way',
      text: `${amount} goes back the way you paid, in 5 to 10 business days.`,
    }),
    used: {
      title: 'This pack can’t be refunded',
      text: 'Some of its credits have been used, and only unused packs can go back. Nothing changed on your account.',
    },
    bonusUsed: {
      title: 'This pack can’t be refunded',
      text: 'You’ve used credits from the friend bonus that came with it, so the pack counts as used. Nothing changed on your account.',
    },
    changed: {
      title: 'This pack just changed',
      text: 'It was used or refunded at the same moment, maybe in another window. This request did nothing. The list shows where the pack stands now.',
    },
    tooLate: {
      title: 'This pack can’t be refunded',
      text: 'It’s more than 7 days old, and a pack can only go back in its first 7 days. Nothing changed on your account.',
    },
    alreadyDone: {
      title: 'This pack is closed',
      text: 'It has already been refunded, or its credits have expired.',
    },
    tooOften: {
      title: 'Please wait a minute',
      text: 'That was a lot of tries in a row. Nothing changed on your account.',
    },
    unconfirmed: {
      title: 'We’re still checking your refund',
      text: 'The payment company hasn’t confirmed it yet, so this pack’s credits are on hold. Press “Check again” to ask once more. If it still isn’t settled tomorrow, write to us. You get either your money or your credits back.',
    },
    noAnswer: {
      title: 'We lost the connection',
      text: 'We can’t tell whether the refund went through. Reload this page and look at the pack. If it says “checking your refund”, press “Check again”. If it still has its credits, it’s safe to try again.',
    },
    failed: {
      title: 'The refund didn’t go through',
      text: 'That’s our fault, not yours. If the pack still has its credits, try again in a few minutes. If it doesn’t, or if it fails again, write to us and we’ll sort it out.',
    },
    closed: { open: 'checking your refund', done: 'refunded', ended: 'expired' },
  },
  ko: {
    ask: (credits) => ({
      title: `${credits}크레딧 팩을 환불할까요?`,
      text: `${credits}크레딧이 계정에서 빠지고, 낸 돈을 전부 결제한 방법 그대로 돌려드려요.`,
    }),
    done: (amount) => ({
      title: '환불을 시작했어요',
      text: `결제한 방법 그대로 영업일 기준 5~10일 안에 들어와요. 금액: ${amount}`,
    }),
    used: {
      title: '이 팩은 환불할 수 없어요',
      text: '이미 크레딧을 쓴 팩이에요. 하나도 쓰지 않은 팩만 환불할 수 있어요. 계정은 그대로예요.',
    },
    bonusUsed: {
      title: '이 팩은 환불할 수 없어요',
      text: '이 팩을 살 때 받은 친구 보너스를 썼어요. 그래서 팩도 쓴 것으로 봐요. 계정은 그대로예요.',
    },
    changed: {
      title: '방금 팩이 바뀌었어요',
      text: '같은 순간에 다른 창에서 쓰거나 환불한 것 같아요. 이번 요청으로 바뀐 것은 없어요. 지금 상태는 목록에서 볼 수 있어요.',
    },
    tooLate: {
      title: '이 팩은 환불할 수 없어요',
      text: '산 지 7일이 지났어요. 환불은 7일 안에만 할 수 있어요. 계정은 그대로예요.',
    },
    alreadyDone: {
      title: '이미 끝난 팩이에요',
      text: '이미 환불했거나 크레딧 기간이 끝난 팩이에요.',
    },
    tooOften: {
      title: '1분만 기다려 주세요',
      text: '짧은 시간에 너무 여러 번 시도했어요. 계정은 그대로예요.',
    },
    unconfirmed: {
      title: '환불을 아직 확인하고 있어요',
      text: '결제 회사가 아직 확인해 주지 않아서 이 팩의 크레딧을 묶어 두었어요. ‘다시 확인’을 누르면 한 번 더 물어봐요. 내일도 그대로면 저희에게 알려 주세요. 돈이나 크레딧 중 하나는 꼭 돌려드려요.',
    },
    noAnswer: {
      title: '연결이 끊겼어요',
      text: '환불이 됐는지 확인하지 못했어요. 페이지를 새로고침하고 팩을 봐 주세요. ‘환불 확인 중’이면 ‘다시 확인’을 눌러 주세요. 크레딧이 그대로 있으면 다시 시도해도 괜찮아요.',
    },
    failed: {
      title: '환불하지 못했어요',
      text: '저희 쪽 문제예요. 팩에 크레딧이 그대로 있으면 몇 분 뒤에 다시 시도해 주세요. 크레딧이 없거나 또 안 되면 저희에게 알려 주세요. 해결해 드릴게요.',
    },
    closed: { open: '환불 확인 중', done: '환불됨', ended: '만료됨' },
  },
}

/** The refund route answers with a code, such as "partially_used (used=3/12)". Nobody has to read it. */
export function refundProblem(words: RefundWords, status: number, code: unknown): RefundMessage {
  const reason = typeof code === 'string' ? code : ''
  if (status === 429) return words.tooOften
  if (reason === 'partially_used_or_already_refunded') return words.changed
  if (reason === 'refund_in_progress') return words.changed
  if (reason.startsWith('partially_used')) return words.used
  if (reason === 'referral_bonus_used') return words.bonusUsed
  if (reason === 'refund_window_expired') return words.tooLate
  if (reason === 'already_refunded_or_expired') return words.alreadyDone
  if (reason === 'refund_unconfirmed') return words.unconfirmed
  return words.failed
}
