'use client'

import type { MouseEvent, ReactNode } from 'react'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { useHome } from './HomeFace'

/** Counts a tap on any link of the part below the bands, whatever draws that link. */
export function MoreTaps({ className, children }: { className: string; children: ReactNode }) {
  const { face } = useHome()
  const count = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as Element).closest('a')) trackFunnel(`home_${face}.more`)
  }
  return (
    <div className={className} onClickCapture={count}>
      {children}
    </div>
  )
}
