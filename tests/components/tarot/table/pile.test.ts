import { describe, expect, it } from 'vitest'
import { Pile, pileRegion, WELL_MIXED } from '@/components/tarot/table/pile'
import type { TableSize } from '@/components/tarot/table/places'

/** 언제나 같은 순서로 나오는 난수. */
function dice(seed: number) {
  let n = seed
  return () => {
    n = (n * 16807) % 2147483647
    return n / 2147483647
  }
}

const PHONE: TableSize = { width: 390, height: 844, lying: false }
const REGION = pileRegion(PHONE, 330, 780)

/** 그릴 준비까지 된 더미. calm = 움직임을 줄인 사람. */
function onTable({ calm = false, region = REGION, seed = 7 } = {}) {
  const pile = new Pile(dice(seed))
  pile.calm = calm
  pile.lay(region)
  pile.ready()
  return pile
}
const settle = (pile: Pile) => {
  let seconds = 0
  while (pile.step(1 / 60)) {
    seconds += 1 / 60
    if (seconds > 12) throw new Error('the cards never came to rest')
  }
  return seconds
}
const ids = (pile: Pile) => [...pile.order.map((c) => c.id)].sort((a, b) => a - b)
const ALL = Array.from({ length: 78 }, (_, i) => i)
const inside = (pile: Pile, spare = 1) => {
  const R = pile.region!
  return pile.cards.every(
    (c) =>
      c.out ||
      (c.x > R.x0 - spare && c.x < R.x1 + spare && c.y > R.y0 - spare && c.y < R.y1 + spare)
  )
}
/** 손가락을 끈다. 도중에 뽑히면 그 번호를 돌려준다. */
const swipe = (pile: Pile, points: readonly (readonly [number, number])[]) => {
  pile.press(...points[0])
  for (const [x, y] of points.slice(1)) {
    const done = pile.drag(x, y, 1 / 60)
    if (done) return done
    pile.step(1 / 60)
  }
  return pile.release()
}
const circle = (steps: number) =>
  Array.from({ length: steps }, (_, i): readonly [number, number] => [
    195 + Math.cos(i / 5) * 90,
    560 + Math.sin(i / 5) * 70,
  ])

describe('the card beside the deck', () => {
  const HERO = { x: 0, y: 48, width: 390, height: 450 }
  const start = (calm: boolean) => {
    const pile = new Pile(dice(7))
    pile.calm = calm
    pile.start(HERO, false)
    pile.ready()
    settle(pile)
    pile.starReady()
    return pile
  }

  it('comes out of the deck and turns over when its picture arrives after the deck', () => {
    const pile = start(false)
    const { star } = pile
    const top = pile.order[pile.order.length - 1]
    expect([star.x.at, star.y.at, star.turn.at]).toEqual([top.x, top.y, 0])
    expect(settle(pile)).toBeLessThan(2)
    expect(star.turn.at).toBe(1)
    expect(star.x.at).toBeGreaterThan(top.x + 50)
  })

  it('is simply there for someone who asked for less motion', () => {
    const pile = start(true)
    expect(pile.star.turn.at).toBe(1)
    expect(pile.star.x.at).toBe(pile.star.x.to)
  })
})

describe('the deck on the question back', () => {
  it('never reaches out of its place, however little the words leave', () => {
    for (let height = 66; height <= 420; height += 6) {
      const pile = onTable({ calm: true })
      pile.join({ x: 0, y: 100, width: 360, height }, false)
      const half = pile.width.to * (5 / 6)
      const edges = pile.cards.flatMap((c) => [c.y - half, c.y + half])
      expect(Math.min(...edges), `top at ${height}`).toBeGreaterThan(100)
      expect(Math.max(...edges), `bottom at ${height}`).toBeLessThan(100 + height)
    }
  })
})

