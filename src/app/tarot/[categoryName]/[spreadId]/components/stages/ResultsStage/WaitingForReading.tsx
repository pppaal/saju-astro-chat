'use client'

import { useEffect, useState } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import styles from '../../../reading.module.css'
import { READING_WORDS } from '../../../words'

/** 기다림이 이보다 길면 한 줄 더 말해 준다. */
const LONG_WAIT_MS = 25000

/**
 * 해석이 30-60s 가 걸리는 경우가 있어, 기다리는 표시만 두면 멈춘 줄 알고 사용자가
 * 새로고침/재시도하다 idempotency 충돌이 나는 회귀 — 25s 가 지나면 안내문을 한 번 더 보여 준다.
 */
function useLongWait(): boolean {
  const [long, setLong] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG_WAIT_MS)
    return () => clearTimeout(timer)
  }, [])
  return long
}

/** Until the first words of the reading are there. */
export function WaitingForReading({ locale }: { locale: SiteLocale }) {
  const words = READING_WORDS[locale].results
  const long = useLongWait()
  return (
    <>
      <Loading locale={locale} label={words.writing} />
      {long && <p className={styles.note}>{words.longer}</p>}
    </>
  )
}
