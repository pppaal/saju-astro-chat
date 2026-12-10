/**
 * 신년 리포트 v2 — 스트리밍 미리보기: JSON 이면 다 쓰인 제목·한 줄과 단어 수만, 아니면 원문.
 */
import { describe, it, expect } from 'vitest'
import { previewYearReportStream } from '@/lib/destiny/yearReport/streamPreview'

describe('previewYearReportStream', () => {
  it('shows the finished title and one-liner of a JSON stream, never the raw keys', () => {
    const partial =
      '{"title": "Steady Hands, Open Door", "oneLine": "A year where your own pace sets the tone.", "signature": "Your chart lea'
    const p = previewYearReportStream(partial)
    expect(p).toMatchObject({
      json: true,
      title: 'Steady Hands, Open Door',
      oneLine: 'A year where your own pace sets the tone.',
    })
    expect(p.words).toBe(16)
  })

  it('a value still being written is not shown yet; escaped quotes are decoded', () => {
    expect(previewYearReportStream('{"title": "Half a ti').title).toBeNull()
    expect(previewYearReportStream('```json\n{"title": "The \\"Open\\" Door"').title).toBe(
      'The "Open" Door'
    )
  })

  it('text that is not JSON is passed through as before', () => {
    expect(previewYearReportStream('# A year\n\nText')).toEqual({
      json: false,
      title: null,
      oneLine: null,
      words: 0,
    })
  })
})
