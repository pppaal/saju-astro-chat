'use client'

// 지금 쓰는 로그인 칸(약관 확인 포함)에 상의 종이와 글씨를 입힌 것. 동작은 GoogleLoginPanel 그대로다.
// 그 파일의 마크업이 바뀌면 SignInPanel.module.css 도 함께 본다.

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import type { TableLang } from '@/lib/tarot/table/types'
import styles from './SignInPanel.module.css'

export function SignInPanel({ lang }: { readonly lang: TableLang }) {
  return (
    <GoogleLoginPanel locale={lang} callbackUrl="/tarot" variant="light" className={styles.panel} />
  )
}
