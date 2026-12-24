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
  PROP_OF_JOB,
  PROP_WORDS,
  THING_WORDS,
  faceAlt,
  thingAlt,
  topArtLayers,
  type PropName,
} from '@/lib/destiny/twoReports/faceArt'
import { WORK_OF_PLANET } from '@/lib/destiny/twoReports/text/person'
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

const PROPS = Object.keys(PROP_WORDS) as PropName[]

const ALL: TopArt[] = [
  ...SIGN_IDS.flatMap((sign) =>
    [false, true].flatMap((older) =>
      [null, ...PROPS].map((prop): TopArt => ({ kind: 'face', sign, older, prop, alt }))
    )
  ),
  ...PLACE_IDS.map((place): TopArt => ({ kind: 'thing', place, alt })),
  ...(['cups', 'desk', 'purse', 'clock'] as const).map((kind): TopArt => ({ kind, alt })),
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

  it('has twelve faces for each age, all different, and never one without a birth time', () => {
    const files = faceArtFiles()
    const faces = SIGN_IDS.flatMap((sign) =>
      [false, true].map((older) =>
        files.get(topArtLayers({ kind: 'face', sign, older, prop: null, alt })[0])
      )
    )
    expect(new Set(faces).size).toBe(24)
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
      ...SIGN_IDS.flatMap((sign) =>
        [false, true].flatMap((older) =>
          [null, ...PROPS].map((prop) => faceAlt({ sign, older, prop }))
        )
      ),
      ...PLACE_IDS.map(thingAlt),
    ]
    for (const { en, ko } of texts) {
      expect(en).toMatch(/^[\x20-\x7e]+$/)
      expect(ko).toMatch(/[가-힣]/)
      expect(ko).not.toMatch(/[A-Za-z]/)
    }
    expect(faceAlt({ sign: 'aries', older: false, prop: 'nametag' })).toEqual({
      en: 'A portrait with a strong brow and chin, wearing a name tag.',
      ko: '눈썹뼈와 턱이 또렷하고 이름표를 단 사람의 초상.',
    })
    expect(faceAlt({ sign: 'leo', older: true, prop: null })).toEqual({
      en: 'A portrait of an older person with a wide forehead, a big smile and full hair.',
      ko: '이마가 넓고 크게 웃으며 머리숱이 많은 나이 지긋한 사람의 초상.',
    })
  })

  it('dresses the person for the job the report names', () => {
    for (const [planet, props] of Object.entries(PROP_OF_JOB)) {
      const { who } = WORK_OF_PLANET[planet as keyof typeof WORK_OF_PLANET]
      expect(props).toHaveLength(who.length)
    }
    const wears = (job: string) => {
      for (const [planet, props] of Object.entries(PROP_OF_JOB)) {
        const { who } = WORK_OF_PLANET[planet as keyof typeof WORK_OF_PLANET]
        const at = who.findIndex((w) => w.en === job)
        if (at >= 0) return props[at]
      }
      return undefined
    }
    expect(['a nurse', 'a gardener', 'a firefighter', 'a baker', 'a carpenter'].map(wears)).toEqual(
      ['stethoscope', 'trowel', 'shield', 'whisk', 'ruler']
    )
  })
})
