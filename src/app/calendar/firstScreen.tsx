'use client'

/**
 * 대기 화면(loading.tsx)은 링크를 누른 사람에게만 — 주소로 바로 들어온 사람에게는 페이지의 첫 화면을.
 *
 * Next 는 loading.tsx 로 페이지 전체를 감싼다. 그래서 주소로 바로 들어온 사람에게도 대기 화면이 먼저 나가고,
 * 진짜 첫 화면은 0.3초 넘게 뒤에 바뀐다(React 는 화면을 갈아 끼우는 일을 0.3초에 한 번으로 묶는다). 첫 화면은
 * 대개 몇 ms 뒤면 준비되므로, 서버에서 그릴 때만 그 몇 ms 동안 대기 화면을 붙잡아 둔다:
 *
 *  - FirstScreenGate(layout.tsx): 요청마다 문 하나, 닫힌 채로 시작한다.
 *  - HoldForFirstScreen(loading.tsx): 문이 열릴 때까지 대기 화면을 붙잡는다.
 *  - FirstScreenReady(각 화면): 첫 화면을 그렸으면 문을 연다. React 는 준비된 첫 화면을 보내고 대기 화면은 버린다.
 *
 * 문을 여는 화면이 없거나 서버가 늦으면(막 켜졌거나 바쁘면) HOLD_MS 뒤에 대기 화면이라도 나간다 — 브라우저는
 * 그때부터 CSS · 글꼴을 받는다. 브라우저에는 문이 없다: 링크를 누른 사람에게는 대기 화면이 바로 보인다.
 */
import { createContext, use, useContext, useState, type ReactNode } from 'react'

/** 첫 화면을 기다려 주는 가장 긴 시간. */
const HOLD_MS = 250

interface Gate {
  opened: Promise<void>
  open: () => void
}

function closedGate(): Gate {
  let open = () => {}
  const opened = new Promise<void>((resolve) => {
    const late = setTimeout(resolve, HOLD_MS)
    open = () => {
      clearTimeout(late)
      resolve()
    }
  })
  return { opened, open }
}

const GateContext = createContext<Gate | null>(null)

export function FirstScreenGate({ children }: { children: ReactNode }) {
  const [gate] = useState(() => (typeof window === 'undefined' ? closedGate() : null))
  return <GateContext.Provider value={gate}>{children}</GateContext.Provider>
}

export function HoldForFirstScreen() {
  const gate = useContext(GateContext)
  if (gate) use(gate.opened)
  return null
}

export function FirstScreenReady() {
  useContext(GateContext)?.open()
  return null
}
