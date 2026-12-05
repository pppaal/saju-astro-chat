/**
 * 로그인하면 무엇을 얻는지 — 값 한 줄('New accounts get 5 free credits — about 5 questions. No card
 * needed, nothing to cancel.') + 판독 띠(FREE · CARD · KEEPS). 로그인 시트와 /auth/signin 이 같은
 * 블록을 쓴다(브리프 §3.3 'the same panel'). 숫자는 SIGNUP_BONUS_CREDITS(creditService 의
 * SIGNUP_BONUS 에 tsc 로 묶임)에서만 온다 — 문구에 '5' 를 적지 않는다.
 *
 * 훅이 없어 서버 · 클라이언트 공용. 토큰을 쓰므로 V9Root · V9Scope 안에서 그린다.
 */

import { Fragment } from 'react'
import ReadoutStrip from '@/components/v9/ReadoutStrip'
import {
  SIGNIN,
  SIGNUP_BONUS_CREDITS,
  fillText,
  pick,
  templateParts,
  type Lang,
} from './signinCopy'
import s from './signin.module.css'

/** 판독 띠 칸 폭 — 'CHART + CHATS' 가 390 시트에서 한 줄에 들도록(시안 SignIn9). */
const READOUT_COLUMNS = 'minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 1.25fr)'

export default function SignInOffer({ locale, valueId }: { locale: Lang; valueId?: string }) {
  const n = SIGNUP_BONUS_CREDITS
  const credits = fillText(pick(SIGNIN.credits, locale), { n })
  const value = fillText(pick(SIGNIN.value, locale), { n })
  return (
    <>
      <p id={valueId} className={s.value}>
        {templateParts(value).map((part, i) =>
          'text' in part ? <Fragment key={i}>{part.text}</Fragment> : <b key={i}>{credits}</b>
        )}
      </p>
      <ReadoutStrip
        className={s.readout}
        columns={READOUT_COLUMNS}
        ariaLabel={pick(SIGNIN.readoutAria, locale)}
        cells={[
          {
            label: pick(SIGNIN.readoutFree, locale),
            value: n,
            unit: pick(SIGNIN.readoutCreditsUnit, locale),
          },
          { label: pick(SIGNIN.readoutCard, locale), value: pick(SIGNIN.readoutCardValue, locale) },
          {
            label: pick(SIGNIN.readoutKeeps, locale),
            value: pick(SIGNIN.readoutKeepsValue, locale),
          },
        ]}
      />
    </>
  )
}
