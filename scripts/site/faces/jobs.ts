// Work clothes and tools for the bought report, where the job of the person is told. They are laid over
// the portrait like the small things in ./props, and they fit all twelve.
import type { JobThing } from '@/lib/destiny/twoReports/faceArt'
import type { Block, P } from './block'
import { flip, FLOOR, oval, piece, pocket } from './look'
import type { Draw } from './props'

/** A work apron with a bib, two straps and a pocket; the tool looks out of the pocket. */
function apron(b: Block, tool?: Draw) {
  const strap: P[] = [
    [264, 606, 1],
    [238, 520, 1],
    [260, 510, 1],
    [288, 604, 1],
  ]
  for (const s of [strap, flip(strap, 360)]) piece(b, s, 'light', 6)
  const bib: P[] = [
    [250, 596, 1],
    [360, 604],
    [470, 596, 1],
    [482, 650],
    [516, FLOOR, 1],
    [204, FLOOR, 1],
    [238, 650],
  ]
  piece(b, bib, 'light', 7)
  b.line(
    [
      [260, 612],
      [360, 620],
      [460, 612],
    ],
    3.6,
    { from: 0.6, to: 0.6 }
  )
  tool?.(b)
  const bag: P[] = [
    [374, 652, 1],
    [456, 650, 1],
    [462, FLOOR, 1],
    [374, FLOOR, 1],
  ]
  piece(b, bag, 'second', 6)
  b.line(
    [
      [375, 665],
      [457, 663],
    ],
    4,
    { from: 1, to: 1 }
  )
}

/** A strap round the neck: two lines that meet over the chest. */
function strap(b: Block, to: P, width = 11) {
  for (const side of [1, -1] as const) {
    const line: P[] = [
      [360 + side * 86, 514],
      [360 + side * 58, 566],
      [to[0] + side * 6, to[1]],
    ]
    b.gap(line, width + 11)
    b.line(line, width, { from: 1, to: 1 })
  }
}

