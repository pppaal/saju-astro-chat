#!/usr/bin/env node
// Regenerates src/lib/social/toon/stage/fonts/glyphs.ts from the two committed WOFF2 files.
//
// The comics are drawn as SVG and rasterised by sharp. Text goes into that SVG as outlines, so no font has to
// be installed or found at run time, and the width of every line is known before it is drawn. This script
// reads the letters we use (outline, width, kerning pairs) out of the font files. No dependency: WOFF2 is a
// brotli stream with a packed outline table, both read here.
//
// Usage: node scripts/social/build-toon-glyphs.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync } from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DIR = join(ROOT, 'src', 'lib', 'social', 'toon', 'stage', 'fonts')
const CHARS =
  Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('') +
  '‘’“”•°×éèêëáàâäíîïóôöúûüñç'

const TAGS =
  'cmap head hhea hmtx maxp name OS/2 post cvt fpgm glyf loca prep CFF VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.split(
    ' '
  )

class Reader {
  constructor(buf, pos = 0) {
    this.b = buf
    this.p = pos
  }
  u8() {
    return this.b[this.p++]
  }
  u16() {
    this.p += 2
    return this.b.readUInt16BE(this.p - 2)
  }
  i16() {
    this.p += 2
    return this.b.readInt16BE(this.p - 2)
  }
  u32() {
    this.p += 4
    return this.b.readUInt32BE(this.p - 4)
  }
  base128() {
    let v = 0
    for (let i = 0; i < 5; i++) {
      const c = this.u8()
      v = v * 128 + (c & 127)
      if (!(c & 128)) return v
    }
    throw new Error('bad base128')
  }
  short255() {
    const c = this.u8()
    if (c === 253) return this.u16()
    if (c === 255) return this.u8() + 253
    if (c === 254) return this.u8() + 506
    return c
  }
}

function openWoff2(file) {
  const b = readFileSync(file)
  const r = new Reader(b)
  if (r.u32() !== 0x774f4632) throw new Error(`${file}: not WOFF2`)
  r.p = 12
  const count = r.u16()
  r.p = 20
  const packed = r.u32()
  r.p = 48
  const list = []
  for (let i = 0; i < count; i++) {
    const f = r.u8()
    let tag = TAGS[f & 63]
    if ((f & 63) === 63) {
      tag = b.toString('latin1', r.p, r.p + 4)
      r.p += 4
    }
    const version = f >> 6
    let size = r.base128()
    const outline = tag === 'glyf' || tag === 'loca'
    const packedTable = outline ? version !== 3 : version !== 0
    if (packedTable) size = r.base128()
    list.push({ tag, size, packedTable })
  }
  const all = brotliDecompressSync(b.subarray(r.p, r.p + packed))
  const tables = {}
  let at = 0
  for (const t of list) {
    tables[t.tag] = { data: all.subarray(at, at + t.size), packed: t.packedTable }
    at += t.size
  }
  return tables
}

/** glyph number -> list of contours, each a list of [x, y, onCurve] */
function readOutlines(table) {
  if (!table.packed) throw new Error('plain glyf table: not expected here')
  const r = new Reader(table.data)
  r.p = 4
  const glyphs = r.u16()
  r.u16()
  const sizes = Array.from({ length: 7 }, () => r.u32())
  const streams = []
  let at = r.p
  for (const s of sizes) {
    streams.push(new Reader(table.data, at))
    at += s
  }
  const [contours, points, flags, coords, composite, bbox] = streams
  bbox.p += 4 * Math.floor((glyphs + 31) / 32)
  const out = []
  for (let g = 0; g < glyphs; g++) {
    const n = contours.i16()
    if (n === 0) out.push([])
    else if (n < 0) {
      const parts = []
      let more = true
      let hints = false
      while (more) {
        const f = composite.u16()
        const glyph = composite.u16()
        const [dx, dy] =
          f & 1
            ? [composite.i16(), composite.i16()]
            : [(composite.u8() << 24) >> 24, (composite.u8() << 24) >> 24]
        if (f & 8) composite.p += 2
        else if (f & 0x40) composite.p += 4
        else if (f & 0x80) composite.p += 8
        if (f & 0x100) hints = true
        more = Boolean(f & 0x20)
        parts.push({ glyph, dx, dy })
      }
      if (hints) coords.short255()
      out.push({ parts })
    } else {
      const ends = Array.from({ length: n }, () => points.short255())
      let x = 0
      let y = 0
      const list = ends.map((k) => {
        const c = []
        for (let i = 0; i < k; i++) {
          const raw = flags.u8()
          const f = raw & 127
          const sign = (bit, v) => (bit & 1 ? v : -v)
          let dx = 0
          let dy = 0
          if (f < 10) dy = sign(f, ((f & 14) << 7) + coords.u8())
          else if (f < 20) dx = sign(f, (((f - 10) & 14) << 7) + coords.u8())
          else if (f < 84) {
            const b0 = f - 20
            const b1 = coords.u8()
            dx = sign(f, 1 + (b0 & 0x30) + (b1 >> 4))
            dy = sign(f >> 1, 1 + ((b0 & 0x0c) << 2) + (b1 & 0x0f))
          } else if (f < 120) {
            const b0 = f - 84
            dx = sign(f, 1 + (Math.floor(b0 / 12) << 8) + coords.u8())
            dy = sign(f >> 1, 1 + (((b0 % 12) >> 2) << 8) + coords.u8())
          } else if (f < 124) {
            const b1 = coords.u8()
            const b2 = coords.u8()
            const b3 = coords.u8()
            dx = sign(f, (b1 << 4) + (b2 >> 4))
            dy = sign(f >> 1, ((b2 & 0x0f) << 8) + b3)
          } else {
            dx = sign(f, coords.u16())
            dy = sign(f >> 1, coords.u16())
          }
          x += dx
          y += dy
          c.push([x, y, !(raw & 128)])
        }
        return c
      })
      coords.short255()
      out.push(list)
    }
  }
  const resolve = (g) => {
    const o = out[g]
    if (Array.isArray(o)) return o
    return o.parts.flatMap((p) =>
      resolve(p.glyph).map((c) => c.map(([x, y, on]) => [x + p.dx, y + p.dy, on]))
    )
  }
  return out.map((_, g) => resolve(g))
}

