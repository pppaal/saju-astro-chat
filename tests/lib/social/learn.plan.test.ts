/**
 * 학습 v2 — 표 새 열(프로필 링크 탭·시리즈·주제·승자 방향·심사 기준), <clicks>, <criteria>(코드 계산
 * 스피어만, n ≥ 15), 다음 주 주제 계획(enum/인덱스, 선택마다 게시물 ≥ 2 정확한 근거),
 * 목요일 추가 실행은 지출 조절기가 부스트일 때만. 네트워크 없음.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const m = vi.hoisted(() => ({
  getSocialBoost: vi.fn(),
  readSocialClicks: vi.fn(),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => true),
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({ hit: true, data: keys.map(() => null) })),
}))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn(async () => []) }))
vi.mock('@/lib/social/llm', () => ({ callSocialClaudeJson: vi.fn() }))
vi.mock('@/lib/social/spend', () => ({ getSocialBoost: m.getSocialBoost }))
vi.mock('@/lib/social/clicks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/social/clicks')>()
  return { ...actual, readSocialClicks: m.readSocialClicks }
})

import {
  CRITERIA_MIN_ROWS,
  LEARN_SYSTEM_PROMPT,
  PLAYBOOK_KEY,
  buildLearnUserPrompt,
  collectLearningRows,
  criteriaCorrelationLines,
  planChoiceCount,
  planOptionLines,
  runWeeklyLearning,
  spearman,
  validateTopicPlanChoice,
  type LearningRow,
} from '@/lib/social/learn'
import {
  TOPIC_PLAN_KEY,
  TOPIC_PLAN_TTL_SECONDS,
  CALENDAR_ANGLES,
  COMPAT_THEMES,
} from '@/lib/social/topicPlan'
import { cacheSet } from '@/lib/cache/redis-cache'
import { getDrafts } from '@/lib/social/draftStore'
import { callSocialClaudeJson } from '@/lib/social/llm'
import type { SocialJudgeCriteria, SocialPostDraft, SocialVariant } from '@/lib/social/types'

const NOW = new Date('2026-12-14T10:20:00Z') // 월요일

function variant(
  platform: SocialVariant['platform'],
  postId: string,
  views: number
): SocialVariant {
  return {
    platform,
    caption: `first line for ${postId}\nsecond line`,
    hashtags: [],
    externalId: postId,
    publishedAt: '2026-12-10T15:05:00Z',
    mediaKind: 'text',
    metrics: {
      views,
      likes: Math.round(views / 10),
      replies: 2,
      reposts: Math.round(views / 200),
      quotes: 0,
      fetchedAt: '2026-12-10T22:35:00Z',
    },
  }
}

const crit = (n: number): SocialJudgeCriteria => ({
  stop: n % 3,
  plain: 2,
  send: n % 3,
  save: n % 2,
  reply: 1,
  detail: 1,
  tone: 1,
})

/** n 개의 Threads 게시물: 짝수 = 궁합(테마 c3, 포맷 list3), 홀수 = 타로(포맷 myth_fact). */
function drafts(n: number): SocialPostDraft[] {
  return Array.from({ length: n }, (_, i) => {
    const compat = i % 2 === 0
    return {
      id: `d${i + 1}`,
      date: '2026-12-10',
      locale: 'en',
      category: compat ? 'compatibility' : 'tarot',
      cardName: compat ? COMPAT_THEMES[3].en : 'The Fool (upright)',
      cardImage: '/x',
      isReversed: false,
      hook: `hook ${i + 1}`,
      variants: [variant('threads', `p${i + 1}`, 200 * (i + 1))],
      status: 'published',
      createdAt: 'x',
      updatedAt: 'x',
      angle: 'B',
      format: compat ? 'list3' : 'myth_fact',
      ...(i === 0 ? { series: 'week12' as const, seriesSlug: 'tiger' } : {}),
      judge: {
        instagram: 5,
        threads: 7,
        candidates: 4,
        winnerDirection: { threads: (i % 4) + 1 },
        criteria: { threads: crit(i) },
      },
    } as SocialPostDraft
  })
}

function rowsOf(list: SocialPostDraft[]): LearningRow[] {
  return collectLearningRows([{ date: '2026-12-10', drafts: list }])
}

const ev = (rows: LearningRow[], postId: string) => {
  const r = rows.find((x) => x.postId === postId)!
  return { postId, metric: 'views', value: r.views }
}

const META = { effectiveFrom: '2026-12-15', createdAt: NOW.toISOString() }
const ORIGINAL_ENV = process.env

