/**
 * Gates for accuracy checks that need code another track has not landed yet.
 *
 * The LEAN+ counselor context lands in tracks (lean-plus PLAN.md section 9):
 *  - A destiny context: format v16 (`COUNSELOR_CTX_FORMAT_VERSION`), full dates, D1-D8,
 *    `ensureCounselorContext(..., now)`, the shared sky scan (`src/lib/destiny/skyScan.ts`)
 *  - B compat context: `buildCompatCounselorContext` and the `== Timing ==` block
 *    (`src/lib/compatibility/compatTiming.ts`)
 *
 * A check written against one of those APIs is `describe.skipIf(!gate)` until the file
 * exists. When the file exists the check runs, and a missing export then FAILS (it does
 * not skip), so the track that lands the file reconciles the test with its API.
 *
 * The format version is read from the source text, not by importing the cache module,
 * so a gate costs no module load.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

export const srcPath = (rel: string): string => path.join(REPO_ROOT, 'src', rel)
export const srcExists = (rel: string): boolean => fs.existsSync(srcPath(rel))

/** Numeric destiny context format version ('v15' → 15), read from the cache module source. */
export function destinyFormatVersion(): number {
  const file = srcPath('lib/destiny/counselorContextCache.ts')
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const m = text.match(/COUNSELOR_CTX_FORMAT_VERSION\s*=\s*['"]v(\d+)['"]/)
  return m ? Number(m[1]) : 0
}

/** Track A landed: the destiny counselor context is the LEAN+ layout (format v16 or later). */
export const LEAN_PLUS_DESTINY = destinyFormatVersion() >= 16

/** Track B landed: the compat counselor context carries the `== Timing ==` block. */
export const LEAN_PLUS_COMPAT =
  srcExists('lib/compatibility/compatTiming.ts') &&
  srcExists('lib/compatibility/compatCounselorContext.ts')

/** Track A landed the shared sky scan (D6/D7/C6 exact and station lists). */
export const SKY_SCAN = srcExists('lib/destiny/skyScan.ts')

/** Import `src/<rel>` when it exists, else null (no module load, no throw). */
export async function importSrcIfPresent<T = any>(rel: string): Promise<T | null> {
  if (!srcExists(rel)) return null
  return (await import(/* @vite-ignore */ srcPath(rel))) as T
}
