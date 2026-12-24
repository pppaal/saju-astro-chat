/**
 * 자동화 상태 줄 — 각 작업이 "지금 할 수 있는 상태인지"를 사실대로, 쉬운 한국어로 쓰는지.
 */

import { describe, it, expect } from 'vitest'
import { AUTOMATION_JOBS } from '@/lib/admin/automationJobs'
import { buildAutomationRows, type AutomationFacts } from '@/lib/admin/automationRows'
import type { SocialStatus } from '@/lib/social/status'

// 한국시간 12월 23일 22:00, 미국 동부 12월 23일 08:00
const NOW = new Date('2026-12-23T13:00:00.000Z')

type Loose = Record<string, unknown>

/** 다 켜져 있는 하루. 부분만 바꿔 쓴다. */
function social(over: Record<string, Loose | null> = {}): SocialStatus {
  const free = { paused: false, by: null, until: null }
  const base: Record<string, Loose | string | null> = {
    dayKey: '2026-12-23',
    budget: { mode: 'full', reason: 'ok', spentUsd: 41.254, budgetUsd: 200, ledger: 'redis' },
    replies: { enabled: true, dailyLimit: 40, replied: 7, flaggedSensitive: 0 },
    visuals: { carouselsToday: 1, kineticReelsToday: 1, kenBurnsReelsToday: 1 },
    drafts: { total: 12 },
    playbook: {
      enabled: true,
      generatedAt: '2026-12-21T10:20:00.000Z',
      bullets: 5,
      basedOnPosts: 40,
    },
    schedule: {
      threadsLimit: 8,
      igLimit: 3,
      threadsForfeited: 0,
      igForfeited: 0,
      threadsPublished: 4,
      igPublished: 2,
    },
    pause: {
      readable: true,
      effective: { threads: free, instagram: free, replies: free, drafts: free },
    },
    stories: null,
  }
  const merged: Loose = { ...base }
  for (const [key, value] of Object.entries(over)) {
    merged[key] = value === null ? null : { ...(base[key] as Loose | null), ...value }
  }
  return merged as unknown as SocialStatus
}

function facts(over: Partial<AutomationFacts> = {}): AutomationFacts {
  return {
    cronReady: true,
    pushReady: true,
    devices: 3,
    adminDevices: 1,
    platforms: ['instagram', 'threads'],
    autoPublish: true,
    templatePosts: false,
    crisisScan: true,
    insightsReady: true,
    social: social(),
    draftRunsDone: true,
    links: {
      threads: { refreshedAt: '2026-12-21T20:30:00.000Z', expiresAt: '2027-02-19T20:30:00.000Z' },
      instagram: { refreshedAt: '2026-12-21T20:40:00.000Z', expiresAt: '2027-02-19T20:40:00.000Z' },
    },
    errorsConnected: true,
    searchPing: true,
    lastFound: { credits: null, siteError: null },
    ...over,
  }
}

const rowsOf = (over: Partial<AutomationFacts> = {}) =>
  Object.fromEntries(buildAutomationRows(facts(over), NOW).map((r) => [r.id, r]))

/** 목록의 설명을 뺀 상태 문장만. */
function stateOf(id: string, over: Partial<AutomationFacts> = {}) {
  const row = rowsOf(over)[id]
  const what = AUTOMATION_JOBS.find((j) => j.id === id)?.what ?? ''
  expect(row.detail.startsWith(what)).toBe(true)
  return { health: row.health, says: row.detail.slice(what.length).trim() }
}

const paused = (until: string | null) => ({ paused: true, by: 'all', until })
const free = { paused: false, by: null, until: null }
const pause = (over: Loose) => ({
  effective: { threads: free, instagram: free, replies: free, drafts: free, ...over },
})

