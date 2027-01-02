// 지난 여섯 달. 달마다 한 번 적어 두고 다시 고치지 않는 줄이다 (month.ts).

import { SALES_PRODUCTS, type Count, type MonthRow } from '@/lib/sales/types'
import { nextReviewDay } from '@/lib/sales/windows'
import { cellText, dayKeyText, moneyText } from './words'

export const MONTHS_SHOWN = 6

export const MONTH_COLUMNS = ['온 사람', '무료 결과', '결제 창', '팔림', '돈'] as const

/** '1월', 작년 것은 '2026년 12월'. */
export function monthName(month: string, now: string): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(now).getUTCFullYear() === year ? `${number}월` : `${year}년 ${number}월`
}

/** 다섯 상품의 무료 결과를 더한 것. 한 사람이 둘을 봤으면 둘이다. */
function gotOf({ products }: MonthRow['counts']): Count {
  const counts = SALES_PRODUCTS.map((product) => products[product].got)
  if (counts.includes('unread')) return 'unread'
  const known = counts.filter((n) => typeof n === 'number')
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) : 'new'
}

export function monthCells({ counts }: MonthRow): string[] {
  return [
    cellText(counts.site.visitors),
    cellText(gotOf(counts)),
    cellText(counts.site.checkout),
    cellText(counts.site.sales),
    moneyText(counts.site.cents),
  ]
}

export function monthsHint(months: MonthRow[] | 'unread', now: string): string {
  if (months === 'unread') return '못 읽었어요.'
  if (months.length === 0) {
    return `첫 점검은 ${dayKeyText(nextReviewDay(new Date(now), months))}이에요.`
  }
  const [last] = months
  const [came, , , sold] = monthCells(last)
  return `${monthName(last.month, now)}: 온 사람 ${came}, 팔림 ${sold}`
}

/** 표 아래 작은 글씨. 표에 나온 달에 해당하는 것만. */
export function monthNotes(months: MonthRow[], now: string): string[] {
  const names = (rows: MonthRow[]) => rows.map((row) => monthName(row.month, now)).join(', ')
  const notes = ['무료 결과는 상품 다섯 개를 더한 거예요.']
  const part = months.filter((row) => !row.whole)
  if (part.length > 0)
    notes.push(`${names(part)}은 첫날부터 센 달이 아니라서 다른 달과 비교하지 않아요.`)
  const dead = months.filter((row) => row.deadButtons)
  if (dead.length > 0) notes.push(`${names(dead)}에는 몇 시간 동안 버튼이 안 눌렸어요.`)
  return notes
}
