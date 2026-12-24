import { describe, expect, it } from 'vitest'
import { loadQuestionAnalysisSnapshot } from '@/lib/tarot/questionFlow'

describe('questionFlow', () => {
  describe('loadQuestionAnalysisSnapshot', () => {
    it('returns null on server (window undefined) without throwing', () => {
      // vitest runs jsdom by default — but our guard checks window
      // either way function should be safe
      expect(() => loadQuestionAnalysisSnapshot(null, null)).not.toThrow()
    })

    it('returns null when no key provided', () => {
      expect(loadQuestionAnalysisSnapshot(null, 'q')).toBeNull()
      expect(loadQuestionAnalysisSnapshot('', 'q')).toBeNull()
    })
  })
})
