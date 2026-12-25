/** As many whole sentences as fit. A description that stops in the middle of a word looks broken. */
export function firstSentences(text: string, max: number): string {
  let out = ''
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const next = out ? `${out} ${sentence}` : sentence
    if (next.length > max) break
    out = next
  }
  return out || text.slice(0, text.lastIndexOf(' ', max))
}
