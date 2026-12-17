#!/usr/bin/env node
/**
 * Build still "poster" images for the animated tarot card art.
 *
 * Every card front in public/images/tarot/*.webp is an animated webp
 * (280x420, ~125 frames, 0.3-2.2 MB each). Pages that only need to show a
 * card (the /tarot/cards meaning pages) use a single still frame instead,
 * written to public/images/tarot/posters/<same name>.webp (~15-35 KB), and
 * load the animated original only when the visitor asks for it.
 *
 * The middle frame is used: several cards reveal a key detail part-way
 * through the loop (e.g. Death's banner), so frame 0 can look unfinished.
 *
 * Run: node scripts/build-tarot-posters.mjs   (re-run when card art changes)
 */

import { readdir, mkdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const SRC_DIR = resolve(ROOT, 'public/images/tarot')
const OUT_DIR = resolve(SRC_DIR, 'posters')

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const files = (await readdir(SRC_DIR)).filter(
    (f) => f.endsWith('.webp') && f !== 'card-back.webp'
  )
  let total = 0
  for (const file of files.sort()) {
    const src = resolve(SRC_DIR, file)
    const meta = await sharp(src, { animated: true }).metadata()
    const page = Math.floor((meta.pages || 1) / 2)
    const out = resolve(OUT_DIR, file)
    await sharp(src, { page }).webp({ quality: 82, effort: 6 }).toFile(out)
    const { size } = await stat(out)
    total += size
    process.stdout.write(`  ✓ posters/${file} (${(size / 1024).toFixed(0)} KB, frame ${page})\n`)
  }
  process.stdout.write(`  ${files.length} posters, ${(total / 1024).toFixed(0)} KB total\n`)
}

main().catch((err) => {
  process.stderr.write(`${err?.stack || err}\n`)
  process.exit(1)
})