beforeEach(() => {
  vi.clearAllMocks()
  process.env = { ...ORIGINAL_ENV }
  delete process.env.SOCIAL_LEARNING
  delete process.env.SOCIAL_TOPIC_PLAN
  m.getSocialBoost.mockResolvedValue({ boost: true, stage: 0, reason: 'boost' })
  m.readSocialClicks.mockResolvedValue([
    { source: 'threads', medium: 'self_reply', campaign: 'wk_tiger', count: 4, days: 2 },
  ])
})
afterEach(() => {
  process.env = ORIGINAL_ENV
})

describe('collectLearningRows — 새 열', () => {
  it('series · topic · winner direction · criteria 를 그 플랫폼 기준으로 싣는다', () => {
    const rows = rowsOf(drafts(2))
    expect(rows[0]).toMatchObject({
      postId: 'p1',
      series: 'week12',
      topic: 'c3',
      winnerDirection: 1,
      criteria: crit(0),
    })
    expect(rows[1].series).toBeUndefined()
    expect(rows[1].topic).toBeUndefined()
    expect(rows[1].winnerDirection).toBe(2)
  })

  it('user 프롬프트: 새 열 헤더, <clicks>(꺾쇠 제거), <criteria>, <plan_options>', () => {
    const rows = rowsOf(drafts(3))
    const p = buildLearnUserPrompt(rows, 14, [], ['source=threads <b>x</b>: 4 visits'])
    expect(p).toContain(
      'profile_link_taps | series | topic | winner_dir | criteria | hook | first_line'
    )
    expect(p).toContain('| week12 | c3 | 1 | 0/2/0/0/1/1/1 |')
    expect(p).toContain('<clicks>\nsource=threads bx/b: 4 visits\n</clicks>')
    expect(p).toContain('<criteria>')
    expect(p).toContain('<plan_options>')
    expect(p).toContain('c3=')
    // 클릭 줄이 없으면 블록 자체가 없다.
    expect(buildLearnUserPrompt(rows, 14, [], null)).not.toContain('<clicks>')
  })

  it('시스템 프롬프트는 정적 — 계획 출력 모양과 근거 ≥ 2 규칙을 말한다', () => {
    expect(LEARN_SYSTEM_PROMPT).toContain('at least 2 posts')
    expect(LEARN_SYSTEM_PROMPT).toContain('"plan":{"formats"')
    expect(LEARN_SYSTEM_PROMPT).not.toMatch(/20\d\d-\d\d-\d\d/)
  })
})

describe('criteria vs shares (code-computed Spearman)', () => {
  it('spearman — 완전 단조 = 1, 반대 = -1, 동점은 평균 순위, 분산 0 = null', () => {
    expect(spearman([1, 2, 3, 4], [10, 20, 30, 40])).toBe(1)
    expect(spearman([1, 2, 3, 4], [40, 30, 20, 10])).toBe(-1)
    expect(spearman([1, 1, 2, 2], [1, 2, 3, 4])).toBeCloseTo(0.89, 2)
    expect(spearman([1, 1, 1], [1, 2, 3])).toBeNull()
    expect(spearman([1], [1])).toBeNull()
  })

  it(`행이 ${CRITERIA_MIN_ROWS} 개 미만이면 "need 15" 한 줄, 이상이면 기준별 상관`, () => {
    const few = rowsOf(drafts(10))
    expect(criteriaCorrelationLines(few)[0]).toContain('need 15')
    const many = rowsOf(drafts(20))
    const line = criteriaCorrelationLines(many)[0]
    expect(line).toMatch(
      /^Spearman correlation of each judge criterion with shares_per_1k over \d+ posts: stop /
    )
    // plain 은 모두 2 (분산 0) ⇒ '-'
    expect(line).toContain('plain -')
  })
})

