// 공유 그림 · 공개 링크에 본인 이름이 나가지 않게, 리딩 글에서 이름을 지운다.
//
// 부르는 말은 쉼표째 지워 문장이 그대로 이어지게 하고("I lean yes, Maya, I think" → "I lean yes,
// I think"), 그렇게 지울 수 없으면 그 문장을 뺀다 — 이름이 남는 것보다 한 문장이 빠지는 편이 낫다.

const HANGUL = /^[가-힣]+$/
const PARTICLE = '(?:께서는|께서|께는|께|에게는|에게|한테|은|는|이|가|을|를|의|도|만|과|와)?'
/** 부르는 말 바로 뒤에 오는 자리 — 문장 부호나 글 끝. */
const PAUSE = '(?=\\s*(?:[,.!?;:…—–]|$))'

/** 리딩이 부를 수 있는 모양, 긴 것부터 — "Maya Lopez" 는 "Maya" 로, "이준영" 은 "준영" 으로도 부른다. */
function spokenForms(name: string): string[] {
  const words = name.match(/[\p{L}\p{M}\p{N}.'’-]+/gu) ?? []
  const starts = words.map((_, i) => words.slice(0, words.length - i).join(' '))
  const full = starts[0] ?? ''
  const given = HANGUL.test(full) && full.length > 2 ? [full.slice(1), full.slice(2)] : []
  return [...new Set([...starts, ...words, ...given])].filter((w) => w === full || w.length > 1)
}

/**
 * 아직 이름이 남아 있나. 소문자는 보통 낱말(will, hope)이고 "The Moon" · "King of Cups" 는 카드 이름이다.
 * 성이 없는 한글 이름도 보통 낱말과 겹쳐("하나", "보라") '님' 이 붙었을 때만 이름으로 본다.
 */
function stillNamed(text: string, form: string, pattern: string, isFull: boolean): boolean {
  if (HANGUL.test(form)) {
    return (
      (isFull && form.length > 2 && text.includes(form)) ||
      new RegExp(`${pattern}\\s?[님씨]`).test(text)
    )
  }
  if (form.length < 2) return false
  const word = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(the\\s)?(${pattern})(?![\\p{L}\\p{N}]|\\sof\\s)`,
    'giu'
  )
  return [...text.matchAll(word)].some(([, the, w]) => !the && w[0] !== w[0].toLowerCase())
}

function hideInSentence(sentence: string, forms: string[]): string {
  let out = sentence
  for (const form of forms) {
    const f = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")
    const cut = (pattern: string, keep = '') => {
      out = out.replace(new RegExp(pattern, 'giu'), keep)
    }
    cut(`(^|[^\\p{L}])${f}\\s?[님씨]${PARTICLE}(?!\\p{L})\\s*[,，!]?\\s*`, '$1')
    cut(`^(\\s*["“'‘(]?)(?:(?:hi|hey|hello|dear)\\s)?${f}\\s*[,.!?;:…—–-]+\\s*`, '$1')
    cut(`^(\\s*(?:oh|ok|okay|so|well|now|look|listen|yes|no|and|but))[\\s,]+${f}${PAUSE}`, '$1')
    cut(`\\s?[,;—–]\\s?${f}${PAUSE}`)
    cut(`^(\\s*)${f}['’]s(?!\\p{L})`, '$1Your')
    cut(`([^\\p{L}])${f}['’]s(?!\\p{L})`, '$1your')
    if (stillNamed(out, form, f, form === forms[0])) return ''
  }
  if (out === sentence) return out
  return out.replace(/^(\s*["“'‘(]?)([a-z])/, (_, lead, first) => lead + first.toUpperCase())
}

/** 이름이 없으면(게스트) 글을 그대로 돌려준다. */
export function hideName(text: string, name: string | null | undefined): string {
  const forms = spokenForms(name ?? '')
  if (forms.length === 0) return text
  const sentences = text.match(/[^.!?…。！？\n]*(?:[.!?…。！？]+["'”’)]*\s*|\n\s*|$)/g) ?? []
  return sentences
    .map((sentence) => hideInSentence(sentence, forms))
    .join('')
    .trim()
}