describe('mixing', () => {
  it('leaves the names of the places readable, whichever way a card lies', () => {
    const sizes: TableSize[] = [
      PHONE,
      { width: 844, height: 390, lying: true },
      { width: 1366, height: 900, lying: false },
    ]
    for (const size of sizes) {
      const { y0, w } = pileRegion(size, 200, 800)
      expect(y0 - Math.hypot(w / 2, w * (5 / 6)), `${size.width} wide`).toBeGreaterThan(200)
    }
  })

  it('spreads all 78 over the table and comes to rest', () => {
    const pile = onTable()
    pile.mix()
    expect(settle(pile)).toBeLessThan(3)
    expect(ids(pile)).toEqual(ALL)
    expect(inside(pile, REGION.w * 0.2)).toBe(true)
    // 한 군데에 몰리지 않는다.
    const left = pile.cards.filter((c) => c.x < PHONE.width / 2).length
    expect(left).toBeGreaterThan(20)
    expect(left).toBeLessThan(58)
  })

  it('moves the cards under the finger, changes what lies on top, and keeps them on the table', () => {
    const pile = onTable()
    pile.mix()
    settle(pile)
    const before = pile.cards.map((c) => [c.x, c.y])
    const top = pile.order.slice(-10).map((c) => c.id)
    expect(swipe(pile, circle(60))).toBeNull()
    settle(pile)
    const moved = pile.cards.filter(
      (c, i) => Math.hypot(c.x - before[i][0], c.y - before[i][1]) > 12
    )
    expect(moved.length).toBeGreaterThan(15)
    expect(pile.stirred).toBeGreaterThan(WELL_MIXED)
    expect(pile.order.slice(-10).map((c) => c.id)).not.toEqual(top)
    expect(ids(pile)).toEqual(ALL)
    expect(inside(pile, 25)).toBe(true)
  })

  it('takes the card on top where it is tapped, and nothing when the finger moved', () => {
    const pile = onTable()
    pile.mix()
    settle(pile)
    const top = pile.order[77]
    expect(swipe(pile, [[top.x, top.y]])).toEqual({ take: top.id })
    expect(
      swipe(pile, [
        [top.x, top.y],
        [top.x + 4, top.y + 3],
      ])
    ).toEqual({ take: top.id })
    expect(
      swipe(pile, [
        [top.x, top.y],
        [top.x + 40, top.y],
      ])
    ).toBeNull()
    pile.press(top.x, top.y)
    pile.cancel()
    expect(pile.release()).toBeNull()
  })
})

describe('the fan', () => {
  const fan = () => {
    const pile = onTable()
    pile.spread()
    settle(pile)
    return pile
  }

  it('lies from left to right in the order the keys walk through it', () => {
    const pile = fan()
    const line = pile.line().map((id) => pile.cards[id].x)
    expect(line).toHaveLength(78)
    expect([...line].sort((a, b) => a - b)).toEqual(line)
    expect(line[0]).toBeGreaterThan(0)
    expect(line[77]).toBeLessThan(PHONE.width)
  })

  it('lifts whatever the finger passes, and gives the card that is pulled out', () => {
    const pile = fan()
    pile.press(100, 560)
    const first = pile.hover
    pile.drag(220, 562, 0.05)
    expect(pile.hover).not.toBe(first)
    const under = pile.hover
    expect(pile.drag(222, 520, 0.05)).toEqual({ take: under })
    expect(pile.release()).toBeNull()
  })

  it('gives the lifted card on a tap', () => {
    const pile = fan()
    pile.press(195, 560)
    const { hover } = pile
    expect(hover).not.toBeNull()
    expect(pile.release()).toEqual({ take: hover })
  })
})

