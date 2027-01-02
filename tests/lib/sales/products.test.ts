import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  PRODUCT_OF_CHARGE,
  productOfPath,
  productOfSale,
  type Checkout,
} from '@/lib/sales/products'

describe('the product of a page', () => {
  it.each([
    ['tarot', ['/tarot', '/tarot/daily', '/tarot/general-insight/one-card']],
    ['year', ['/2027', '/2027/result', '/year-report', '/year-report/abc']],
    ['couple', ['/compatibility/free', '/compatibility/counselor']],
    ['counselor', ['/destiny-counselor']],
    ['calendar', ['/calendar', '/calendar/result', '/calendar/how']],
    [null, ['/tarot/cards', '/tarot/cards/the-sun', '/tarot/history', '/tarot/couple/1']],
    [null, ['/', '/pricing', '/compatibility', '/compatibility/zodiac', '/destiny', '/tarots', '']],
  ])('%s', (product, paths) => {
    for (const path of paths) expect(productOfPath(path), path).toBe(product)
  })

  it('is unknown without a page', () => {
    expect(productOfPath(null)).toBeNull()
  })
})

describe('the product of a charge', () => {
  // A renamed label would silently count nobody.
  it.each([
    ['tarot/interpret-stream', 'src/app/api/tarot/interpret-stream/route.ts'],
    ['tarot/followup', 'src/app/api/tarot/followup/route.ts'],
    ['year-report', 'src/app/api/year-report/route.ts'],
    ['compatibility/counselor', 'src/app/api/compatibility/counselor/route.ts'],
    ['counselor/realtime', 'src/app/api/counselor/realtime/route.ts'],
  ])('%s is still the label that is written down', (label, file) => {
    expect(PRODUCT_OF_CHARGE).toHaveProperty([label])
    expect(readFileSync(file, 'utf8')).toContain(`apiRoute: '${label}'`)
  })
})

describe('the product of a sale', () => {
  const at = (time: string) => new Date(`2026-03-${time}:00.000Z`)
  const sale = { at: at('11T12:00'), userId: 'made-up-1' }
  const open = (time: string, product: Checkout['product'], who = sale.userId): Checkout => ({
    at: at(time),
    who,
    product,
  })

  it('is the one of the last payment window before it', () => {
    const list = [open('11T11:58', 'tarot'), open('11T09:00', 'year'), open('11T12:01', 'couple')]
    expect(productOfSale(sale, list)).toBe('tarot')
  })

  it('stays unknown without a window, with an older one, or with somebody else’s', () => {
    expect(productOfSale(sale, [])).toBeNull()
    expect(productOfSale(sale, [open('10T11:59', 'tarot')])).toBeNull()
    expect(productOfSale(sale, [open('10T12:00', 'tarot')])).toBe('tarot')
    expect(productOfSale(sale, [open('11T11:58', 'tarot', 'made-up-2')])).toBeNull()
  })

  it('stays unknown when the last window has no product, even if an earlier one has', () => {
    expect(productOfSale(sale, [open('11T09:00', 'year'), open('11T11:58', null)])).toBeNull()
  })
})
