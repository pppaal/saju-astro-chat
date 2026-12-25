'use client'

/**
 * 대기 화면(loading.tsx)은 링크를 누른 사람에게만 — 주소로 바로 들어온 사람에게는 페이지의 첫 화면을.
 *
 * Next 는 loading.tsx 로 페이지 전체를 감싼다. 그래서 주소로 바로 들어온 사람에게도 대기 화면이 먼저 나가고,
 * 진짜 첫 화면은 0.3초 넘게 뒤에 바뀐다(React 는 화면을 갈아 끼우는 일을 0.3초에 한 번으로 묶는다). 첫 화면은
 * 대개 몇 ms 뒤면 준비되므로, 서버에서 그릴 때만 그 몇 ms 동안 대기 화면을 붙잡아 둔다:
 *
 *  - FirstScreenGate(layout.tsx): 요청마다 문 하나, 닫힌 채로 시작한다.
 *  - HoldForFirstScreen(loading.tsx): 문이 열릴 때까지 대기 화면을 붙잡는다. 열리면 아예 그리지 않는다.
 *  - FirstScreenReady(각 화면): 첫 화면을 그렸으면 문을 연다.
 *
 * 열린 뒤에 대기 화면을 그리지 않는 까닭: React 는 껍데기(대기 화면 포함)와 첫 화면을 더해 12.8KB 를 넘으면
 * 첫 화면을 숨겨 보냈다가 갈아 끼운다. 달력의 틀이 9KB 라, 회색 화면 2KB 를 비워야 제자리에 바로 나간다.
 *
 * 문을 여는 화면이 없거나 서버가 늦으면(막 켜졌거나 바쁘면) HOLD_MS 뒤에 대기 화면이라도 나간다 — 브라우저는
 * 그때부터 CSS · 글꼴을 받는다. 브라우저에는 문이 없다: 링크를 누른 사람에게는 대기 화면이 바로 보인다.
 */
import { createContext, use, useContext, useState, type ReactNode } from 'react'
import { letPageOut } from './letPageOut'

/** 첫 화면을 기다려 주는 가장 긴 시간. */
const HOLD_MS = 250

interface Gate {
  /** 'ready' = 첫 화면이 준비됐다 · 'late' = 더 기다리지 않는다. */
  opened: Promise<'ready' | 'late'>
  open: () => void
}

function closedGate(): Gate {
  let open = () => {}
  const opened = new Promise<'ready' | 'late'>((resolve) => {
    // 남의 달을 계산하느라 막혔던 서버에서는 이 시계가 먼저 울린다 — 밀려 있던 그리기부터 마치게 한다.
    const late = setTimeout(() => void letPageOut().then(() => resolve('late')), HOLD_MS)
    open = () => {
      clearTimeout(late)
      resolve('ready')
    }
  })
  return { opened, open }
}

const GateContext = createContext<Gate | null>(null)

export function FirstScreenGate({ children }: { children: ReactNode }) {
  const [gate] = useState(() => (typeof window === 'undefined' ? closedGate() : null))
  return <GateContext.Provider value={gate}>{children}</GateContext.Provider>
}

export function HoldForFirstScreen({ children }: { children: ReactNode }) {
  const gate = useContext(GateContext)
  return gate && use(gate.opened) === 'ready' ? null : children
}

export function FirstScreenReady() {
  useContext(GateContext)?.open()
  return null
}