describe('automation rows', () => {
  it('shows every job of the list plus the error alert, and nothing else', () => {
    const rows = buildAutomationRows(facts(), NOW)
    expect(rows.map((r) => r.id)).toEqual([...AUTOMATION_JOBS.map((j) => j.id), 'site-error'])
    expect(rows.every((r) => r.health === 'on')).toBe(true)
    expect(rows.every((r) => r.schedule !== '' && r.detail !== '')).toBe(true)
    expect(rows.filter((r) => r.kind === 'webhook').map((r) => r.id)).toEqual(['site-error'])
  })

  it('without the key for scheduled runs every scheduled job rests, the error alert does not', () => {
    const rows = buildAutomationRows(facts({ cronReady: false }), NOW)
    for (const r of rows.filter((x) => x.kind === 'cron')) {
      expect(r.health, r.id).toBe('off')
      expect(r.detail, r.id).toContain('자동 실행 설정이 빠져 있어서 쉬고 있어요.')
    }
    expect(rows.find((r) => r.id === 'site-error')?.health).toBe('on')
  })

  it('member alerts: ready, nobody subscribed, no keys, and a count that could not be read', () => {
    for (const id of ['daily-fortune', 'keyday-push', 'winback-push']) {
      expect(stateOf(id)).toEqual({ health: 'on', says: '지금 알림을 켠 기기는 3대예요.' })
      expect(stateOf(id, { devices: 0 })).toEqual({
        health: 'partial',
        says: '알림을 켠 기기가 아직 없어요.',
      })
      expect(stateOf(id, { pushReady: false }).health).toBe('off')
      // 읽지 못한 것은 0대가 아니다.
      expect(stateOf(id, { devices: null })).toEqual({
        health: 'partial',
        says: '지금은 상태를 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.',
      })
    }
  })

  describe('writing posts', () => {
    const says = (over: Partial<AutomationFacts>) => stateOf('social-drafts', over)

    it('counts the posts of the American day and shows the AI cost', () => {
      expect(says({})).toEqual({
        health: 'on',
        says: '12월 23일(미국 날짜) 글은 12개 있어요. 사진 묶음은 1개, 영상은 2개예요. 이번 달 AI 비용은 $41.25이고 한도는 $200예요.',
      })
    })

    it('saving mode is partial with the reason, no money left is off', () => {
      const lean = says({ social: social({ budget: { mode: 'lean', reason: 'month_85pct' } }) })
      expect(lean.health).toBe('partial')
      expect(lean.says).toContain('이번 달 AI 비용을 한도의 85% 넘게 써서 아끼는 중이에요.')
      const spent = social({ budget: { mode: 'off', reason: 'month_100pct', spentUsd: 200 } })
      expect(says({ social: spent })).toEqual({
        health: 'off',
        says: '이번 달 AI 비용 한도를 다 써서 새 글을 만들지 않아요. 이번 달 AI 비용은 $200.00이고 한도는 $200예요.',
      })
      expect(says({ social: spent, templatePosts: true }).health).toBe('partial')
    })

    it('a cost that could not be read is not shown as $0.00', () => {
      const unknown = social({
        budget: { mode: 'off', reason: 'redis_unavailable', spentUsd: 0, ledger: 'unavailable' },
      })
      const s = says({ social: unknown })
      expect(s.health).toBe('off')
      expect(s.says).toBe('AI 비용을 얼마나 썼는지 확인하지 못해서 새 글을 만들지 않아요.')
    })

    it('says when it is paused and until when', () => {
      const until = '2026-12-25T00:00:00.000Z'
      expect(says({ social: social({ pause: pause({ drafts: paused(until) }) }) })).toEqual({
        health: 'off',
        says: '12월 25일 09:00까지 멈춰 두셨어요.',
      })
      expect(says({ social: social({ pause: pause({ drafts: paused(null) }) }) }).says).toBe(
        '다시 켤 때까지 멈춰 두셨어요.'
      )
    })

    it('no posts before the last run is normal, after it is not', () => {
      const none = social({ drafts: { total: 0 } })
      const before = says({ social: none, draftRunsDone: false })
      expect(before.health).toBe('on')
      expect(before.says).toContain('글은 아직 만들기 전이에요.')
      const after = says({ social: none, draftRunsDone: true })
      expect(after.health).toBe('partial')
      expect(after.says).toContain('글이 보이지 않아요. 소셜 화면에서 확인해 주세요.')
    })

    it('names the platform that has nothing to post', () => {
      const s = says({ social: social({ drafts: { total: 12, starved: ['ig'] } }) })
      expect(s.health).toBe('partial')
      expect(s.says).toContain('인스타그램에 올릴 글은 없어요.')
    })
  })

  describe('posting', () => {
    const says = (over: Partial<AutomationFacts>) => stateOf('social-publish', over)

    it('shows what went out today', () => {
      expect(says({})).toEqual({
        health: 'on',
        says: '12월 23일(미국 날짜)에 인스타그램 2개, 쓰레드 4개를 올렸어요. 하루에 인스타그램은 3개, 쓰레드는 8개까지예요.',
      })
      const one = says({ platforms: ['threads'] })
      expect(one.says).toBe(
        '12월 23일(미국 날짜)에 쓰레드 4개를 올렸어요. 하루에 쓰레드는 8개까지예요.'
      )
    })

    it('is off when it cannot or may not post by itself', () => {
      expect(says({ platforms: [] })).toMatchObject({ health: 'off' })
      expect(says({ autoPublish: false })).toEqual({
        health: 'off',
        says: '저절로 올리기가 꺼져 있어요. 소셜 화면에서 직접 올려 주세요.',
      })
      const unread = social({ pause: { ...pause({}), readable: false } })
      expect(says({ social: unread }).health).toBe('off')
    })

    it('one platform paused is partial, both are off, and skipped posts are named', () => {
      const until = '2026-12-10T14:00:00.000Z'
      const one = says({
        social: social({
          pause: pause({ threads: paused(until) }),
          schedule: { threadsForfeited: 2 },
        }),
      })
      expect(one.health).toBe('partial')
      expect(one.says).toContain('쓰레드는 12월 10일 23:00까지 멈춰 두셨어요.')
      expect(one.says).toContain('멈춰 둔 동안 넘어간 글은 쓰레드 2개예요.')
      const both = says({
        social: social({ pause: pause({ threads: paused(null), instagram: paused(until) }) }),
      })
      expect(both.health).toBe('off')
      expect(both.says).toContain(
        '인스타그램은 12월 10일 23:00까지, 쓰레드는 다시 켤 때까지 멈춰 두셨어요.'
      )
      // 연결된 플랫폼이 하나뿐이면 그 하나가 멈춘 것이 전부 멈춘 것이다.
      expect(
        says({
          platforms: ['threads'],
          social: social({ pause: pause({ threads: paused(null) }) }),
        }).health
      ).toBe('off')
    })

    it('tells about stories without their error codes', () => {
      const stories = { enabled: true, planned: 3, published: 1, failed: 1, lastErrorCode: 'x_400' }
      const s = says({ social: social({ stories }) })
      expect(s.health).toBe('on')
      expect(s.says).toContain('스토리는 3장 가운데 1장을 올렸어요. 1장은 올리지 못했거나')
      expect(s.says).not.toContain('x_400')
      expect(
        says({ social: social({ stories: { ...stories, enabled: false } }) }).says
      ).not.toContain('스토리')
    })
  })

  describe('answering comments', () => {
    const says = (over: Partial<AutomationFacts>) => stateOf('social-replies', over)
    const off = { enabled: false, dailyLimit: 0, replied: 0 }

    it('shows the answers of the day and the comments that need the owner', () => {
      expect(says({ social: social({ replies: { flaggedSensitive: 2 } }) })).toEqual({
        health: 'on',
        says: '12월 23일(미국 날짜)에 답글 7개를 달았어요. 하루에 40개까지예요. 직접 봐 주셔야 할 댓글은 2개예요.',
      })
    })

    it('with answers off, the search for urgent comments still runs — unless it is off too', () => {
      expect(says({ social: social({ replies: off }) })).toEqual({
        health: 'partial',
        says: '지금은 답글 달기가 꺼져 있어요. 위급해 보이는 댓글을 찾는 일만 해요.',
      })
      expect(says({ social: social({ replies: off }), crisisScan: false })).toEqual({
        health: 'off',
        says: '지금은 답글 달기가 꺼져 있어요.',
      })
    })

    it('paused, no money and unreadable each say so', () => {
      const stop = says({ social: social({ pause: pause({ replies: paused(null) }) }) })
      expect(stop).toMatchObject({ health: 'partial' })
      expect(stop.says).toContain('답글은 다시 켤 때까지 멈춰 두셨어요.')
      const spent = social({ budget: { mode: 'off', reason: 'month_100pct' } })
      expect(says({ social: spent }).says).toContain('이번 달 AI 비용 한도를 다 써서')
      const noStore = social({ pause: { ...pause({}), readable: false } })
      expect(says({ social: noStore }).health).toBe('off')
      const lean = social({
        budget: { mode: 'lean', reason: 'day_2x_pace' },
        replies: { dailyLimit: 10 },
      })
      expect(says({ social: lean })).toMatchObject({ health: 'partial' })
    })
  })

  it('learning: fresh, late, nothing yet, resting for the cost, switched off', () => {
    const says = (over: Record<string, Loose | null>) =>
      stateOf('social-learn', { social: social(over) })
    const last = '12월 21일에 글 40개를 보고 요령 5개를 정리했어요.'
    expect(says({})).toEqual({ health: 'on', says: last })
    const late = says({ playbook: { generatedAt: '2026-12-14T10:20:00.000Z' } })
    expect(late.health).toBe('partial')
    expect(late.says).toContain('그 뒤로는 새로 정리하지 못했어요.')
    const none = says({ playbook: { generatedAt: null } })
    expect(none.health).toBe('partial')
    expect(none.says).toContain('정리해 둔 요령이 없어요.')
    expect(says({ budget: { mode: 'lean', reason: 'month_85pct' } })).toEqual({
      health: 'partial',
      says: `이번 달 AI 비용을 한도의 85% 넘게 써서 이번에는 쉬어요. ${last}`,
    })
    expect(says({ playbook: { enabled: false } }).health).toBe('off')
  })

  it('the 60-day connections: extended, late, ended, no record, not connected', () => {
    const link = (refreshedAt: string, expiresAt: string) => ({
      links: { threads: { refreshedAt, expiresAt }, instagram: null },
    })
    const says = (over: Partial<AutomationFacts>) => stateOf('threads-token-refresh', over)
    expect(says({})).toEqual({
      health: 'on',
      says: '12월 22일에 늘렸어요. 지금 연결은 2월 20일까지예요.',
    })
    expect(says(link('2026-12-07T20:30:00.000Z', '2027-02-05T20:30:00.000Z'))).toEqual({
      health: 'partial',
      says: '12월 8일 뒤로 늘리지 못했어요. 이대로면 2월 6일에 끊겨요. 그 전에 다시 연결해야 해요.',
    })
    expect(says(link('2026-10-01T20:30:00.000Z', '2026-11-30T20:30:00.000Z'))).toEqual({
      health: 'off',
      says: '연결이 12월 1일에 끊겼어요. 다시 연결해야 해요.',
    })
    expect(
      stateOf('ig-token-refresh', link('2026-12-21T20:30:00.000Z', '2027-02-19T20:30:00.000Z'))
    ).toMatchObject({ health: 'partial' })
    expect(stateOf('ig-token-refresh', { platforms: ['threads'] })).toEqual({
      health: 'off',
      says: '인스타그램과 연결되어 있지 않아요.',
    })
  })

  it('phone alerts keep the finding visible when no device can receive them', () => {
    const lastFound = {
      credits: '2026-12-20T06:00:00.000Z',
      siteError: '2026-12-22T18:00:00.000Z',
    }
    expect(stateOf('anomaly-check', { lastFound })).toEqual({
      health: 'on',
      says: '관리자 기기 1대로 알려요. 12월 20일 15:00에 마지막으로 찾았어요.',
    })
    expect(stateOf('anomaly-check', { lastFound, adminDevices: 0 })).toEqual({
      health: 'partial',
      says: '알림을 켠 관리자 기기가 없어요. 푸시 진단 화면에서 켜 주세요. 12월 20일 15:00에 마지막으로 찾았어요.',
    })
    // 조용한 것이 "켜짐"만으로 보이지 않게 — 한 번도 없었으면 그렇다고 말한다.
    expect(stateOf('anomaly-check', {})).toEqual({
      health: 'on',
      says: '관리자 기기 1대로 알려요. 지금까지 찾은 기록은 보이지 않아요.',
    })
    const error = rowsOf({ lastFound, adminDevices: 0 })['site-error']
    expect(error).toMatchObject({ health: 'partial', schedule: '새 오류가 생길 때' })
    expect(error.detail).toContain('12월 23일 03:00에 마지막으로 찾았어요.')
    expect(rowsOf({ errorsConnected: false })['site-error'].health).toBe('off')
    expect(rowsOf({ adminDevices: null })['site-error'].detail).toContain('읽지 못했어요')
  })

  it('a social status that could not be read is not called off', () => {
    for (const id of ['social-drafts', 'social-publish', 'social-replies', 'social-learn']) {
      const s = stateOf(id, { social: null })
      expect(s.health, id).toBe('partial')
      expect(s.says, id).toBe('지금은 상태를 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.')
    }
    const noBudget = social({
      budget: { mode: 'off', reason: 'status_unavailable', ledger: 'unavailable' },
    })
    for (const id of ['social-drafts', 'social-replies', 'social-learn']) {
      expect(stateOf(id, { social: noBudget }).health, id).toBe('partial')
    }
  })

  it('never shows setting names, English codes or broken words, whatever is missing', () => {
    const modes: Loose[] = [
      { mode: 'full', reason: 'ok' },
      { mode: 'lean', reason: 'month_85pct' },
      { mode: 'lean', reason: 'day_2x_pace' },
      { mode: 'lean', reason: 'something_new' },
      ...[
        'kill_switch',
        'budget_zero',
        'no_api_key',
        'redis_unavailable',
        'month_100pct',
        'day_3x_pace',
        'status_unavailable',
        'something_new',
      ].map((reason) => ({ mode: 'off', reason })),
    ]
    const variants: Partial<AutomationFacts>[] = [
      ...modes.map((budget) => ({ social: social({ budget }) })),
      ...modes.map((budget) => ({ social: social({ budget }), templatePosts: true })),
      { social: null, devices: null, adminDevices: null },
      { cronReady: false, errorsConnected: false },
      { pushReady: false, searchPing: false, insightsReady: false, platforms: [] },
      { links: { threads: null, instagram: null } },
      { social: social({ replies: { dailyLimit: 0 } }) },
      { social: social({ drafts: { total: 12, starved: ['ig', 'threads'] } }) },
    ]
    for (const v of variants) {
      for (const r of buildAutomationRows(facts(v), NOW)) {
        const text = `${r.label} ${r.schedule} ${r.detail}`
        expect(text.replace(/Stripe|AI/g, ''), text).not.toMatch(/[A-Za-z_]/)
        expect(text, text).not.toMatch(/undefined|NaN|null|—|\s{2}/)
        expect(r.detail, r.detail).toMatch(/요\.$/)
      }
    }
  })
})
