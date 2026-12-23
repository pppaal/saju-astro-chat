'use client'

import Link from 'next/link'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './GetCredits.module.css'

const GET_CREDITS: Pair = { en: 'Get credits', ko: '크레딧 충전하기' }

/** 충전하고 나면 이 상으로 돌아온다(CreditBadge 와 같은 열쇠). */
function comeBackHere() {
  try {
    localStorage.setItem('checkout_return_url', '/tarot')
  } catch {
    // 저장소가 막혀 있으면 충전 뒤에 홈으로 간다.
  }
}

/** 충전하러 가는 길. 돌아올 곳을 적어 두고 간다. */
export function GetCredits({ lang }: { readonly lang: TableLang }) {
  return (
    <Link href="/pricing" prefetch={false} className={styles.link} onClick={comeBackHere}>
      {say(GET_CREDITS, lang)}
    </Link>
  )
}
