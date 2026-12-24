import type { PropName } from '@/lib/destiny/twoReports/faceArt'
import { Block, type P } from './block'
import { COLOURS, oval } from './look'

// Small things on the chest of a portrait, all at the same spot, so each fits each of the twelve.
// They are laid over the face as a second picture of the same size.

/** The pocket the thing looks out of. Drawn last, so it covers the lower end. */
function pocket(b: Block) {
  const p: P[] = [
    [488, 634, 1],
    [604, 628, 1],
    [608, 706, 1],
    [488, 706, 1],
  ]
  b.gap(p, 12, true)
  b.second(p)
  b.ring(p, 7)
  b.line(
    [
      [489, 651],
      [548, 647],
      [605, 645],
    ],
    5,
    { from: 1, to: 1 }
  )
}
const piece = (b: Block, shape: readonly P[], kind: 'light' | 'second' | 'ink', line = 6.5) => {
  b.gap(shape, kind === 'ink' ? 11 : 11 + line, true)
  b[kind](shape)
  if (kind !== 'ink') b.ring(shape, line)
}

type Draw = (b: Block) => void

// prettier-ignore
const DRAW: Readonly<Record<PropName, Draw>> = {
  nametag(b) {
    const card: P[] = [[484, 586, 1], [606, 578, 1], [610, 654, 1], [488, 662, 1]]
    piece(b, card, 'light', 7)
    b.second([[484, 586, 1], [606, 578, 1], [608, 604, 1], [485, 612, 1]])
    b.ring(card, 7)
    b.line([[486, 612], [608, 604]], 5, { from: 1, to: 1 })
    b.line([[504, 631], [544, 626], [592, 625]], 6)
    b.line([[506, 646], [558, 642]], 5)
  },
  pass(b) {
    const card: P[] = [[508, 572, 1], [588, 568, 1], [592, 668, 1], [512, 672, 1]]
    piece(b, card, 'light', 7)
    b.ink([[532, 580, 1], [566, 578, 1], [566, 586, 1], [532, 588, 1]])
    b.ink(oval(550, 608, 11, 12))
    b.ink([[528, 643, 1], [533, 627], [550, 621], [567, 626], [575, 641, 1]])
    b.line([[526, 656], [575, 653]], 5)
  },
  pen(b) {
    piece(b, [[528, 572, 1], [548, 570, 1], [552, 660, 1], [530, 660, 1]], 'ink')
    b.cut([[536, 580], [537, 602], [538, 624]], 4)
    pocket(b)
    b.gap([[540, 584, 1], [560, 584, 1], [561, 668, 1]], 14)
    b.line([[542, 584, 1], [560, 584, 1], [561, 666]], 6, { from: 1, to: 0.6 })
  },
  list(b) {
    piece(b, [[502, 570, 1], [586, 562, 1], [590, 660, 1], [506, 660, 1]], 'light')
    for (const y of [586, 607]) {
      b.line([[514, y], [520, y + 7], [531, y - 8]], 5, { from: 0.8, to: 0.4 })
      b.line([[541, y + 1], [574, y - 2]], 5)
    }
    b.line([[541, 628], [574, 625]], 5)
    pocket(b)
  },
  fork(b) {
    // one outline with three gaps, so the four tines stay clear of each other when it is small
    const fork: P[] = [[516, 562, 1], [525, 561, 1], [527, 592, 1], [533, 592, 1], [533, 560, 1], [542, 560, 1], [543, 592, 1], [549, 592, 1], [550, 559, 1], [559, 559, 1], [559, 591, 1], [565, 591, 1], [567, 558, 1], [576, 558, 1], [577, 594], [569, 612], [554, 619, 1], [558, 664, 1], [540, 664, 1], [541, 620, 1], [526, 614], [517, 596]]
    b.gap(fork, 20, true)
    b.paper([[520, 566, 1], [572, 563, 1], [572, 600, 1], [522, 600, 1]])
    b.ink(fork)
    pocket(b)
  },
  ticket(b) {
    piece(b, [[504, 590, 1], [582, 566, 1], [604, 640, 1], [526, 662, 1]], 'light')
    b.line([[528, 583], [546, 640]], 4.6, { from: 1, to: 1 })
    b.line([[546, 592], [578, 582]], 6)
    b.line([[552, 610], [578, 602]], 5)
    pocket(b)
  },
  flower(b) {
    const [x, y] = [546, 610]
    const stem: P[] = [[x + 2, y + 20], [x + 6, y + 44], [x + 1, y + 64]]
    b.gap(stem, 18)
    b.line(stem, 7)
    for (const [dx, dy] of [[-28, 50], [32, 46]] as const) {
      piece(b, [[x + 5, y + 54, 1], [x + dx * 0.7, y + dy - 12], [x + dx * 1.3, y + dy - 6, 1], [x + dx * 0.7, y + dy + 8]], 'ink')
    }
    const petals: P[] = Array.from({ length: 24 }, (_, i): P => {
      const a = (i / 24) * Math.PI * 2
      const r = i % 4 === 0 ? 23 : i % 4 === 2 ? 40 : 36
      const q: [number, number] = [x + Math.cos(a) * r, y + Math.sin(a) * r]
      return i % 4 === 0 ? [q[0], q[1], 1] : q
    })
    piece(b, petals, 'light')
    b.second(oval(x, y, 12))
    b.ring(oval(x, y, 12), 5.5)
    for (let i = 0; i < 6; i++) {
      const a = ((i * 60 + 30) * Math.PI) / 180
      b.line([[x + Math.cos(a) * 18, y + Math.sin(a) * 18], [x + Math.cos(a) * 29, y + Math.sin(a) * 29]], 3.6)
    }
  },
  map(b) {
    piece(b, [[498, 580, 1], [523, 568, 1], [548, 582, 1], [573, 568, 1], [597, 580, 1], [596, 660, 1], [500, 660, 1]], 'light')
    for (const [x, y] of [[523, 570], [548, 584], [573, 570]]) b.line([[x, y], [x + 0.5, 636]], 4.4, { from: 1, to: 1 })
    b.line([[506, 618], [518, 602], [536, 607], [546, 600]], 4, { from: 0.8, to: 0.8 })
    b.second(oval(560, 598, 7))
    pocket(b)
  },
  pin(b) {
    piece(b, oval(548, 614, 34), 'light', 7)
    b.ink(oval(536, 604, 4.6, 6, 0, 360, 8))
    b.ink(oval(560, 603, 4.6, 6, 0, 360, 8))
    b.line([[528, 618], [537, 630], [550, 634], [562, 629], [569, 616]], 5.5, { from: 0.6, to: 0.6 })
  },
  book(b) {
    piece(b, [[508, 572, 1], [584, 566, 1], [588, 660, 1], [512, 660, 1]], 'ink')
    b.light([[584, 572, 1], [595, 577, 1], [598, 660, 1], [588, 660, 1]])
    b.line([[595, 577], [598, 640]], 5, { from: 1, to: 1 })
    b.light([[526, 586, 1], [566, 583, 1], [567, 606, 1], [527, 609, 1]])
    b.line([[534, 598], [559, 596]], 4.6)
    b.second([[546, 548, 1], [558, 547, 1], [558, 570, 1], [546, 571, 1]])
    b.ring([[546, 548, 1], [558, 547, 1], [558, 570, 1], [546, 571, 1]], 4.6)
    pocket(b)
  },
  handkerchief(b) {
    piece(b, [[500, 660, 1], [504, 606], [519, 576, 1], [536, 610, 1], [551, 566, 1], [566, 608, 1], [586, 582, 1], [594, 660, 1]], 'light')
    b.line([[536, 612], [534, 634]], 4.4)
    b.line([[566, 610], [564, 632]], 4.4)
    pocket(b)
  },
  phone(b) {
    piece(b, [[512, 570, 1], [570, 564, 1], [579, 572, 1], [586, 660, 1], [518, 660, 1], [505, 579, 1]], 'ink')
    b.light([[517, 588, 1], [570, 582, 1], [576, 660, 1], [524, 660, 1]])
    b.second(oval(546, 607, 9))
    b.ring(oval(546, 607, 9), 4)
    pocket(b)
  },
}

/** The thing alone on nothing, to lay over a portrait. */
export function propSvg(name: PropName): string {
  const b = new Block(300, 1.2)
  DRAW[name](b)
  return b.svg(COLOURS, { ground: false })
}
