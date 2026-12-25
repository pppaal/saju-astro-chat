// src/components/tarot/table/words.ts
//
// 두 화면 이상이 쓰는 문장. 한 화면만 쓰는 문장은 그 화면 파일에 둔다.

import type { RefundState } from '@/lib/tarot/table/machine'
import type { Pair } from '@/lib/tarot/table/types'

export const TRY_AGAIN: Pair = { en: 'Try again', ko: '다시 하기' }

export const creditsWord = (n: number): Pair => ({
  en: `${n} ${n === 1 ? 'credit' : 'credits'}`,
  ko: `${n}크레딧`,
})

export const NO_CREDITS: Pair = { en: 'You’re out of credits.', ko: '크레딧이 모자라요.' }
/** resume.ts 는 받은 카드를 다섯 시간 둔다(DEALT_TTL_MS). 약속은 그보다 짧게. */
export const noCreditsLine = (cost: number): Pair => ({
  en: `This reading uses ${creditsWord(cost).en}. Nothing was used, and your cards stay on this table for two hours.`,
  ko: `이 리딩에는 ${creditsWord(cost).ko}이 필요해요. 쓰인 크레딧은 없고, 카드는 두 시간 동안 이 상에 그대로 있어요.`,
})

export const BUSY: Pair = { en: 'Give me a minute.', ko: '잠깐만요.' }
export const BUSY_LINE: Pair = {
  en: 'There are a lot of readings right now. Nothing was used, and your cards haven’t moved.',
  ko: '지금 리딩이 몰려 있어요. 쓰인 크레딧은 없고, 카드는 그대로 있어요.',
}

/**
 * 다시 하기 단추. 돌려받았거나 쓰이지 않았으면 서버가 이번에 다시 받으므로 값을 적는다. 아직 모르면
 * 이미 낸 뽑기로 이어질 수도 있어(그때는 무료) 값을 적지 않는다.
 */
export function tryAgainLabel(refund: RefundState | null, cost: number): Pair {
  if (refund !== 'back' && refund !== 'notCharged') return TRY_AGAIN
  return {
    en: `${TRY_AGAIN.en} (uses ${creditsWord(cost).en})`,
    ko: `${TRY_AGAIN.ko} (${creditsWord(cost).ko})`,
  }
}

/**
 * 답장이 끊겼을 때. 서버가 환불을 확인해 준 경우(back)에만 돌려드렸다고 말한다. 모를 때는 모른다고
 * 하고 볼 곳을 알려 준다: 여기서 따로 확인하는 것은 없고, 다시 보내면 새 요청이다.
 */
export function failedLine(refund: RefundState | null, cost: number): Pair {
  if (refund === 'back') {
    return {
      en: `I lost my place. Your ${cost === 1 ? 'credit is' : 'credits are'} back.`,
      ko: '읽다가 끊겼어요. 크레딧은 돌려드렸어요.',
    }
  }
  if (refund === 'notCharged') {
    return {
      en: 'That didn’t go through. Nothing was used.',
      ko: '잘 안 됐어요. 쓰인 크레딧은 없어요.',
    }
  }
  return {
    en: 'I lost my place, and I can’t tell whether a credit was used. Look at your credits in your profile before you send it again.',
    ko: '읽다가 끊겼어요. 크레딧이 쓰였는지 여기서는 알 수 없어요. 다시 보내기 전에 프로필에서 남은 크레딧을 확인해 주세요.',
  }
}
