/**
 * 감사 ai-text-15 — 오늘의 운세 푸시는 하루 한 번(vercel.json) 고정 UTC 시각에 나간다. 지금은
 * 13:00 UTC(NY 아침 8~9시, LA 새벽 5~6시)라 모든 미국 시간대의 '아침'은 아니므로 EN 배너는
 * 'every morning'·'each morning' 을 약속하지 않는다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8')

describe('daily fortune push banner copy (ai-text-15)', () => {
  it('the cron sends once at 13:00 UTC (copy must not promise a local morning in EN)', () => {
    const v = JSON.parse(read('vercel.json')) as {
      crons?: Array<{ path: string; schedule: string }>
    }
    const daily = (v.crons ?? []).find((c) => c.path.includes('daily-fortune'))
    expect(daily?.schedule).toBe('0 13 * * *')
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
