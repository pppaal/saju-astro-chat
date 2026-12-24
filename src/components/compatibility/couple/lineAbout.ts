/**
 * The one sentence of a line that is about somebody, to quote it where two people compare their
 * ticks: out of "Rachel calls. Nate types, deletes, types, and sends a song." the second one for
 * Nate. The first sentence when none has the name in it.
 */
export function lineAbout(text: string, name: string): string {
  const sentences: string[] = []
  let from = 0
  let open = false
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '“') open = true
    if (text[i] === '”') open = false
    // Korean goes on after a quotation: “그다음엔?” 하고 물어요.
    const ends =
      /[.!?]/.test(text[i]) || (text[i] === '”' && /[.!?]”/.test(text.slice(i - 1, i + 1)))
    if (!ends || open || text[i + 1] === '”') continue
    if (text[i] === '”' && /^ [가-힣]/.test(text.slice(i + 1))) continue
    if (i + 1 < text.length && text[i + 1] !== ' ') continue
    sentences.push(text.slice(from, i + 1).trim())
    from = i + 1
  }
  const rest = text.slice(from).trim()
  if (rest) sentences.push(rest)
  return sentences.find((sentence) => sentence.includes(name)) ?? sentences[0] ?? text
}
