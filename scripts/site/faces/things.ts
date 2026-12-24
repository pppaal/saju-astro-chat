import type { ThingName } from '@/lib/destiny/twoReports/faceArt'
import { Block, type P } from './block'
import { across, COLOURS, FLOOR, oval } from './look'

const print = (b: Block) => b.svg(COLOURS)

const move = (points: readonly P[], dx: number, dy: number): P[] =>
  points.map((p) => (p.length === 3 ? [p[0] + dx, p[1] + dy, 1] : [p[0] + dx, p[1] + dy]))

/** The red table everything stands on: its far edge, and a few marks of the gouge. */
function table(b: Block, y = 540) {
  b.second([
    [-20, y + 4, 1],
    [200, y - 2],
    [520, y + 3],
    [740, y - 1, 1],
    [740, FLOOR, 1],
    [-20, FLOOR, 1],
  ])
  b.line(
    [
      [-20, y + 4],
      [200, y - 2],
      [520, y + 3],
      [740, y - 1],
    ],
    7.5,
    { from: 1, to: 1 }
  )
  for (const [x, dy, l] of [
    [40, 44, 90],
    [250, 96, 110],
    [560, 52, 100],
    [470, 112, 80],
    [90, 118, 70],
    [640, 100, 60],
  ]) {
    b.line(
      [
        [x, y + dy],
        [x + l * 0.5, y + dy - 3],
        [x + l, y + dy + 1],
      ],
      4.2,
      { from: 0.1, to: 0.1, over: 40 }
    )
  }
}

/** Steam: two soft lines. */
function steam(b: Block, x: number, y: number, tall = 110) {
  b.line(
    [
      [x - 16, y],
      [x - 34, y - tall * 0.3],
      [x - 8, y - tall * 0.62],
      [x - 26, y - tall],
    ],
    7,
    { from: 0.25, to: 0.1, over: 60 }
  )
  b.line(
    [
      [x + 22, y - 6],
      [x + 6, y - tall * 0.34],
      [x + 32, y - tall * 0.66],
      [x + 16, y - tall * 0.92],
    ],
    7,
    { from: 0.25, to: 0.1, over: 60 }
  )
}

/** A cup on its saucer, seen a little from above. `side` is where the handle points. */
function cup(b: Block, x: number, y: number, k: number, kind: 'ink' | 'light', side: 1 | -1) {
  const s = (p: P[]): P[] =>
    p.map((q) =>
      q.length === 3 ? [x + q[0] * k * side, y + q[1] * k, 1] : [x + q[0] * k * side, y + q[1] * k]
    )
  // shadow and saucer
  b.ink(s(oval(24, 16, 168, 30)))
  b.gap(s(oval(0, 0, 160, 30)), 5, true)
  b.light(s(oval(0, 0, 160, 30)))
  b.ring(s(oval(0, 0, 160, 30)), 7)
  b.line(s(oval(0, 0, 118, 20, 20, 165)), 4.5, { from: 0.2, to: 0.2 })
  // handle
  const handle = s([
    [86, -128],
    [134, -142],
    [156, -108],
    [140, -68],
    [92, -46],
  ])
  if (kind === 'ink') {
    b.gap(handle, 40)
    b.line(handle, 25, { from: 1, to: 1 })
  } else {
    b.gap(handle, 40)
    b.line(handle, 31, { from: 1, to: 1 })
    b.cut(handle, 16, { from: 1, to: 1 })
  }
  const body = s([
    [-104, -148, 1],
    [-100, -96],
    [-82, -44],
    [-48, -8],
    [-40, 2, 1],
    [0, 8],
    [40, 2, 1],
    [48, -8],
    [82, -44],
    [100, -96],
    [104, -148, 1],
    [0, -128],
  ])
  b.gap(body, 16, true)
  b[kind](body)
  if (kind === 'light') {
    b.ring(body, 7.5)
    const band = s([
      [-97, -92, 1],
      [-50, -76],
      [0, -71],
      [50, -76],
      [97, -92, 1],
      [87, -58, 1],
      [44, -45],
      [0, -41],
      [-44, -45],
      [-87, -58, 1],
    ])
    b.second(band)
    b.line(band.slice(0, 5), 5.5)
    b.line(band.slice(5), 5.5)
    for (let i = 0; i < 6; i++)
      b.line(
        s([
          [84 - i * 8, -34 + i * 7],
          [70 - i * 8, -26 + i * 7],
          [58 - i * 7, -20 + i * 6],
        ]),
        4,
        { from: 0.9, to: 0.1 }
      )
  } else {
    b.cut(
      s([
        [-82, -116],
        [-76, -72],
        [-54, -30],
      ]),
      8 * k
    )
    b.cut(
      s([
        [-62, -112],
        [-58, -78],
        [-44, -48],
      ]),
      5.5 * k
    )
    b.cut(
      s([
        [84, -104],
        [74, -66],
        [58, -36],
      ]),
      4.5 * k
    )
  }
  const rim = s(oval(0, -148, 104, 25))
  b.gap(rim, 12, true)
  b.light(rim)
  b.ring(rim, 7.5)
  b.ink(s(oval(0, -142, 86, 16)))
  b.cut(s(oval(0, -142, 66, 10, 190, 290)), 4.5)
}

