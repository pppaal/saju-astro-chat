#!/usr/bin/env node
// scripts/tarot/ink-card-to-ts.mjs
//
// 손으로 그린 카드 원본(JS) → 앱이 읽는 카드 파일 src/lib/tarot/inkDeck/cards/<id>.ts
//
//   node scripts/tarot/ink-card-to-ts.mjs --src <원본 폴더> m0 m9 w10 back
//   node scripts/tarot/ink-card-to-ts.mjs --src <원본 폴더> --out /tmp/x --draft all
//   node scripts/tarot/ink-card-to-ts.mjs --src <원본 폴더> --also prints.js print:lamp
//
// 원본 폴더에는 ink.js 와 cards/*.js 가 있다. parts.js(공용 부품) · base*.js · 나머지 순서로 읽고,
// 아직 그리는 중이라 읽히지 않는 파일은 이유만 말하고 건너뛴다. 카드 파일은 root.CARDS[id] = { name, tint, make } 를
// 채우고, 그림 설명과 자리는 root.DECKFACTS[id] = { alt, spots } 에 둔다(영어).
// 한국어 설명은 ink-facts.json 에 넣는다: "m0": { "altKo": "…" }. 원본에 설명이 없으면 거기에
// "alt" 와 "spots" 도 넣을 수 있다(원본보다 우선). print:<이름> 은 카드가 아니라 작은 삽화
// (root.PRINTS)이고 inkDeck/prints/ 로 간다.
//
// 한 카드라도 규칙(78장 안의 id, ko/en 설명, 자리 3~5개, 모두 그림 창 안)에 어긋나면 그 카드는
// 쓰지 않고 이유를 말한 뒤 실패로 끝난다. --draft 는 빠진 한국어 설명을 봐준다(시험 변환용).

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContext, runInContext } from 'node:vm'
import prettier from 'prettier'

const HERE = dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = resolve(HERE, '../../src/lib/tarot/inkDeck/cards')
const FACTS_FILE = join(HERE, 'ink-facts.json')
const WINDOW = { x: 40, y: 40, w: 520, h: 844 }
const PRINT_HEIGHT = 296
const DEFAULT_TREMOR = 2.1
const TINTS = ['earth', 'water', 'fire', 'wood', 'metal']

const say = (line) => process.stdout.write(`${line}\n`)

function readArgs(argv) {
  const args = { src: '', also: [], out: DEFAULT_OUT, draft: false, ids: [] }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--src') args.src = resolve(argv[++i] ?? '')
    else if (argv[i] === '--out') args.out = resolve(argv[++i] ?? '')
    else if (argv[i] === '--also') args.also.push(resolve(argv[++i] ?? ''))
    else if (argv[i] === '--draft') args.draft = true
    else args.ids.push(argv[i])
  }
  if (!args.src || args.ids.length === 0) {
    throw new Error(
      'Usage: ink-card-to-ts.mjs --src <folder> [--also <file>] [--out <folder>] [--draft] <id…|all>'
    )
  }
  return args
}

/** 원본은 브라우저용 스크립트다. 캔버스 없이 "파는 순서"만 받아 적으면 되므로 빈 Path2D 로 충분하다. */
function runSources(src, also) {
  const root = {
    Math,
    Path2D: class {
      moveTo() {}
      lineTo() {}
      closePath() {}
    },
  }
  root.globalThis = root
  root.window = root
  const context = createContext(root)
  const run = (file) => runInContext(readFileSync(file, 'utf8'), context, { filename: file })
  run(join(src, 'ink.js'))
  // 카드가 스스로 bake(cut, 손떨림) 을 부르면 그림과 테두리의 떨림이 다르다 — 그 값을 줄마다 남긴다.
  root.Ink.bake = (cut, amount) =>
    cut.ops.map((op) => ({ ...op, tremor: amount ?? DEFAULT_TREMOR }))
  const files = readdirSync(join(src, 'cards')).filter((f) => f.endsWith('.js'))
  const turn = (f) => (f === 'parts.js' ? 0 : f.startsWith('base') ? 1 : 2)
  files.sort((a, b) => turn(a) - turn(b) || (a < b ? -1 : 1))
  const broken = []
  for (const f of files) {
    try {
      run(join(src, 'cards', f))
    } catch (err) {
      broken.push({ file: f, why: String(err?.message ?? err) })
    }
  }
  for (const f of also) run(f)
  return { cards: root.CARDS ?? {}, prints: root.PRINTS ?? {}, facts: root.DECKFACTS ?? {}, broken }
}

function isCardId(id) {
  if (id === 'back') return true
  const m = /^([mwcsp])(\d{1,2})$/.exec(id)
  if (!m || String(Number(m[2])) !== m[2]) return false
  const n = Number(m[2])
  return m[1] === 'm' ? n <= 21 : n >= 1 && n <= 14
}

/** 소수 첫째 자리면 화면에서 차이가 없다. 상대 좌표는 오차가 쌓이므로 둘째 자리까지. */
function tidyPath(d) {
  const places = /[a-y]/.test(d) ? 100 : 10
  return d
    .replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g, (n) => {
      const v = Math.round(Number(n) * places) / places
      return String(v === 0 ? 0 : v)
    })
    .replace(/\s+/g, ' ')
    .trim()
}