describe('validateTopicPlanChoice — enum/인덱스, 선택마다 근거 ≥ 2', () => {
  const rows = rowsOf(drafts(12))

  it('맞는 근거 2개 ⇒ 채택, 근거 1개·틀린 값·다른 카테고리 근거 ⇒ 그 선택만 버림', () => {
    const plan = validateTopicPlanChoice(
      {
        plan: {
          formats: [
            {
              category: 'compatibility',
              format: 'list3',
              evidence: [ev(rows, 'p1'), ev(rows, 'p3')],
            },
            { category: 'tarot', format: 'myth_fact', evidence: [ev(rows, 'p2')] },
            {
              category: 'saju',
              format: 'list3',
              evidence: [ev(rows, 'p1'), ev(rows, 'p3')], // 궁합 게시물 — 사주 근거 아님
            },
          ],
          compatThemes: [
            { id: 'c3', evidence: [ev(rows, 'p1'), ev(rows, 'p5')] },
            { id: 'c4', evidence: [ev(rows, 'p1'), ev(rows, 'p5')] }, // topic 열이 c3
            { id: 'c3x', evidence: [ev(rows, 'p1'), ev(rows, 'p5')] },
          ],
          calendarAngles: [
            { id: 'k2', evidence: [{ postId: 'p1', metric: 'views', value: 1 }, ev(rows, 'p3')] },
          ],
          astroThemes: [{ id: 'a9', evidence: [] }],
          note: 'free text ignored',
        },
      },
      rows,
      META
    )
    expect(plan).toEqual({
      formats: { compatibility: 'list3' },
      compatThemes: [3],
      calendarAngles: [],
      astroThemes: [],
      ...META,
    })
    expect(planChoiceCount(plan!)).toBe(2)
  })

  it('같은 게시물 두 번은 근거 1개로 센다; 남는 선택이 없으면 null; plan 없음 ⇒ null', () => {
    expect(
      validateTopicPlanChoice(
        { plan: { compatThemes: [{ id: 'c3', evidence: [ev(rows, 'p1'), ev(rows, 'p1')] }] } },
        rows,
        META
      )
    ).toBeNull()
    expect(validateTopicPlanChoice({ bullets: [] }, rows, META)).toBeNull()
    expect(validateTopicPlanChoice({ plan: 'tilt everything to compat' }, rows, META)).toBeNull()
  })
})

describe('runWeeklyLearning v2', () => {
  function mockLlm(raw: unknown) {
    vi.mocked(callSocialClaudeJson).mockImplementation((async (
      _req: unknown,
      parse: (r: unknown) => unknown
    ) => {
      const data = parse(raw)
      return data
        ? { ok: true, data, usd: 0.2, model: 'test-model', mode: 'full' }
        : { ok: false, reason: 'invalid_json', usd: 0.2, mode: 'full' }
    }) as never)
  }
  const bullet = (rows: LearningRow[]) => ({
    kind: 'do',
    text: 'Lists of three keep people reading.',
    evidence: [ev(rows, 'p1')],
  })

  beforeEach(() => {
    vi.mocked(getDrafts).mockImplementation(async (d: string) =>
      d === '2026-12-10' ? drafts(12) : []
    )
  })

  it('계획이 맞으면 플레이북과 함께 social:topicplan(TTL 8일)에 저장, effectiveFrom = 다음 소셜 하루', async () => {
    const rows = rowsOf(drafts(12))
    mockLlm({
      bullets: [bullet(rows)],
      plan: { compatThemes: [{ id: 'c3', evidence: [ev(rows, 'p1'), ev(rows, 'p3')] }] },
    })
    const res = await runWeeklyLearning(NOW)
    expect(res).toMatchObject({ status: 'stored', bullets: 1, planChoices: 1 })
    const calls = vi.mocked(cacheSet).mock.calls
    expect(calls.map((c) => c[0])).toEqual([PLAYBOOK_KEY, TOPIC_PLAN_KEY])
    const [, plan, ttl] = calls[1]
    expect(ttl).toBe(TOPIC_PLAN_TTL_SECONDS)
    expect(plan).toMatchObject({ compatThemes: [3], effectiveFrom: '2026-12-15' })
    // <clicks> 블록이 프롬프트에 실렸다.
    const [req] = vi.mocked(callSocialClaudeJson).mock.calls[0]
    expect(req.userPrompt).toContain('campaign=wk_tiger: 4 visits on 2 day(s)')
  })

  it('계획이 틀려도 플레이북은 저장 (계획만 버림)', async () => {
    const rows = rowsOf(drafts(12))
    mockLlm({ bullets: [bullet(rows)], plan: { compatThemes: [{ id: 'c3', evidence: [] }] } })
    const res = await runWeeklyLearning(NOW)
    expect(res.status).toBe('stored')
    expect(res.planChoices).toBeUndefined()
    expect(vi.mocked(cacheSet).mock.calls.map((c) => c[0])).toEqual([PLAYBOOK_KEY])
  })

  it('SOCIAL_TOPIC_PLAN=off ⇒ 계획 저장 안 함', async () => {
    process.env.SOCIAL_TOPIC_PLAN = 'off'
    const rows = rowsOf(drafts(12))
    mockLlm({
      bullets: [bullet(rows)],
      plan: { compatThemes: [{ id: 'c3', evidence: [ev(rows, 'p1'), ev(rows, 'p3')] }] },
    })
    await runWeeklyLearning(NOW)
    expect(vi.mocked(cacheSet).mock.calls.map((c) => c[0])).toEqual([PLAYBOOK_KEY])
  })

  it('클릭 읽기 실패 ⇒ <clicks> 없이 그대로 실행', async () => {
    m.readSocialClicks.mockResolvedValue(null)
    const rows = rowsOf(drafts(12))
    mockLlm({ bullets: [bullet(rows)] })
    const res = await runWeeklyLearning(NOW)
    expect(res.status).toBe('stored')
    const [req] = vi.mocked(callSocialClaudeJson).mock.calls[0]
    expect(req.userPrompt).not.toContain('<clicks>')
  })

  it('목요일 추가 실행(requireBoost) — 조절기가 부스트가 아니면 skipped_governor, 읽기·호출 0', async () => {
    m.getSocialBoost.mockResolvedValue({ boost: false, stage: 0, reason: 'over_line' })
    const res = await runWeeklyLearning(NOW, { requireBoost: true })
    expect(res).toEqual({ status: 'skipped_governor', posts: 0, usd: 0 })
    expect(getDrafts).not.toHaveBeenCalled()
    expect(callSocialClaudeJson).not.toHaveBeenCalled()
  })

  it('조절기 읽기 실패 ⇒ 추가 실행 안 함; 부스트면 실행; 월요일(requireBoost 없음)은 조절기와 무관', async () => {
    m.getSocialBoost.mockRejectedValue(new Error('redis down'))
    expect((await runWeeklyLearning(NOW, { requireBoost: true })).status).toBe('skipped_governor')

    m.getSocialBoost.mockResolvedValue({ boost: true, stage: 0, reason: 'boost' })
    const rows = rowsOf(drafts(12))
    mockLlm({ bullets: [bullet(rows)] })
    expect((await runWeeklyLearning(NOW, { requireBoost: true })).status).toBe('stored')

    m.getSocialBoost.mockClear()
    await runWeeklyLearning(NOW)
    expect(m.getSocialBoost).not.toHaveBeenCalled()
  })
})