/** TrueType contours -> SVG path, y downwards, whole font units */
function toPath(contours) {
  const f = (v) => String(Math.round(v * 10) / 10)
  const pt = (p) => `${f(p[0])} ${f(-p[1])}`
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  return contours
    .filter((c) => c.length > 2)
    .map((c) => {
      const k = c.findIndex((p) => p[2])
      const start = k >= 0 ? c[k] : mid(c[0], c[c.length - 1])
      const list = k >= 0 ? [...c.slice(k + 1), ...c.slice(0, k + 1)] : [...c, [...start, true]]
      let d = `M${pt(start)}`
      let off = null
      for (const p of list) {
        if (p[2]) {
          d += off ? `Q${pt(off)} ${pt(p)}` : `L${pt(p)}`
          off = null
        } else {
          if (off) d += `Q${pt(off)} ${pt(mid(off, p))}`
          off = p
        }
      }
      if (off) d += `Q${pt(off)} ${pt(start)}`
      return `${d}Z`
    })
    .join('')
}

function readCmap(buf) {
  const map = new Map()
  const n = buf.readUInt16BE(2)
  for (let i = 0; i < n; i++) {
    const at = buf.readUInt32BE(4 + i * 8 + 4)
    if (buf.readUInt16BE(at) !== 4) continue
    const seg = buf.readUInt16BE(at + 6) / 2
    const [end, start, delta, range] = [14, 16 + 2 * seg, 16 + 4 * seg, 16 + 6 * seg].map(
      (o) => at + o
    )
    for (let s = 0; s < seg; s++) {
      const a = buf.readUInt16BE(start + 2 * s)
      const b = buf.readUInt16BE(end + 2 * s)
      const ro = buf.readUInt16BE(range + 2 * s)
      const de = buf.readUInt16BE(delta + 2 * s)
      for (let c = a; c <= b && c !== 0xffff; c++) {
        let g = c
        if (ro) g = buf.readUInt16BE(range + 2 * s + ro + 2 * (c - a))
        if (g || !ro) map.set(c, (g + de) & 0xffff)
      }
    }
  }
  return map
}

const popcount = (v) => {
  let n = 0
  for (; v; v >>= 1) n += v & 1
  return n
}