/** The back of a wooden chair behind the table: two posts and three slats. */
function chair(b: Block, x: number, y: number, w: number, h: number) {
  for (const [i, t] of [0.12, 0.38, 0.64].entries()) {
    const top = y - h + h * t
    const half = w - 6
    const slat: P[] = [
      [x - half, top + 6, 1],
      [x, top - 12],
      [x + half, top + 6, 1],
      [x + half, top + 40, 1],
      [x, top + 24],
      [x - half, top + 40, 1],
    ]
    b.ink(slat)
    b.cut(
      [
        [x - half * 0.7, top + 12],
        [x - half * 0.1, top + 2 + i],
        [x + half * 0.5, top + 8],
      ],
      4.5,
      { over: 60 }
    )
  }
  for (const side of [-1, 1]) {
    const post: P[] = [
      [x + side * (w - 16), y + 8, 1],
      [x + side * (w - 14), y - h * 0.5],
      [x + side * (w - 12), y - h + 18, 1],
      [x + side * (w - 15), y - h - 4],
      [x + side * w, y - h - 24],
      [x + side * (w + 15), y - h - 4],
      [x + side * (w + 12), y - h + 18, 1],
      [x + side * (w + 14), y - h * 0.5],
      [x + side * (w + 14), y + 8, 1],
    ]
    b.gap(post, 10, true)
    b.ink(post)
    b.cut(
      [
        [x + side * w - 5, y - h + 24],
        [x + side * w - 6, y - h * 0.5],
        [x + side * w - 5, y - 30],
      ],
      4,
      { over: 90 }
    )
  }
}

/** A lamp that hangs over the table. */
function lamp(b: Block, x: number, y: number) {
  b.line(
    [
      [x, -10],
      [x + 1, y * 0.5],
      [x, y],
    ],
    7,
    { from: 1, to: 1 }
  )
  b.ink([
    [x - 16, y - 8, 1],
    [x + 16, y - 8, 1],
    [x + 20, y + 16, 1],
    [x - 20, y + 16, 1],
  ])
  b.light(oval(x, y + 98, 64, 26))
  b.ring(oval(x, y + 98, 64, 26), 6)
  const shade: P[] = [
    [x - 24, y + 14, 1],
    [x + 24, y + 14, 1],
    [x + 84, y + 40],
    [x + 132, y + 92, 1],
    [x, y + 102],
    [x - 132, y + 92, 1],
    [x - 84, y + 40],
  ]
  b.gap(shade, 12, true)
  b.ink(shade)
  b.cut(
    [
      [x - 96, y + 74],
      [x - 66, y + 44],
      [x - 28, y + 30],
    ],
    6
  )
  b.cut(
    [
      [x - 64, y + 80],
      [x - 46, y + 56],
      [x - 18, y + 42],
    ],
    4.5
  )
}

