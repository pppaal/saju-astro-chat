/**
 * 신년 리포트 v2 — 스트리밍 중인 모델 출력(JSON)에서 미리 보여 줄 것. 순수 함수(클라이언트용).
 *
 * v2 모델은 JSON 한 개를 쓰므로 쓰는 대로 그대로 보여 주면 중괄호·키가 보인다. 대신 다 쓰인
 * 제목과 한 줄, 대략의 단어 수만 보여 주고, 끝나면 보관된 리포트 페이지가 엔진 날짜와 함께 편다.
 * JSON 이 아닌 글(모델이 형식을 어긴 원문)은 예전처럼 그대로 보여 준다.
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

export function previewYearReportStream(partial: string): YearReportStreamPreview {
  const s = partial.trimStart()
  const json = s.startsWith('{') || s.startsWith('```')
  if (!json) return { json: false, title: null, oneLine: null, words: 0 }
  const words = s
    .replace(/"[A-Za-z]+"\s*:/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  return {
    json: true,
    title: completedString(s, 'title'),
    oneLine: completedString(s, 'oneLine'),
    words,
  }
}
