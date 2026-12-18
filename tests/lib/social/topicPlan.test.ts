/**
 * 학습 v2 의 주제 계획(topicPlan.ts) + 소셜 링크 방문 집계(clicks.ts) — 순수 부분.
 * 계획은 enum/인덱스만, JDN 짝수 날(50% 탐색)·만든 다음 날부터 8일 안에서만, 테마는 계획 날마다
 * 하나씩. 계획이 없거나 SOCIAL_TOPIC_PLAN=off 면 소재·포맷이 오늘과 같다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const cache = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }))
vi.mock('@/lib/cache/redis-cache', () => ({ cacheGet: cache.get, cacheSet: cache.set }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import {
  ANGLE_B_FORMATS,
  ASTRO_THEMES,
  CALENDAR_ANGLES,
  COMPAT_THEMES,
  PLAN_FORMATS,
  TOPIC_PLAN_KEY,
  TOPIC_PLAN_TTL_SECONDS,
  getTopicPlan,
  planAppliesOn,
  planFormat,
  planPick,
  sanitizeTopicPlan,
  saveTopicPlan,
  topicIdOf,
  topicPlanEnabled,
  type TopicPlan,
} from '@/lib/social/topicPlan'
import { formatFor, subjectFor } from '@/lib/social/generateDrafts'
import { aggregateSocialClicks, renderClickLines, CLICKS_MAX_LINES } from '@/lib/social/clicks'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

const jdn = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return computeDayPillarIndices(y, m, d).jdn
}
const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12) + n * 86_400_000).toISOString().slice(0, 10)
}
/** 2026-12-17 부터 첫 JDN 짝수 날 */
const FROM = jdn('2026-12-17') % 2 === 0 ? '2026-12-17' : '2026-12-18'
const EVEN = FROM
const ODD = addDays(FROM, 1)

function plan(over: Partial<TopicPlan> = {}): TopicPlan {
  return {
    formats: { tarot: 'list3' },
    compatThemes: [5, 9],
    calendarAngles: [3],
    astroThemes: [2],
    effectiveFrom: FROM,
    createdAt: '2026-12-16T10:20:00Z',
    ...over,
  }
}

const savedEnv = { ...process.env }
beforeEach(() => {
  cache.get.mockReset()
  cache.set.mockReset()
  delete process.env.SOCIAL_TOPIC_PLAN
})
afterEach(() => {
  process.env = { ...savedEnv }
})

describe('sanitizeTopicPlan — enum/인덱스만', () => {
  it('모르는 카테고리·포맷, 범위 밖·중복 인덱스, 한도 초과는 버린다', () => {
    const p = sanitizeTopicPlan({
      formats: {
        tarot: 'list3',
        saju: 'classic',
        zodiac: 'nope',
        astro: 'list3',
        calendar: 'question',
      },
      compatThemes: [1, 1, 99, -1, 'x', 2, 3, 4],
      calendarAngles: [0, 2, 3],
      astroThemes: [4, 5],
      effectiveFrom: FROM,
      createdAt: 'x',
      text: 'free text is ignored',
    })
    expect(p).toEqual({
      formats: { tarot: 'list3', calendar: 'question' },
      compatThemes: [1, 2, 3],
      calendarAngles: [0, 2],
      astroThemes: [4],
      effectiveFrom: FROM,
      createdAt: 'x',
    })
    expect(JSON.stringify(p)).not.toContain('free text')
    expect(PLAN_FORMATS).not.toContain('classic')
  })

  it('은퇴한 캘린더 각도(k1 계약 · k4 돈)는 저장된 계획에서도 버린다 — 나머지 인덱스는 그대로', () => {
    expect(CALENDAR_ANGLES[1]).toMatchObject({ en: 'a day to sign?', retired: true })
    expect(CALENDAR_ANGLES[4]).toMatchObject({ en: 'spend or save today?', retired: true })
    const p = sanitizeTopicPlan({ calendarAngles: [1, 4, 3, 7], effectiveFrom: FROM })
    expect(p?.calendarAngles).toEqual([3, 7])
    // 은퇴 각도만 고른 예전 계획은 빈 계획 — null(기본 순환).
    expect(sanitizeTopicPlan({ calendarAngles: [1, 4], effectiveFrom: FROM })).toBeNull()
    expect(
      sanitizeTopicPlan({ calendarAngles: ['1', '4', '2'], effectiveFrom: FROM })
    ).toMatchObject({
      calendarAngles: [2],
    })
  })

  it('빈 계획·날짜 없음·모양이 틀리면 null', () => {
    expect(sanitizeTopicPlan(null)).toBeNull()
    expect(sanitizeTopicPlan([])).toBeNull()
    expect(sanitizeTopicPlan({ formats: {}, effectiveFrom: FROM })).toBeNull()
    expect(sanitizeTopicPlan({ compatThemes: [1], effectiveFrom: 'tomorrow' })).toBeNull()
  })
})

