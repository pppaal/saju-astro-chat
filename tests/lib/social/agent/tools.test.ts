/**
 * 에이전트 도구 정의 (agent/tools.ts) — 캐시 접두사의 맨 앞이라 바이트가 고정돼야 한다.
 * 19개 이름순, strict, 모든 객체 스키마 additionalProperties:false + required = 전 속성,
 * strict 가 지원하지 않는 수치·문자열 제약 없음, JSON 고정(해시 핀), zod 와 속성 집합 일치,
 * promptHash 는 설명이 바뀌면 바뀐다. 사용자·돈·비밀·삭제·답글 도구는 없다.
 */

import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  AGENT_TOOLS,
  AGENT_TOOL_NAMES,
  AGENT_TOOL_SCHEMAS,
  AUDITED_TOOLS,
  HELPER_LLM_TOOLS,
  PROMPT_HASH,
  TAINTING_TOOLS,
  WRITE_TOOLS,
  computePromptHash,
  isAgentToolName,
  zodIssuePaths,
} from '@/lib/social/agent/tools'
import { SYSTEM_PROMPT } from '@/lib/social/agent/systemPrompt'

const EXPECTED_NAMES = [
  'boost_pick',
  'draft_creator_outreach',
  'draft_human_comments',
  'edit_draft',
  'generate_drafts',
  'get_draft',
  'get_insights',
  'get_playbook',
  'get_schedule',
  'get_spend',
  'get_status',
  'list_drafts',
  'list_flagged_comments',
  'pause',
  'request_publish_now',
  'restore_draft',
  'resume',
  'set_direction',
  'skip_draft',
]

// AGENT_TOOLS 를 의도적으로 바꿨다면 이 값도 바꾼다 (기존 대화는 prompt_changed 로 닫힌다).
// 2026-12-10: 초안 도우미 3개(boost_pick·draft_creator_outreach·draft_human_comments)와
// get_insights 지표(reach·saves·shares_per_1k·likes_per_1k)를 더해 다시 잰 값.
// 2026-12-16: edit_draft 설명에 안전 검사(safety_veto · safety_unavailable)·한 플랫폼 초안 수정,
// get_spend 의 kind 목록에 safety 를 더해 다시 잰 값.
const TOOLS_JSON_SHA256 = 'b86a0ef3f598c1609ea8677464baed7f6d4816ac4394ced59ea4f917f884b4b2'

type Schema = Record<string, unknown>

function walkObjects(schema: unknown, visit: (s: Schema, path: string) => void, path = '$') {
  if (!schema || typeof schema !== 'object') return
  if (Array.isArray(schema)) {
    schema.forEach((s, i) => walkObjects(s, visit, `${path}[${i}]`))
    return
  }
  const s = schema as Schema
  if (s.type === 'object') visit(s, path)
  for (const [k, v] of Object.entries(s)) walkObjects(v, visit, `${path}.${k}`)
}

function allKeys(schema: unknown, out: Set<string> = new Set()): Set<string> {
  if (!schema || typeof schema !== 'object') return out
  if (Array.isArray(schema)) {
    for (const s of schema) allKeys(s, out)
    return out
  }
  for (const [k, v] of Object.entries(schema as Schema)) {
    out.add(k)
    if (k !== 'properties') allKeys(v, out)
    else for (const p of Object.values(v as Schema)) allKeys(p, out)
  }
  return out
}

