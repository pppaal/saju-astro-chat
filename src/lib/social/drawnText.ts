// src/lib/social/drawnText.ts
//
// 이미지에 그려지는 글 — ink 카드 라우트(cardDesign/ink/request.requestText)가 그리기 전에 하는 정리를
// 한곳에 둔다: 이모지·제로폭 공백은 띄어 쓰고, 보이지 않는 서식 글자(소프트 하이픈·ZWJ·변형 선택자·단어
// 결합자 …)와 제어 문자는 지우고, #태그 묶음·문장 끝 태그를 빼고(문장 속 태그 하나는 낱말로 남긴다),
// 공백을 접고, 첫머리 대시·글머리표를 뺀다. 안전 검사(publicTextRules.copySafetyHits · bannedHits)도 같은
// 함수로 '그려지는 글'을 따로 본다 — 원문 검사는 지났는데 이미지에서 다른 문장이 되는 일이 없게
// ("Money\u200bis\u200bcoming" → "Money is coming", "#Myth: the Tower means a crisis is coming" →
// ": the Tower means a crisis is coming", "- Like this if you're a Dragon" → "Like this if …"). 순수 모듈.
import { FONT_KEYS, lookalikesRead, setText } from './cardDesign/ink/fit'

// Emoji, the invisible pieces an emoji leaves behind (ZWJ, variation selectors, keycap, skin tones, tag
// characters), flag letters: the ink fonts draw none of them. Every other invisible format character (soft
// hyphen, bidi marks, word joiner: Unicode Cf) goes too: a soft hyphen printed as a visible "and-" mid-line.
const EMOJI_RE = /\p{Extended_Pictographic}/gu
const EMOJI_LEFTOVER_RE = /[\u20e3\ufe0e\ufe0f\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]|\p{Cf}/gu
// a zero-width space separates two words: it becomes a space, not nothing ("Rest\u200btoday" -> "Rest today")
const ZWSP_RE = /\u200b/g
// control characters that are not already whitespace (\t \n \v \f \r stay as they are)
const CONTROL_RE = /[\u0000-\u0008\u000e-\u001f\u007f]/g
// Stray #tags: a hook that carried them printed double spaces and indented lines (the same clean-up as the
// short-video kit's beats). A tag needs a letter, so "#1" stays. The letter is checked by a lookahead and the
// tag is then one greedy run: "[\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*" could split a run at any letter, and a
// failing "#aaa… #bbb….x" took seconds (cubic backtracking). Same matches, linear time.
const TAG = '#(?=[\\p{L}\\p{N}_]*\\p{L})[\\p{L}\\p{N}_]+'
// a run of two or more tags, or a tag that ends its sentence, is a tag block: out
const TAG_RUN_RE = new RegExp(`(^|\\s)${TAG}(?:\\s+${TAG})+(?=\\s|$)`, 'gu')
const TAG_END_RE = new RegExp(`(^|\\s)${TAG}(?=\\s*(?:[.!?,;:)]|$))`, 'gu')
// a lone tag inside a sentence is a word ("today: #saju says rest" -> "saju says rest"): keep the word
const TAG_WORD_RE = /(^|\s)#(?=[\p{L}\p{N}_]*\p{L})(?=[\p{L}\p{N}_]+\s+\p{Ll})/gu
const TAG_RE = new RegExp(`(^|\\s)${TAG}`, 'gu')
// a dash or bullet that opens the copy reads as a stray list mark; a hyphen or en dash right before a digit
// is a minus sign and stays ("-5° outside")
const LEAD_MARK_RE = /^(?:(?:[—•·*>]|[–-](?!\d))+\s*)+/
// What the ink fonts can draw (cardDesign/ink/widths.ts): ASCII, Latin-1, the curly quotes, dashes, bullet,
// ellipsis, primes and minus, plus the bundled hanja (CJK is kept here: no English rule reads it). The
// card drops anything else at render (fit.drawable), so "jack★pot" is drawn as "jackpot".
const NOT_DRAWN_RE =
  /[^\s\u0020-\u007e\u00a0-\u00ff\u2010-\u2015\u2018-\u201f\u2022\u2026\u2032\u2033\u2212\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/gu
const HAS_NOT_DRAWN_RE = new RegExp(NOT_DRAWN_RE.source, 'u')

/**
 * The characters an ink card draws: emoji and zero-width spaces become spaces, other invisible format
 * characters disappear, control characters become spaces. Line breaks stay.
 */
export function drawnChars(raw: string): string {
  return raw
    .replace(EMOJI_RE, ' ')
    .replace(ZWSP_RE, ' ')
    .replace(EMOJI_LEFTOVER_RE, '')
    .replace(CONTROL_RE, ' ')
}

/**
 * One line as an ink card draws it (before the fitter): drawnChars, line breaks and every other control
 * character as spaces, #tags out (a lone tag inside a sentence keeps its word), whitespace folded, no space
 * before punctuation, a leading dash or bullet out (a minus sign before a digit stays). No length cap.
 */
export function drawnLine(raw: string): string {
  return drawnChars(raw)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(TAG_RUN_RE, '$1')
    .replace(TAG_END_RE, '$1')
    .replace(TAG_WORD_RE, '$1')
    .replace(TAG_RE, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
    .replace(LEAD_MARK_RE, '')
}

// anything past printable ASCII: only such a line can be set differently by a font
const NON_ASCII_RE = /[^\n\u0020-\u007e]/

/**
 * The other ways a text can look once drawn, for the safety checks — besides the text as typed. Each line
 * is read as an ink card draws a line (drawnLine); with `field`, the whole text is one drawn line (a hook,
 * a slide heading, a beat: the card folds its line breaks). A zero-width space is also read glued
 * ("jack\u200bpot" -> "jackpot": a renderer that draws it zero-wide shows the words joined), and
 * characters the ink fonts lack are also read dropped, as the card drops them. A line past plain ASCII is
 * also read exactly as each ink font sets it (fit.setText: the font's own look-alike map and the glyphs
 * it lacks — sans has no "¤ ± ² ¼", no font has "‚ „" or most CJK, so "jack¤pot" is drawn "jackpot" in
 * sans; "you′ve" is drawn "you’ve"), and with every look-alike read as its plain twin ("Double‐tap" with a
 * U+2010 hyphen reads "Double-tap"). Forms equal to the text are left out, so plain one-line copy is
 * checked once.
 */
export function drawnForms(text: string, field = false): string[] {
  const draw = (t: string) => (field ? drawnLine(t) : t.split('\n').map(drawnLine).join('\n'))
  const drawn = draw(text)
  const bases = [drawn]
  if (text.includes('\u200b')) bases.push(draw(text.replace(ZWSP_RE, '')))
  const forms = [...bases]
  if (HAS_NOT_DRAWN_RE.test(drawn)) forms.push(drawn.replace(NOT_DRAWN_RE, ''))
  for (const base of bases) {
    if (!NON_ASCII_RE.test(base)) continue
    const lines = base.split('\n')
    for (const font of FONT_KEYS) forms.push(lines.map((l) => setText(l, font)).join('\n'))
    forms.push(lines.map(lookalikesRead).join('\n'))
  }
  return [...new Set(forms)].filter((f) => f !== text)
}