describe('planAppliesOn / planPick / planFormat', () => {
  it('JDN 짝수 날만(50% 탐색), effectiveFrom 전·8일 뒤에는 안 쓴다', () => {
    const p = plan()
    expect(jdn(EVEN) % 2).toBe(0)
    expect(planAppliesOn(p, EVEN)).toBe(true)
    expect(planAppliesOn(p, ODD)).toBe(false)
    expect(planAppliesOn(p, addDays(FROM, -2))).toBe(false)
    expect(planAppliesOn(p, addDays(FROM, 8))).toBe(false)
    expect(planAppliesOn(p, addDays(FROM, 6))).toBe(true)
    expect(planAppliesOn(null, EVEN)).toBe(false)
    // 8일 창에서 적용일은 정확히 4일.
    const applied = Array.from({ length: 10 }, (_, i) => addDays(FROM, i - 1)).filter((d) =>
      planAppliesOn(p, d)
    )
    expect(applied).toEqual([FROM, addDays(FROM, 2), addDays(FROM, 4), addDays(FROM, 6)])
  })

  it('테마는 적용일마다 하나씩, 다 쓰면 null(기본 순환)', () => {
    const p = plan()
    expect(planPick(p, p.compatThemes, EVEN)).toBe(5)
    expect(planPick(p, p.compatThemes, ODD)).toBeNull()
    expect(planPick(p, p.compatThemes, addDays(FROM, 2))).toBe(9)
    expect(planPick(p, p.compatThemes, addDays(FROM, 4))).toBeNull()
    expect(planPick(p, [], EVEN)).toBeNull()
  })

  it('포맷은 적용일에만, 계획에 없는 카테고리는 null', () => {
    const p = plan()
    expect(planFormat(p, 'tarot', EVEN)).toBe('list3')
    expect(planFormat(p, 'tarot', ODD)).toBeNull()
    expect(planFormat(p, 'saju', EVEN)).toBeNull()
  })
})

describe('generateDrafts 소재·포맷 — 계획 반영', () => {
  it('계획이 없으면 모든 카테고리 소재·포맷이 계획 인자 없는 호출과 같다 (바이트 단위)', () => {
    for (let i = 0; i < 14; i++) {
      const date = addDays('2026-12-16', i)
      for (const c of SOCIAL_CATEGORIES) {
        expect(subjectFor(c, date, null)).toEqual(subjectFor(c, date))
        expect(formatFor(c, 'B', date, null)).toBe(formatFor(c, 'B', date))
      }
    }
  })

  it('적용일: 궁합·캘린더·점성 테마와 각도 B 포맷이 계획대로, 홀수 날은 기본 순환', () => {
    const p = plan()
    expect(subjectFor('compatibility', EVEN, p).nameEn).toBe(COMPAT_THEMES[5].en)
    expect(subjectFor('calendar', EVEN, p).nameEn.endsWith(`: ${CALENDAR_ANGLES[3].en}`)).toBe(true)
    expect(subjectFor('astrology', EVEN, p).keywordsEn[1]).toBe(ASTRO_THEMES[2].en)
    expect(formatFor('tarot', 'B', EVEN, p)).toBe('list3')
    expect(formatFor('tarot', 'A', EVEN, p)).toBe('classic')
    expect(formatFor('saju', 'B', EVEN, p)).toBe(ANGLE_B_FORMATS.saju[0])
    expect(subjectFor('compatibility', ODD, p)).toEqual(subjectFor('compatibility', ODD))
    expect(formatFor('tarot', 'B', ODD, p)).toBe(formatFor('tarot', 'B', ODD))
    // 계획이 다루지 않는 카테고리는 그대로.
    expect(subjectFor('tarot', EVEN, p)).toEqual(subjectFor('tarot', EVEN))
  })

  it('topicIdOf — 표의 topic 열 id (c/k/a) 를 소재에서 되찾는다', () => {
    const p = plan()
    const compat = subjectFor('compatibility', EVEN, p)
    expect(topicIdOf({ category: 'compatibility', cardName: compat.nameEn })).toBe('c5')
    const cal = subjectFor('calendar', EVEN, p)
    expect(topicIdOf({ category: 'calendar', cardName: cal.nameEn })).toBe('k3')
    const astro = subjectFor('astrology', EVEN, p)
    expect(
      topicIdOf({ category: 'astrology', cardName: astro.nameEn, subjectDetails: astro.keywordsEn })
    ).toBe('a2')
    expect(topicIdOf({ category: 'tarot', cardName: 'The Fool' })).toBeNull()
    expect(topicIdOf({ category: 'compatibility', cardName: 'Unknown theme' })).toBeNull()
  })
})

