/**
 * An import names a file without its ending. On a disk that ignores case (Mac, Windows), "./sharePicture"
 * finds SharePicture.tsx as well, so two files in one folder may not differ only in case.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

function twins(dir: string): string[] {
  const seen = new Map<string, string>()
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return twins(join(dir, entry.name))
    const name = /^(.+)\.(?:ts|tsx|js|mjs)$/.exec(entry.name)?.[1]
    if (!name) return []
    const first = seen.get(name.toLowerCase())
    seen.set(name.toLowerCase(), name)
    return first && first !== name ? [join(dir, `${first} / ${name}`)] : []
  })
}

it('no two files of a folder differ only in case', () => {
  expect(twins(join(process.cwd(), 'src'))).toEqual([])
})
