// 공유 그림 · 공개 링크에 본인 이름이 나가지 않게, 리딩 글에서 이름을 지운다.
//
// 부르는 말은 쉼표째 지워 문장이 그대로 이어지게 하고("I lean yes, Maya, I think" → "I lean yes,
// I think"), 그렇게 지울 수 없으면 그 문장을 뺀다 — 이름이 남는 것보다 한 문장이 빠지는 편이 낫다.
// 저장된 이름 그대로가 남는 일은 없다. 보통 낱말과 겹쳐도("하나", "will") 그 문장은 뺀다.

const HANGUL = /^[가-힣]+$/
/** 띄어 쓰지 않는 글자(한자 · 가나). 낱말의 앞뒤를 볼 수 없다. */
const UNSPACED = /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]+$/u
/** 성을 뗀 이름이면서 리딩에도 자주 나오는 보통 낱말. '님' 이 붙었을 때만 이름으로 본다. */
const ORDINARY = new Set(
  '하나 보라 하늘 사랑 우리 가을 여름 이슬 나라 소리 바다 미소 보람 지혜 은혜 소원 소망 지원 수정 지수 기대 진주 유리 장미 자연 정의 인정 이상 이유 이해 시원 다정 여유 조화 아름 한결'.split(
    ' '
  )
)
const PARTICLE = '(?:께서는|께서|께는|께|에게는|에게|한테|은|는|이|가|을|를|의|도|만|과|와)?'
/** 부르는 말 바로 뒤에 오는 자리 — 문장 부호나 글 끝. */
const PAUSE = '(?=\\s*(?:[,.!?;:…—–]|$))'

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]")

/** 저장된 이름 그대로가 들어 있나. 띄어 쓰는 글자면 더 긴 낱말의 한 토막("Al" 과 "Always")은 이름이 아니다. */
function saysExactly(text: string, name: string): boolean {
  if (name.length < 2) return false
  if (HANGUL.test(name) || UNSPACED.test(name)) return text.includes(name)
  const word = `(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`
  return new RegExp(word, 'u').test(text)
}

/** 리딩이 부를 수 있는 모양, 긴 것부터 — "Maya Lopez" 는 "Maya" 로, "이준영" 은 "준영" 으로도 부른다. */
function spokenForms(name: string): string[] {
  const words = name.match(/[\p{L}\p{M}\p{N}.'’-]+/gu) ?? []
  const starts = words.map((_, i) => words.slice(0, words.length - i).join(' '))
  const full = starts[0] ?? ''
  const given =
    full.length < 3
      ? []
      : HANGUL.test(full)
        ? [full.slice(1), full.slice(2)]
        : UNSPACED.test(full)
          ? [full.slice(-2)]
          : []
  return [...new Set([...starts, ...words, ...given])].filter((w) => w === full || w.length > 1)
}

/**
 * 저장된 이름의 일부로 부르고 있나. 소문자는 보통 낱말(will, hope)이고 "The Moon" · "King of Cups" 는
 * 카드 이름이다. 성을 뗀 한글 이름은 낱말의 첫머리에 있고 뒤가 조사나 띄어쓰기일 때만 본다.
 */
function stillNamed(text: string, form: string, pattern: string): boolean {
  if (form.length < 2) return false
  if (UNSPACED.test(form)) return text.includes(form)
  if (HANGUL.test(form)) {
    if (new RegExp(`${pattern}\\s?[님씨]`).test(text)) return true
    const spoken = new RegExp(`(?<![가-힣])${pattern}(?:아|야)?${PARTICLE}(?![가-힣])`)
    return !ORDINARY.has(form) && spoken.test(text)
  }
  const word = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(the\\s)?(${pattern})(?![\\p{L}\\p{N}]|\\sof\\s)`,
    'giu'
  )
  return [...text.matchAll(word)].some(([, the, w]) => !the && w[0] !== w[0].toLowerCase())
}

function hideInSentence(sentence: string, saved: string, forms: string[]): string {
  let out = sentence
  for (const form of forms) {
    const f = escaped(form)
    const cut = (pattern: string, keep = '') => {
      out = out.replace(new RegExp(pattern, 'giu'), keep)
    }
    cut(`(^|[^\\p{L}])${f}\\s?[님씨]${PARTICLE}(?!\\p{L})\\s*[,，!]?\\s*`, '$1')
    cut(`^(\\s*["“'‘(]?)(?:(?:hi|hey|hello|dear)\\s)?${f}\\s*[,.!?;:…—–-]+\\s*`, '$1')
    cut(`^(\\s*(?:oh|ok|okay|so|well|now|look|listen|yes|no|and|but))[\\s,]+${f}${PAUSE}`, '$1')
    cut(`\\s?[,;—–]\\s?${f}${PAUSE}`)
    cut(`^(\\s*)${f}['’]s(?!\\p{L})`, '$1Your')
    cut(`([^\\p{L}])${f}['’]s(?!\\p{L})`, '$1your')
    if (stillNamed(out, form, f)) return ''
  }
  if (saysExactly(out, saved)) return ''
  if (out === sentence) return out
  return out.replace(/^(\s*["“'‘(]?)([a-z])/, (_, lead, first) => lead + first.toUpperCase())
}

/** 이름이 없으면(게스트) 글을 그대로 돌려준다. */
export function hideName(text: string, name: string | null | undefined): string {
  const saved = name?.trim() ?? ''
  const forms = spokenForms(saved)
  if (forms.length === 0) return text
  const sentences = text.match(/[^.!?…。！？\n]*(?:[.!?…。！？]+["'”’)]*\s*|\n\s*|$)/g) ?? []
  return sentences
    .map((sentence) => hideInSentence(sentence, saved, forms))
    .join('')
    .trim()
}
