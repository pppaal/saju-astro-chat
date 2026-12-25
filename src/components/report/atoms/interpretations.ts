// 십성 → 한 줄(2~5자) plain 한국어 키워드. "비견 뭐지" 라는 인지 부담을 없애려고 이름 옆에 붙인다.
export const SIBSIN_SHORT: Record<string, string> = {
  비견: '자존·동료',
  겁재: '경쟁·라이벌',
  식신: '표현·창의',
  상관: '재능·개성',
  편재: '기회·재물',
  정재: '안정·재물',
  편관: '권력·압박',
  정관: '명예·규율',
  편인: '직관·지식',
  정인: '학문·보호',
}

// 오행 부족 시 처방 (Fire / Wood 같은 가벼운 색·방향 권장).
// chart-dictionary 의 용신 by_element 는 단일 문장이라 {color, direction, activity} 로 나눈 이 표를 따로 둔다.
type Bilingual = { ko: string; en: string }
export const ELEMENT_REMEDY: Record<
  string,
  { color: Bilingual; direction: Bilingual; activity: Bilingual }
> = {
  목: {
    color: { ko: '초록·청록', en: 'green · teal' },
    direction: { ko: '동쪽', en: 'East' },
    activity: { ko: '식물·산책·창작', en: 'plants · walks · making things' },
  },
  화: {
    color: { ko: '빨강·주황', en: 'red · orange' },
    direction: { ko: '남쪽', en: 'South' },
    activity: { ko: '운동·발표·논쟁', en: 'exercise · speaking up · debate' },
  },
  토: {
    color: { ko: '노랑·갈색', en: 'yellow · brown' },
    direction: { ko: '중앙', en: 'Center' },
    activity: { ko: '실용·신뢰·돌봄', en: 'practicality · trust · caregiving' },
  },
  금: {
    color: { ko: '흰색·은색', en: 'white · silver' },
    direction: { ko: '서쪽', en: 'West' },
    activity: { ko: '정리·체계·단단함', en: 'order · structure · firmness' },
  },
  수: {
    color: { ko: '검정·파랑', en: 'black · blue' },
    direction: { ko: '북쪽', en: 'North' },
    activity: { ko: '학습·명상·여행', en: 'study · meditation · travel' },
  },
}
