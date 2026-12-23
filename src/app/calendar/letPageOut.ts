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
