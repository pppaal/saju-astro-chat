/**
 * joinContinuationSeam — stitches a user-turn continuation round (models that
 * reject assistant prefill, e.g. Sonnet 4.6) onto the text already streamed.
 * The continuation instruction asks the model to repeat the last few words
 * verbatim; the overlap is cut so the answer reads as one piece.
 */
import { describe, it, expect } from 'vitest'
import { joinContinuationSeam } from '@/lib/llm/continuationSeam'

const join = (prev: string, next: string) => prev + joinContinuationSeam(prev, next)

describe('joinContinuationSeam', () => {
  it('cuts the repeated anchor words at a word boundary', () => {
    expect(join('This year favours your career', 'favours your career will flourish.')).toBe(
      'This year favours your career will flourish.'
    )
  })

  it('cuts the anchor when the previous round stopped mid-word', () => {
    expect(join('You are entering a transf', 'entering a transformation phase.')).toBe(
      'You are entering a transformation phase.'
    )
  })

  it('cuts the anchor across a sentence end and keeps the model space', () => {
    expect(join('Rest this spring.', 'this spring. Next, focus on study.')).toBe(
      'Rest this spring. Next, focus on study.'
    )
  })

  it('handles an anchor repeated without the trailing paragraph break', () => {
    expect(join('First paragraph ends here.\n\n', 'paragraph ends here.\n\nSecond one.')).toBe(
      'First paragraph ends here.\n\nSecond one.'
    )
    expect(join('First paragraph ends here.\n\n', 'paragraph ends here. Second one.')).toBe(
      'First paragraph ends here.\n\nSecond one.'
    )
  })

  it('cuts a single repeated (possibly partial) last word', () => {
    expect(join('the river of transf', 'transformation runs deep.')).toBe(
      'the river of transformation runs deep.'
    )
    expect(join('your career', 'career will grow.')).toBe('your career will grow.')
  })

  it('keeps a model-chosen leading space or newline when there is no overlap', () => {
    expect(join('your career', ' will grow.')).toBe('your career will grow.')
    expect(join('Done.', '\n\nNext section')).toBe('Done.\n\nNext section')
  })

  it('drops duplicate leading whitespace when the previous round ended in whitespace', () => {
    expect(join('Line one.\n', '\nLine two.')).toBe('Line one.\nLine two.')
    expect(join('word ', ' next')).toBe('word next')
  })

  it('inserts a missing space after sentence punctuation only', () => {
    expect(join('This spring.', 'Next comes summer.')).toBe('This spring. Next comes summer.')
    expect(join('Calm, steady,', 'and clear.')).toBe('Calm, steady, and clear.')
    // After a bare letter it cannot tell a cut word from a new word: leave it.
    expect(join('a transf', 'ormation')).toBe('a transformation')
  })

  it('never adds a space after Hangul (mid-word cuts are common)', () => {
    expect(join('올해는 변화', '가 큽니다.')).toBe('올해는 변화가 큽니다.')
  })

  it('returns empty / unchanged input safely', () => {
    expect(joinContinuationSeam('abc', '')).toBe('')
    expect(joinContinuationSeam('', 'abc')).toBe('abc')
  })
})
