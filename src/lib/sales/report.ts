// Seam, builder 1: counts, leaks and the chance of a week without a sale. Reads only.
import type { SalesReport } from './types'

export async function loadSalesReport(_now: Date = new Date()): Promise<SalesReport> {
  throw new Error('sales report: not built yet')
}