describe('retired calendar angles (k1 sign · k4 spend/save) — learning rows intact, never planned', () => {
  /** 지난 캘린더 글 4개: 은퇴 각도 k1·k4 와 살아 있는 k3·k7 — 소재 이름 끝 문구로 topic id 를 되찾는다. */
  function calendarDrafts(): SocialPostDraft[] {
    const angles = [1, 4, 3, 7, 1, 4, 3, 7]
    return angles.map((k, i) => ({
      ...drafts(1)[0],
      id: `cal${i + 1}`,
      category: 'calendar',
      cardName: `Fire-Snake day: ${CALENDAR_ANGLES[k].en}`,
      series: undefined,
      seriesSlug: undefined,
      angle: 'A',
      format: 'classic',
      variants: [variant('threads', `c${i + 1}`, 300 + 50 * i)],
    })) as SocialPostDraft[]
  }

  it('past posts keep their k1/k4 topic ids (indices never shift), and the table still shows them', () => {
    const rows = rowsOf(calendarDrafts())
    expect(rows.map((r) => r.topic)).toEqual(['k1', 'k4', 'k3', 'k7', 'k1', 'k4', 'k3', 'k7'])
    expect(CALENDAR_ANGLES).toHaveLength(12)
    const user = buildLearnUserPrompt(rows)
    expect(user).toContain('| k1 |')
    expect(user).toContain('| k4 |')
  })

  it('the plan options list only active angles, with their original ids, and name k1/k4 as retired', () => {
    const line = planOptionLines().find((l) => l.startsWith('calendarAngles'))!
    expect(line).toContain('k0=a day for big decisions?')
    expect(line).toContain('k3=a day to rest?')
    expect(line).toContain('k11=plan the week ahead?')
    expect(line).not.toContain('k1=')
    expect(line).not.toContain('k4=')
    expect(line).not.toContain('a day to sign?')
    expect(line).not.toContain('spend or save today?')
    expect(line).toContain('k1, k4 retired')
    expect(LEARN_SYSTEM_PROMPT).not.toContain('"id":"k1"')
    expect(LEARN_SYSTEM_PROMPT).not.toContain('"id":"k4"')
  })

  it('a plan choosing k1/k4 is dropped even with valid evidence; active angles pass', () => {
    const rows = rowsOf(calendarDrafts())
    const pick = (id: string, a: string, b: string) => ({
      id,
      evidence: [ev(rows, a), ev(rows, b)],
    })
    const plan = validateTopicPlanChoice(
      {
        plan: {
          calendarAngles: [pick('k1', 'c1', 'c5'), pick('k4', 'c2', 'c6'), pick('k3', 'c3', 'c7')],
        },
      },
      rows,
      META
    )
    expect(plan?.calendarAngles).toEqual([3])
    const onlyRetired = validateTopicPlanChoice(
      { plan: { calendarAngles: [pick('k1', 'c1', 'c5'), pick('k4', 'c2', 'c6')] } },
      rows,
      META
    )
    expect(onlyRetired).toBeNull()
  })
})