describe('저장·조회', () => {
  it('social:topicplan 에 TTL 8일로 저장', async () => {
    cache.set.mockResolvedValue(true)
    expect(await saveTopicPlan(plan())).toBe(true)
    expect(cache.set).toHaveBeenCalledWith(TOPIC_PLAN_KEY, plan(), TOPIC_PLAN_TTL_SECONDS)
    expect(TOPIC_PLAN_KEY).toBe('social:topicplan')
    expect(TOPIC_PLAN_TTL_SECONDS).toBe(8 * 86400)
  })

  it('SOCIAL_TOPIC_PLAN=off ⇒ 저장된 계획도 무시 (읽지도 않음); 읽기 실패 ⇒ null', async () => {
    cache.get.mockResolvedValue(plan())
    expect(await getTopicPlan()).toEqual(plan())
    process.env.SOCIAL_TOPIC_PLAN = 'off'
    expect(topicPlanEnabled()).toBe(false)
    cache.get.mockClear()
    expect(await getTopicPlan()).toBeNull()
    expect(cache.get).not.toHaveBeenCalled()
    delete process.env.SOCIAL_TOPIC_PLAN
    cache.get.mockRejectedValue(new Error('down'))
    expect(await getTopicPlan()).toBeNull()
  })
})

describe('clicks — 소셜 링크 방문 집계 (건수만)', () => {
  const at = (iso: string) => new Date(iso)
  it('threads·instagram 출처만, (source·medium·campaign) 별 건수와 날 수, 건수 내림차순', () => {
    const groups = aggregateSocialClicks([
      {
        createdAt: at('2026-12-15T13:00:00Z'),
        utmSource: 'threads',
        utmMedium: 'self_reply',
        utmCampaign: 'y27_tiger',
      },
      {
        createdAt: at('2026-12-15T20:00:00Z'),
        utmSource: 'Threads',
        utmMedium: 'self_reply',
        utmCampaign: 'y27_tiger',
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: 'threads',
        utmMedium: 'self_reply',
        utmCampaign: 'y27_tiger',
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: 'instagram',
        utmMedium: 'bio',
        utmCampaign: null,
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: 'google',
        utmMedium: 'cpc',
        utmCampaign: 'x',
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: 'ig_paid',
        utmMedium: 'boost',
        utmCampaign: 'x',
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
      },
      {
        createdAt: at('2026-12-16T13:00:00Z'),
        utmSource: 'threads',
        utmMedium: '<script>',
        utmCampaign: 'a b',
      },
    ])
    expect(groups).toEqual([
      { source: 'threads', medium: 'self_reply', campaign: 'y27_tiger', count: 3, days: 2 },
      { source: 'instagram', medium: 'bio', campaign: '-', count: 1, days: 1 },
      { source: 'threads', medium: '-', campaign: '-', count: 1, days: 1 },
    ])
  })

  it('렌더 — 합계 + 줄 상한, 비면 "없음" 한 줄', () => {
    expect(renderClickLines([])).toEqual([
      'no visits from threads or instagram links in the window.',
    ])
    const many = Array.from({ length: 40 }, (_, i) => ({
      source: 'threads' as const,
      medium: 'self_reply',
      campaign: `c${i}`,
      count: 40 - i,
      days: 1,
    }))
    const lines = renderClickLines(many)
    expect(lines).toHaveLength(CLICKS_MAX_LINES)
    expect(lines[0]).toBe(`visits from social links in the last 14 days: ${(40 * 41) / 2}`)
    expect(lines[1]).toBe('source=threads medium=self_reply campaign=c0: 40 visits on 1 day(s)')
  })
})
