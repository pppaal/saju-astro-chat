// src/lib/social/metaText.ts
//
// What Instagram or Threads wrote back, made fit for a log, an alarm and an answer of ours: their error text can repeat
// the token we just sent, also cut short or as part of an address. Ask here before such a text goes anywhere.

/** Shorter than this is no token: a made-up 'tok' must not turn 'token' into something else. */
const SHORTEST_TOKEN = 16
/** How their long tokens begin, for one that is not ours of this minute (a new one, an old one, a piece of one). */
const LOOKS_LIKE_ONE = /\b(?:THA|IGA|IGQ|EAA)[A-Za-z0-9_|%-]{16,}/g

export function withoutToken(text: string, token: string | null | undefined): string {
  let out = text
  if (token && token.length >= SHORTEST_TOKEN) {
    for (const form of [token, encodeURIComponent(token)]) out = out.split(form).join('[token]')
  }
  return out.replace(LOOKS_LIKE_ONE, '[token]')
}

/** The same for something that was thrown. */
export const thrownText = (
  error: unknown,
  token: string | null | undefined,
  other: string
): string => withoutToken(error instanceof Error ? error.message : other, token)
