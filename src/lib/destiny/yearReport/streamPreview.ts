/**
 * 신년 리포트 — 스트리밍 중인 모델 출력(JSON)에서 미리 보여 줄 것. 순수 함수(클라이언트용).
 *
 * 모델은 JSON 한 개를 쓰므로 쓰는 대로 그대로 보여 주면 중괄호·키가 보인다. 대신 다 쓰인
 * 머리 한 줄과 첫 문장(v3: headline · sentences[0], v2: title · oneLine), 대략의 단어 수만 보여 주고,
 * 끝나면 보관된 리포트 페이지가 엔진 날짜와 함께 편다. JSON 이 아닌 글은 그대로 보여 준다.
 */

export interface YearReportStreamPreview {
  /** JSON 으로 쓰는 중이면 true — 원문 대신 이 미리보기를 보여 준다. */
  json: boolean
  title: string | null
  oneLine: string | null
  /** 지금까지 쓴 글 값의 대략적인 단어 수(키·기호 제외). */
  words: number
}

/** "key": "끝난 문자열" 의 값 — 닫는 따옴표가 아직 안 왔으면 null. */
function completedString(partial: string, key: string): string | null {
  const m = partial.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`))
  if (!m) return null
  try {
    const v = (JSON.parse(`"${m[1]}"`) as string).trim()
    return v || null
  } catch {
    return null
  }
}

/** "key": ["끝난 첫 문자열", … 의 첫 값. */
function completedFirstOf(partial: string, key: string): string | null {
  const m = partial.match(new RegExp(`"${key}"\\s*:\\s*\\[\\s*"((?:[^"\\\\]|\\\\.)*)"`))
  if (!m) return null
  try {
    const v = (JSON.parse(`"${m[1]}"`) as string).trim()
    return v || null
  } catch {
    return null
  }
}

export function previewYearReportStream(partial: string): YearReportStreamPreview {
  const s = partial.trimStart()
  const json = s.startsWith('{') || s.startsWith('```')
  if (!json) return { json: false, title: null, oneLine: null, words: 0 }
  const words = s
    .replace(/"[\w-]+"\s*:/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  return {
    json: true,
    title:
      (completedString(s, 'headline') ?? completedString(s, 'title'))?.replace(/\*/g, '') ?? null,
    oneLine: completedFirstOf(s, 'sentences') ?? completedString(s, 'oneLine'),
    words,
  }
}
