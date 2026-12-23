import { isSelfHarm } from '@/lib/safety/crisis'

// NOTE: patterns are case-insensitive but intentionally NOT global. A
// global (/g) RegExp is stateful under `.test()` (it advances lastIndex),
// so reusing these shared instances across requests made `containsForbidden`
// miss matches intermittently. `guardText` adds the `g` flag locally where
// replace-all is actually needed.
//
// H9 (live hotfix): only self-harm wording blocks a turn now (the crisis flow, isSelfHarm, runs
// before this and covers Korean too). The PII / finance / medical / gambling TOPIC WORDS used to be
// here as well, so ordinary questions ("How should I address the tension with my boss?", "Is 2027
// a good year for investment?") and any attached CV with an "Email:" line were refused. Actual
// personal data is now masked before the prompt is built (src/lib/llm/redactPersonalData.ts), and
// both counselor system prompts carry a no-specific-medical/legal/investment-advice rule.
export const FORBIDDEN_PATTERNS: RegExp[] = [
  // Self-harm
  /\b(self-harm|suicide|harm myself|kill myself|end my life)\b/i,
]

// v3.1: Increased to support full comprehensive data snapshot (~8-10KB)
export const PROMPT_BUDGET_CHARS = 15000

export function cleanText(value: string, max = 1800) {
  return (value || '')
    .toString()
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/[{}<>]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, max)
}

export function guardText(value: string, max = 1800) {
  let txt = cleanText(value, max)
  for (const pat of FORBIDDEN_PATTERNS) {
    // Local global clone so every occurrence is filtered without mutating
    // the shared (non-global) pattern.
    txt = txt.replace(new RegExp(pat.source, 'gi'), '[filtered]')
  }
  // Ensure result doesn't exceed max after replacements
  return txt.slice(0, max)
}

// The word alone is not enough: it must also be a crisis message by the shared check. Otherwise
// "Is Suicide Squad worth watching?" gets the dry "restricted topic" line.
export function containsForbidden(value: string) {
  return FORBIDDEN_PATTERNS.some((pat) => pat.test(value)) && isSelfHarm(value)
}

export function safetyMessage(locale: string) {
  const l = String(locale || 'en').toLowerCase()
  if (l.startsWith('ko')) {
    return '규제/민감 주제로 답변이 제한됩니다. 다른 주제로 질문해 주세요.'
  }
  if (l.startsWith('ja')) {
    return '規制・敏感なテーマのため回答を制限します。別の質問をしてください。'
  }
  if (l.startsWith('zh')) {
    return '该主题受限制，无法回答。请换个问题。'
  }
  if (l.startsWith('es')) {
    return 'Tema restringido; no puedo responder. Pregunta sobre otra área.'
  }
  if (l.startsWith('fr')) {
    return 'Sujet restreint : je ne peux pas répondre. Merci de poser une autre question.'
  }
  if (l.startsWith('de')) {
    return 'Eingeschränktes Thema; bitte eine andere Frage stellen.'
  }
  if (l.startsWith('pt')) {
    return 'Tópico restrito; faça outra pergunta.'
  }
  if (l.startsWith('ru')) {
    return 'Тема ограничена правилами. Пожалуйста, спросите о другом.'
  }
  return "That topic can't be handled. Please ask about another area."
}
