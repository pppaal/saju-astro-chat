/**
 * The share pictures of single pages (/og/<page>): each is drawn without any network call, has the size
 * that link previews expect, and is used by the page whose address stands in it.
 *
 * @vitest-environment node
 */
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  PAGE_CARDS,
  PAGE_CARD_FILES,
  pageCardImage,
  parsePageCardFile,
  type PageCardId,
} from '@/lib/share/pageCards'

const IDS = Object.keys(PAGE_CARDS) as PageCardId[]

/** The file that names the picture of each page. */
const USED_IN: Record<PageCardId, string> = {
  home: 'src/app/(main)/page.tsx',
  'destiny-counselor': 'src/app/destiny-counselor/layout.tsx',
  tarot: 'src/app/tarot/layout.tsx',
  'integrated-report': 'src/app/calendar/birthPageMeta.ts',
  destiny: 'src/app/calendar/birthPageMeta.ts',
  'compatibility-free': 'src/app/compatibility/free/layout.tsx',
  'compatibility-counselor': 'src/app/compatibility/counselor/layout.tsx',
  'tarot-daily': 'src/app/tarot/daily/dailyMeta.ts',
}

describe('page share pictures', () => {
  it.each(IDS)('%s is used by the page whose address it shows', (id) => {
    const source = readFileSync(path.resolve(process.cwd(), USED_IN[id]), 'utf8')
    expect(source).toContain(`'/og/${id}'`)
    expect(source).toContain(PAGE_CARDS[id].path)
  })

  it('knows its own addresses and nothing else', () => {
    expect(PAGE_CARD_FILES).toEqual(IDS)
    expect(parsePageCardFile('destiny')).toEqual({ id: 'destiny', locale: 'en' })
    for (const file of ['no-such-page', 'destiny-ko', '../destiny', 'constructor', '']) {
      expect(parsePageCardFile(file)).toBeNull()
    }
  })

  it('writes "free" only where it is true', () => {
    for (const id of IDS) {
      const { en, ko } = PAGE_CARDS[id]
      const paid = ['destiny-counselor', 'tarot', 'compatibility-counselor'].includes(id)
      expect(/no sign-in/i.test(en.price), id).toBe(!paid)
      expect(ko.price.includes('로그인 없이'), id).toBe(!paid)
    }
  })

  it.each(['destiny-counselor', 'tarot', 'compatibility-counselor'] as const)(
    'says on the picture of %s that an AI writes the answer',
    (id) => {
      const { en, ko } = PAGE_CARDS[id]
      expect(en.sub).toMatch(/\bAI\b/)
      expect(ko.sub).toContain('AI')
    }
  )

  it('no page shows the pictures of the old look any more', () => {
    const old = execSync("grep -rlE 'og-card-v2|og-image\\.png' src || true", { encoding: 'utf8' })
    expect(old).toBe('')
  })
})

describe('drawing', () => {
  const remote: string[] = []
  const realFetch = globalThis.fetch

  beforeAll(() => {
    // The drawing program reads one part of itself through a data: address. Everything else is network.
    globalThis.fetch = (async (input: unknown) => {
      const url = String(input instanceof Request ? input.url : input)
      if (!url.startsWith('data:')) {
        remote.push(url)
        throw new Error('network is off in this test')
      }
      const body = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
      return new Response(new Uint8Array(body))
    }) as typeof fetch
  })
  afterAll(() => {
    globalThis.fetch = realFetch
  })

  it.each(IDS)('%s is a 1200x630 picture, made without the network', async (id) => {
    const res = await pageCardImage(id, 'en')
    const png = Buffer.from(await res.arrayBuffer())
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    // An empty sheet of paper has far fewer bytes.
    expect(png.length).toBeGreaterThan(60_000)
    expect(remote).toEqual([])
  })

  it('the daily card shows the ink deck while the tarot table is on', async () => {
    const draw = async () => (await pageCardImage('tarot-daily', 'en')).arrayBuffer()
    vi.stubEnv('TAROT_TABLE', 'off')
    const drawn = Buffer.from(await draw())
    vi.stubEnv('TAROT_TABLE', 'on')
    const ink = Buffer.from(await draw())
    vi.stubEnv('TAROT_TABLE', 'off')
    expect(Buffer.from(await draw()).equals(drawn)).toBe(true)
    vi.unstubAllEnvs()
    expect(ink.equals(drawn)).toBe(false)
    expect(remote).toEqual([])
  })

  it('may be kept for a day, not for a year: the address stays the same when the picture changes', async () => {
    const res = await pageCardImage('destiny', 'en')
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400')
  })
})

describe('when Korean is switched on', () => {
  afterEach(() => {
    vi.doUnmock('@/i18n/localeSwitch')
    vi.resetModules()
  })

  it('there is a Korean picture for each page, and Korean pages name it', async () => {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    const cards = await import('@/lib/share/pageCards')
    expect(cards.PAGE_CARD_FILES).toHaveLength(IDS.length * 2)
    expect(cards.parsePageCardFile('destiny-ko')).toEqual({ id: 'destiny', locale: 'ko' })

    const { generateLocalizedMetadata } = await import('@/components/seo/SEO')
    const words = { title: 'T', description: 'D' }
    const picture = (locale: 'en' | 'ko', ogImage: string) =>
      String(
        (
          generateLocalizedMetadata({ en: words, ko: words, ogImage }, locale).twitter
            ?.images as string[]
        )[0]
      )
    expect(picture('en', '/og/destiny')).toMatch(/\/og\/destiny$/)
    expect(picture('ko', '/og/destiny')).toMatch(/\/og\/destiny-ko$/)
    expect(picture('ko', '/some-picture.png')).toMatch(/\/some-picture\.png$/)
  })
})
