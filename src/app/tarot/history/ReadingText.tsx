import type { ReactNode } from 'react'

/** '**bold**' and '*slanted*' are the only marks a saved reading holds. */
const MARKS = /(\*\*[^*]+\*\*|\*[^\s*][^*]*\*)/

const withMarks = (line: string): ReactNode[] =>
  line.split(MARKS).map((piece, i) => {
    if (i % 2 === 0) return piece
    if (piece.startsWith('**')) return <strong key={i}>{piece.slice(2, -2)}</strong>
    return <em key={i}>{piece.slice(1, -1)}</em>
  })

/** The words of a saved reading as paragraphs. Put it into <Prose>. */
export function ReadingText({ text }: { text: string }) {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.map((line, i) => <p key={i}>{withMarks(line)}</p>)
}
