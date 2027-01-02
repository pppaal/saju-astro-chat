/**
 * Which lines came and which went, as a line-by-line comparison shows them. After more than `limit`
 * differences everything counts as changed: such a change is far too big for the lane anyway.
 */
export function lineDiff(before, after, limit = 1200) {
  const split = (text) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'))
  const [a, b] = [split(before), split(after)]
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const [from, to] = [a.slice(start, endA), b.slice(start, endB)]
  const size = Math.min(from.length + to.length, limit)
  // Myers: the furthest reach on each diagonal, one picture of it per step for the way back.
  let reach = new Map([[1, 0]])
  const steps = []
  for (let d = 0; d <= size; d++) {
    steps.push(new Map(reach))
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && (reach.get(k - 1) ?? -1) < (reach.get(k + 1) ?? -1))
      let x = down ? (reach.get(k + 1) ?? 0) : (reach.get(k - 1) ?? 0) + 1
      let y = x - k
      while (x < from.length && y < to.length && from[x] === to[y]) {
        x++
        y++
      }
      reach.set(k, x)
      if (x >= from.length && y >= to.length) return wayBack(steps, from, to, d)
    }
  }
  return { added: to, removed: from }
}

function wayBack(steps, from, to, last) {
  const added = []
  const removed = []
  let x = from.length
  let y = to.length
  for (let d = last; d > 0; d--) {
    const reach = steps[d]
    const k = x - y
    const down = k === -d || (k !== d && (reach.get(k - 1) ?? -1) < (reach.get(k + 1) ?? -1))
    const before = down ? k + 1 : k - 1
    const atX = reach.get(before) ?? 0
    const atY = atX - before
    while (
      x > atX &&
      y > atY &&
      !(down ? x === atX && y === atY + 1 : x === atX + 1 && y === atY)
    ) {
      x--
      y--
    }
    if (down) added.unshift(to[atY])
    else removed.unshift(from[atX])
    x = atX
    y = atY
  }
  return { added, removed }
}

/** Text in UTF-8 or null. */
export function asText(bytes) {
  if (bytes.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}
