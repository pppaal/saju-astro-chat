// src/components/tarot/table/feel.ts
//
// 손에 닿는 느낌: 소리 · 떨림 · 움직임. 소리와 움직임은 메뉴에서 고른다.
//  - 소리는 켜 달라고 한 사람에게만 난다. 소리 파일은 없고, 종이 스치는 소리를 그 자리에서 만든다.
//  - 움직임은 고르기 전에는 휴대폰 설정을 따른다.
// 고른 것은 이 탭에만 남는다(sessionStorage). 로그인하고 돌아와도, 오늘의 카드로 건너가도 그대로다.

import { useSyncExternalStore } from 'react'
import { useMedia } from './useMedia'

interface Feel {
  readonly sound: boolean
  /** null = 고른 적이 없다. */
  readonly calm: boolean | null
}

/** 종이가 미끄러진다 · 넘어간다 · 쓸린다 · 잉크가 번진다 · 눌러 찍힌다 · 도장. [초, 높이(Hz), 크기] */
const NOISES = {
  slide: [0.16, 2600, 0.05],
  flip: [0.2, 1500, 0.1],
  stir: [0.1, 2100, 0.03],
  ink: [0.5, 4200, 0.012],
  press: [0.16, 190, 0.5],
  stamp: [0.22, 120, 0.9],
} as const

const KEY = 'tarot:feel'
const LESS_MOTION = '(prefers-reduced-motion: reduce)'
const UNTOUCHED: Feel = { sound: false, calm: null }

let feel: Feel | null = null
const listeners = new Set<() => void>()

function read(): Feel {
  if (feel) return feel
  feel = UNTOUCHED
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (kept && typeof kept === 'object') {
      const { sound, calm } = kept as Record<string, unknown>
      feel = { sound: sound === true, calm: typeof calm === 'boolean' ? calm : null }
    }
  } catch {
    // 저장소를 못 쓰는 브라우저: 이 페이지에서만 기억한다.
  }
  return feel
}

export function setFeel(change: Partial<Feel>): void {
  feel = { ...read(), ...change }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(feel))
  } catch {
    // 위와 같다.
  }
  listeners.forEach((tell) => tell())
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export const useSound = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => read().sound,
    () => false
  )

/** 움직임을 줄일까. */
export function useCalm(): boolean {
  const phone = useMedia(LESS_MOTION)
  const own = useSyncExternalStore(
    subscribe,
    () => read().calm,
    () => null
  )
  return own ?? phone
}

let audio: AudioContext | null = null

export function play(kind: keyof typeof NOISES): void {
  if (!read().sound) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
    const [seconds, hertz, loud] = NOISES[kind]
    const length = Math.floor(audio.sampleRate * seconds)
    const noise = audio.createBuffer(1, length, audio.sampleRate)
    const wave = noise.getChannelData(0)
    for (let i = 0; i < length; i++) wave[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.2
    const source = audio.createBufferSource()
    source.buffer = noise
    const filter = audio.createBiquadFilter()
    filter.type = hertz < 400 ? 'lowpass' : 'bandpass'
    filter.frequency.value = hertz
    filter.Q.value = 0.7
    const gain = audio.createGain()
    gain.gain.value = loud
    source.connect(filter).connect(gain).connect(audio.destination)
    source.start()
  } catch {
    // 소리를 못 내는 기기에서도 나머지는 그대로다.
  }
}

/** 손끝의 짧은 떨림. 되는 전화에서만, 움직임을 줄인 사람에게는 없다. */
export function buzz(ms: number): void {
  if (read().calm ?? window.matchMedia?.(LESS_MOTION).matches) return
  try {
    navigator.vibrate?.(ms)
  } catch {
    // 막아 둔 브라우저도 있다.
  }
}
