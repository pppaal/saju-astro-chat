'use client'

// 카드가 다 놓인 뒤: 손님이면 로그인, 로그인했으면 서버가 뽑는 동안 잠깐. 놓은 카드는 그대로 보인다.
// 로그인하고 돌아오면(resume.ts) useTable 이 알아서 다음으로 넘긴다. 뽑기 자체에는 값이 없다.

import { useSession } from 'next-auth/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { isInAppBrowser } from '@/lib/auth/detectInAppBrowser'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { costOf, type DealProblem } from '@/lib/tarot/table/machine'
import { say, type Pair, type TableCount, type TableLang } from '@/lib/tarot/table/types'
import { GetCredits } from './GetCredits'
import type { ScreenProps } from './props'
import scene from './scene.module.css'
import styles from './SignInScreen.module.css'
import { ToSignIn } from './ToSignIn'
import { useUnderSeats } from './useTableSize'
import { BUSY, BUSY_LINE, NO_CREDITS, noCreditsLine, TRY_AGAIN } from './words'

const MOMENT: Pair = { en: 'One moment.', ko: '잠시만요.' }

const signIn = (count: TableCount): Pair => ({
  en: `Sign in and we’ll turn ${count === 1 ? 'it' : 'them'}.`,
  ko: '로그인하면 바로 뒤집어요.',
})
const theyStay = (count: TableCount): Pair => ({
  en: count === 1 ? 'It stays right where you put it.' : 'They stay right where you put them.',
  ko: '카드는 놓은 자리에 그대로 있어요.',
})
/** 앱 안의 브라우저에서 바깥 브라우저로 나가면 이 탭에 남겨 둔 것이 따라가지 못한다. */
const CANT_COME_ALONG: Pair = {
  en: 'Google won’t sign you in inside this app. If you switch to your browser, your question and cards can’t come along, so you’d start again there.',
  ko: '이 앱 안에서는 구글 로그인이 안 돼요. 브라우저로 옮기면 질문과 카드는 따라가지 못해서, 거기서 처음부터 다시 하게 돼요.',
}
const whatItUses = (cost: number): Pair => ({
  en: `New accounts get ${SIGNUP_BONUS_CREDITS} free credits, good for ${SIGNUP_BONUS_VALID_DAYS} days. This reading uses\u00a0${cost}.`,
  ko: `새로 가입하면 ${SIGNUP_BONUS_VALID_DAYS}일 동안 쓸 수 있는 무료 크레딧 ${SIGNUP_BONUS_CREDITS}개를 드려요. 이 리딩에는 ${cost}크레딧이 쓰여요.`,
})

const FAILED: Pair = { en: 'That didn’t go through.', ko: '잘 안 됐어요.' }
const FAILED_LINE: Pair = {
  en: 'That was us, not you. Nothing was used, and your cards haven’t moved.',
  ko: '저희 쪽 문제예요. 쓰인 크레딧은 없고, 카드는 그대로 있어요.',
}

export function SignInScreen({ state, send, lang, size }: ScreenProps) {
  const { status } = useSession()
  const { step, count, seats, dealProblem } = state
  const signedOut = step === 'signIn' && status !== 'loading'
  const screen = useRef<HTMLElement>(null)
  const under = useUnderSeats(screen, seats, size)
  const trouble = step === 'deal' && dealProblem !== 'signIn' ? dealProblem : null
  return (
    <section ref={screen} className={`${styles.sign} ${scene.after}`} style={under}>
      {signedOut ? (
        <AskToSignIn count={count} lang={lang} />
      ) : trouble ? (
        <Trouble
          problem={trouble}
          cost={costOf(count)}
          lang={lang}
          again={() => send({ type: 'DEAL_AGAIN' })}
        />
      ) : (
        <Moment lang={lang} />
      )}
    </section>
  )
}

/**
 * 이 화면은 같은 자리에서 내용만 바뀐다(기다림 → 안 됨 → 다시 기다림). 누른 단추가 사라질 때마다 초점을
 * 새로 나타난 말로 옮긴다. 화면이 처음 바뀔 때는 TarotTable 이 data-focus 를 보고 옮긴다.
 */
function useFocusHere<T extends HTMLElement>() {
  const here = useRef<T>(null)
  useEffect(() => here.current?.focus({ preventScroll: true }), [])
  return here
}

function Title({ children }: { readonly children: ReactNode }) {
  return (
    <h1 ref={useFocusHere<HTMLHeadingElement>()} className={styles.title} tabIndex={-1} data-focus>
      {children}
    </h1>
  )
}

function Moment({ lang }: { readonly lang: TableLang }) {
  const here = useFocusHere<HTMLParagraphElement>()
  return (
    <p ref={here} className={styles.moment} role="status" tabIndex={-1} data-focus>
      {say(MOMENT, lang)}
    </p>
  )
}

function AskToSignIn({ count, lang }: { readonly count: TableCount; readonly lang: TableLang }) {
  // 이 화면은 서버에서 그려지는 일이 없어(카드를 다 놓아야 온다) 바로 물어봐도 된다.
  const [inApp] = useState(isInAppBrowser)
  return (
    <>
      <Title>{say(signIn(count), lang)}</Title>
      <p>
        {say(inApp ? CANT_COME_ALONG : theyStay(count), lang)}{' '}
        {say(whatItUses(costOf(count)), lang)}
      </p>
      <ToSignIn lang={lang} />
    </>
  )
}

function Trouble(props: {
  readonly problem: Exclude<DealProblem, 'signIn'>
  readonly cost: number
  readonly lang: TableLang
  readonly again: () => void
}) {
  const { problem, cost, lang, again } = props
  const broke = problem === 'credits'
  const [title, line] = broke
    ? [NO_CREDITS, noCreditsLine(cost)]
    : problem === 'busy'
      ? [BUSY, BUSY_LINE]
      : [FAILED, FAILED_LINE]
  return (
    <div role="alert">
      <Title>{say(title, lang)}</Title>
      <p>{say(line, lang)}</p>
      <div className={styles.ways}>
        {broke && <GetCredits lang={lang} cost={cost} />}
        <Button kind={broke ? 'second' : 'main'} onClick={again}>
          {say(TRY_AGAIN, lang)}
        </Button>
      </div>
    </div>
  )
}
