#!/usr/bin/env node
/**
 * Are the ways to asking, sign-in and payment still exactly what they were? The walk measures every
 * link and button that leads there, at every width; here the measures of main and of a repair are laid
 * side by side. Anything that cannot be compared counts as a difference.
 *
 *   node scripts/lane/ways.mjs before.json after.json    two files of walk.mjs --out
 *
 * Exit code 0: the same, 1: different, 2: could not compare.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** One point, because a browser rounds. */
const NEAR = 1
/** What must be exactly the same. `next` is how the next step opens, `opens` the window it opens. */
const SAME = ['name', 'words', 'target', 'seen', 'covered', 'contrast', 'look', 'next', 'opens']
const SIZES = ['width', 'height', 'x']

const groupOf = (way) => `${way.page} at ${way.screen}`

function byPlace(ways) {
  const groups = new Map()
  for (const way of ways) groups.set(groupOf(way), [...(groups.get(groupOf(way)) ?? []), way])
  return groups
}

/** @returns {string[]} what is different between two lists of ways; empty when nothing is */
export function waysDiffer(before, after) {
  if (!Array.isArray(before) || !Array.isArray(after) || before.length === 0)
    return ['there is nothing to compare']
  const [old, now] = [byPlace(before), byPlace(after)]
  const found = []
  for (const place of new Set([...old.keys(), ...now.keys()])) {
    const [one, other] = [old.get(place) ?? [], now.get(place) ?? []]
    if (one.length !== other.length) {
      found.push(`${place}: ${one.length} ways before, ${other.length} after`)
      continue
    }
    for (const [at, way] of one.entries()) {
      const then = other[at]
      const say = (what) => found.push(`${place}, ${way.name}: ${what}`)
      for (const key of SAME)
        if (JSON.stringify(way[key]) !== JSON.stringify(then[key])) say(`${key} changed`)
      if (!way.seen && !then.seen) continue
      for (const key of SIZES)
        if (!(Math.abs(way[key] - then[key]) <= NEAR)) say(`${key} ${way[key]} -> ${then[key]}`)
      if (!(then.y <= way.y + NEAR)) say(`lower on the page, ${way.y} -> ${then.y}`)
    }
  }
  return found
}

/** Ways that lead nowhere, whatever they did before. */
export const waysBroken = (ways) =>
  ways
    .filter((way) => typeof way.next === 'string' && !/^(200|30[1278]) /.test(way.next))
    .map((way) => `${groupOf(way)}, ${way.name}: the next step does not open`)

/**
 * Both walks of main and both of the repair. Two walks of the same build that differ prove nothing.
 * @returns {{ ok: boolean, reasons: string[] }}
 */
export function judgeWays({ before, after }) {
  const [main, again, repair, repairAgain] = [...before, ...after].map((walk) => walk.ways)
  const unsteady = [
    ...waysDiffer(main, again),
    ...waysDiffer(again, main),
    ...waysDiffer(repair, repairAgain),
    ...waysDiffer(repairAgain, repair),
  ]
  const reasons = unsteady.length
    ? unsteady.map((reason) => `not the same twice: ${reason}`)
    : [...waysDiffer(main, repair), ...waysBroken(repair)]
  return { ok: reasons.length === 0, reasons }
}

function main([first, second]) {
  const read = (file) => {
    const walks = JSON.parse(readFileSync(file, 'utf8'))
    return [walks.first, walks.second]
  }
  const { ok, reasons } = judgeWays({ before: read(first), after: read(second) })
  for (const reason of reasons) console.log(reason)
  console.log(ok ? 'all ways are the same' : 'the ways are different')
  process.exitCode = ok ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2))
  } catch {
    console.log('could not compare')
    process.exitCode = 2
  }
}
