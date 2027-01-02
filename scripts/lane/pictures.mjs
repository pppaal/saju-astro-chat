/**
 * How much of a page looks different: two pictures of main and two of the repair, point by point.
 * Places that differ between two pictures of the same build (something that moves) prove nothing and
 * are left out; a page with many of them cannot be judged at all.
 */
import sharp from 'sharp'

/** A place is this many points wide and high. */
const PLACE = 8
/** Colours closer than this look the same. */
const STEP = 12
/** Above this share of restless places a page cannot be judged. */
export const MOST_RESTLESS = 0.1

async function points(png) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height, depth: info.channels }
}

function differ(one, other, at) {
  for (let part = 0; part < 3; part += 1)
    if (Math.abs(one.data[at + part] - other.data[at + part]) > STEP) return true
  return false
}

/**
 * @param {{ before: Buffer[], after: Buffer[] }} input   two pictures each
 * @returns {Promise<number|null>} the changed share, 0 to 1, or null when it cannot be judged
 */
export async function changedShare({ before, after }) {
  if (before.length !== 2 || after.length !== 2) return null
  const [main, again, repair, repairAgain] = await Promise.all([...before, ...after].map(points))
  const { width, depth } = main
  if ([again, repair, repairAgain].some((one) => one.width !== width || one.depth !== depth))
    return null
  if (main.height !== again.height || repair.height !== repairAgain.height) return null

  const height = Math.min(main.height, repair.height)
  const tallest = Math.max(main.height, repair.height)
  let restless = 0
  let changed = (tallest - height) * width
  for (let top = 0; top < height; top += PLACE)
    for (let left = 0; left < width; left += PLACE) {
      let moving = false
      let here = 0
      for (let y = top; y < Math.min(top + PLACE, height); y += 1)
        for (let x = left; x < Math.min(left + PLACE, width); x += 1) {
          const at = (y * width + x) * depth
          if (differ(main, again, at) || differ(repair, repairAgain, at)) moving = true
          else if (differ(main, repair, at)) here += 1
        }
      if (moving) restless += 1
      else changed += here
    }
  const places = Math.ceil(height / PLACE) * Math.ceil(width / PLACE)
  return restless / places > MOST_RESTLESS ? null : changed / (width * tallest)
}
