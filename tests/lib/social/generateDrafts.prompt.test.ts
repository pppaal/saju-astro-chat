import { describe, it, expect, vi } from 'vitest'

// 학습 루프 모듈은 프롬프트 조립과 무관 — import 체인만 끊는다.
vi.mock('@/lib/social/learn', () => ({
  getPlaybook: vi.fn(async () => null),
  renderPlaybookBlock: vi.fn(() => ''),
}))

import {
  PLAYBOOK_PREAMBLE,
  buildDraftSystemPrompt,
  buildPrompt,
  formatFor,
  subjectFor,
} from '@/lib/social/generateDrafts'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

// 프롬트 조립 불변식 — 인스타 카피 품질 사고(광고 클리셰·지어낸 해시태그·
// 무관 태그·카드 "…" 잘림)의 재발을 잠근다. LLM 호출 없이 조립만 검증.
const DATE = '2026-07-20'
const CTA = 'https://destinypal.com/free'
const URL_RE = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|co)\b/i

describe('social draft prompt invariants (EN)', () => {
  for (const category of SOCIAL_CATEGORIES) {
    describe(category, () => {
      const subject = subjectFor(category, DATE)
      const { systemPrompt, userPrompt } = buildPrompt('en', category, subject, CTA, {
        angle: 'A',
        format: 'classic',
        candidate: 1,
      })

      it('caps the hook length so the card never truncates', () => {
        expect(systemPrompt).toContain('60 characters')
      })

      it('has a real Instagram tone spec (no ad-copy default)', () => {
        expect(systemPrompt).toContain('NOT brand-ad copy')
        expect(systemPrompt).toContain('The first line is everything')
      })

      it('bans invented and off-topic hashtags, with per-category tag anchors', () => {
        expect(systemPrompt).toContain('NEVER invent compound tags')
        expect(systemPrompt).toContain('#koreanastrology')
        // 카테고리별 앵커 태그는 이제 user 프롬프트(시스템 프롬프트는 하루 고정 캐시).
        const anchor = {
          tarot: '#dailytarot',
          saju: '#koreanastrology',
          astrology: '#dailyhoroscope',
          compatibility: '#zodiaccompatibility',
          calendar: '#dailyhoroscope',
          zodiac: '#chinesezodiac',
        }[category]
        expect(userPrompt).toContain(anchor)
      })

      it('does not bias the JSON example with #tarot (root cause of off-topic tags)', () => {
        const exampleLine = systemPrompt
          .split('\n')
          .find((l) => l.includes('"instagram"') && l.includes('hashtags'))
        expect(exampleLine).toBeDefined()
        expect(exampleLine!).not.toContain('#tarot')
        expect(exampleLine!).toContain('#tag')
      })

      it('keeps raw URLs out of Instagram/Threads bodies (link-in-bio only)', () => {
        expect(systemPrompt).toContain('NO URL in Instagram or Threads bodies')
        expect(systemPrompt).toContain('link in bio')
      })

      it('the only URL anywhere in the prompts is the CTA inside the YouTube-script line', () => {
        expect(URL_RE.test(systemPrompt)).toBe(false)
        const urlLines = userPrompt.split('\n').filter((l) => URL_RE.test(l))
        expect(urlLines).toHaveLength(1)
        expect(urlLines[0]).toMatch(/^YouTube script CTA/)
        expect(urlLines[0]).toContain(CTA)
      })

      it('carries the subject details verbatim inside a <subject> block', () => {
        const block = userPrompt.slice(
          userPrompt.indexOf('<subject>'),
          userPrompt.indexOf('</subject>')
        )
        expect(block).toContain(subject.nameEn)
        for (const kw of subject.keywordsEn.slice(0, 6)) expect(block).toContain(kw)
      })

      it('states the brand-safety rules (US audience, no fake proof, no birth-data asks)', () => {
        expect(systemPrompt).toContain('US-first')
        expect(systemPrompt).toContain('no fake social proof')
        expect(systemPrompt).toMatch(/never ask readers to share their birthday/i)
        expect(systemPrompt).toContain('Never frame compatibility between zodiac animals')
        expect(systemPrompt).toMatch(/faces, people, celebrities, real persons/)
      })
    })
  }
})

describe('cache invariant — one static system prompt per day', () => {
  it('is identical across categories, angles, formats and candidates', () => {
    const prompts = new Set<string>()
    const users = new Set<string>()
    for (const category of SOCIAL_CATEGORIES) {
      const subject = subjectFor(category, DATE)
      for (const angle of ['A', 'B'] as const) {
        for (const candidate of [1, 2, 3]) {
          const p = buildPrompt('en', category, subject, `${CTA}?c=${category}`, {
            angle,
            format: formatFor(category, angle, DATE),
            candidate,
            playbookBlock: '',
          })
          prompts.add(p.systemPrompt)
          users.add(p.userPrompt)
        }
      }
    }
    expect(prompts.size).toBe(1)
    // 후보·슬롯마다 user 프롬프트는 달라야 한다(같으면 best-of 가 의미 없음).
    expect(users.size).toBe(SOCIAL_CATEGORIES.length * 2 * 3)
  })

  it('candidate directions differ', () => {
    const subject = subjectFor('saju', DATE)
    const u = [1, 2, 3].map(
      (candidate) => buildPrompt('en', 'saju', subject, CTA, { candidate }).userPrompt
    )
    expect(new Set(u).size).toBe(3)
    expect(u[0]).toContain('concrete scene')
    expect(u[1]).toContain('contrast or a question')
    expect(u[2]).toContain('engine detail itself')
  })
})

