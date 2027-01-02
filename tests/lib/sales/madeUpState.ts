// What is kept before anything has happened, complete, so that a test only names what it is about.
import { FIRST_VALUES, type SalesState } from '@/lib/sales/types'

export const madeUpState = (over: Partial<SalesState> = {}): SalesState => ({
  v: 1,
  cards: FIRST_VALUES,
  startedAt: null,
  changes: [],
  fixed: [],
  pauses: [],
  plan: null,
  orders: [],
  ordersReadAt: null,
  lastRun: null,
  ...over,
})
