import { describe, expect, it } from 'vitest'
import nextConfig from '../../next.config'

/** The main screen knows who is looking at it: a copy kept for everybody would show one visitor's face to another. */
describe('the main screen is never kept for everybody', () => {
  it('no header rule lets a shared cache keep "/"', async () => {
    const rules = await (
      nextConfig as unknown as {
        headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>
      }
    ).headers()
    const shared = rules.filter((rule) =>
      rule.headers.some((h) => /cache-control/i.test(h.key) && /s-maxage|public/.test(h.value))
    )
    expect(shared.length).toBeGreaterThan(0)
    expect(shared.map((rule) => rule.source)).not.toContain('/')
    // A pattern for every page would catch it just as well. Files have an ending.
    for (const { source } of shared) expect(source).not.toMatch(/^\/(\(\.\*\)|:\w+\*)$/)
  })
})
