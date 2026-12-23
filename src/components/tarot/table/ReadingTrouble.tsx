'use client'

// 리딩을 못 받았을 때. 네 가지뿐이고, 어느 것이든 크레딧이 어떻게 됐는지부터 사실대로 말한다.
// "돌려드렸다"는 서버가 환불을 확인해 준 경우(refund: 'back')에만 쓴다.

import { costOf, type RefundState, type TableState } from '@/lib/tarot/table/machine'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { GetCredits } from './GetCredits'
import styles from './ReadingTrouble.module.css'
import { SignInPanel } from './SignInPanel'
import { BUSY, BUSY_LINE, creditsWord, NO_CREDITS, noCreditsLine, tryAgainLabel } from './words'

const LOST: Pair = { en: 'I lost my place.', ko: '읽다가 끊겼어요.' }
const lostLine = (refund: RefundState | null, cost: number): Pair => {
  if (refund === 'back') {
    return {
      en: `That was us, not you. Your ${cost === 1 ? 'credit is' : 'credits are'} back already, and your cards haven’t moved.`,
      ko: '저희 쪽 문제예요. 크레딧은 이미 돌려드렸고, 카드는 그대로 있어요.',
    }
  }
  if (refund === 'notCharged') {
    return {
      en: 'That was us, not you. Nothing was used, and your cards haven’t moved.',
      ko: '저희 쪽 문제예요. 쓰인 크레딧은 없고, 카드는 그대로 있어요.',
    }
  }
  return {
    en: `That was us, not you, and your cards haven’t moved. We’re still checking whether a credit was used. If it was, trying again picks up the same reading for free. If not, it uses ${creditsWord(cost).en}.`,
    ko: `저희 쪽 문제예요. 카드는 그대로 있어요. 크레딧이 쓰였는지 아직 확인하고 있어요. 쓰였다면 다시 하기로 같은 리딩을 무료로 이어서 보고, 아니라면 ${creditsWord(cost).ko}이 쓰여요.`,
  }
}

const SIGNED_OUT: Pair = { en: 'You’ve been signed out.', ko: '로그인이 풀렸어요.' }
const SIGNED_OUT_LINE: Pair = {
  en: 'Nothing was used. Sign in again and we’ll pick up from here.',
  ko: '쓰인 크레딧은 없어요. 다시 로그인하면 여기서부터 이어 가요.',
}

export interface ReadingTroubleProps {
  readonly state: TableState
  readonly lang: TableLang
  readonly tryAgain: () => void
}

export function ReadingTrouble({ state, lang, tryAgain }: ReadingTroubleProps) {
  const { problem, refund } = state.reading
  const cost = costOf(state.count)
  const [title, line]: readonly [Pair, Pair] =
    problem === 'credits'
      ? [NO_CREDITS, noCreditsLine(cost)]
      : problem === 'signIn'
        ? [SIGNED_OUT, SIGNED_OUT_LINE]
        : problem === 'busy'
          ? [BUSY, BUSY_LINE]
          : [LOST, lostLine(refund, cost)]
  return (
    <div className={styles.trouble} role="alert" lang={lang}>
      <h2>{say(title, lang)}</h2>
      <p>{say(line, lang)}</p>
      {problem === 'credits' && <GetCredits lang={lang} />}
      {problem === 'signIn' && <SignInPanel lang={lang} />}
      <button
        type="button"
        className={problem === 'credits' || problem === 'signIn' ? styles.second : styles.again}
        onClick={tryAgain}
      >
        {say(tryAgainLabel(refund, cost), lang)}
      </button>
    </div>
  )
}
