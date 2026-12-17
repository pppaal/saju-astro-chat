// src/lib/social/elementTiming.ts
//
// 오행별 "오늘의 타이밍" 판정 — 결정론 고정 표(ko/en 짝, 키 = 한글 오행). 캘린더 초안 소재
// (generateDrafts.calendarSubject)와 IG 스토리 아침 프레임의 "Good for" 목록(stories.ts)이 같은 표를
// 쓴다(두 곳이 서로 다른 판정을 내지 않게). 순수 모듈 — import 없음.

export const ELEMENT_TIMING_KO: Record<string, string> = {
  목: '시작·기획·새 대화에 유리한',
  화: '발표·홍보·밀어붙이기에 유리한',
  토: '정리·계약 검토·기반 다지기에 유리한',
  금: '결단·마무리·끊어내기에 유리한',
  수: '조사·공부·소통 준비에 유리한',
}
// 같은 판정의 영어판(키도 같은 한글 오행) — 영어 브리프에 엔진 타이밍을 그대로 싣는다.
// (예전엔 영어 브리프에 "Earth day energy" 뿐이라 모델이 토(土)일을 "새 일 시작하기 좋은 날"로 썼다.)
export const ELEMENT_TIMING_EN: Record<string, string> = {
  목: 'starting, planning, new conversations',
  화: 'presenting, promoting, pushing forward',
  토: 'organizing, reviewing contracts, laying groundwork',
  금: 'deciding, wrapping up, cutting ties',
  수: 'research, study, prepping conversations',
}
// 공휴일엔 금(金)일의 "끊어내기"를 뺀다 — 브리프의 공휴일 메모("이별·정리는 쓰지 말 것")와
// 어긋나 "New Year's Day is for cutting ties" 같은 글이 나왔다.
export const ELEMENT_TIMING_HOLIDAY_KO: Record<string, string> = { 금: '결단·마무리에 유리한' }
export const ELEMENT_TIMING_HOLIDAY_EN: Record<string, string> = { 금: 'deciding and finishing' }
