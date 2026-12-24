// The pictures of the first screen of the reports, as small static files, so a phone shows them with
// a plain <img> and no drawing code reaches the browser: twelve portraits, each young and with grey
// hair, the things that stand alone, and the small things and work clothes a portrait wears.
//
//   npx tsx scripts/site/face-art.ts
//
// writes public/ink/face/<version>/<name>.svg. The drawings are in ./faces, their words and which
// fact gets which picture in src/lib/destiny/twoReports/faceArt.ts.
// Files under /public are cached for a year: when a drawing CHANGES, raise FACE_ART_VERSION.
// tests/lib/destiny/twoReports/faceArt.test.ts fails when the files and the drawings differ.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  FACE_ART_FOLDER,
  faceSrc,
  PROP_WORDS,
  propSrc,
  thingSrc,
  type PropName,
  type ThingName,
} from '@/lib/destiny/twoReports/faceArt'
import type { SignId } from '@/lib/destiny/twoReports/types'
import { FACES } from './faces/people'
import { propSvg } from './faces/props'
import { THINGS } from './faces/things'

const keys = <K extends string>(record: Readonly<Record<K, unknown>>): K[] =>
  Object.keys(record) as K[]

/** Address of every picture with its finished drawing. */
export function faceArtFiles(): Map<string, string> {
  const files = new Map<string, string>()
  for (const sign of keys<SignId>(FACES))
    for (const older of [false, true]) files.set(faceSrc(sign, older), `${FACES[sign](older)}\n`)
  for (const thing of keys<ThingName>(THINGS)) files.set(thingSrc(thing), `${THINGS[thing]()}\n`)
  for (const prop of keys<PropName>(PROP_WORDS)) files.set(propSrc(prop), `${propSvg(prop)}\n`)
  return files
}

if (path.basename(process.argv[1] ?? '') === 'face-art.ts') {
  const root = path.join(process.cwd(), 'public')
  mkdirSync(path.join(root, FACE_ART_FOLDER), { recursive: true })
  for (const [src, svg] of faceArtFiles()) writeFileSync(path.join(root, src), svg)
}
