/* "나의 2027 달력" 라우트 전용 layout — 글꼴 link 만 넣는다(YearFonts). */

import type { ReactNode } from 'react'
import YearFonts from '@/components/yearReport/YearFonts'

export default function YearCalendarLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <YearFonts />
      {children}
    </>
  )
}
