'use client'

import { SignIn } from '@/components/site/SignIn'
import type { TableLang } from '@/lib/tarot/table/types'
import { useCountOnce } from './countOnce'
import styles from './ToSignIn.module.css'

/** 상 위의 로그인. 로그인하고 나면 이 상으로 돌아온다. */
export function ToSignIn({ lang }: { readonly lang: TableLang }) {
  useCountOnce('login_prompt_shown', 'tarot_cards')
  return (
    <div className={styles.signIn}>
      <SignIn locale={lang} callbackUrl="/tarot" />
    </div>
  )
}
