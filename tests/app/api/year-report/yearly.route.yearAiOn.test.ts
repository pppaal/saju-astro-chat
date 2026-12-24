/**
 * Every money test of the report from tables once more with YEAR_AI on, not a line of them changed. The
 * facts of those tests say nothing about an age: the table report comes out as before, and no model is
 * asked, not even whether it is there.
 */
import { afterAll } from 'vitest'

process.env.YEAR_AI = 'on'
afterAll(() => {
  delete process.env.YEAR_AI
})
await import('./yearly.route.test')
