/** Longer pieces than this are a wall on a phone, about ten lines. */
const LONG = 420
/** A paragraph is full with this many letters. */
const FULL = 240

/** A shared text loses its empty lines on the way. This gives long pieces their paragraphs back. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((piece) => piece.trim())
    .filter(Boolean)
    .flatMap((piece) => (piece.length > LONG ? bySentences(piece) : [piece]))
}

function bySentences(piece: string): string[] {
  const parts: string[] = []
  let part = ''
  for (const sentence of piece.split(/(?<=[.!?…][”"’')]?)\s+/)) {
    part = part ? `${part} ${sentence}` : sentence
    if (part.length >= FULL) {
      parts.push(part)
      part = ''
    }
  }
  // The last words join the paragraph before them instead of standing alone.
  if (part && parts.length > 0 && part.length < 80) parts.push(`${parts.pop()} ${part}`)
  else if (part) parts.push(part)
  return parts
}
