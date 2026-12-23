/**
 * /llms.txt tells AI helpers what DestinyPal is. As a file written by hand it was out of date: it named a
 * language that is switched off and left out the free calendar. Now it comes from code. Here it is checked
 * against code: addresses, prices, the calendar rules.
 *
 * @vitest-environment node
 */
import { existsSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sitemap from '@/app/sitemap'
import { HOW_DECIDES } from '@/lib/calendar-engine/plain/plainWords'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'

async function answer(): Promise<Response> {
  vi.resetModules()
  const { GET } = await import('@/app/llms.txt/route')
  return GET()
}
const read = async () => (await answer()).text()

beforeEach(() => {
  vi.stubEnv('YEAR_REPORT_2027', undefined)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.doUnmock('@/lib/config/founder')
})

describe('/llms.txt', () => {
  it('answers as plain text, and no file of the same name stands in the way', async () => {
    const response = await answer()
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
    expect(existsSync('public/llms.txt')).toBe(false)
  })

  it('names only addresses of the page list, each one once', async () => {
    const listed = new Set(sitemap().map(({ url }) => url))
    const named = [...(await read()).matchAll(/\]\((\S+?)\)/g)].map(([, url]) => url)
    expect(named.length).toBeGreaterThan(15)
    expect(named.filter((url) => !listed.has(url))).toEqual([])
    expect(new Set(named).size).toBe(named.length)
  })

  it('gives the prices of the price tables, and not the pack for first buyers only', async () => {
    const text = await read()
    expect(text).toContain(`the whole year costs ${CREDIT_COSTS.yearReport} credits`)
    const { mini, ultimate, starter } = CREDIT_PACKS
    expect(text).toContain(`${mini.credits} credits for $${mini.pricing.usd}`)
    expect(text).toContain(`${ultimate.credits} credits for $${ultimate.pricing.usd}`)
    expect(text).not.toContain(`$${starter.pricing.usd}`)
  })

  it('says the same about the calendar as the page that explains it', async () => {
    const page = HOW_DECIDES.sections.flatMap((part) => part.paras.map((p) => p.en)).join(' ')
    const text = await read()
    for (const words of [
      '8 strongest signals',
      'your other days in the same month, not with other people',
    ]) {
      expect(page).toContain(words)
      expect(text).toContain(words)
    }
  })

  it('leaves the year calendar out while its sale is off', async () => {
    expect(await read()).toContain('/2027')
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect(await read()).not.toContain('2027')
  })

  it('writes our name both ways, the one with a space once', async () => {
    const text = await read()
    expect(text.startsWith('# DestinyPal\n\n> DestinyPal (also written Destiny Pal) ')).toBe(true)
    expect(text.match(/Destiny Pal/g)).toHaveLength(1)
  })

  it('names no founder until the founder file is filled in', async () => {
    expect(await read()).not.toMatch(/found/)
    vi.doMock('@/lib/config/founder', () => ({
      founder: {
        name: 'Test Person',
        line: { en: 'Test Person is made up.', ko: '' },
        links: [],
        writesArticles: false,
      },
    }))
    expect(await read()).toContain(
      '\n\nDestinyPal was founded by Test Person. Test Person is made up.\n\n'
    )
  })
})