describe('AGENT_TOOLS', () => {
  it('has the 19 tools sorted by name', () => {
    expect(AGENT_TOOLS.map((t) => t.name)).toEqual(EXPECTED_NAMES)
    expect([...AGENT_TOOL_NAMES]).toEqual(EXPECTED_NAMES)
    expect([...EXPECTED_NAMES].sort()).toEqual(EXPECTED_NAMES)
  })

  it('every definition is strict with keys in a fixed order', () => {
    for (const t of AGENT_TOOLS) {
      expect(Object.keys(t)).toEqual(['name', 'description', 'input_schema', 'strict'])
      expect(t.strict).toBe(true)
      expect(t.description.length).toBeGreaterThan(10)
      expect(Object.keys(t.input_schema)).toEqual([
        'type',
        'properties',
        'required',
        'additionalProperties',
      ])
    }
  })

  it('every object schema (nested, anyOf, items) has additionalProperties:false and full required', () => {
    let objects = 0
    for (const t of AGENT_TOOLS) {
      walkObjects(t.input_schema, (s, path) => {
        objects += 1
        expect(s.additionalProperties, `${t.name} ${path}`).toBe(false)
        const props = Object.keys((s.properties as Schema) ?? {})
        expect([...((s.required as string[]) ?? [])].sort(), `${t.name} ${path}`).toEqual(
          [...props].sort()
        )
      })
    }
    expect(objects).toBeGreaterThanOrEqual(16)
  })

  it('uses no constraint keywords that strict tools reject', () => {
    const banned = [
      'minimum',
      'maximum',
      'exclusiveMinimum',
      'exclusiveMaximum',
      'minLength',
      'maxLength',
      'pattern',
      'multipleOf',
      'minItems',
      'maxItems',
      'uniqueItems',
      'minProperties',
      'maxProperties',
    ]
    for (const t of AGENT_TOOLS) {
      const keys = allKeys(t.input_schema)
      for (const b of banned) expect(keys.has(b), `${t.name} uses ${b}`).toBe(false)
    }
  })

  it('get_spend lists every spend kind (safety included); edit_draft names the safety check', () => {
    const byName = new Map(AGENT_TOOLS.map((t) => [t.name, t.description]))
    expect(byName.get('get_spend')).toContain(
      'spend by kind (draft, judge, safety, reply, learn, visual, agent)'
    )
    expect(byName.get('edit_draft')).toContain('safety_veto')
    expect(byName.get('edit_draft')).toContain('safety_unavailable')
  })

  it('JSON is stable (pinned) and frozen', () => {
    const json = JSON.stringify(AGENT_TOOLS)
    expect(createHash('sha256').update(json).digest('hex')).toBe(TOOLS_JSON_SHA256)
    expect(JSON.stringify(AGENT_TOOLS)).toBe(json)
    expect(Object.isFrozen(AGENT_TOOLS)).toBe(true)
    expect(Object.isFrozen(AGENT_TOOLS[0].input_schema)).toBe(true)
  })

  it('offers no tool for users, credits, money, env, secrets, deploys, deletes or replies', () => {
    const text = JSON.stringify(AGENT_TOOLS.map((t) => t.name))
    for (const word of [
      'user',
      'credit',
      'refund',
      'payment',
      'stripe',
      'price',
      'env',
      'secret',
      'deploy',
      'delete',
      'reply',
      'comment_reply',
    ]) {
      expect(text.toLowerCase()).not.toContain(word)
    }
  })

  it('WRITE_TOOLS are the eight state-changing tools', () => {
    expect([...WRITE_TOOLS].sort()).toEqual([
      'edit_draft',
      'generate_drafts',
      'pause',
      'request_publish_now',
      'restore_draft',
      'resume',
      'set_direction',
      'skip_draft',
    ])
    expect(isAgentToolName('pause')).toBe(true)
    expect(isAgentToolName('grant_credits')).toBe(false)
    expect(isAgentToolName(42)).toBe(false)
  })

  it('drafting helpers are audited but are not write tools; pasted posts taint the conversation', () => {
    expect([...HELPER_LLM_TOOLS].sort()).toEqual(['draft_creator_outreach', 'draft_human_comments'])
    for (const t of HELPER_LLM_TOOLS) expect(WRITE_TOOLS.has(t)).toBe(false)
    expect([...AUDITED_TOOLS].sort()).toEqual([...WRITE_TOOLS, ...HELPER_LLM_TOOLS].sort())
    expect(AUDITED_TOOLS.has('boost_pick')).toBe(false) // 읽기 전용
    expect([...TAINTING_TOOLS].sort()).toEqual(['draft_human_comments', 'list_flagged_comments'])
  })

  it('helper descriptions say they only draft and never post', () => {
    const byName = Object.fromEntries(AGENT_TOOLS.map((t) => [t.name, t.description]))
    for (const n of ['draft_human_comments', 'draft_creator_outreach', 'boost_pick']) {
      expect(byName[n].toLowerCase()).toMatch(/never|nothing|not /)
    }
  })
})

