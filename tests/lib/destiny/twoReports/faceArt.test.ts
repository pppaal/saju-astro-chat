/**
 * Every fact that can choose a picture has one, small enough for a phone, and the file is exactly what
 * the drawing code makes. After a change in scripts/site/faces: npx tsx scripts/site/face-art.ts
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  FACE_ART_FOLDER,
  FACE_ART_SIZE,
  FACE_WORDS,
  PROP_OF_PLACE,
  PROP_WORDS,
  THING_WORDS,
  faceAlt,
  thingAlt,
  topArtLayers,
} from '@/lib/destiny/twoReports/faceArt'
import {
  PLACE_IDS,
  SIGN_IDS,
  type Bi,
  type PlaceId,
  type TopArt,
} from '@/lib/destiny/twoReports/types'
import { faceArtFiles } from '../../../../scripts/site/face-art'

const PUBLIC = path.join(process.cwd(), 'public')
const INTRODUCERS: PlaceId[] = ['older', 'friend', 'self', 'newer', 'nobody']
const alt: Bi = { en: '', ko: '' }

const ALL: TopArt[] = [
  ...SIGN_IDS.flatMap((sign) =>
    PLACE_IDS.map((prop): TopArt => ({ kind: 'face', sign, prop, alt }))
  ),
  ...PLACE_IDS.map((place): TopArt => ({ kind: 'thing', place, alt })),
  { kind: 'cups', alt },
  { kind: 'desk', alt },
]

describe('pictures of the first screen', () => {
  it('has a file under 40 KB for every sign, place and version', () => {
    for (const src of new Set(ALL.flatMap(topArtLayers))) {
      expect(statSync(path.join(PUBLIC, src)).size, src).toBeLessThan(40 * 1024)
    }
  })

  it('keeps exactly the files the drawing code makes, all of one size and without scripts', () => {
    const files = faceArtFiles()
    const names = [...files.keys()].map((src) => path.basename(src)).sort()
    expect(readdirSync(path.join(PUBLIC, FACE_ART_FOLDER)).sort()).toEqual(names)
    for (const [src, svg] of files) {
      expect(readFileSync(path.join(PUBLIC, src), 'utf8') === svg, src).toBe(true)
      expect(svg).toContain(`width="${FACE_ART_SIZE.width}" height="${FACE_ART_SIZE.height}"`)
      expect(svg).not.toMatch(/<script|<image|href=|NaN|undefined/)
    }
  })

  it('has twelve different faces, and never a face without a birth time', () => {
    const files = faceArtFiles()
    const faces = SIGN_IDS.map((sign) =>
      files.get(topArtLayers({ kind: 'face', sign, prop: 'self', alt })[0])
    )
    expect(new Set(faces).size).toBe(12)
    for (const art of ALL.filter((a) => a.kind !== 'face')) {
      const layers = topArtLayers(art)
      expect(layers).toHaveLength(1)
      expect(layers[0]).toContain('/thing-')
    }
    // With an introducer each has its own thing.
    expect(
      new Set(INTRODUCERS.flatMap((place) => topArtLayers({ kind: 'thing', place, alt }))).size
    ).toBe(5)
  })

  it('says in both languages what is on the picture', () => {
    const texts = [
      ...Object.values(FACE_WORDS),
      ...Object.values(PROP_WORDS),
      ...Object.values(THING_WORDS),
      ...SIGN_IDS.flatMap((sign) => PLACE_IDS.map((place) => faceAlt(sign, place))),
      ...PLACE_IDS.map(thingAlt),
    ]
    for (const { en, ko } of texts) {
      expect(en).toMatch(/^[\x20-\x7e]+$/)
      expect(ko).toMatch(/[가-힣]/)
      expect(ko).not.toMatch(/[A-Za-z]/)
    }
    expect(faceAlt('aries', 'h10')).toEqual({
      en: 'A portrait with a strong brow and chin, wearing a name tag.',
      ko: '눈썹뼈와 턱이 또렷하고 이름표를 단 사람의 초상.',
    })
    // The words of a small thing appear only when it is really on the picture.
    for (const place of PLACE_IDS) {
      const layers = topArtLayers({ kind: 'face', sign: 'leo', prop: place, alt })
      expect(layers).toHaveLength(PROP_OF_PLACE[place] ? 2 : 1)
    }
  })
})
