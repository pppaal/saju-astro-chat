/**
 * createGithubIssue 라벨 — 운영 경보는 자동수정 기본 라벨 없이 보낼 수 있어야 한다.
 * fetch 는 스텁(실제 GitHub 호출 없음), 토큰·저장소는 더미 값.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { createGithubIssue } from '@/lib/ops/githubIssue'

describe('createGithubIssue labels', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    process.env.AUTOFIX_GITHUB_REPO = 'example/repo'
    process.env.AUTOFIX_GITHUB_TOKEN = 'dummy-token-for-test'
    delete process.env.AUTOFIX_GITHUB_LABELS
    fetchMock.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({ number: 7, html_url: 'https://example.test/7' }),
    })
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.AUTOFIX_GITHUB_REPO
    delete process.env.AUTOFIX_GITHUB_TOKEN
  })

  const sentLabels = () => JSON.parse(fetchMock.mock.calls[0][1].body).labels

  it('merges the default autofix labels by default', async () => {
    await createGithubIssue({ title: 't', body: 'b', labels: ['x'] })
    expect(sentLabels()).toEqual(['sentry', 'claude-fix', 'x'])
  })

  it('sends only the given labels with replaceDefaultLabels', async () => {
    await createGithubIssue({
      title: 't',
      body: 'b',
      labels: ['anomaly'],
      replaceDefaultLabels: true,
    })
    expect(sentLabels()).toEqual(['anomaly'])
  })
})
