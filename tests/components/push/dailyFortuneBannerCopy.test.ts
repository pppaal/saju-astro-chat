/**
 * 감사 ai-text-15 — 오늘의 운세 푸시는 22:00 UTC(= 07:00 KST) 한 번 발송(vercel.json)이라
 * 미국에선 오후(NY 17시, LA 14시)에 닿는데 EN 배너는 'every morning'·'each morning' 을 약속했다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')

describe('daily fortune push banner copy (ai-text-15)', () => {
  it('the cron still sends once at 22:00 UTC (copy must not promise a local morning in EN)', () => {
    const v = JSON.parse(read('vercel.json')) as {
      crons?: Array<{ path: string; schedule: string }>
    }
    const daily = (v.crons ?? []).find((c) => c.path.includes('daily-fortune'))
    expect(daily?.schedule).toBe('0 22 * * *')
  })

  it('EN strings and fallbacks do not promise morning delivery', () => {
    const en = JSON.parse(read('src/i18n/locales/en/misc.json')) as {
      push: Record<string, string>
    }
    expect(en.push.dailyFortuneTitle).not.toMatch(/morning/i)
    // 'daily … once a day' 처럼 같은 말을 되풀이하지 않는다(리뷰 6번).
    expect(en.push.dailyFortuneTitle).toBe('Get your daily fortune')
    expect(en.push.dailyFortuneTitle).not.toMatch(/daily.*once a day/i)
    expect(en.push.dailyFortuneDescription).not.toMatch(/morning/i)
    const banner = read('src/components/push/DailyFortunePushBanner.tsx')
    const literals = banner.match(/'[^'\n]*'/g) ?? []
    expect(literals.filter((l) => /morning/i.test(l))).toEqual([])
  })
})
