/**
 * 이미 그린 화면을 먼저 내보낸다 — 한 달 계산을 시작하기 직전에 기다린다.
 *
 * Node 는 한 줄로 일한다. 한 달 계산(수백 ms)이 바로 시작되면, 먼저 보내려던 틀(CalendarFrame · 처음
 * 화면의 폼)도 그 뒤에 줄을 서서 계산이 끝나야 나간다. 그리기 → HTML → 소켓 쓰기는 setImmediate 를
 * 몇 번 거치므로, 그 차례를 몇 바퀴 양보하면 틀이 나간 뒤에 계산이 시작된다. 재 보니 세 바퀴로
 * 갈라졌고(0 바퀴 · setTimeout 1~30 ms 로는 안 됐다), 여유를 두어 열 바퀴다. 한가하면 1 ms 도 안 든다.
 */
const TURNS = 10

export async function letPageOut(): Promise<void> {
  for (let i = 0; i < TURNS; i++) await new Promise<void>((resolve) => setImmediate(resolve))
}

let justStarted = true

/**
 * 막 켜진 서버의 첫 달력에서만 화면을 먼저 내보낸다 — 첫 DB 읽기 직전에 기다린다.
 *
 * 첫 읽기는 DB 클라이언트를 여느라 같은 한 줄을 ~0.2초 차지한다(그다음 읽기는 몇 ms). 켜져 있던 서버에서는
 * 양보할 것이 없으므로 기다리지 않는다: 다시 온 사람의 달은 이 읽기의 왕복이 전부다.
 */
export async function letFirstPageOut(): Promise<void> {
  if (!justStarted) return
  justStarted = false
  await letPageOut()
}
