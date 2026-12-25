/* "나의 2027 달력" 라우트 전용 layout — 사이트의 두 글꼴을 글보다 먼저 부른다. */

import type { ReactNode } from 'react'
import { EarlyFonts } from '@/components/calendar/EarlyFonts'

export default function YearCalendarLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <EarlyFonts />
      {children}
    </>
  )
}
