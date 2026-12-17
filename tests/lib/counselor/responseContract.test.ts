/**
 * normalizeCounselorResponse — 끝난 답(화면·저장)은 스트리밍 때 보인 글과 같아야 한다. 안전 정리(모지바케·
 * 줄 끝·제어 문자·앞뒤 공백)만 하고 글의 모양은 바꾸지 않는다. 예전엔 제목을 옛 네 구역 틀로 바꿔 썼다
 * ('**Why**' → '## Evidence', '**근거**' → '## 근거') — 모델이 쓴 제목 이름이 바뀌고, 말풍선이 '## '를
 * 지우면 답이 끝나는 순간 제목이 아래 문단에 붙었다. 실제 말풍선 렌더 비교는
 * tests/components/chat/counselorFinishedRender.test.tsx.
 */
import { describe, expect, it } from 'vitest'
import { normalizeCounselorResponse } from '@/lib/counselor/responseContract'

describe('normalizeCounselorResponse', () => {
  it('keeps headings the model wrote, in its own words and place', () => {
    const en = [
      '**Yes, raise it in March.**',
      '',
      'You carry more than you show (yang Earth day master).',
      '',
      '**Why**',
      '',
      'The year from February 4 brings backing (Direct Resource).',
      '',
      '**Action**',
      '',
      'Book the talk for mid-March.',
    ].join('\n')
    expect(normalizeCounselorResponse(en, 'en')).toBe(en)

    const ko = [
      '**네, 3월에 꺼내세요.**',
      '',
      '**근거**',
      '새 사주 해가 뒷배를 줘요(2월 4일부터의 해, 정인).',
      '',
      '**주의사항**',
      '4월은 서두르지 않아요.',
    ].join('\n')
    expect(normalizeCounselorResponse(ko, 'ko')).toBe(ko)
    // 한국어 답이 영어 사이트(effectiveLang 'en')에서 와도 같다.
    expect(normalizeCounselorResponse(ko, 'en')).toBe(ko)
  })

  it('leaves "## X" heading lines as written (the bubble shows them as bold lines)', () => {
    const input = '## Why\nThe year helps.\n\n## 한 줄 결론\n지금은 검토 후 확정해요.'
    expect(normalizeCounselorResponse(input, 'en')).toBe(input)
    expect(normalizeCounselorResponse(input, 'ko')).toBe(input)
  })

  it('passes short conversational replies through without forcing sections', () => {
    const input = '그게 무거우시겠어요. 어느 쪽이 더 마음에 걸리세요?'
    expect(normalizeCounselorResponse(input, 'ko')).toBe(input)
    const en = 'Take one small action now and verify before final decisions.'
    expect(normalizeCounselorResponse(en, 'en')).toBe(en)
  })

  it('does the safety cleanup: line endings, control characters, outer whitespace', () => {
    expect(normalizeCounselorResponse('  **Yes.**\r\n\r\nBody\u0007 text.\r  ', 'en')).toBe(
      '**Yes.**\n\nBody text.'
    )
  })

  it('returns empty string when input is empty', () => {
    expect(normalizeCounselorResponse('', 'ko')).toBe('')
    expect(normalizeCounselorResponse('   ', 'en')).toBe('')
  })
})
