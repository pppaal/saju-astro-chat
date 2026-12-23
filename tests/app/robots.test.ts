/**
 * robots.txt: what a robot may open.
 *
 * It once closed our styles and scripts, so Google saw nearly empty pages. That pages with a do-not-show tag
 * stay readable is checked in ownAddress.guard.test.ts, against the pages themselves.
 *
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.doUnmock('@/i18n/localeSwitch')
  vi.resetModules()
})

async function rulesFor(robot: string, korean = false) {
  if (korean) {
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
  }
  const { default: robots } = await import('@/app/robots')
  const rules = [robots().rules].flat()
  // A robot follows the group with its own name only. Without one it follows '*'.
  const rule = rules.find((r) => r.userAgent === robot) ?? rules.find((r) => r.userAgent === '*')!
  const closed = [rule.disallow ?? []].flat()
  return { mayOpen: (address: string) => !closed.some((start) => address.startsWith(start)) }
}

const SEARCH = ['Googlebot', 'Bingbot']
const ASSISTANTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
]

describe('robots.txt', () => {
  it.each([...SEARCH, ...ASSISTANTS])(
    '%s may read our pages, styles and scripts',
    async (robot) => {
      const { mayOpen } = await rulesFor(robot)
      const open = [
        '/',
        '/2027',
        '/_next/static/chunks/main.js',
        '/_next/static/css/app.css',
        '/blog',
        '/calendar',
        '/compatibility/free',
        '/destiny',
        '/integrated-report',
        '/llms.txt',
        '/og/calendar',
        '/tarot/cards/the-fool',
        '/tarot/daily',
      ]
      expect(open.filter((address) => !mayOpen(address))).toEqual([])
    }
  )

  it.each([...SEARCH, ...ASSISTANTS])('%s may not open private addresses', async (robot) => {
    const { mayOpen } = await rulesFor(robot)
    const closed = [
      '/admin/dashboard',
      '/api/auth/session',
      '/api/tarot/history',
      '/private/x',
      '/profile/x',
      '/shared/abc',
      '/success/x',
      '/tarot/history/x',
    ]
    expect(closed.filter(mayOpen)).toEqual([])
  })

  it('closes the same addresses under /ko once Korean is switched on', async () => {
    const { mayOpen } = await rulesFor('Googlebot', true)
    expect(['/ko/admin/dashboard', '/ko/shared/abc', '/admin/dashboard'].filter(mayOpen)).toEqual(
      []
    )
    expect(['/ko', '/ko/calendar', '/ko/tarot/history'].filter((a) => !mayOpen(a))).toEqual([])
  })

  it('names the page list', async () => {
    const { default: robots } = await import('@/app/robots')
    const base = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
    expect(robots().sitemap).toBe(`${base}/sitemap.xml`)
  })
})