function opLines(cut) {
  const lines = []
  let tremor = DEFAULT_TREMOR
  for (const op of cut.baked ?? cut.ops) {
    const next = op.tremor ?? DEFAULT_TREMOR
    if (next !== tremor) {
      tremor = next
      lines.push(`tremor ${tremor}`)
    }
    if (op.k === 'text') {
      if (op.font && op.font !== 'InkSerif') throw new Error(`unknown print font "${op.font}"`)
      lines.push(
        `text ${op.size} ${op.x} ${op.y} ${op.ls ?? 0} ${op.white ? 'paper' : 'ink'} ${op.s}`
      )
    } else if (['line', 'white', 'solid'].includes(op.k)) {
      lines.push(`${op.k} ${op.w} ${tidyPath(op.d)}`)
    } else if (['knock', 'clear', 'tint', 'untint'].includes(op.k)) {
      lines.push(`${op.k} ${tidyPath(op.d)}`)
    } else {
      throw new Error(`unknown cut "${op.k}"`)
    }
  }
  return lines
}

const spotKey = (name) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')

/** 창 밖으로 조금 나간 자리는 창에 맞춰 줄인다. 가운데가 밖이면 잘못된 자리다. */
function fitSpot(id, name, [cx, cy, rx, ry], notes) {
  const x0 = Math.max(WINDOW.x, cx - rx)
  const x1 = Math.min(WINDOW.x + WINDOW.w, cx + rx)
  const y0 = Math.max(WINDOW.y, cy - ry)
  const y1 = Math.min(WINDOW.y + WINDOW.h, cy + ry)
  if (cx <= WINDOW.x || cx >= WINDOW.x + WINDOW.w || cy <= WINDOW.y || cy >= WINDOW.y + WINDOW.h) {
    throw new Error(`spot "${name}" is outside the picture`)
  }
  const fitted = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
  const same = fitted.every((v, i) => Math.abs(v - [cx, cy, rx, ry][i]) < 0.01)
  if (!same) notes.push(`${id}: spot "${name}" trimmed to the picture`)
  return fitted.map((v) => Math.round(v * 10) / 10)
}

function toCard(id, source, sourceFacts, ownFacts, draft, notes, broken) {
  if (!isCardId(id)) throw new Error('not one of the 78 cards')
  if (!source) {
    const unread = broken.map((b) => b.file).join(', ')
    throw new Error(`no drawing with this id${unread && ` (could not read ${unread})`}`)
  }
  if (!TINTS.includes(source.tint)) throw new Error(`unknown colour "${source.tint}"`)
  const en = ownFacts.alt ?? sourceFacts.alt
  const ko = ownFacts.altKo ?? sourceFacts.altKo ?? (draft ? '(draft)' : undefined)
  if (!en) throw new Error('no English description (alt)')
  if (!ko) throw new Error(`no Korean description: add "${id}": { "altKo": "…" } to ink-facts.json`)
  const spots = {}
  for (const [name, spot] of Object.entries(ownFacts.spots ?? sourceFacts.spots ?? {})) {
    spots[spotKey(name)] = fitSpot(id, name, spot, notes)
  }
  const count = Object.keys(spots).length
  if (id !== 'back' && (count < 3 || count > 5)) throw new Error(`${count} spots, expected 3 to 5`)
  const cut = source.make()
  return {
    id,
    name: id === 'back' ? 'Back' : source.name,
    tint: source.tint,
    seed: cut.seed,
    alt: { en, ko },
    spots,
    ops: opLines(cut),
  }
}

/** 작은 삽화 — 색은 화면이 고르므로 기본 색 하나만 적어 둔다. */
function toPrint(id, make, ownFacts) {
  if (!make) throw new Error('no print with this name')
  if (!ownFacts.alt || !ownFacts.altKo) throw new Error('add "alt" and "altKo" to ink-facts.json')
  const cut = make()
  return {
    id,
    tint: 'fire',
    seed: cut.seed,
    height: PRINT_HEIGHT,
    alt: { en: ownFacts.alt, ko: ownFacts.altKo },
    ops: opLines(cut),
  }
}

async function fileFor(card) {
  const q = (v) => JSON.stringify(v)
  const [name, type] = card.spots ? ['card', 'InkCard'] : ['print', 'InkPrint']
  const { ops, ...rest } = card
  const fields = Object.entries(rest).map(([k, v]) => `${k}: ${q(v)},`)
  const body = `import type { ${type} } from '../types'

// Made by scripts/tarot/ink-card-to-ts.mjs from the drawing. Do not edit by hand.
const ${name}: ${type} = {
  ${fields.join('\n')}
  ops: [${ops.map((o) => q(o)).join(',\n')}],
}

export default ${name}
`
  const options = await prettier.resolveConfig(join(DEFAULT_OUT, 'x.ts'))
  return prettier.format(body, { ...options, parser: 'typescript' })
}

async function main() {
  const args = readArgs(process.argv.slice(2))
  const { cards, prints, facts, broken } = runSources(args.src, args.also)
  const own = JSON.parse(readFileSync(FACTS_FILE, 'utf8'))
  const ids = args.ids.includes('all') ? Object.keys(cards) : args.ids
  mkdirSync(args.out, { recursive: true })
  const notes = []
  let failed = 0
  for (const id of ids) {
    try {
      const print = id.startsWith('print:') ? id.slice(6) : ''
      const card = print
        ? toPrint(print, prints[print], own[id] ?? {})
        : toCard(id, cards[id], facts[id] ?? {}, own[id] ?? {}, args.draft, notes, broken)
      const text = await fileFor(card)
      const folder = print ? join(args.out, '../prints') : args.out
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, `${card.id}.ts`), text)
      say(
        `ok ${id}  ${card.name ?? ''}  ${card.ops.length} cuts  ${(text.length / 1024).toFixed(1)} KB`
      )
    } catch (err) {
      failed++
      say(`FAILED ${id}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  for (const n of notes) say(`note ${n}`)
  for (const b of broken) say(`note could not read ${b.file}: ${b.why}`)
  if (failed) process.exitCode = 1
}

await main()
