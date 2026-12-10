import { describe, it, expect } from 'vitest'
import {
  classifyVisitSource,
  visitSourceSql,
  UTM_SOURCE_ALIASES,
  THREADS_HOST_PATTERN,
  INSTAGRAM_HOST_PATTERN,
  TIKTOK_HOST_PATTERN,
  YOUTUBE_HOST_PATTERN,
  NON_SOURCE_HOST_PATTERNS,
  VISIT_SOURCE_BUCKETS,
} from '@/lib/admin/visitSource'
import { sanitizeUtmValue } from '@/lib/analytics/utm'

describe('classifyVisitSource', () => {
  it.each([
    // utm_source 별칭
    [{ utmSource: 'threads' }, 'threads'],
    [{ utmSource: 'th' }, 'threads'],
    [{ utmSource: 'instagram' }, 'instagram'],
    [{ utmSource: 'ig' }, 'instagram'],
    // 숏폼 바이오 링크(utm_source=tiktok / youtube)
    [{ utmSource: 'tiktok', utmMedium: 'bio' }, 'tiktok'],
    [{ utmSource: 'tik_tok' }, 'tiktok'],
    [{ utmSource: 'youtube', utmMedium: 'bio' }, 'youtube'],
    [{ utmSource: 'yt' }, 'youtube'],
    // 인앱 브라우저(referrer 가 비어도)
    [{ inApp: 'threads' }, 'threads'],
    [{ inApp: 'instagram' }, 'instagram'],
    [{ inApp: 'facebook' }, 'other'],
    // referrer 호스트
    [{ referrerHost: 'www.threads.net' }, 'threads'],
    [{ referrerHost: 'l.threads.com' }, 'threads'],
    [{ referrerHost: 'l.instagram.com' }, 'instagram'],
    [{ referrerHost: 'www.tiktok.com' }, 'tiktok'],
    [{ referrerHost: 'm.youtube.com' }, 'youtube'],
    [{ referrerHost: 'youtu.be' }, 'youtube'],
    [{ referrerHost: 'www.google.com' }, 'other'],
    // 공유 링크·기타 캠페인
    [{ utmSource: 'share', utmMedium: 'tarot' }, 'other'],
    [{ utmSource: 'newsletter' }, 'other'],
    // 신호 없음
    [{}, 'direct'],
    [{ inApp: 'none' }, 'direct'],
    [{ referrerHost: '' }, 'direct'],
  ] as const)('%o → %s', (row, bucket) => {
    expect(classifyVisitSource(row)).toBe(bucket)
  })

  it('treats OAuth / checkout return hosts as no source (direct)', () => {
    expect(classifyVisitSource({ referrerHost: 'accounts.google.com' })).toBe('direct')
    expect(classifyVisitSource({ referrerHost: 'checkout.stripe.com' })).toBe('direct')
  })

  it('Threads/Instagram signals win over a generic utm (share link opened in the IG app)', () => {
    expect(classifyVisitSource({ utmSource: 'share', inApp: 'instagram' })).toBe('instagram')
    expect(classifyVisitSource({ utmSource: 'share', referrerHost: 'threads.net' })).toBe('threads')
  })

  it('Threads is checked before Instagram', () => {
    expect(classifyVisitSource({ inApp: 'threads', referrerHost: 'instagram.com' })).toBe('threads')
  })

  it('does not fold look-alike hosts', () => {
    expect(classifyVisitSource({ referrerHost: 'mythreads.net' })).toBe('other')
    expect(classifyVisitSource({ referrerHost: 'notinstagram.com' })).toBe('other')
    expect(classifyVisitSource({ referrerHost: 'nottiktok.com' })).toBe('other')
    expect(classifyVisitSource({ referrerHost: 'myyoutube.com' })).toBe('other')
  })

  it('the exact bio links survive UTM sanitising and land in their own bucket', () => {
    for (const [raw, bucket] of [
      ['tiktok', 'tiktok'],
      ['TikTok', 'tiktok'],
      ['YouTube', 'youtube'],
    ] as const) {
      const utmSource = sanitizeUtmValue(raw)
      expect(classifyVisitSource({ utmSource, utmMedium: sanitizeUtmValue('bio') })).toBe(bucket)
    }
  })

  it('TikTok and YouTube are their own buckets, ahead of other/direct', () => {
    expect(VISIT_SOURCE_BUCKETS).toEqual([
      'threads',
      'instagram',
      'tiktok',
      'youtube',
      'other',
      'direct',
    ])
  })
})

describe('visitSourceSql', () => {
  it('builds a parameterised CASE with the same aliases and host patterns as the JS side', () => {
    const q = visitSourceSql()
    const text = q.strings.join('?')
    expect(text.trim().startsWith('CASE')).toBe(true)
    expect(text).toContain('"utmSource" IN (')
    expect(text).toContain('"inApp" = ?::text')
    expect(text).toContain(`lower(COALESCE("referrerHost", '')) ~ ?::text`)
    expect(text).toContain('"utmSource" IS NOT NULL')
    expect(text.trim().endsWith('END')).toBe(true)
    for (const v of [
      ...UTM_SOURCE_ALIASES.threads,
      ...UTM_SOURCE_ALIASES.instagram,
      ...UTM_SOURCE_ALIASES.tiktok,
      ...UTM_SOURCE_ALIASES.youtube,
      THREADS_HOST_PATTERN,
      INSTAGRAM_HOST_PATTERN,
      TIKTOK_HOST_PATTERN,
      YOUTUBE_HOST_PATTERN,
      ...NON_SOURCE_HOST_PATTERNS,
      'threads',
      'instagram',
      'tiktok',
      'youtube',
      'other',
      'direct',
      'facebook',
    ]) {
      expect(q.values).toContain(v)
    }
  })

  it('JS and SQL host patterns are valid in both engines (no lookarounds/escapes)', () => {
    for (const p of [
      THREADS_HOST_PATTERN,
      INSTAGRAM_HOST_PATTERN,
      TIKTOK_HOST_PATTERN,
      YOUTUBE_HOST_PATTERN,
      ...NON_SOURCE_HOST_PATTERNS,
    ]) {
      expect(() => new RegExp(p)).not.toThrow()
      expect(p).not.toMatch(/\\|\(\?/)
    }
  })
})
