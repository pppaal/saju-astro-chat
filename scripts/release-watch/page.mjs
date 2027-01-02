// What one answer of our site means. Kept apart so that the plain look and the browser look read the same
// signs the same way, and so that tests can feed it pages from a file.

/** The host's own word for "the code of this version crashed". Every other word of it is about the host. */
export const CRASHED = new Set([
  'FUNCTION_INVOCATION_FAILED',
  'MIDDLEWARE_INVOCATION_FAILED',
  'EDGE_FUNCTION_INVOCATION_FAILED',
])

/** The host's guard, a sign-in wall or "too many questions": we did not see our page at all. */
export const guarded = (status, headers) =>
  [401, 403, 407, 408, 425, 429].includes(status) || Boolean(headers['x-vercel-mitigated'])

/** The version a page was built from. It stands in the head of every page. */
export const commitIn = (html) => /sentry-release=([0-9a-f]{40})\b/.exec(html)?.[1] ?? null

/** A script the browser runs. Plain data for search engines needs no permission. */
const runs = (tag) => {
  const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(tag)?.[1]?.toLowerCase() ?? ''
  return ['', 'module', 'text/javascript', 'application/javascript'].includes(type)
}

/** Does every script carry the permission the page's own rules ask for? */
export function scriptsMayRun(html, rules) {
  const line = /(?:^|;)\s*script-src\s([^;]*)/.exec(rules ?? '')?.[1]
  if (!line) return true
  const nonce = /'nonce-([^']+)'/.exec(line)?.[1]
  const tags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((match) => match[1]).filter(runs)
  return (
    tags.length > 0 &&
    Boolean(nonce) &&
    tags.every((tag) => /\bnonce\s*=\s*["']?([^"'\s>]*)/i.exec(tag)?.[1] === nonce)
  )
}

/**
 * One page: "ok", "broken", "cannot" (we could not see it) or "other" (another version answered).
 * `answer` is { status, headers, html }, or null when nothing came. `commit` null = any version.
 */
export function readPage(answer, commit) {
  if (!answer) return 'cannot'
  const { status, headers, html } = answer
  if (guarded(status, headers)) return 'cannot'
  const crash = headers['x-vercel-error']
  if (crash) return CRASHED.has(crash) ? 'broken' : 'cannot'
  if (status === 504) return 'cannot'
  if (status >= 300 && status < 400) {
    // Sent away to another house, like the host's sign-in page.
    return /^(https?:)?\/\//i.test(headers.location ?? '') ? 'cannot' : 'broken'
  }
  if (status !== 200) return 'broken'
  if (commit) {
    const shown = commitIn(html)
    if (!shown) return 'cannot'
    if (shown !== commit) return 'other'
  }
  if (!/<\/html>\s*$/i.test(html)) return 'broken'
  return scriptsMayRun(html, headers['content-security-policy']) ? 'ok' : 'broken'
}

/** The calculation answers 503 when it is dead. Guard, network and other words of the host say nothing. */
export function readEngine(answer) {
  if (!answer || guarded(answer.status, answer.headers)) return 'cannot'
  const crash = answer.headers['x-vercel-error']
  if (crash) return CRASHED.has(crash) ? 'dead' : 'cannot'
  return answer.status === 503 ? 'dead' : 'ok'
}

/**
 * Many pages, one word. `limit` broken pages are "dead". One or two broken pages are not healthy either:
 * the machine says that it cannot tell, and a person looks.
 */
export function verdict(pages, limit) {
  const words = Object.values(pages)
  if (words.includes('other')) return 'other-version'
  if (words.filter((word) => word === 'broken').length >= limit) return 'dead'
  return words.every((word) => word === 'ok') ? 'healthy' : 'could-not-look'
}
