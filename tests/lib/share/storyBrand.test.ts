import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  normalizeIgHandle,
  shareBrandDomain,
  storyBrandHandle,
} from '@/lib/share/storyBrand'

describe('storyBrand', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is a 9:16 story canvas (1080x1920)', () => {
    expect(STORY_WIDTH).toBe(1080)
    expect(STORY_HEIGHT).toBe(1920)
    expect(STORY_WIDTH / STORY_HEIGHT).toBeCloseTo(9 / 16)
  })

  it('normalizes an Instagram handle with or without @', () => {
    expect(normalizeIgHandle('destinypal')).toBe('destinypal')
    expect(normalizeIgHandle('  @destiny.pal_ ')).toBe('destiny.pal_')
    expect(normalizeIgHandle('@@destinypal')).toBe('destinypal')
  })

  it('rejects empty or malformed handles (line is then omitted)', () => {
    expect(normalizeIgHandle(undefined)).toBeNull()
    expect(normalizeIgHandle(null)).toBeNull()
    expect(normalizeIgHandle('')).toBeNull()
    expect(normalizeIgHandle('@')).toBeNull()
    expect(normalizeIgHandle('destiny pal')).toBeNull()
    expect(normalizeIgHandle('https://instagram.com/destinypal')).toBeNull()
    expect(normalizeIgHandle('a'.repeat(31))).toBeNull()
  })

  it('reads SOCIAL_IG_HANDLE and returns null when unset', () => {
    vi.stubEnv('SOCIAL_IG_HANDLE', '@destinypal')
    expect(storyBrandHandle()).toBe('destinypal')
    vi.stubEnv('SOCIAL_IG_HANDLE', '')
    expect(storyBrandHandle()).toBeNull()
  })

  it('derives the printed domain from NEXT_PUBLIC_BASE_URL with the same fallback as the cards', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_URL', 'https://www.example.com/')
    expect(shareBrandDomain()).toBe('www.example.com')
    vi.stubEnv('NEXT_PUBLIC_BASE_URL', '')
    expect(shareBrandDomain()).toBe('destinypal.com')
  })
})
