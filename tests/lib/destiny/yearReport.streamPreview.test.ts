/**
 * 신년 리포트 — 스트리밍 미리보기: JSON 이면 다 쓰인 제목·한 줄과 단어 수만, 아니면 원문(v3 · v2).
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

  it('v3: shows the finished headline (emphasis stars dropped) and its first sentence', () => {
    const partial =
      '{"headline": "A year for *steady hands*", "sentences": ["You build things that last.", "Two kinds of timing'
    const p = previewYearReportStream(partial)
    expect(p).toMatchObject({
      json: true,
      title: 'A year for steady hands',
      oneLine: 'You build things that last.',
    })
    expect(previewYearReportStream('{"headline": "A year for').title).toBeNull()
    expect(previewYearReportStream('{"headline": "Done", "sentences": ["Half').oneLine).toBeNull()
    // 달 키("2027-03")는 단어로 세지 않는다.
    expect(previewYearReportStream('{"months": {"2027-03": {"line": "Slow start"').words).toBe(2)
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
