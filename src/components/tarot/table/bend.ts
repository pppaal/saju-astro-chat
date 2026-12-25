// src/components/tarot/table/bend.ts
//
// 카드를 모서리부터 넘길 때 종이가 휘는 모양과, 손가락이 카드를 얼마나 들었는지의 계산.
// 화면을 모르는 순수 함수뿐이다. 그리는 일은 BendCard.tsx 가 한다.

/** 종이를 세로로 자른 가는 띠의 수. 띠마다 조금씩 더 말려 올라간다. */
export const STRIPS = 76
/** 한 번에 휘는 부분의 넓이(카드 전체 = 1). */
const CREASE = 0.52
/** 모서리부터 들리도록 처음에 기울여 자르는 각도(라디안). 넘어갈수록 0 이 된다. */
const SLANT = 0.6

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export interface Strip {
  /** 화면에서의 왼쪽 끝과 폭. */
  readonly left: number
  readonly width: number
  /** 원근 때문에 커진 만큼. */
  readonly zoom: number
  /** true 면 뒷면이 보이는 띠, false 면 넘어와 앞면이 보이는 띠. */
  readonly back: boolean
  /** 원래 그림에서 이 띠가 시작하는 곳(가운데 = 0). */
  readonly from: number
  /** 드리운 그늘과 빛(0..1). */
  readonly shade: number
  readonly shine: number
}

export interface Bend {
  /** 띠를 자르는 방향. */
  readonly slant: number
  /** 기울여 잰 카드의 반너비와 반높이. */
  readonly halfWidth: number
  readonly halfHeight: number
  /** 띠 하나의 폭(그림에서). */
  readonly step: number
  readonly strips: readonly Strip[]
  /** 화면에서 카드가 차지하는 왼쪽 끝과 오른쪽 끝. */
  readonly left: number
  readonly right: number
  /** 가장 높이 뜬 곳의 높이. 0 이면 상에 붙어 있다. */
  readonly rise: number
}

/** 0 = 엎어져 있다 · 1 = 다 넘어갔다. w · h 는 카드 크기. */
export function bendOf(amount: number, w: number, h: number): Bend {
  const v = clamp(amount, 0, 1)
  const slant = SLANT * Math.pow(1 - v, 1.25)
  const co = Math.cos(slant)
  const si = Math.sin(slant)
  const halfWidth = (w * co + h * si) / 2
  const halfHeight = (w * si + h * co) / 2
  const step = (2 * halfWidth) / STRIPS
  /** 여기까지는 아직 상에 붙어 있다(0..1). */
  const flat = 1 - v * (1 + CREASE)
  const eye = h * 2.4

  // 띠를 차례로 이어 붙이며 어디까지 올라갔는지 잰다.
  const bent: Array<{ x0: number; x1: number; z0: number; z1: number; tilt: number; at: number }> =
    []
  let x = 0
  let z = 0
  let middle = 0
  let rise = 0
  for (let i = 0; i < STRIPS; i++) {
    const at = (i + 0.5) / STRIPS
    const u = clamp((at - flat) / CREASE, 0, 1)
    const tilt = Math.PI * (u * u * (3 - 2 * u) * 0.5 + u * 0.5)
    const next = { x: x + step * Math.cos(tilt), z: z + step * Math.sin(tilt) }
    bent.push({ x0: x, x1: next.x, z0: z, z1: next.z, tilt, at })
    x = next.x
    z = next.z
    if (i === STRIPS / 2 - 1) middle = x
    rise = Math.max(rise, z)
  }

  let left = 0
  let right = 0
  const strips = bent.map(({ x0, x1, z0, z1, tilt, at }, i): Strip => {
    const back = tilt < Math.PI / 2
    const near = eye / (eye - z0)
    const far = eye / (eye - z1)
    const a = (x0 - middle) * near
    const b = (x1 - middle) * far
    const start = -halfWidth + i * step
    let shade = (back ? 0.44 : 0.36) * Math.pow(Math.max(0, Math.sin(tilt)), 1.15)
    // 들린 부분이 아직 붙어 있는 쪽에 드리우는 그늘
    if (back && v > 0.005 && at < flat) {
      shade += 0.3 * Math.exp(-(flat - at) / 0.09) * Math.min(1, rise / (w * 0.22))
    }
    const strip = {
      left: Math.min(a, b),
      width: Math.abs(b - a),
      zoom: (near + far) / 2,
      back,
      from: back ? start : -(start + step),
      shade,
      shine: back && tilt > 0.02 && tilt < 1.1 ? 0.16 * Math.sin(tilt * 2.85) : 0,
    }
    left = Math.min(left, strip.left)
    right = Math.max(right, strip.left + strip.width)
    return strip
  })
  return { slant, halfWidth, halfHeight, step, strips, left, right, rise }
}

// ── 손가락 ────────────────────────────────────────────────────────────────────

/** 이만큼은 움직여야 들어 올린 것으로 본다(px). 그보다 작으면 톡 누른 것이다. */
const TAP_REACH = 8
/** 이 값을 넘겨 놓으면 넘어간다. */
const ENOUGH = 0.36
/** 손을 떼기 전까지는 끝까지 넘어가지 않는다. */
const HELD_MOST = 0.96

/** 어느 쪽 모서리가 들리는가. 왼쪽으로 끌면 오른쪽 모서리(1), 오른쪽으로 끌면 왼쪽 모서리(-1). */
export const sideOf = (dx: number): 1 | -1 => (dx < 0 ? 1 : -1)

/** 끌고 있는 동안 얼마나 들렸는가. from = 잡았을 때 이미 들려 있던 만큼. */
export function liftOf(from: number, dx: number, dy: number, side: 1 | -1, w: number): number {
  const along = Math.max(0, -dx * side) + Math.max(0, -dy) * 0.55
  return Math.min(HELD_MOST, from + along / (w * 1.2))
}

export interface LetGo {
  /** 가장 멀리 움직인 거리(px). */
  readonly moved: number
  readonly lifted: number
  /** 옆으로 움직이던 빠르기(px/ms). */
  readonly speed: number
}

/** 손을 뗐을 때: 톡 눌렀다 · 넘어간다 · 도로 내려앉는다. */
export function letGo({ moved, lifted, speed }: LetGo): 'tap' | 'over' | 'back' {
  if (moved < TAP_REACH) return 'tap'
  return lifted > ENOUGH || (speed > 0.7 && lifted > 0.12) ? 'over' : 'back'
}

// ── 빠르기 ────────────────────────────────────────────────────────────────────

export const easeInOut = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

/** 이미 많이 들린 카드는 힘을 받아 떨어지듯 넘어간다. */
export const easeFall = (t: number): number => 1 - Math.pow(1 - t, 2.4)

/** 지금 들린 데서 끝까지 넘어가는 데 걸리는 시간(ms). */
export const fallMs = (lifted: number): number => 420 + 620 * (1 - lifted)
