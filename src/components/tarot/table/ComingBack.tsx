'use client'

// 로그인하고 돌아오거나 새로고침하면, 스크립트가 깨어날 때까지는 서버가 그린 첫 화면이 보인다. 느린 휴대폰에서는
// 몇 초나 되고, 놓아 둔 카드가 다 사라진 것처럼 보인다. 그래서 첫 글자가 그려지기 전에 이 탭에 하던 리딩이
// 있는지만 보고, 있으면 첫 화면 대신 한 줄을 보여 준다(모양은 TarotTable.module.css 의 data-back).

import { useSyncExternalStore } from 'react'
import { RESUME_KEY } from '@/lib/tarot/table/resume'
import { say, type Pair, type TableLang } from '@/lib/tarot/table/types'
import styles from './TarotTable.module.css'

const LINE: Pair = { en: 'Picking up where you left off.', ko: '하던 데서 이어 갈게요.' }

/** 상의 첫 자식으로 실려, 나머지가 그려지기 전에 상에 표시를 남긴다. 적힌 내용은 보지 않는다. */
const MARK = `try{sessionStorage.getItem(${JSON.stringify(RESUME_KEY)})&&document.currentScript.parentNode.setAttribute('data-back','')}catch{}`

const never = () => () => {}

interface ComingBackProps {
  readonly lang: TableLang
  /** 이 요청의 CSP nonce(proxy.ts). 없으면 브라우저가 스크립트를 막고, 첫 화면이 그대로 보인다. */
  readonly nonce?: string
  /** 남겨 둔 자리가 이 사람의 것인지 아직 모른다. */
  readonly waiting: boolean
}

export function ComingBack({ lang, nonce, waiting }: ComingBackProps) {
  // 서버가 그린 화면에서만 할 일이 있다. 사이트 안에서 건너온 사람에게는 그릴 것이 없다.
  const fromServer = useSyncExternalStore(
    never,
    () => false,
    () => true
  )
  return (
    <>
      {fromServer && (
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: MARK }} />
      )}
      {(fromServer || waiting) && <p className={styles.back}>{say(LINE, lang)}</p>}
    </>
  )
}
