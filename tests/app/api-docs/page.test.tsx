import { render, screen } from '@testing-library/react'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const visitor = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ko' }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => visitor.locale }))
vi.mock('next/navigation', () => ({ usePathname: () => '/api-docs' }))

import ApiDocsPage from '@/app/api-docs/page'
import { ToastProvider } from '@/components/ui/Toast'

const show = async () => render(<ToastProvider>{await ApiDocsPage()}</ToastProvider>)

beforeEach(() => {
  visitor.locale = 'en'
  vi.stubGlobal('fetch', vi.fn())
})

describe('/api-docs', () => {
  it('says that nobody needs it for a reading, and where the old file is', async () => {
    await show()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('API documentation')
    expect(screen.getByText(/You don’t need it for a reading/)).toBeInTheDocument()
    const file = screen.getByRole('link', { name: /The old description/ })
    expect(file).toHaveAttribute('href', '/openapi.json')
    expect(file).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('link', { name: /Write to us/ })).toHaveAttribute('href', '/contact')
    expect(screen.getByRole('main').textContent).not.toMatch(/[가-힣]/)
  })

  it('has its Korean words', async () => {
    visitor.locale = 'ko'
    await show()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('API 문서')
  })

  it('is right to call the file out of date', () => {
    const root = process.cwd()
    const { paths } = JSON.parse(readFileSync(join(root, 'public/openapi.json'), 'utf8')) as {
      paths: Record<string, unknown>
    }
    const all = Object.keys(paths)
    const here = all.filter((path) => existsSync(join(root, 'src/app', path, 'route.ts')))
    // When most of it is true again, the sentence on the page has to go.
    expect(here.length).toBeLessThan(all.length / 2)
  })
})