describe('playbook injection', () => {
  const rulesEnd = 'Output ONLY this JSON:'

  it('appends a delimited block after the rules and the schema', () => {
    const block = '<playbook_data>\n- do: open with a scene (post p1: 900 views)\n</playbook_data>'
    const sp = buildDraftSystemPrompt(block)
    expect(sp).toContain(block)
    expect(sp.indexOf(block)).toBeGreaterThan(sp.indexOf(rulesEnd))
    expect(sp.indexOf(PLAYBOOK_PREAMBLE)).toBeGreaterThan(sp.indexOf(rulesEnd))
    expect(sp.indexOf(PLAYBOOK_PREAMBLE)).toBeLessThan(sp.indexOf(block))
  })

  it('wraps an undelimited block and does not duplicate an existing preamble', () => {
    const sp = buildDraftSystemPrompt('- avoid: long captions')
    expect(sp).toContain('<playbook_data>\n- avoid: long captions\n</playbook_data>')
    const withPreamble = `${PLAYBOOK_PREAMBLE}\n<playbook_data>\n- do: x\n</playbook_data>`
    const sp2 = buildDraftSystemPrompt(withPreamble)
    expect(sp2.split(PLAYBOOK_PREAMBLE)).toHaveLength(2)
  })

  it('adds nothing when there is no playbook', () => {
    expect(buildDraftSystemPrompt('')).toBe(buildDraftSystemPrompt())
    expect(buildDraftSystemPrompt('')).not.toContain('playbook_data')
  })
})

describe('angle B format table (JDN parity)', () => {
  it('alternates per the fixed table', () => {
    // 2026-07-20 은 짝수 JDN, 2027-01-01 은 홀수 JDN.
    expect(formatFor('tarot', 'B', '2026-07-20')).toBe('myth_fact')
    expect(formatFor('tarot', 'B', '2027-01-01')).toBe('send_to')
    expect(formatFor('saju', 'B', '2026-07-20')).toBe('list3')
    expect(formatFor('saju', 'B', '2027-01-01')).toBe('save_for_later')
    expect(formatFor('astrology', 'B', '2026-07-20')).toBe('send_to')
    expect(formatFor('astrology', 'B', '2027-01-01')).toBe('this_or_that')
    expect(formatFor('compatibility', 'B', '2026-07-20')).toBe('this_or_that')
    expect(formatFor('compatibility', 'B', '2027-01-01')).toBe('question')
    expect(formatFor('calendar', 'B', '2026-07-20')).toBe('save_for_later')
    expect(formatFor('calendar', 'B', '2027-01-01')).toBe('list3')
    expect(formatFor('zodiac', 'B', '2026-07-20')).toBe('send_to')
    expect(formatFor('zodiac', 'B', '2027-01-01')).toBe('list3')
  })

  it('angle A is always classic', () => {
    for (const c of SOCIAL_CATEGORIES) expect(formatFor(c, 'A', DATE)).toBe('classic')
  })

  it('the question format never invites birth data', () => {
    const subject = subjectFor('compatibility', '2027-01-01')
    const { userPrompt } = buildPrompt('en', 'compatibility', subject, CTA, {
      angle: 'B',
      format: 'question',
    })
    expect(userPrompt).toContain('Never ask for birthdays')
  })
})

describe('compatibility themes (hard rule: no zodiac-animal matching)', () => {
  it('no theme in the 24-day rotation mentions zodiac animals or 띠', () => {
    const animal =
      /띠|zodiac[- ]animal|\b(rat|ox|tiger|rabbit|dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig)s?\b/i
    const start = Date.UTC(2026, 0, 1)
    const names = new Set<string>()
    for (let i = 0; i < 24; i++) {
      const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      const s = subjectFor('compatibility', date)
      names.add(s.nameEn)
      expect(s.nameEn).not.toMatch(animal)
      expect(s.nameKo).not.toMatch(animal)
    }
    expect(names.size).toBe(24)
  })

  it('the replaced slot keeps its rotation index (2026-12-16)', () => {
    expect(subjectFor('compatibility', '2026-12-16').nameEn).toBe(
      'Early bird meets night owl — rhythm by element'
    )
  })
})

describe('social draft prompt invariants (KO)', () => {
  it('caps the hook and specs the Instagram tone', () => {
    const subject = subjectFor('compatibility', DATE)
    const { systemPrompt } = buildPrompt('ko', 'compatibility', subject, CTA)
    expect(systemPrompt).toContain('50자 이내')
    expect(systemPrompt).toContain('인스타 톤(중요)')
    expect(systemPrompt).toContain('실제로 검색하는 기존 태그만')
    // 궁합 카테고리 태그 앵커.
    expect(systemPrompt).toContain('#사주궁합')
  })
})
