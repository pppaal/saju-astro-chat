'use client'

// 아래에서 올라오는 종이 한 장(넓은 화면에서는 가운데). 장수 고르기와 메뉴가 쓴다.
// Esc · 바깥 누르기 · 휴대폰의 뒤로 단추로 닫히고, 열려 있는 동안 초점은 안에 머문다.

import type { ReactNode } from 'react'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useModalDismiss } from '@/hooks/useModalA11y'
import styles from './Sheet.module.css'
import { useBackCloses } from './useBackButton'

export interface SheetProps {
  /** 화면을 읽어 주는 기능이 읽는 이름. */
  readonly label: string
  /** 다시 그려도 같은 함수여야 한다(useCallback). 바뀔 때마다 스크롤 잠금이 풀렸다 다시 걸린다. */
  readonly onClose: () => void
  readonly children: ReactNode
}

export function Sheet({ label, onClose, children }: SheetProps) {
  const inside = useFocusTrap(true, { autoFocus: false })
  useModalDismiss(true, onClose)
  useBackCloses(onClose)
  return (
    <div
      className={styles.dim}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={inside} tabIndex={-1} className={styles.paper}>
        {children}
      </div>
    </div>
  )
}
