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

  it('mixed signals follow the same order: a TikTok/YouTube bio link opened in the IG app is instagram', () => {
    expect(classifyVisitSource({ utmSource: 'tiktok', inApp: 'instagram' })).toBe('instagram')
    expect(classifyVisitSource({ utmSource: 'youtube', inApp: 'threads' })).toBe('threads')
    expect(classifyVisitSource({ utmSource: 'tiktok', referrerHost: 'm.youtube.com' })).toBe(
      'tiktok'
    )
    expect(classifyVisitSource({ utmSource: 'share', referrerHost: 'www.tiktok.com' })).toBe(
      'tiktok'
    )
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

  /**
   * SQL CASE 를 가지(WHEN … THEN 버킷)로 풀어 낸다 — 값이 어느 조각 뒤에 오는지로 종류를 가른다:
   * `IN (`/`,` 뒤 = utm 별칭, `"inApp" = ` 뒤 = 인앱 값, `~ ` 뒤 = 호스트 패턴, `THEN `/`ELSE ` 뒤 = 버킷.
   */
  function sqlBranches() {
    const q = visitSourceSql()
    type Branch = { bucket: string; utm: string[]; inApp: string[]; hosts: string[] }
    const branches: Branch[] = []
    let cur: Omit<Branch, 'bucket'> = { utm: [], inApp: [], hosts: [] }
    q.values.forEach((value, i) => {
      const before = q.strings[i]
      const v = String(value)
      if (/\b(?:THEN|ELSE)\s*$/.test(before)) {
        branches.push({ bucket: v, ...cur })
        cur = { utm: [], inApp: [], hosts: [] }
      } else if (/"inApp" = $/.test(before)) cur.inApp.push(v)
      else if (/~ $/.test(before)) cur.hosts.push(v)
      else if (/(?:IN \(|,\s*)$/.test(before)) cur.utm.push(v)
      else throw new Error(`unclassified SQL value ${v} after ${JSON.stringify(before)}`)
    })
    return branches
  }

  /** 풀어 낸 SQL 가지를 위에서부터 평가(첫 일치) — 'other' 가지만 아래 규칙으로 직접 확인한다. */
  function sqlClassify(row: { utmSource?: string; inApp?: string; referrerHost?: string }): string {
    const host = (row.referrerHost ?? '').toLowerCase()
    for (const b of sqlBranches()) {
      if (b.bucket === 'other') {
        const external = host !== '' && !b.hosts.some((p) => new RegExp(p).test(host))
        if (row.utmSource != null || b.inApp.includes(row.inApp ?? '') || external) return 'other'
        continue
      }
      if (b.bucket === 'direct') return 'direct'
      if (
        (row.utmSource != null && b.utm.includes(row.utmSource)) ||
        b.inApp.includes(row.inApp ?? '') ||
        (host !== '' && b.hosts.some((p) => new RegExp(p).test(host)))
      ) {
        return b.bucket
      }
    }
    throw new Error('CASE without ELSE')
  }

  it('THEN buckets come in exactly the JS precedence order (VISIT_SOURCE_BUCKETS)', () => {
    expect(sqlBranches().map((b) => b.bucket)).toEqual([...VISIT_SOURCE_BUCKETS])
  })

  it('each named branch carries its own aliases and host pattern, nothing else', () => {
    const byBucket = Object.fromEntries(sqlBranches().map((b) => [b.bucket, b]))
    expect(byBucket.threads.utm).toEqual([...UTM_SOURCE_ALIASES.threads])
    expect(byBucket.threads.inApp).toEqual(['threads'])
    expect(byBucket.threads.hosts).toEqual([THREADS_HOST_PATTERN])
    expect(byBucket.instagram.utm).toEqual([...UTM_SOURCE_ALIASES.instagram])
    expect(byBucket.instagram.inApp).toEqual(['instagram'])
    expect(byBucket.instagram.hosts).toEqual([INSTAGRAM_HOST_PATTERN])
    expect(byBucket.tiktok.utm).toEqual([...UTM_SOURCE_ALIASES.tiktok])
    expect(byBucket.tiktok.inApp).toEqual([])
    expect(byBucket.tiktok.hosts).toEqual([TIKTOK_HOST_PATTERN])
    expect(byBucket.youtube.utm).toEqual([...UTM_SOURCE_ALIASES.youtube])
    expect(byBucket.youtube.inApp).toEqual([])
    expect(byBucket.youtube.hosts).toEqual([YOUTUBE_HOST_PATTERN])
    expect(byBucket.other.inApp).toEqual(['facebook'])
    expect(byBucket.other.hosts).toEqual([...NON_SOURCE_HOST_PATTERNS])
  })

  it('SQL and JS agree row by row, including mixed signals', () => {
    const rows = [
      { utmSource: 'threads' },
      { utmSource: 'ig' },
      { utmSource: 'tiktok' },
      { utmSource: 'yt' },
      { utmSource: 'share' },
      { inApp: 'threads' },
      { inApp: 'instagram' },
      { inApp: 'facebook' },
      { referrerHost: 'l.threads.com' },
      { referrerHost: 'l.instagram.com' },
      { referrerHost: 'www.tiktok.com' },
      { referrerHost: 'youtu.be' },
      { referrerHost: 'www.google.com' },
      { referrerHost: 'accounts.google.com' },
      { referrerHost: 'checkout.stripe.com' },
      {},
      // 섞인 신호 — 가지 순서가 결과를 정한다.
      { utmSource: 'tiktok', inApp: 'instagram' },
      { utmSource: 'youtube', inApp: 'threads' },
      { utmSource: 'tiktok', referrerHost: 'l.instagram.com' },
      { utmSource: 'youtube', referrerHost: 'www.tiktok.com' },
      { utmSource: 'tiktok', referrerHost: 'm.youtube.com' },
      { utmSource: 'share', referrerHost: 'www.tiktok.com' },
      { utmSource: 'newsletter', inApp: 'facebook', referrerHost: 'youtu.be' },
      { inApp: 'threads', referrerHost: 'instagram.com' },
    ]
    for (const row of rows) {
      expect({ row, bucket: sqlClassify(row) }).toEqual({ row, bucket: classifyVisitSource(row) })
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
