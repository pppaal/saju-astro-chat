// Estimated size of a request, block by block. An estimate, not a bill: the letters-to-tokens factors were fitted on
// real bills of these requests (a Hangul syllable 1.434, a Chinese character 4.599, everything else 0.457).

export interface ApiBlock {
  type: string
  text?: string
  cache_control?: unknown
}
/** The part of the request body this tool reads. */
export interface ApiBody {
  model: string
  max_tokens: number
  system?: string | ApiBlock[]
  messages: Array<{ role: string; content: string | ApiBlock[] }>
}

export function estimateTokens(text: string): number {
  const hangul = text.match(/[\uac00-\ud7a3]/g)?.length ?? 0
  const chinese = text.match(/[\u4e00-\u9fff]/g)?.length ?? 0
  return Math.round(hangul * 1.434 + chinese * 4.599 + (text.length - hangul - chinese) * 0.457)
}

export interface Piece {
  where: 'system' | 'user' | 'assistant'
  text: string
  /** The API may keep everything up to the end of this piece. */
  keep: boolean
}

/** The body in the order the API reads it. */
export function piecesOf(body: ApiBody): Piece[] {
  const blocks = (where: Piece['where'], content: string | ApiBlock[]): Piece[] => {
    const list: ApiBlock[] =
      typeof content === 'string' ? [{ type: 'text', text: content }] : content
    return list.map((b) => ({ where, text: b.text ?? '', keep: !!b.cache_control }))
  }
  return [
    ...blocks('system', body.system ?? []),
    ...body.messages.flatMap((m) =>
      blocks(m.role === 'assistant' ? 'assistant' : 'user', m.content)
    ),
  ]
}

export const inputTokensOf = (body: ApiBody): number =>
  piecesOf(body).reduce((sum, p) => sum + estimateTokens(p.text), 0)

export interface BlockSize {
  where: Piece['where']
  title: string
  tokens: number
}

/** Sizes under their own headings: every '[heading]' at the start of a line opens a block. */
export function sizesOf(body: ApiBody): BlockSize[] {
  return piecesOf(body).flatMap((p) =>
    p.text
      .split(/\n(?=\[)/)
      .filter((t) => t.trim())
      .map((t) => ({
        where: p.where,
        title: t.startsWith('[')
          ? t
              .slice(1)
              .split(/[\]\n]/)[0]
              .slice(0, 60)
          : '(no heading)',
        tokens: estimateTokens(t),
      }))
  )
}
