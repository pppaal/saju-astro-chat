import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn() }))
vi.mock('@/lib/auth/admin', () => ({ isAdminUser: vi.fn() }))
vi.mock('next/headers', () => ({ headers: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND')
  }),
}))
vi.mock('@/app/admin/AdminNav', () => ({ default: () => null }))

import AdminLayout from '@/app/admin/layout'
import { getServerSession } from '@/lib/auth/session'
import { headers } from 'next/headers'

function withPath(path: string | null) {
  vi.mocked(headers).mockResolvedValue(
    new Headers(path ? { 'x-pathname': path } : {}) as unknown as Awaited<
      ReturnType<typeof headers>
    >
  )
}

describe('admin layout sign-in guard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getServerSession).mockResolvedValue(null)
  })

  it('returns to the requested admin page after sign-in', async () => {
    withPath('/admin/automation')
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'REDIRECT:/auth/signin?callbackUrl=%2Fadmin%2Fautomation'
    )
  })

  it('keeps the query of a deep link', async () => {
    withPath('/admin/users?q=user13')
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      `REDIRECT:/auth/signin?callbackUrl=${encodeURIComponent('/admin/users?q=user13')}`
    )
  })

  it('falls back to /admin when the path is missing or not an admin path', async () => {
    withPath(null)
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'REDIRECT:/auth/signin?callbackUrl=%2Fadmin'
    )
    withPath('//evil.example')
    await expect(AdminLayout({ children: null })).rejects.toThrow(
      'REDIRECT:/auth/signin?callbackUrl=%2Fadmin'
    )
  })
})
