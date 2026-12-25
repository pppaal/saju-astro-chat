import { describe, it, expect } from 'vitest'
import { stripReportMarkdown } from '@/lib/text/stripReportMarkdown'

describe('stripReportMarkdown', () => {
  it('빈 문자열은 빈 문자열로 반환한다', () => {
    expect(stripReportMarkdown('')).toBe('')
  })

  it('마크다운이 없는 평문은 trim 외에는 건드리지 않는다', () => {
    expect(stripReportMarkdown('  당신의 사주는 안정적입니다.  ')).toBe(
      '당신의 사주는 안정적입니다.'
    )
  })

  describe('헤딩', () => {
    // 제목 낱말은 그대로, 굵은 한 줄로 — 상담사가 작은 제목을 쓰는 모양과 같다. 평문으로 두면 다음 줄
    // 본문과 한 문단으로 붙거나(한 줄 바꿈 = 공백) 아래 라벨 줄 규칙에 통째로 지워졌다.
    it('# 헤딩 prefix 를 제거하고 헤딩 텍스트는 굵은 한 줄로 남긴다', () => {
      expect(stripReportMarkdown('## 구조적 정체성\n내용입니다.')).toBe(
        '**구조적 정체성**\n내용입니다.'
      )
      expect(stripReportMarkdown('###### 작은 제목\n본문.')).toBe('**작은 제목**\n본문.')
      expect(stripReportMarkdown('# Why\n\nThe year helps.')).toBe('**Why**\n\nThe year helps.')
    })

    it('이미 굵은 제목·닫는 # 은 겹치지 않게, 빈 제목은 지운다', () => {
      expect(stripReportMarkdown('## **Why**\nBody.')).toBe('**Why**\nBody.')
      expect(stripReportMarkdown('## Why ##\nBody.')).toBe('**Why**\nBody.')
      expect(stripReportMarkdown('## C#\nBody.')).toBe('**C#**\nBody.')
      expect(stripReportMarkdown('## \nBody.')).toBe('Body.')
    })

    it('이모지로 여는 제목은 예전처럼 이모지 제목 줄 규칙이 지운다', () => {
      expect(stripReportMarkdown('## 🎯 구조적 정체성\n사주 정인격 + 점성 MC/10궁 강조')).toBe(
        '사주 정인격 + 점성 MC/10궁 강조'
      )
    })

    it('# 가 줄 맨 앞이 아니거나 뒤에 칸이 없으면 제목이 아니다', () => {
      expect(stripReportMarkdown('#해시태그 이야기예요.')).toBe('#해시태그 이야기예요.')
      expect(stripReportMarkdown('3번 #2 자리예요.')).toBe('3번 #2 자리예요.')
    })
  })

  describe('테이블', () => {
    it('separator 행(|---|---|)은 줄째 제거한다', () => {
      const input = '| 항목 | 값 |\n|---|---|\n| 운세 | 좋음 |'
      const out = stripReportMarkdown(input)
      expect(out).not.toContain('---')
      expect(out).toContain('항목 · 값')
      expect(out).toContain('운세 · 좋음')
    })

    it('파이프 행은 "cell · cell" 산문으로 바꾼다', () => {
      expect(stripReportMarkdown('| 과거 | 현재 | 미래 |')).toBe('과거 · 현재 · 미래')
    })
  })

  describe('의사 헤딩 / 라벨', () => {
    it('이모지로 시작하는 헤딩 줄은 통째로 제거한다', () => {
      const input = '🎯 구조적 정체성\n실제 내용은 여기 있습니다.'
      expect(stripReportMarkdown(input)).toBe('실제 내용은 여기 있습니다.')
    })

    it('【제목】 standalone 줄은 제거하고 인라인 【】 는 괄호만 벗긴다', () => {
      expect(stripReportMarkdown('【양면성】\n본문입니다.')).toBe('본문입니다.')
      expect(stripReportMarkdown('당신의 【핵심】 기질')).toBe('당신의 핵심 기질')
    })

    it('standalone [라벨] 줄은 제거한다', () => {
      expect(stripReportMarkdown('[양면성]\n본문입니다.')).toBe('본문입니다.')
    })

    it('빈 줄 앞의 짧은 라벨 줄은 제거한다', () => {
      const input = '당신의 양면성\n\n이것은 충분히 긴 본문 문단입니다.'
      expect(stripReportMarkdown(input)).toBe('이것은 충분히 긴 본문 문단입니다.')
    })

    it('쌍점이 든 짧은 라벨 줄, 여러 이모지 제목 줄도 제거한다', () => {
      expect(
        stripReportMarkdown('현재 당신의 상태: 표면화되는 시기\n\n그 안에서 흔들리고 있어요.')
      ).toBe('그 안에서 흔들리고 있어요.')
      expect(
        stripReportMarkdown('🎯 구조적 정체성\n첫 문단이에요.\n\n🌱 당신의 강점\n둘째 문단이에요.')
      ).toBe('첫 문단이에요.\n\n둘째 문단이에요.')
    })

    it('종결 어미("~다")로 끝나는 짧은 줄은 라벨이 아니므로 보존한다', () => {
      const input = '이건 문장이다\n\n다음 문단입니다.'
      expect(stripReportMarkdown(input)).toBe('이건 문장이다\n\n다음 문단입니다.')
    })

    it('괄호/플러스 등 내용 마커가 있는 짧은 줄은 보존한다', () => {
      const input = '사주 정인격 + 점성 MC\n\n다음 문단입니다.'
      expect(stripReportMarkdown(input)).toBe('사주 정인격 + 점성 MC\n\n다음 문단입니다.')
    })
  })

  describe('구분선 / 리스트', () => {
    it('수평선(---, ***, ___)을 제거한다', () => {
      expect(stripReportMarkdown('위 문단\n---\n아래 문단')).toBe('위 문단\n아래 문단')
      expect(stripReportMarkdown('위\n***\n아래')).toBe('위\n아래')
      expect(stripReportMarkdown('위\n___\n아래')).toBe('위\n아래')
    })

    // 답이 목록을 쓰면 목록으로 보인다 — 예전엔 표시를 지워 줄들이 한 문단으로 붙었다. 표시는 '-' 하나로 맞춘다.
    it('목록의 점과 번호는 남긴다', () => {
      expect(stripReportMarkdown('- 첫 항목\n* 둘째 항목\n+ 셋째 항목\n• 넷째 항목')).toBe(
        '- 첫 항목\n- 둘째 항목\n- 셋째 항목\n- 넷째 항목'
      )
      expect(stripReportMarkdown('1. 하나\n2) 둘')).toBe('1. 하나\n2. 둘')
      expect(stripReportMarkdown('- **2월**: 쉬어요.\n- **3월**: 만나요.')).toBe(
        '- **2월**: 쉬어요.\n- **3월**: 만나요.'
      )
    })

    it('빈 줄 앞의 짧은 마지막 항목도 남는다 (라벨 줄이 아니다)', () => {
      expect(
        stripReportMarkdown('이런 일이 맞아요.\n\n- 가게 운영\n- 배송 준비\n\n하나씩 해 봐요.')
      ).toBe('이런 일이 맞아요.\n\n- 가게 운영\n- 배송 준비\n\n하나씩 해 봐요.')
      expect(stripReportMarkdown('Good fits:\n\n1. Editing\n2. Teaching\n\nPick one.')).toBe(
        'Good fits:\n\n1. Editing\n2. Teaching\n\nPick one.'
      )
    })

    it('목록은 위아래 글과 떨어진다 — 붙여 쓴 목록도 제 줄에 선다', () => {
      expect(stripReportMarkdown('이렇게 해요.\n2. 둘째\n3. 셋째\n그다음 이야기예요.')).toBe(
        '이렇게 해요.\n\n2. 둘째\n3. 셋째\n\n그다음 이야기예요.'
      )
    })

    it('해나 날짜로 시작하는 줄은 번호 목록이 아니다', () => {
      expect(stripReportMarkdown('2027. 봄에 만나요.')).toBe('2027\\. 봄에 만나요.')
      expect(stripReportMarkdown('3.5년쯤 걸려요.')).toBe('3.5년쯤 걸려요.')
      expect(stripReportMarkdown('-3도예요.')).toBe('-3도예요.')
    })

    it('아직 글이 오지 않은 표시는 보이지 않는다 (흘러오는 중)', () => {
      expect(stripReportMarkdown('이런 일이 맞아요.\n- ')).toBe('이런 일이 맞아요.')
      expect(stripReportMarkdown('이런 일이 맞아요.\n-')).toBe('이런 일이 맞아요.')
      expect(stripReportMarkdown('- 가게 운영\n2.')).toBe('- 가게 운영')
    })

    it('장식 화살표/도형 불릿(→ ▶ ※)과 ASCII "->" 도 제거한다', () => {
      expect(stripReportMarkdown('→ 핵심 포인트')).toBe('핵심 포인트')
      expect(stripReportMarkdown('▶ 주의사항')).toBe('주의사항')
      expect(stripReportMarkdown('-> 다음 단계')).toBe('다음 단계')
    })
  })

  describe('인라인 서식', () => {
    it('인라인 백틱은 벗기고 내용은 남긴다', () => {
      expect(stripReportMarkdown('이번 달 키워드는 `남편복` 입니다.')).toBe(
        '이번 달 키워드는 남편복 입니다.'
      )
    })

    it('볼드/이탤릭은 의도적으로 보존한다', () => {
      expect(stripReportMarkdown('핵심은 **양면성** 그리고 *균형* 입니다.')).toBe(
        '핵심은 **양면성** 그리고 *균형* 입니다.'
      )
    })
  })

  it('제거로 생긴 3줄 이상의 빈 줄을 2줄로 접는다', () => {
    const input = '첫 문단입니다.\n\n\n\n둘째 문단입니다.'
    expect(stripReportMarkdown(input)).toBe('첫 문단입니다.\n\n둘째 문단입니다.')
  })

  describe('줄맞춤 / 줄 끊음', () => {
    it('줄 끝의 공백(의도치 않은 hard-break)을 제거한다', () => {
      expect(stripReportMarkdown('지금은 기다릴 때예요.   \n조금만 더 볼게요.')).toBe(
        '지금은 기다릴 때예요.\n조금만 더 볼게요.'
      )
    })

    it('탭 + 공백이 섞인 줄 끝도 정리한다', () => {
      expect(stripReportMarkdown('첫 줄 \t \n둘째 줄')).toBe('첫 줄\n둘째 줄')
    })
  })

  describe('연속 중복 제거', () => {
    it('바로 뒤에 똑같이 반복된 문단을 한 번만 남긴다', () => {
      expect(stripReportMarkdown('지금은 기다릴 때예요.\n\n지금은 기다릴 때예요.')).toBe(
        '지금은 기다릴 때예요.'
      )
    })

    it('공백만 다른 연속 중복 줄도 합친다', () => {
      expect(
        stripReportMarkdown('핵심은 균형이에요\n핵심은   균형이에요\n다음 이야기로 갈게요')
      ).toBe('핵심은 균형이에요\n다음 이야기로 갈게요')
    })

    it('떨어져 있는(연속 아닌) 반복은 의도된 것으로 보고 보존한다', () => {
      const input = '괜찮아요.\n\n그 다음 이야기예요.\n\n괜찮아요.'
      expect(stripReportMarkdown(input)).toBe(input)
    })

    it('영어 답변의 연속 중복 문단도 제거한다', () => {
      expect(
        stripReportMarkdown(
          'You are at a turning point.\n\nYou are at a turning point.\n\nLet us look closer.'
        )
      ).toBe('You are at a turning point.\n\nLet us look closer.')
    })

    it('한 줄 안의 반복(진짜 진짜)은 건드리지 않는다', () => {
      expect(stripReportMarkdown('진짜 진짜 좋아요')).toBe('진짜 진짜 좋아요')
    })
  })

  it('복합 입력: 헤딩+테이블+불릿+백틱이 섞여도 말과 목록만 남는다', () => {
    const input = [
      '## 종합 해석',
      '',
      '| 영역 | 평가 |',
      '|---|---|',
      '| 애정운 | 상승 |',
      '',
      '- `결론`: 지금은 기다릴 때입니다.',
    ].join('\n')
    const out = stripReportMarkdown(input)
    // '## 종합 해석' 은 굵은 한 줄로 남는다 — 예전엔 # 제거 뒤 빈 줄 앞 라벨 휴리스틱에 걸려 통째로
    // 사라져, 같은 답이 '**종합 해석**'으로 왔을 때(남는다)와 달리 보였다.
    expect(out).toBe(
      '**종합 해석**\n\n영역 · 평가\n애정운 · 상승\n\n- 결론: 지금은 기다릴 때입니다.'
    )
  })
})