/** kerning from GPOS (pair adjustment, x advance of the first letter) */
function readKerning(buf, glyphs) {
  const u16 = (o) => buf.readUInt16BE(o)
  const pairs = new Map()
  if (!buf) return pairs
  const features = u16(6)
  const lookups = u16(8)
  const wanted = new Set()
  for (let i = 0; i < u16(features); i++) {
    const rec = features + 2 + i * 6
    if (buf.toString('latin1', rec, rec + 4) !== 'kern') continue
    const f = features + u16(rec + 4)
    for (let j = 0; j < u16(f + 2); j++) wanted.add(u16(f + 4 + 2 * j))
  }
  const coverage = (o) => {
    const list = []
    if (u16(o) === 1) for (let i = 0; i < u16(o + 2); i++) list.push(u16(o + 4 + 2 * i))
    else
      for (let i = 0; i < u16(o + 2); i++) {
        const r = o + 4 + 6 * i
        for (let g = u16(r); g <= u16(r + 2); g++) list.push(g)
      }
    return list
  }
  const classes = (o) => {
    const map = new Map()
    if (u16(o) === 1)
      for (let i = 0; i < u16(o + 4); i++) map.set(u16(o + 2) + i, u16(o + 6 + 2 * i))
    else
      for (let i = 0; i < u16(o + 2); i++) {
        const r = o + 4 + 6 * i
        for (let g = u16(r); g <= u16(r + 2); g++) map.set(g, u16(r + 4))
      }
    return map
  }
  const add = (a, b, v) => {
    if (glyphs.has(a) && glyphs.has(b) && !pairs.has(`${a},${b}`)) pairs.set(`${a},${b}`, v)
  }
  for (const l of wanted) {
    const look = lookups + u16(lookups + 2 + 2 * l)
    let type = u16(look)
    for (let s = 0; s < u16(look + 4); s++) {
      let t = look + u16(look + 6 + 2 * s)
      if (type === 9) {
        if (u16(t + 2) !== 2) continue
        t += buf.readUInt32BE(t + 4)
      } else if (type !== 2) continue
      const cover = coverage(t + u16(t + 2))
      const v1 = u16(t + 4)
      const v2 = u16(t + 6)
      const n1 = popcount(v1)
      const size = 2 * (n1 + popcount(v2))
      const adv = (o) => (v1 & 4 ? buf.readInt16BE(o + 2 * popcount(v1 & 3)) : 0)
      if (u16(t) === 1) {
        cover.forEach((a, i) => {
          const set = t + u16(t + 10 + 2 * i)
          for (let k = 0; k < u16(set); k++) {
            const o = set + 2 + k * (2 + size)
            add(a, u16(o), adv(o + 2))
          }
        })
      } else {
        const c1 = classes(t + u16(t + 8))
        const c2 = classes(t + u16(t + 10))
        const many = u16(t + 14)
        for (const a of cover)
          for (const b of glyphs) {
            const o = t + 16 + ((c1.get(a) ?? 0) * many + (c2.get(b) ?? 0)) * size
            add(a, b, adv(o))
          }
      }
    }
  }
  return pairs
}

function build(file) {
  const t = openWoff2(join(DIR, file))
  const em = t.head.data.readUInt16BE(18)
  const metrics = t.hhea.data.readUInt16BE(34)
  const advance = (g) => {
    const i = Math.min(g, metrics - 1)
    return t.hmtx.packed ? t.hmtx.data.readUInt16BE(1 + 2 * i) : t.hmtx.data.readUInt16BE(4 * i)
  }
  const cmap = readCmap(t.cmap.data)
  const outlines = readOutlines(t.glyf)
  const k = 1000 / em
  const scaled = (c) => c.map((l) => l.map(([x, y, on]) => [x * k, y * k, on]))
  const letters = {}
  const byGlyph = new Map()
  for (const ch of CHARS) {
    const g = cmap.get(ch.codePointAt(0))
    if (!g) continue
    letters[ch] = [Math.round(advance(g) * k), toPath(scaled(outlines[g]))]
    if (!byGlyph.has(g)) byGlyph.set(g, [])
    byGlyph.get(g).push(ch)
  }
  const kern = {}
  for (const [key, v] of readKerning(t.GPOS?.data, new Set(byGlyph.keys()))) {
    if (Math.abs(v * k) < 8) continue
    const [a, b] = key.split(',').map(Number)
    for (const x of byGlyph.get(a)) for (const y of byGlyph.get(b)) kern[x + y] = Math.round(v * k)
  }
  return { space: Math.round(advance(cmap.get(32)) * k), letters, kern }
}

const fonts = { SHOUT: 'Bangers-400.woff2', TALK: 'ComicNeue-700.woff2' }
const lines = [
  '// GENERATED by scripts/social/build-toon-glyphs.mjs from the WOFF2 files in this folder. Do not edit.',
  '// SIL Open Font License 1.1 (OFL-bangers.txt, OFL-comicneue.txt). Units: 1000 per em, y downwards.',
  '',
  'export interface ToonFont {',
  '  space: number',
  '  /** character -> [advance, outline] */',
  '  letters: Record<string, readonly [number, string]>',
  '  /** two characters -> correction of the first advance */',
  '  kern: Record<string, number>',
  '}',
  '',
]
/** Plain ASCII in the file, so no tool can mangle the accented letters. */
const plain = (text) =>
  text.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

for (const [name, file] of Object.entries(fonts)) {
  const f = build(file)
  lines.push(
    `export const ${name}: ToonFont = JSON.parse(\n  ${plain(JSON.stringify(JSON.stringify(f)))}\n) as ToonFont`,
    ''
  )
  process.stdout.write(
    `${name}: ${Object.keys(f.letters).length} letters, ${Object.keys(f.kern).length} pairs, space ${f.space}\n`
  )
}
writeFileSync(join(DIR, 'glyphs.ts'), lines.join('\n'))
