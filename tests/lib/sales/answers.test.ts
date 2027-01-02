// Failed and missing answers, over made-up rows. The SQL itself was proved on a local Postgres.
import { beforeEach, expect, it, vi } from 'vitest'
import type { Prisma } from '@prisma/client'

const { findOrphanedCharges } = vi.hoisted(() => ({ findOrphanedCharges: vi.fn() }))
vi.mock('@/lib/credits/reconcileActivity', () => ({ findOrphanedCharges }))

import { readFailedAnswers, readMissingAnswers } from '@/lib/sales/answers'
import type { SalesDb } from '@/lib/sales/count'

const SPAN = { from: '2027-01-18T05:00:00.000Z', to: '2027-02-15T11:10:00.000Z' }
const at = (iso: string) => new Date(iso)
const charge = (userId: string) => ({ userId })

beforeEach(() => {
  findOrphanedCharges
    .mockReset()
    .mockResolvedValue({ scanned: 3, linked: 1, orphaned: [charge('a'), charge('boss')] })
})

it('failed: refunds of our own answers, without admins, one answer for rows written together', async () => {
  const asked: Prisma.Sql[] = []
  const db = {
    $queryRaw: async (query: Prisma.Sql) => {
      asked.push(query)
      return [{ failed: 4n }]
    },
  } as unknown as SalesDb
  expect(await readFailedAnswers(db, SPAN, ['boss'])).toBe(4)
  expect(asked[0].text).toContain(`t."type" = 'REFUND'`)
  expect(asked[0].text).toContain(`interval '5 seconds'`)
  expect(asked[0].values).toContainEqual(['boss'])
  const routes = asked[0].values.find((v) => Array.isArray(v) && v.length > 1)
  expect(routes).toContain('tarot/interpret-stream')
})

it('missing: nobody reads an answer that is still being written', async () => {
  expect(await readMissingAnswers(SPAN, ['boss'], at('2027-02-15T11:10:00Z'))).toBe(1)
  expect(findOrphanedCharges).toHaveBeenCalledWith({
    since: at('2027-01-18T05:00:00Z'),
    until: at('2027-02-15T10:10:00Z'),
    limit: 5000,
  })
})

it('missing: a span that is over ends one moment before the next day', async () => {
  await readMissingAnswers(SPAN, [], at('2027-03-01T00:00:00Z'))
  expect(findOrphanedCharges.mock.calls[0][0].until).toEqual(at('2027-02-15T11:09:59.999Z'))
})

it('missing: too many to look through is not known', async () => {
  findOrphanedCharges.mockResolvedValue({ scanned: 5000, linked: 5000, orphaned: [] })
  await expect(readMissingAnswers(SPAN, [], at('2027-03-01T00:00:00Z'))).rejects.toThrow()
})