// prettier-ignore
export const JOB_THINGS: Readonly<Record<JobThing, Draw>> = {
  lanyard(b) {
    strap(b, [360, 582])
    const card: P[] = [[312, 582, 1], [406, 580, 1], [409, 698, 1], [313, 700, 1]]
    piece(b, card, 'light', 7)
    b.ink([[340, 590, 1], [378, 589, 1], [378, 598, 1], [340, 599, 1]])
    b.ink(oval(360, 621, 12, 13))
    b.ink([[333, 664, 1], [339, 645], [360, 637], [381, 644], [387, 663, 1]])
    b.line([[332, 678], [388, 676]], 5)
  },
  stethoscope(b) {
    const tube = (line: P[], w = 10) => {
      b.gap(line, w + 11)
      b.line(line, w, { from: 1, to: 1 })
    }
    tube([[448, 512], [440, 566], [418, 610], [420, 640]])
    tube([[272, 512], [280, 570], [300, 612]])
    tube([[300, 612], [286, 640], [284, 672]], 7)
    tube([[300, 612], [318, 638], [322, 670]], 7)
    for (const x of [284, 322]) piece(b, oval(x, 676, 8, 9, 0, 360, 8), 'ink')
    piece(b, oval(422, 656, 27), 'light', 8)
    b.second(oval(422, 656, 13))
    b.ring(oval(422, 656, 13), 5)
  },
  headphones(b) {
    const band: P[] = [[276, 536], [300, 582], [360, 600], [420, 582], [444, 536]]
    b.gap(band, 26)
    b.line(band, 14, { from: 1, to: 1 })
    for (const side of [1, -1] as const) {
      const s = (p: P[]) => (side === 1 ? p : flip(p, 360))
      piece(b, s([[432, 486], [462, 478], [482, 506], [482, 552], [462, 576], [434, 566], [424, 526]]), 'ink')
      piece(b, s([[430, 494], [446, 498], [450, 528], [444, 560], [428, 560], [420, 526]]), 'second', 5)
      b.cut(s([[464, 496], [470, 526], [464, 556]]), 5)
    }
  },
  shield(b) {
    const plate: P[] = [[508, 580, 1], [528, 584], [548, 570, 1], [568, 584], [588, 580, 1], [592, 624], [574, 654], [548, 670, 1], [522, 654], [504, 624]]
    piece(b, plate, 'light', 7)
    b.second([[548, 590, 1], [564, 610], [570, 630], [558, 648], [548, 651], [538, 648], [526, 632], [534, 614], [540, 622, 1]])
    b.ring([[548, 590, 1], [564, 610], [570, 630], [558, 648], [548, 651], [538, 648], [526, 632], [534, 614], [540, 622, 1]], 4.6)
  },
  wrench(b) {
    const w: P[] = [[540, 668, 1], [540, 604], [520, 590], [514, 566], [524, 546, 1], [532, 572, 1], [554, 570, 1], [560, 543, 1], [574, 562], [570, 588], [558, 602], [560, 668, 1]]
    b.gap(w, 16, true)
    b.ink(w)
    b.cut([[550, 604], [551, 628]], 4)
    pocket(b)
  },
  tape(b) {
    for (const side of [1, -1] as const) {
      const s = (p: P[]) => (side === 1 ? p : flip(p, 360))
      piece(b, s([[436, 512, 1], [462, 520, 1], [470, 590], [464, side === 1 ? 690 : FLOOR, 1], [436, side === 1 ? 692 : FLOOR, 1], [442, 590]]), 'light', 6)
      for (let i = 0; i < 9; i++) {
        const y = 536 + i * 18
        b.line(s([[446, y], [i % 3 ? 454 : 461, y - 0.5]]), 4, { from: 1, to: 1 })
      }
    }
  },
  apron: (b) => apron(b),
  spoon: (b) =>
    apron(b, () => {
      piece(b, [[404, 664, 1], [408, 612], [396, 594], [402, 566], [418, 560], [433, 568], [436, 594], [424, 612], [424, 664, 1]], 'ink')
      b.cut([[408, 578], [410, 592], [416, 600]], 4)
    }),
  whisk: (b) =>
    apron(b, () => {
      b.gap([[416, 596], [416, 560]], 66)
      const handle: P[] = [[406, 664, 1], [408, 616, 1], [426, 616, 1], [428, 664, 1]]
      b.ink(handle)
      for (const w of [27, 15]) b.line([[412, 618], [416 - w, 584], [417, 542], [416 + w, 584], [422, 618]], 5, { from: 1, to: 1 })
      b.line([[417, 616], [417, 544]], 4.6, { from: 1, to: 1 })
    }),
  scissors: (b) =>
    apron(b, () => {
      for (const side of [1, -1] as const) {
        const s = (p: P[]) => (side === 1 ? p : flip(p, 416))
        piece(b, s([[410, 640, 1], [418, 606], [430, 616], [426, 664, 1], [410, 664, 1]]), 'ink')
        b.gap(s(oval(434, 586, 17, 21)), 22, true)
        b.ring(s(oval(434, 586, 17, 21)), 10)
      }
    }),
  ruler: (b) =>
    apron(b, () => {
      piece(b, [[392, 664, 1], [388, 556, 1], [414, 554, 1], [418, 664, 1]], 'light', 6)
      for (let i = 0; i < 5; i++) b.line([[391, 570 + i * 16], [i % 2 ? 399 : 405, 569.5 + i * 16]], 4, { from: 1, to: 1 })
      piece(b, [[426, 664, 1], [428, 584, 1], [437, 560, 1], [446, 583, 1], [446, 664, 1]], 'ink')
      b.light([[433, 576, 1], [437, 564, 1], [441, 576, 1]])
    }),
  trowel: (b) =>
    apron(b, () => {
      const stem: P[] = [[440, 664], [444, 620], [446, 580]]
      b.gap(stem, 16)
      b.line(stem, 6, { from: 1, to: 1 })
      piece(b, [[446, 612, 1], [456, 584], [484, 572, 1], [478, 600]], 'ink')
      piece(b, [[446, 590, 1], [430, 568], [444, 534, 1], [462, 562]], 'ink')
      b.cut([[454, 604], [466, 590], [476, 582]], 4)
      b.cut([[446, 580], [446, 564], [445, 550]], 4)
      piece(b, [[396, 520, 1], [372, 556], [370, 590], [384, 610, 1], [408, 610, 1], [422, 590], [420, 556]], 'light', 6)
      b.line([[396, 542], [396, 596]], 4.4)
      piece(b, [[389, 612, 1], [403, 612, 1], [406, 664, 1], [386, 664, 1]], 'ink')
    }),
  brush: (b) =>
    apron(b, () => {
      piece(b, [[396, 664, 1], [399, 604, 1], [410, 604, 1], [413, 664, 1]], 'light', 5)
      piece(b, [[395, 606, 1], [392, 582], [404, 550, 1], [417, 582], [414, 606, 1]], 'ink')
      b.cut([[404, 566], [402, 584], [403, 598]], 4)
      piece(b, [[428, 664, 1], [426, 580, 1], [444, 578, 1], [446, 664, 1]], 'ink')
      b.gap([[424, 598], [447, 596]], 6)
    }),
}
