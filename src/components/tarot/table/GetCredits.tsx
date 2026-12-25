'use client'

import { Button, ButtonLink } from '@/components/site/Button'
import { useOptionalCreditModal } from '@/contexts/CreditModalContext'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import { useCountOnce } from './countOnce'

const GET_CREDITS: Pair = { en: 'Get credits', ko: '크레딧 충전하기' }

/** 충전하고 나면 이 상으로 돌아온다(CreditBadge 와 같은 열쇠). */
function comeBackHere() {
  try {
    localStorage.setItem('checkout_return_url', '/tarot')
  } catch {
    // 저장소가 막혀 있으면 충전 뒤에 홈으로 간다.
  }
}

/**
 * 충전하러 가는 길. 사이트의 다른 곳과 같은 창을 연다 — 처음 사는 사람만의 팩은 그 창에만 있다.
 * 안내가 보인 순간에 세었으므로 창을 열 때는 다시 세지 않는다.
 */
export function GetCredits(props: { readonly lang: TableLang; readonly cost: number }) {
  const { lang, cost } = props
  const credit = useOptionalCreditModal()
  useCountOnce('credits_depleted_shown')
  if (credit) {
    const open = () => {
      comeBackHere()
      credit.showDepleted({ required: cost }, { counted: true })
    }
    return (
      <Button aria-haspopup="dialog" onClick={open}>
        {say(GET_CREDITS, lang)}
      </Button>
    )
  }
  return (
    <ButtonLink href="/pricing" onClick={comeBackHere}>
      {say(GET_CREDITS, lang)}
    </ButtonLink>
  )
}
