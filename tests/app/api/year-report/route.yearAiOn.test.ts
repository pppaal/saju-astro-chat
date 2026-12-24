/** Every test of the first yearly report once more with YEAR_AI on: alone, that switch does nothing. */
import { afterAll } from 'vitest'

process.env.YEAR_AI = 'on'
afterAll(() => {
  delete process.env.YEAR_AI
})
await import('./route.test')
