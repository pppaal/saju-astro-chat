/** /about says how our name is written, and names a founder only when there is one. */
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AboutPage from '@/app/about/page'
import { founder } from '@/lib/config/founder'
import { showPage } from '../../helpers/sitePage'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/about') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

afterEach(cleanup)

describe('/about', () => {
  it('says once that our name is also written with a space', async () => {
    const main = showPage(await AboutPage()).querySelector('main')!
    for (const script of main.querySelectorAll('script')) script.remove()
    expect(main.textContent?.match(/Destiny Pal/g)).toHaveLength(1)
  })

  it('names the founder that lib/config/founder.ts names, and nobody while it is empty', async () => {
    const page = showPage(await AboutPage())
    const section = page.querySelector('#founder')
    if (founder) return expect(section?.textContent).toContain(founder.name)
    expect(section).toBeNull()
    expect(page.innerHTML).not.toMatch(/founded|"founder"/)
  })
})
