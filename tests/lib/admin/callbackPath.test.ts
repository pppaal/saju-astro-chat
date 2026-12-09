import { describe, it, expect } from 'vitest'
import { adminCallbackPath } from '@/lib/admin/callbackPath'

describe('adminCallbackPath', () => {
  it('keeps admin paths and their query', () => {
    expect(adminCallbackPath('/admin')).toBe('/admin')
    expect(adminCallbackPath('/admin/automation')).toBe('/admin/automation')
    expect(adminCallbackPath('/admin/users?q=user13')).toBe('/admin/users?q=user13')
    expect(adminCallbackPath('/admin/credits?tab=refund&pi=pi_seed_01')).toBe(
      '/admin/credits?tab=refund&pi=pi_seed_01'
    )
    expect(adminCallbackPath('/admin/users?q=user07%40example.test')).toBe(
      '/admin/users?q=user07%40example.test'
    )
  })

  it('falls back to /admin for anything outside the admin area', () => {
    for (const bad of [
      null,
      undefined,
      '',
      '/',
      '/adminx',
      '/admin/../api/me',
      '//evil.example',
      'https://evil.example/admin',
      '/admin//evil.example',
      '/admin/%2e%2e/x',
      '/admin\\evil',
      '/profile',
      `/admin/${'a'.repeat(400)}`,
    ]) {
      expect(adminCallbackPath(bad as string | null | undefined)).toBe('/admin')
    }
  })

  it('drops a query with unexpected characters but keeps the path', () => {
    expect(adminCallbackPath('/admin/users?q=<script>')).toBe('/admin/users')
  })
})
