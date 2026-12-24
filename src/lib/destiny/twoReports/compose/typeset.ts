/** Straight quotation marks from the tables become typographic ones, once, for the whole report. */
const curl = (s: string): string =>
  s
    .replace(/"([^"]*)"/g, '“$1”')
    .replace(/(^|[\s“(])'/g, '$1‘')
    .replace(/'/g, '’')

export function typeset<T>(value: T): T {
  if (typeof value === 'string') return curl(value) as T
  if (Array.isArray(value)) return value.map(typeset) as T
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeset(v)])) as T
  return value
}
