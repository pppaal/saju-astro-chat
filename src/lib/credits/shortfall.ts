/* 크레딧이 모자라 거절됐을 때(402) 화면에 보여 줄 수 — 표시 전용, 과금 · 가격 · 팩 크기는 건드리지 않는다.
   서버 답에는 두 수가 실릴 수 있다: required(이 동작에 드는 크레딧)와 remaining(지금 잔액). 답에 없는 수는
   '모른다'로 남긴다. 예전에는 무엇이 와도 잔액을 0 이라고 써서, 5개가 있는 새 회원에게 '0개 남음'과
   충분하지 않은 팩을 보여 줬다. */

import { smallestGridPackCovering } from '@/app/2027/packCover'
import type { CreditPack, CreditPackType } from '@/lib/config/pricing'

export interface CreditNumbers {
  /** Credits that the refused action takes. */
  required?: number
  /** Credits that the account has now. */
  remaining?: number
}

const credits = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined

/** The numbers that an answer really carries. Anything that is missing or not a number of credits stays unknown. */
export function readCreditNumbers(answer: unknown): CreditNumbers {
  if (!answer || typeof answer !== 'object') return {}
  const { required, remaining } = answer as Record<string, unknown>
  const takes = credits(required) || undefined
  const has = credits(remaining)
  return {
    ...(takes === undefined ? {} : { required: takes }),
    // An account with enough credits is not refused, so such a balance is out of date.
    ...(has === undefined || (takes !== undefined && has >= takes) ? {} : { remaining: has }),
  }
}

/** Credits that are missing, or null when nobody said what the action takes. An unknown balance counts as none. */
export function missingCredits({ required, remaining }: CreditNumbers): number | null {
  return required === undefined ? null : required - (remaining ?? 0)
}

/** Whether a pack closes the gap. Never true for a gap that nobody knows. */
export function isEnough(pack: { credits: number }, missing: number | null): boolean {
  return missing !== null && pack.credits >= missing
}

/** The smallest pack of the price page that closes the gap, or null when the gap is not known. */
export function packForMissingCredits(missing: number | null): CreditPack | null {
  return missing === null ? null : smallestGridPackCovering(missing)
}

/** The place of a pack on the price page: /pricing#pack-standard brings the visitor to the Standard Pack. */
export const packAnchor = (id: CreditPackType) => `pack-${id}`
