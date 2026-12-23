/**
 * Every answer with which a route refuses an action for too few credits (402).
 *
 * tests/app/api/creditRefusals.routes.test.ts calls the real routes and compares their answers with this list;
 * tests/components/ui/creditWindow.words.test.tsx opens the real window with each of them. So what the server
 * says and what the visitor reads are checked against the same words.
 *
 * `checked`: the balance was read just before, so the answer knows it. `raced`: the balance was enough a moment
 * ago and the credits were gone when they should be used (two tabs); nobody has read the balance since, so the
 * answer names what the action takes and no balance.
 */

import { CREDIT_COSTS } from '@/lib/config/creditCosts'

export interface CreditRefusal {
  url: string
  /** What the account has in this example. The server knows it only when the answer says so. */
  balance: number
  required: number
  /** The answer carries the balance. */
  knowsBalance: boolean
  body: Record<string, unknown>
}

const NO_CREDITS_KO = '크레딧이 부족합니다'
const TOP_UP_KO = '크레딧이 부족합니다. 충전 후 다시 시도해 주세요.'
const CHARGE_FAILED_KO = '크레딧 차감 중 오류가 발생했습니다'

const { yearReport, counselorTurn, compatibilityTurn, tarotReading, tarotFollowup } = CREDIT_COSTS

export const CREDIT_REFUSALS = {
  yearReportChecked: {
    url: '/api/year-report',
    balance: 5,
    required: yearReport,
    knowsBalance: true,
    body: { error: 'insufficient_credits', required: yearReport, remaining: 5 },
  },
  yearReportRaced: {
    url: '/api/year-report',
    balance: 5,
    required: yearReport,
    knowsBalance: false,
    body: { error: 'insufficient_credits', required: yearReport },
  },
  counselorChecked: {
    url: '/api/counselor/realtime',
    balance: 0,
    required: counselorTurn,
    knowsBalance: true,
    body: {
      error: 'insufficient_credits',
      message: 'no_credits',
      required: counselorTurn,
      remaining: 0,
    },
  },
  counselorRaced: {
    url: '/api/counselor/realtime',
    balance: 0,
    required: counselorTurn,
    knowsBalance: false,
    body: {
      error: 'insufficient_credits',
      message: 'Not enough credits.',
      required: counselorTurn,
    },
  },
  coupleRaced: {
    url: '/api/compatibility/counselor',
    balance: 0,
    required: compatibilityTurn,
    knowsBalance: false,
    body: {
      success: false,
      error: {
        code: 'PAYMENT_REQUIRED',
        message: 'Insufficient credits. Please top up and try again.',
        status: 402,
      },
      required: compatibilityTurn,
    },
  },
  tarotStartChecked: {
    url: '/api/tarot/prefetch',
    balance: 1,
    required: tarotReading.large,
    knowsBalance: true,
    body: {
      error: NO_CREDITS_KO,
      code: 'no_credits',
      required: tarotReading.large,
      remaining: 1,
      upgradeUrl: '/pricing',
    },
  },
  tarotDrawChecked: {
    url: '/api/tarot',
    balance: 1,
    required: tarotReading.large,
    knowsBalance: true,
    body: {
      error: NO_CREDITS_KO,
      code: 'no_credits',
      required: tarotReading.large,
      remaining: 1,
      upgradeUrl: '/pricing',
    },
  },
  tarotReadingChecked: {
    url: '/api/tarot/interpret-stream',
    balance: 0,
    required: tarotReading.small,
    knowsBalance: true,
    body: {
      error: TOP_UP_KO,
      code: 'no_credits',
      required: tarotReading.small,
      remaining: 0,
      upgradeUrl: '/pricing',
    },
  },
  tarotReadingRaced: {
    url: '/api/tarot/interpret-stream',
    balance: 0,
    required: tarotReading.small,
    knowsBalance: false,
    body: {
      error: CHARGE_FAILED_KO,
      code: NO_CREDITS_KO,
      required: tarotReading.small,
      upgradeUrl: '/pricing',
    },
  },
  tarotFollowupChecked: {
    url: '/api/tarot/followup',
    balance: 0,
    required: tarotFollowup,
    knowsBalance: true,
    body: {
      error: TOP_UP_KO,
      code: 'no_credits',
      required: tarotFollowup,
      remaining: 0,
      upgradeUrl: '/pricing',
    },
  },
  tarotFollowupRaced: {
    url: '/api/tarot/followup',
    balance: 0,
    required: tarotFollowup,
    knowsBalance: false,
    body: {
      error: CHARGE_FAILED_KO,
      code: NO_CREDITS_KO,
      required: tarotFollowup,
      upgradeUrl: '/pricing',
    },
  },
} satisfies Record<string, CreditRefusal>
