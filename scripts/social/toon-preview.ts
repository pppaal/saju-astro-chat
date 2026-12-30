// scripts/social/toon-preview.ts
//
// Draws comics from a JSON file and puts all their pictures on one sheet.
//   npx tsx scripts/social/toon-preview.ts scripts.json out/ [--now=2027-01-05] [--jpg] [--sheet-only]
// The file holds one ToonScript, a list of them, or posts with a `script` inside.
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { renderToonPicture, toonLayoutProblems, toonPictureCount } from '@/lib/social/toon/stage'
import type { ToonScript } from '@/lib/social/toon/types'

const SMALL = { w: 320, h: 400, gap: 10 }

const isScript = (v: unknown): v is ToonScript =>
  typeof v === 'object' && v !== null && 'format' in v && 'hook' in v

function scriptsIn(v: unknown): ToonScript[] {
  if (Array.isArray(v)) return v.flatMap(scriptsIn)
  if (isScript(v)) return [v]
  if (typeof v === 'object' && v !== null && 'script' in v) return scriptsIn(v.script)
  return []
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const flags = args.filter((a) => a.startsWith('--'))
  const [file, out = 'toon-preview'] = args.filter((a) => !a.startsWith('--'))
  if (!file)
    throw new Error('usage: toon-preview.ts <scripts.json> [folder] [--now=YYYY-MM-DD] [--jpg]')
  const day = flags.find((f) => f.startsWith('--now='))?.slice(6)
  const now = day ? new Date(`${day}T17:00:00Z`) : new Date()
  const format = flags.includes('--jpg') ? 'jpg' : 'png'
  const scripts = scriptsIn(JSON.parse(await fs.readFile(file, 'utf8')))
  await fs.mkdir(out, { recursive: true })
  const rows: Buffer[][] = []
  for (const [i, script] of scripts.entries()) {
    const start = performance.now()
    const problems = toonLayoutProblems(script, now)
    const laid = performance.now()
    const count = toonPictureCount(script)
    const row: Buffer[] = []
    for (let k = 0; k < count; k++) {
      const picture = await renderToonPicture(script, k, { format, now })
      if (!flags.includes('--sheet-only'))
        await fs.writeFile(
          path.join(out, `${String(i + 1).padStart(2, '0')}-${k}.${format}`),
          picture
        )
      row.push(await sharp(picture).resize(SMALL.w, SMALL.h).png().toBuffer())
    }
    rows.push(row)
    const done = performance.now()
    process.stdout.write(
      `${i + 1}. ${script.format} "${script.title}": ${count} pictures, layout ${Math.round(laid - start)} ms, drawing ${Math.round((done - laid) / count)} ms each${problems.length ? `\n   ${problems.join('\n   ')}` : ''}\n`
    )
  }
  const cols = Math.max(1, ...rows.map((r) => r.length))
  const { w, h, gap } = SMALL
  await sharp({
    create: {
      width: cols * (w + gap) + gap,
      height: Math.max(1, rows.length) * (h + gap) + gap,
      channels: 3,
      background: '#8f8a80',
    },
  })
    .composite(
      rows.flatMap((r, y) =>
        r.map((input, x) => ({ input, left: gap + x * (w + gap), top: gap + y * (h + gap) }))
      )
    )
    .png()
    .toFile(path.join(out, 'sheet.png'))
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`)
  process.exitCode = 1
})
