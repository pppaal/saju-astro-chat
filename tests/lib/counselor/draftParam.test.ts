/**
 * /destiny-counselor?draft= — 입력창 미리 채우기(자동 전송 없음). 값 정리·길이 제한, URL 에서
 * draft 만 빼기, 상담사 페이지가 draft 진입을 '새 질문'으로 보고 자동 이어보기를 하지 않는지.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  COUNSELOR_DRAFT_MAX,
  COUNSELOR_DRAFT_PARAM,
  counselorPathWithoutDraft,
  readCounselorDraftParam,
} from '@/lib/counselor/draftParam'
import { buildCounselorHref } from '@/app/(main)/birthInfoStorage'

describe('readCounselorDraftParam', () => {
  it('takes the first value, trims, and drops control characters', () => {
    expect(readCounselorDraftParam('  What about Dec 14?  ')).toBe('What about Dec 14?')
    expect(readCounselorDraftParam(['a', 'b'])).toBe('a')
    expect(readCounselorDraftParam('line1\nline2\u0007')).toBe('line1 line2')
    expect(readCounselorDraftParam('   ')).toBe('')
    expect(readCounselorDraftParam(undefined)).toBe('')
    expect(readCounselorDraftParam(null)).toBe('')
  })

  it('clips long values', () => {
    expect(readCounselorDraftParam('x'.repeat(1000))).toHaveLength(COUNSELOR_DRAFT_MAX)
  })
})

describe('counselorPathWithoutDraft', () => {
  it('removes only the draft param', () => {
    expect(
      counselorPathWithoutDraft('/destiny-counselor', 'birthDate=1990-05-15&draft=hi&lang=en')
    ).toBe('/destiny-counselor?birthDate=1990-05-15&lang=en')
    expect(counselorPathWithoutDraft('/destiny-counselor', 'draft=hi')).toBe('/destiny-counselor')
  })

  it('returns null when there is nothing to strip', () => {
    expect(counselorPathWithoutDraft('/destiny-counselor', 'lang=en')).toBeNull()
  })
})

describe('buildCounselorHref prefill mode', () => {
  const info = {
    name: 'SynthA',
    birthDate: '1990-05-15',
    birthTime: '14:30',
    gender: 'female' as const,
    city: 'Seoul',
    savedAt: '',
  }

  it('default mode keeps ?q= (auto-send), prefill uses ?draft=', () => {
    const send = new URL(buildCounselorHref(info, 'Hello?', 'en'), 'https://x.test')
    expect(send.searchParams.get('q')).toBe('Hello?')
    expect(send.searchParams.has(COUNSELOR_DRAFT_PARAM)).toBe(false)

    const pre = new URL(
      buildCounselorHref(info, 'Hello?', 'en', undefined, 'prefill'),
      'https://x.test'
    )
    expect(pre.searchParams.get(COUNSELOR_DRAFT_PARAM)).toBe('Hello?')
    expect(pre.searchParams.has('q')).toBe(false)
    expect(pre.searchParams.get('birthDate')).toBe('1990-05-15')
  })
})

describe('/destiny-counselor honours ?draft= without auto-sending', () => {
  const src = readFileSync(path.join(process.cwd(), 'src/app/destiny-counselor/page.tsx'), 'utf8')
  const chat = readFileSync(path.join(process.cwd(), 'src/components/destiny-map/Chat.tsx'), 'utf8')

  it('reads the draft once and treats it as a new question (no auto-resume)', () => {
    expect(src).toMatch(/useState\(\(\) =>\s*initialQuestion \? '' : readCounselorDraftParam/)
    expect(src).toMatch(/const bareEntry = [^\n]*!initialDraft/)
  })

  it('passes it to Chat as initialInput on the first mount only', () => {
    expect(src).toMatch(
      /initialInput=\{chatResetKey === 0 && initialDraft \? initialDraft : undefined\}/
    )
    // 입력 상태 초기값으로만 — 전송(handleSend)과 연결하지 않는다.
    expect(chat).toMatch(/React\.useState\(initialInput \?\? ''\)/)
  })
})
