import { describe, it, expect } from 'vitest'
import {
  referrerSource,
  referrerSourceSql,
  REFERRER_SOURCE_RULES,
} from '@/lib/admin/referrerSource'

describe('referrerSource', () => {
  it.each([
    ['www.google.com', 'Google'],
    ['google.com', 'Google'],
    ['google.co.kr', 'Google'],
    ['accounts.google.com', 'Google 로그인 복귀'],
    ['checkout.stripe.com', 'Stripe 결제 복귀'],
    ['www.threads.net', 'Threads'],
    ['threads.com', 'Threads'],
    ['l.instagram.com', 'Instagram'],
    ['m.facebook.com', 'Facebook'],
    ['t.co', 'X (Twitter)'],
    ['x.com', 'X (Twitter)'],
    ['search.naver.com', 'Naver'],
    ['chatgpt.com', 'ChatGPT'],
    ['www.pinterest.com', 'Pinterest'],
    ['m.youtube.com', 'YouTube'],
    ['youtu.be', 'YouTube'],
    ['www.tiktok.com', 'TikTok'],
    ['WWW.Example.org', 'example.org'],
    ['m.blog.example.net', 'blog.example.net'],
  ])('%s → %s', (host, source) => {
    expect(referrerSource(host)).toBe(source)
  })

  it('does not fold look-alike hosts into a brand', () => {
    expect(referrerSource('notgoogle.com')).toBe('notgoogle.com')
    expect(referrerSource('mythreads.net')).toBe('mythreads.net')
  })

  it('builds one parameterised CASE branch per rule for the SQL side', () => {
    const q = referrerSourceSql()
    const text = q.strings.join('?')
    expect(text.startsWith('CASE ')).toBe(true)
    expect(text).toContain(`ELSE regexp_replace(lower("referrerHost"), '^(www|m|l|lm)[.]', '') END`)
    expect(q.values).toEqual(REFERRER_SOURCE_RULES.flatMap(([p, l]) => [p, l]))
  })
})
