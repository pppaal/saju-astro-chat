// The ten pictures of a birth day for the couple report, as small static files, so a phone draws them
// with a plain <img> or on a canvas and no drawing code reaches the browser.
//
//   npx tsx scripts/site/day-art.ts
//
// writes public/ink/day/<version>/<name>.svg. The drawings are in
// src/lib/compatibility/couplePicture/dayArt.ts, their colours in fields.ts beside it.
// When one CHANGES, raise DAY_ART_VERSION. A test compares the files with the drawings.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { dayArtSvg } from '@/lib/compatibility/couplePicture/dayArt'
import { dayArtSrc, DAY_PICTURES } from '@/lib/compatibility/couplePicture/fields'

for (const picture of DAY_PICTURES) {
  const file = path.join(process.cwd(), 'public', dayArtSrc(picture))
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, `${dayArtSvg(picture)}\n`)
}