/** What the first screen shows when no face may be drawn, and the pictures of the parts further down. The key
 * is the file name. */
// prettier-ignore
export const THINGS: Readonly<Record<ThingName, () => string>> = {
  /** A purse and some coins. */
  purse() {
    const b = new Block(251)
    table(b, 470)
    const coin = (x: number, y: number) => {
      b.ink(oval(x + 7, y + 15, 66, 22))
      b.gap(oval(x, y, 64, 21), 5, true)
      b.light(oval(x, y, 64, 21))
      b.ring(oval(x, y, 64, 21), 6)
      b.line(oval(x, y, 42, 12, 150, 330), 3.6, { from: 0.2, to: 0.2 })
    }
    for (let i = 0; i < 5; i++) coin(586 + (i % 2) * 7, 606 - i * 21)
    coin(112, 612)
    b.ink([[150, 604, 1], [500, 598, 1], [540, 616], [480, 636], [200, 638]])
    const bag: P[] = [[196, 330, 1], [156, 420], [140, 510], [166, 590], [240, 622], [330, 628], [420, 620], [492, 588], [516, 508], [500, 418], [460, 330, 1]]
    b.gap(bag, 14, true)
    b.ink(bag)
    b.cut([[204, 378], [180, 450], [184, 540]], 7, { over: 60 })
    b.cut([[236, 384], [218, 446], [220, 506]], 5, { over: 50 })
    b.cut([[452, 384], [470, 450], [466, 530]], 5, { over: 50 })
    b.cut([[186, 566], [250, 594], [330, 600], [412, 592], [472, 564]], 4.5, { over: 60 })
    for (const x of [274, 330, 386]) b.cut([[x, 380], [x - (330 - x) * 0.1, 410], [x - (330 - x) * 0.16, 440]], 4.5)
    const frame: P[] = [[182, 356, 1], [184, 312], [220, 286], [330, 276], [440, 286], [474, 312], [476, 356, 1], [440, 340], [330, 330], [220, 340]]
    b.gap(frame, 14, true)
    b.light(frame)
    b.ring(frame, 7.5)
    for (const x of [306, 354]) {
      b.gap(oval(x, 252, 26), 10, true)
      b.second(oval(x, 252, 26))
      b.ring(oval(x, 252, 26), 7)
      b.cut([[x - 13, 247], [x - 6, 239], [x + 3, 237]], 4)
    }
    return print(b)
  },
  /** An alarm clock and a pile of paper. */
  clock() {
    const b = new Block(257)
    table(b, 520)
    b.ink([[112, 600, 1], [420, 596, 1], [470, 612], [400, 632], [160, 634]])
    // the pile
    b.ink([[470, 600, 1], [680, 596, 1], [700, 614], [650, 632], [480, 634, 1]])
    for (let i = 0; i < 11; i++) {
      const [dx, y] = [[0, 9, -6, 4, 12, -3, 7, -9, 3, 10, -4][i], 606 - i * 27]
      const page: P[] = [[462 + dx, y - 24, 1], [676 + dx, y - 27, 1], [677 + dx, y - 3, 1], [463 + dx, y, 1]]
      b[i === 3 || i === 8 ? 'second' : 'light'](page)
      b.ring(page, 5.5)
      if (i % 2) b.line([[480 + dx, y - 12], [560 + dx, y - 14], [650 + dx, y - 14]], 3, { from: 0.3, to: 0.1 })
    }
    // bells, hammer and feet
    for (const s of [(p: P[]) => p, (p: P[]) => p.map((q): P => (q.length === 3 ? [540 - q[0], q[1], 1] : [540 - q[0], q[1]]))]) {
      const foot = s([[172, 540], [142, 590], [128, 612]])
      b.gap(foot, 34)
      b.line(foot, 20, { from: 1, to: 0.7 })
      const bell = s([[118, 236, 1], [112, 184], [140, 142], [186, 128], [226, 144, 1]])
      b.gap(bell, 12, true)
      b.ink(bell)
      b.cut(s([[136, 206], [140, 176], [168, 154]]), 6)
    }
    b.line([[270, 210], [270, 128]], 12, { from: 1, to: 1 })
    b.ink([[246, 104, 1], [294, 104, 1], [294, 130, 1], [246, 130, 1]])
    const at = (r: number, d: number): P => [270 + Math.sin((d * Math.PI) / 180) * r, 392 - Math.cos((d * Math.PI) / 180) * r]
    b.gap(oval(270, 392, 184), 14, true)
    b.ink(oval(270, 392, 184, 184, 0, 360, 20))
    b.cut(oval(270, 392, 166, 166, 170, 280), 6)
    b.light(oval(270, 392, 146, 146, 0, 360, 20))
    for (let i = 0; i < 12; i++) b.line([at(i % 3 ? 128 : 116, i * 30), at(138, i * 30)], i % 3 ? 5 : 9, { from: 1, to: 1 })
    b.line([at(18, 235), at(72, 55)], 13, { from: 1, to: 0.6 })
    b.line([at(20, 170), at(104, 350)], 9, { from: 1, to: 0.6 })
    b.second(oval(270, 392, 15))
    b.ring(oval(270, 392, 15), 5.5)
    return print(b)
  },
  /** A cup of coffee and an empty chair. */
  friend() {
    const b = new Block(211)
    chair(b, 514, 556, 104, 400)
    table(b, 548)
    cup(b, 268, 598, 1.22, 'ink', -1)
    steam(b, 268, 388, 170)
    return print(b)
  },
  /** Two cups on one table. */
  cups() {
    const b = new Block(223)
    table(b, 500)
    lamp(b, 360, 60)
    cup(b, 202, 590, 0.98, 'ink', -1)
    cup(b, 522, 590, 0.98, 'light', 1)
    steam(b, 204, 416, 150)
    steam(b, 520, 416, 150)
    return print(b)
  },
  /** A letter and a pen on a desk. */
  desk() {
    const b = new Block(227)
    table(b, 96)
    const envelope: P[] = [[72, 252, 1], [420, 192, 1], [470, 410, 1], [108, 476, 1]]
    b.ink(move(envelope, 14, 18))
    b.light(envelope)
    b.ring(envelope, 7.5)
    b.line([[74, 254, 1], [288, 356, 1], [420, 194, 1]], 6.5, { from: 1, to: 1 })
    const sheet: P[] = [[296, 214, 1], [634, 250, 1], [604, 606, 1], [246, 560, 1]]
    b.ink(move(sheet, 14, 16))
    b.gap(sheet, 14, true)
    b.light(sheet)
    b.ring(sheet, 7.5)
    for (let i = 0; i < 7; i++) {
      const t = 0.17 + i * 0.105
      const [ax, ay, bx, by] = [296 - 50 * t, 214 + 346 * t, 634 - 30 * t, 250 + 356 * t]
      const at = (k: number, dy: number): P => [ax + (bx - ax) * k, ay + (by - ay) * k + dy]
      const end = [0.42, 0.88, 0.8, 0.86, 0.72, 0.5, 0][i]
      if (end) b.line([at(0.12, 0), at(0.12 + (end - 0.12) * 0.35, -3), at(0.12 + (end - 0.12) * 0.7, 3), at(end, -1)], 5.4, { from: 0.4, to: 0.2, over: 24 })
    }
    const pen: P[] = [[622, 336, 1], [644, 358, 1], [480, 522, 1], [444, 538, 1], [460, 502, 1]]
    b.gap(pen, 14, true)
    b.ink(pen)
    b.cut([[620, 356], [550, 426], [486, 490]], 5, { over: 60 })
    b.gap([[582, 374], [606, 398]], 6)
    b.gap([[472, 490], [492, 510]], 5)
    return print(b)
  },
  /** A telephone on a table. */
  older() {
    const b = new Block(229)
    table(b, 536)
    b.ink([[150, 612, 1], [600, 604, 1], [640, 634], [560, 650], [180, 652]])
    const body: P[] = [[232, 352, 1], [488, 352, 1], [520, 430], [572, 548], [578, 612, 1], [360, 622], [142, 612, 1], [148, 548], [200, 430]]
    b.gap(body, 14, true)
    b.ink(body)
    // cradle
    for (const s of [(p: P[]) => p, across]) b.ink(s([[236, 356, 1], [232, 304, 1], [262, 300, 1], [282, 356, 1]]))
    // receiver
    const receiver: P[] = [[132, 330, 1], [124, 268], [160, 222], [250, 206], [360, 204], [470, 206], [560, 222], [596, 268], [588, 330, 1], [540, 338], [486, 332, 1], [488, 296], [462, 276], [360, 272], [258, 276], [232, 296], [234, 332, 1], [180, 338]]
    b.gap(receiver, 14, true)
    b.ink(receiver)
    b.cut([[166, 254], [230, 232], [360, 226], [490, 232], [548, 252]], 7, { over: 90 })
    b.cut([[150, 312], [184, 318], [214, 312]], 5)
    b.cut([[506, 312], [540, 318], [570, 312]], 5)
    // dial
    b.light(oval(360, 482, 98, 90))
    b.ring(oval(360, 482, 98, 90), 6)
    for (let i = 0; i < 10; i++) {
      const a = ((i * 30 - 56) * Math.PI) / 180
      b.ink(oval(360 - Math.cos(a) * 68, 482 - Math.sin(a) * 62, 13, 12, 0, 360, 8))
    }
    b.second(oval(360, 482, 34, 31))
    b.ring(oval(360, 482, 34, 31), 5.5)
    b.cut([[190, 560], [206, 500], [236, 430]], 6, { over: 50 })
    b.cut([[212, 580], [222, 532], [246, 470]], 4.5, { over: 50 })
    b.cut([[530, 560], [514, 500], [492, 446]], 5, { over: 50 })
    return print(b)
  },
  /** A phone with a new message, leaning on a cup. */
  newer() {
    const b = new Block(233)
    table(b, 560)
    cup(b, 516, 604, 0.98, 'light', 1)
    steam(b, 520, 430, 140)
    const phone: P[] = [[184, 150, 1], [408, 119, 1], [434, 126], [446, 148, 1], [496, 572, 1], [492, 594], [470, 606, 1], [246, 635, 1], [220, 630], [207, 608, 1], [154, 188, 1], [160, 162]]
    b.ink(move(phone, 20, 14).map((p): P => [p[0], Math.min(652, p[1]), 1]))
    b.gap(phone, 14, true)
    b.ink(phone)
    const screen: P[] = [[182, 192, 1], [410, 160, 1], [460, 560, 1], [234, 590, 1]]
    b.light(screen)
    const on = (x: number, y: number): P => [182 + 228 * x + 52 * y, 192 - 32 * x + 398 * y, 1]
    b.line([on(0.42, 0.06), on(0.58, 0.06)], 7)
    const bubble = (x0: number, x1: number, y0: number, y1: number, tail: 0 | 1): P[] => {
      const c = 0.06
      const p: P[] = [on(x0 + c, y0), on(x1 - c, y0), on(x1, y0 + c * 0.6), on(x1, y1 - c * 0.6), on(x1 - c, y1), on(x0 + c, y1), on(x0, y1 - c * 0.6), on(x0, y0 + c * 0.6)]
      const at = tail ? 5 : 6
      const spike = tail ? [on(x1 - 0.02, y1 + 0.06), on(x1 - 0.2, y1)] : [on(x0 + 0.2, y1), on(x0 + 0.02, y1 + 0.06)]
      return [...p.slice(0, at), ...spike, ...p.slice(at)]
    }
    const first = bubble(0.1, 0.76, 0.14, 0.33, 0)
    b.ink(first)
    b.cut([on(0.2, 0.2), on(0.64, 0.2)], 7, { from: 0.7, to: 0.4 })
    b.cut([on(0.2, 0.265), on(0.48, 0.265)], 7, { from: 0.7, to: 0.4 })
    const second = bubble(0.26, 0.9, 0.45, 0.72, 1)
    b.second(second)
    b.ring(second, 6.5)
    b.line([on(0.36, 0.52), on(0.8, 0.52)], 6.5)
    b.line([on(0.36, 0.585), on(0.76, 0.585)], 6.5)
    b.line([on(0.36, 0.65), on(0.58, 0.65)], 6.5)
    return print(b)
  },
  /** An open door. */
  nobody() {
    const b = new Block(239)
    // floor
    b.second([[-20, 560, 1], [740, 556, 1], [740, FLOOR, 1], [-20, FLOOR, 1]])
    // the wall round the door
    b.ink([[158, 84, 1], [562, 80, 1], [566, 562, 1], [154, 564, 1]])
    b.gap([[186, 566, 1], [188, 112, 1], [536, 110, 1], [538, 566, 1]], 5)
    b.light([[214, 138, 1], [508, 136, 1], [512, 562, 1], [210, 564, 1]])
    // light on the floor
    b.light([[212, 562, 1], [512, 560, 1], [640, FLOOR, 1], [214, FLOOR, 1]])
    b.line([[512, 560], [570, 626], [636, FLOOR]], 6, { from: 1, to: 1 })
    b.line([[212, 562], [512, 560]], 6)
    // the door, open towards us
    const door: P[] = [[212, 138, 1], [96, 96, 1], [92, 640, 1], [210, 564, 1]]
    b.gap(door, 14, true)
    b.second(door)
    b.ring(door, 8)
    for (const [y0, y1] of [[0.12, 0.46], [0.56, 0.9]]) {
      const on = (x: number, y: number): P => [100 + 108 * x, 104 + 38 * x + y * (528 - 108 * x), 1]
      const panel = [on(0.22, y0), on(0.8, y0), on(0.8, y1), on(0.22, y1)]
      b.ring(panel, 5.5)
    }
    b.gap(oval(118, 392, 11, 13, 0, 360, 8), 8, true)
    b.ink(oval(118, 392, 11, 13, 0, 360, 8))
    // a plant beside it
    const leaf = (x: number, y: number, tx: number, ty: number, w: number) => {
      const [dx, dy] = [tx - x, ty - y]
      const n = Math.hypot(dx, dy)
      const [nx, ny] = [(-dy / n) * w, (dx / n) * w]
      const shape: P[] = [[x, y, 1], [x + dx * 0.45 + nx, y + dy * 0.45 + ny], [tx, ty, 1], [x + dx * 0.45 - nx, y + dy * 0.45 - ny]]
      b.gap(shape, 7, true)
      b.ink(shape)
      b.cut([[x + dx * 0.15, y + dy * 0.15], [x + dx * 0.5, y + dy * 0.5], [x + dx * 0.88, y + dy * 0.88]], 4.5)
    }
    leaf(632, 520, 560, 420, 22)
    leaf(632, 520, 706, 412, 22)
    leaf(632, 524, 536, 484, 18)
    leaf(632, 524, 724, 486, 18)
    leaf(632, 520, 634, 366, 25)
    const pot: P[] = [[582, 514, 1], [684, 512, 1], [670, 616, 1], [598, 618, 1]]
    b.ink([[590, 612, 1], [700, 606], [712, 622], [690, 632], [600, 628, 1]])
    b.gap(pot, 14, true)
    b.light(pot)
    b.ring(pot, 7.5)
    b.line([[586, 542], [634, 546], [680, 540]], 6)
    return print(b)
  },
  /** A dog on a leash. */
  self() {
    const b = new Block(241)
    b.second([[-20, 574, 1], [260, 568], [740, 572, 1], [740, FLOOR, 1], [-20, FLOOR, 1]])
    b.line([[-20, 574], [260, 568], [740, 572]], 7.5, { from: 1, to: 1 })
    for (const [x, y, l] of [[30, 606, 90], [90, 652, 70], [610, 604, 80], [560, 660, 110]]) b.line([[x, y], [x + l / 2, y - 3], [x + l, y + 1]], 4.2, { from: 0.1, to: 0.1, over: 40 })
    b.ink([[236, 640], [420, 634], [600, 640], [640, 650], [480, 664], [250, 660]])
    const tail: P[] = [[500, 600, 1], [560, 612], [606, 580], [612, 524], [592, 486, 1], [582, 530], [556, 566], [508, 566, 1]]
    b.gap(tail, 14, true)
    b.ink(tail)
    const dog: P[] = [
      [172, 236], [180, 214], [214, 204], [246, 196], [262, 168], [288, 140], [326, 128], [370, 140], [402, 184], [416, 250], [444, 318], [490, 400], [522, 496], [528, 586], [506, 636], [440, 648], [322, 650, 1], [312, 632], [334, 616], [366, 606], [350, 556], [334, 512, 1], [324, 570], [316, 616], [314, 650, 1], [222, 650, 1], [220, 630], [250, 614], [256, 540], [250, 456], [236, 386], [246, 326], [272, 300], [248, 290], [212, 288], [184, 276], [172, 256],
    ]
    b.gap(dog, 14, true)
    b.ink(dog)
    // mouth, eye, nose
    b.cut([[186, 250], [200, 262], [232, 262], [260, 244]], 5, { from: 0.5, to: 0.3 })
    const nose: P[] = [[160, 222], [170, 206], [190, 204], [200, 216], [190, 234], [170, 238]]
    b.gap(nose, 9, true)
    b.ink(nose)
    b.cut([[172, 216], [180, 211], [188, 212]], 4)
    b.light([[258, 206], [268, 196], [282, 196], [288, 206], [274, 212]])
    b.ink(oval(273, 204, 7, 7.5, 0, 360, 8))
    b.cut([[256, 184], [270, 176], [286, 180]], 4.5)
    // ear
    const ear: P[] = [[322, 152, 1], [360, 160], [388, 206], [390, 262], [368, 302], [342, 286], [332, 236], [318, 192]]
    b.gap(ear, 9, true)
    b.ink(ear)
    b.cut([[346, 184], [364, 222], [368, 270]], 5.5)
    b.cut([[336, 196], [348, 232], [352, 262]], 4)
    // collar with its tag, and the leash
    const collar: P[] = [[262, 292, 1], [300, 318], [356, 322], [418, 288, 1], [428, 316, 1], [366, 352], [298, 348], [248, 322, 1]]
    b.gap(collar, 8, true)
    b.second(collar)
    b.light(oval(276, 356, 17, 18, 0, 360, 10))
    b.ring(oval(276, 356, 17, 18, 0, 360, 10), 5.5)
    b.gap([[424, 304], [520, 330], [630, 250], [740, 120]], 20)
    b.line([[416, 304], [520, 330], [630, 250], [740, 120]], 9, { from: 1, to: 1 })
    // fur and the hind leg
    b.cut([[274, 396], [284, 440], [282, 492]], 6)
    b.cut([[300, 392], [310, 424], [312, 462]], 5)
    b.cut([[372, 604], [392, 540], [440, 500], [488, 516]], 6.5)
    b.cut([[428, 372], [456, 418], [476, 462]], 5)
    b.cut([[404, 396], [428, 434], [440, 466]], 4.5)
    b.cut([[238, 632], [240, 642], [240, 650]], 4)
    b.cut([[262, 632], [264, 642], [264, 650]], 4)
    return print(b)
  },
}