describe('AGENT_TOOL_SCHEMAS (zod re-validation)', () => {
  it('accepts exactly the property set of each JSON schema', () => {
    for (const t of AGENT_TOOLS) {
      const zs = AGENT_TOOL_SCHEMAS[t.name as keyof typeof AGENT_TOOL_SCHEMAS]
      expect(zs, t.name).toBeDefined()
      const jsonProps = Object.keys((t.input_schema.properties as Schema) ?? {}).sort()
      const zodProps = Object.keys((zs as unknown as z.ZodObject).shape).sort()
      expect(zodProps, t.name).toEqual(jsonProps)
    }
    expect(Object.keys(AGENT_TOOL_SCHEMAS).sort()).toEqual(EXPECTED_NAMES)
  })

  it('rejects extra keys and missing keys', () => {
    expect(AGENT_TOOL_SCHEMAS.get_status.safeParse({}).success).toBe(true)
    expect(AGENT_TOOL_SCHEMAS.get_status.safeParse({ x: 1 }).success).toBe(false)
    expect(AGENT_TOOL_SCHEMAS.pause.safeParse({ scope: 'all', until: null }).success).toBe(false)
  })

  it('checks the ranges strict cannot express', () => {
    const p = AGENT_TOOL_SCHEMAS
    expect(p.generate_drafts.safeParse({ categories: [], note: null }).success).toBe(false)
    expect(
      p.generate_drafts.safeParse({
        categories: ['tarot', 'saju', 'zodiac', 'calendar'],
        note: null,
      }).success
    ).toBe(false)
    expect(
      p.generate_drafts.safeParse({ categories: ['tarot'], note: 'x'.repeat(201) }).success
    ).toBe(false)
    expect(
      p.request_publish_now.safeParse({
        date: null,
        draft_id: 'd1',
        platforms: ['threads', 'threads'],
      }).success
    ).toBe(false)
    expect(
      p.pause.safeParse({ scope: 'all', until: '2026-12-10T09:00:00', reason: '' }).success
    ).toBe(false) // 오프셋 필요
    expect(
      p.pause.safeParse({ scope: 'all', until: '2026-12-10T09:00:00-05:00', reason: '' }).success
    ).toBe(true)
    expect(
      p.edit_draft.safeParse({
        date: null,
        draft_id: 'd1',
        hook: null,
        threads_caption: null,
        threads_hashtags: ['no-hash'],
        instagram_caption: null,
        instagram_hashtags: null,
        reason: '',
      }).success
    ).toBe(false)
    expect(
      p.set_direction.safeParse({
        action: 'set',
        text: 'x'.repeat(301),
        focus_categories: [],
        until: null,
      }).success
    ).toBe(false)
    expect(p.list_drafts.safeParse({ date: '12/09', status: 'any', category: 'any' }).success).toBe(
      false
    )
    expect(
      p.get_insights.safeParse({ days: 2, platform: 'all', metric: 'views', limit: 5 }).success
    ).toBe(false)
    expect(
      p.get_insights.safeParse({ days: 7, platform: 'all', metric: 'shares_per_1k', limit: 5 })
        .success
    ).toBe(true)
    expect(
      p.get_insights.safeParse({ days: 7, platform: 'all', metric: 'clicks', limit: 5 }).success
    ).toBe(false)
  })

  it('validates the drafting helper inputs', () => {
    const p = AGENT_TOOL_SCHEMAS
    expect(p.boost_pick.safeParse({ days: 7 }).success).toBe(true)
    expect(p.boost_pick.safeParse({ days: 30 }).success).toBe(false)
    expect(
      p.draft_human_comments.safeParse({ platform: 'threads', post_text: 'A long enough post' })
        .success
    ).toBe(true)
    expect(p.draft_human_comments.safeParse({ platform: 'threads', post_text: '' }).success).toBe(
      false
    )
    expect(
      p.draft_human_comments.safeParse({ platform: 'threads', post_text: 'x'.repeat(4001) }).success
    ).toBe(false)
    expect(
      p.draft_human_comments.safeParse({ platform: 'tiktok', post_text: 'hello there' }).success
    ).toBe(false)
    const ok = {
      handle: '@moon.reader_1',
      platform: 'instagram',
      niche: 'tarot readings for beginners',
      free_credits: 30,
    }
    expect(p.draft_creator_outreach.safeParse(ok).success).toBe(true)
    expect(p.draft_creator_outreach.safeParse({ ...ok, free_credits: null }).success).toBe(true)
    expect(p.draft_creator_outreach.safeParse({ ...ok, handle: 'bad handle!' }).success).toBe(false)
    expect(p.draft_creator_outreach.safeParse({ ...ok, handle: 'x'.repeat(31) }).success).toBe(
      false
    )
    expect(p.draft_creator_outreach.safeParse({ ...ok, niche: 'ab' }).success).toBe(false)
    expect(p.draft_creator_outreach.safeParse({ ...ok, free_credits: 0 }).success).toBe(false)
    expect(p.draft_creator_outreach.safeParse({ ...ok, free_credits: 501 }).success).toBe(false)
    expect(p.draft_creator_outreach.safeParse({ ...ok, free_credits: 2.5 }).success).toBe(false)
  })

  it('zodIssuePaths carries paths and codes only, never values', () => {
    const r = AGENT_TOOL_SCHEMAS.set_direction.safeParse({
      action: 'set',
      text: 'SECRET-VALUE'.repeat(40),
      focus_categories: ['love'],
      until: null,
    })
    expect(r.success).toBe(false)
    if (r.success) return
    const paths = zodIssuePaths(r.error)
    expect(paths).toEqual(expect.arrayContaining(['text: too_big']))
    expect(paths.some((p) => p.startsWith('focus_categories.0'))).toBe(true)
    expect(JSON.stringify(paths)).not.toContain('SECRET-VALUE')
    expect(JSON.stringify(paths)).not.toContain('love')
  })
})

describe('promptHash', () => {
  it('is 16 hex chars and matches the default inputs', () => {
    expect(PROMPT_HASH).toMatch(/^[0-9a-f]{16}$/)
    expect(computePromptHash()).toBe(PROMPT_HASH)
  })

  it('changes when a tool description or the system prompt changes', () => {
    const changed = AGENT_TOOLS.map((t, i) =>
      i === 0 ? { ...t, description: `${t.description} ` } : t
    )
    expect(computePromptHash(changed)).not.toBe(PROMPT_HASH)
    expect(computePromptHash(AGENT_TOOLS, `${SYSTEM_PROMPT}\n`)).not.toBe(PROMPT_HASH)
    const reordered = [...AGENT_TOOLS].reverse()
    expect(computePromptHash(reordered)).not.toBe(PROMPT_HASH)
  })
})
