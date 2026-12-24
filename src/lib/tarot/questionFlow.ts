export interface QuestionProfileField {
  code: string
  label: string
}

export interface QuestionProfile {
  type: QuestionProfileField
  subject: QuestionProfileField
  focus: QuestionProfileField
  timeframe: QuestionProfileField
  tone: QuestionProfileField
}

export interface TarotQuestionAnalysisSnapshot {
  question_summary?: string
  question_profile?: QuestionProfile
  direct_answer?: string
  intent?: string
  intent_label?: string
}

const ANALYSIS_STORAGE_PREFIX = 'tarot-question-analysis:'

function normalizeQuestion(text: string): string {
  return (text || '').trim()
}

export function loadQuestionAnalysisSnapshot(
  analysisKey?: string | null,
  question?: string | null
): TarotQuestionAnalysisSnapshot | null {
  if (typeof window === 'undefined' || !analysisKey) {
    return null
  }

  try {
    const raw = window.sessionStorage.getItem(`${ANALYSIS_STORAGE_PREFIX}${analysisKey}`)
    if (!raw) return null

    const parsed = JSON.parse(raw) as {
      question?: string
      snapshot?: TarotQuestionAnalysisSnapshot
    }

    const storedQuestion = normalizeQuestion(parsed.question || '')
    const currentQuestion = normalizeQuestion(question || '')
    if (storedQuestion && currentQuestion && storedQuestion !== currentQuestion) {
      return null
    }

    return parsed.snapshot || null
  } catch {
    return null
  }
}