describe('cutting', () => {
  it('puts what was lifted underneath and loses no card', () => {
    const pile = onTable()
    pile.gather()
    settle(pile)
    const before = pile.order.map((c) => c.id)
    const top = pile.order[77]
    expect(
      swipe(pile, [
        [top.x, top.y],
        [top.x + 30, top.y],
        [top.x + 90, top.y],
      ])
    ).toEqual({
      cut: true,
    })
    const lifted = pile.order.filter((c) => c.held).map((c) => c.id)
    expect(lifted.length).toBeGreaterThan(14)
    expect(lifted.length).toBeLessThan(64)
    pile.setAside()
    pile.slipUnder()
    expect(pile.order.map((c) => c.id)).toEqual([
      ...lifted,
      ...before.filter((id) => !lifted.includes(id)),
    ])
    expect(ids(pile)).toEqual(ALL)
  })

  it('puts them back when they were hardly moved', () => {
    const pile = onTable()
    pile.gather()
    settle(pile)
    const { x, y } = pile.order[77]
    expect(
      swipe(pile, [
        [x, y],
        [x + 20, y],
        [x + 25, y],
      ])
    ).toBeNull()
    settle(pile)
    expect(pile.order.some((c) => c.held)).toBe(false)
    expect(pile.order[77].x).toBeCloseTo(x, 0)
  })
})

describe('cards that are on their places', () => {
  it('leave the pile, and come back to it from where they lay', () => {
    const pile = onTable()
    pile.mix()
    settle(pile)
    const id = pile.order[77].id
    const nowhere = () => undefined
    pile.placed([id], nowhere)
    expect(pile.line()).toHaveLength(77)
    expect(pile.some(77)).not.toContain(id)
    expect(pile.at(pile.cards[id].x, pile.cards[id].y)).not.toBe(id)

    pile.placed([], () => ({ x: 60, y: 120, w: 96, r: 2 }))
    expect(pile.placeOf(id)).toMatchObject({ x: 60, y: 120, w: 96 })
    settle(pile)
    expect(pile.line()).toHaveLength(78)
    expect(pile.placeOf(id).w).toBeCloseTo(REGION.w, 0)
    expect(inside(pile, REGION.w * 0.2)).toBe(true)
  })

  it('"Choose for me" takes different cards that can be seen', () => {
    const pile = onTable()
    pile.mix()
    settle(pile)
    const seen = pile.order.slice(-20).map((c) => c.id)
    const taken = pile.some(7)
    expect(new Set(taken).size).toBe(7)
    expect(taken.every((id) => seen.includes(id))).toBe(true)
  })
})

describe('without motion', () => {
  it('is at rest at once in every shape, and a finger does not push the cards', () => {
    const pile = onTable({ calm: true })
    for (const shape of ['mix', 'gather', 'spread', 'mix'] as const) {
      pile[shape]()
      expect(pile.step(1 / 60)).toBe(false)
      expect(pile.cards.every((c) => c.x === c.tx && c.y === c.ty)).toBe(true)
    }
    const before = pile.cards.map((c) => c.x)
    expect(swipe(pile, circle(40))).toBeNull()
    expect(pile.cards.map((c) => c.x)).toEqual(before)
    pile.leave()
    expect(pile.shape).toBe('gone')
  })

  it('works the same before a single picture has arrived', () => {
    const pile = new Pile(dice(3))
    pile.lay(REGION)
    pile.mix()
    expect(pile.alive).toBe(false)
    expect(pile.cards.every((c) => c.x === c.tx)).toBe(true)
    const top = pile.order[77]
    expect(swipe(pile, [[top.x, top.y]])).toEqual({ take: top.id })
  })
})

describe('when the screen turns', () => {
  it('keeps the shape and fits it to the new place', () => {
    const lying = pileRegion({ width: 740, height: 360, lying: true }, 150, 350)
    for (const shape of ['mix', 'gather', 'spread'] as const) {
      const pile = onTable()
      pile[shape]()
      settle(pile)
      const was = pile.shape
      pile.lay(lying)
      settle(pile)
      expect(pile.shape).toBe(was)
      expect(pile.cards.every((c) => c.x > 0 && c.x < lying.across + 5)).toBe(true)
      expect(pile.cards.every((c) => c.y > 100 && c.y < 360)).toBe(true)
    }
  })
})

it('leaves over the lower edge and then rests', () => {
  const pile = onTable()
  pile.mix()
  settle(pile)
  pile.leave()
  expect(settle(pile)).toBeLessThan(1.6)
  expect(pile.shape).toBe('gone')
  pile.mix()
  settle(pile)
  expect(ids(pile)).toEqual(ALL)
})
