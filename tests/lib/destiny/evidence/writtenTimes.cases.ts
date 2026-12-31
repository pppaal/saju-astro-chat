/**
 * Questions with a written time, for the evidence versions (writtenTimes.test.ts). All sentences are made up. Today is
 * Wednesday, 30 December 2026. `days`, `months` and `years` must have their rows; `named` is the date the code counts
 * out in words for the model.
 */
export interface TimeCase {
  q: string
  days?: readonly string[]
  months?: readonly string[]
  years?: readonly number[]
  /** 'said = date' as it stands in the line of counted dates. */
  named?: string
}

/** The date stands in another sentence than the question. */
export const SPLIT: readonly TimeCase[] = [
  ...[
    'June 12 or October 16, 2027 for the wedding. Which is better?',
    'June 12 or October 16, 2027 for the wedding. Which date is better?',
    'June 12 or October 16, 2027 for the wedding. Which day?',
    'We have two dates, June 12 and October 16, 2027. Which one should we pick?',
    'We have two dates, June 12 or October 16. Which would you go with?',
  ].map((q) => ({ q, days: ['2027-06-12', '2027-10-16'] })),
  ...[
    'The venue has May 8 or May 22. Which one is better for us?',
    "We're between May 8 and May 22. Pick one for me.",
    '예식장이 5월 8일이랑 5월 22일만 비어 있대요. 어느 날이 좋을까요?',
  ].map((q) => ({ q, days: ['2027-05-08', '2027-05-22'] })),
  ...[
    'I can start on April 5 or April 19. What do you think?',
    'I can start on April 5 or April 19. Which would you choose?',
  ].map((q) => ({ q, days: ['2027-04-05', '2027-04-19'] })),
  ...[
    "We're thinking 10/14/2027 or 10/21/2027 for the opening. Which one?",
    '10/14/2027 or 10/21/2027 for the opening. Which one?',
    "We're thinking October 14 or October 21, 2027 for the opening. Which one?",
    '2027년 10월 14일이랑 21일이 후보예요. 언제가 나아요?',
  ].map((q) => ({ q, days: ['2027-10-14', '2027-10-21'] })),
  { q: 'My wedding is on June 12, 2027. Is it a good day?', days: ['2027-06-12'] },
  { q: 'My surgery is on April 20, 2027. Is that okay?', days: ['2027-04-20'] },
  { q: 'My flight is on March 14. Should I worry?', days: ['2027-03-14'] },
  { q: 'My court date is April 14. How will it go?', days: ['2027-04-14'] },
  { q: 'My interview is March 22. Will I get the job?', days: ['2027-03-22'] },
  { q: 'The closing is set for April 9, 2027. Good or bad?', days: ['2027-04-09'] },
  { q: 'Hi! We picked May 15, 2027 for our wedding. Is it lucky?', days: ['2027-05-15'] },
  {
    q: 'Launch is either 4/6 or 4/13. Which one looks better?',
    days: ['2027-04-06', '2027-04-13'],
  },
  { q: "I'm due on August 3. What will that day be like?", days: ['2027-08-03'] },
  { q: 'He proposed September 18, 2027 for the wedding. Thoughts?', days: ['2027-09-18'] },
  { q: 'The movers can come May 8 or May 15. Which one?', days: ['2027-05-08', '2027-05-15'] },
  {
    q: "My landlord offered April 30 or May 31. What's better for me?",
    days: ['2027-04-30', '2027-05-31'],
  },
  { q: '6월 12일이랑 19일 중에 고민이에요. 뭐가 나을까요?', days: ['2027-06-12', '2027-06-19'] },
  { q: '4월 10일에 면접이에요. 붙을까요?', days: ['2027-04-10'] },
  { q: '5월 15일로 결혼식 잡았어요. 날 괜찮아요?', days: ['2027-05-15'] },
  { q: '4월 9일에 계약하기로 했어요. 괜찮을까요?', days: ['2027-04-09'] },
  {
    q: '개업을 6월 5일이나 6월 12일에 하려고요. 둘 중에 골라주세요',
    days: ['2027-06-05', '2027-06-12'],
  },
  { q: '4월 20일에 이사 가요. 조심할 거 있어요?', days: ['2027-04-20'] },
  {
    q: '안녕하세요. 3월 15일이랑 4월 2일 중에 고르려고요. 하나만 골라주세요',
    days: ['2027-03-15', '2027-04-02'],
  },
  { q: '4월 14일에 재판이에요. 어떻게 될까요?', days: ['2027-04-14'] },
  { q: '수능이 11월 18일이에요. 그날 운 어때요?', days: ['2027-11-18'] },
  { q: '8월 3일이 예정일이에요. 그날 어때요?', days: ['2027-08-03'] },
]

/** Other ways to write a time: counted from today, past and future, lunar, seasons, short years. */
export const KINDS: readonly TimeCase[] = [
  { q: '지난달에 면접을 봤어요. 붙을까요?', months: ['2026-11'] },
  { q: '다음 주 금요일에 만나기로 했어요. 잘 될까요?', named: '다음 주 금요일 = 2027-01-08 (금)' },
  { q: '다다음 주 화요일에 수술해요. 괜찮을까요?', named: '다다음 주 화요일 = 2027-01-12 (화)' },
  { q: '이번 주 토요일에 상견례예요. 뭘 조심하죠?', named: '이번 주 토요일 = 2027-01-02 (토)' },
  { q: '내후년 봄에 결혼하려고요. 괜찮아요?', months: ['2028-03', '2028-04', '2028-05'] },
  { q: '3주 뒤에 이사해요. 잘한 걸까요?', named: '3주 뒤 = 2027-01-20 (수)' },
  { q: '작년 이맘때 헤어졌어요. 연락이 올까요?', months: ['2025-12'] },
  { q: '작년 봄에 퇴사했어요. 다시 취직할 수 있을까요?', months: ['2025-03', '2025-05'] },
  { q: '재작년 가을에 만났어요. 결혼까지 갈까요?', months: ['2024-09', '2024-11'] },
  {
    q: '음력 1월 15일에 제사가 있어요. 이사랑 겹쳐도 될까요?',
    days: ['2027-02-21'],
    named: '음력 1월 15일 = 2027-02-21 (일)',
  },
  { q: '2024년 3월 9일에 이혼했어요. 다시 만날까요?', days: ['2024-03-09'], months: ['2024-03'] },
  { q: '10년 전에 이민 왔어요. 돌아갈까요?', years: [2016], named: '10년 전 = 2016쯤' },
  { q: '어제 고백했어요. 받아 줄까요?', days: ['2026-12-29'] },
  {
    q: '지난주 토요일에 소개팅을 했어요. 또 만날까요?',
    days: ['2026-12-26'],
    named: '지난주 토요일 = 2026-12-26 (토)',
  },
  { q: '27년 3월 2일에 입학해요. 잘 지낼까요?', days: ['2027-03-02'] },
  { q: '3.15 계약인데요. 괜찮을까요?', days: ['2027-03-15'] },
  { q: '2028. 5. 6. 결혼 예정이에요. 어떨까요?', days: ['2028-05-06'] },
  {
    q: '5월 3일부터 5월 7일까지 여행 가요. 조심할 거 있나요?',
    days: ['2027-05-03', '2027-05-04', '2027-05-05', '2027-05-06', '2027-05-07'],
  },
  {
    q: '2023년 3월부터 9월까지 쉬었어요. 뭐가 문제였죠?',
    months: ['2023-03', '2023-06', '2023-09'],
  },
  {
    q: '추석에 부모님께 말씀드리려고요. 어떻게 꺼낼까요?',
    days: ['2027-09-15'],
    named: '추석 = 2027-09-15 (수)',
  },
  { q: '8월 3일에 태어날 아기가 있어요. 뭘 준비하죠?', days: ['2027-08-03'] },
  { q: '제 생일인 6월 12일에 결혼해요. 잘 고른 걸까요?', days: ['2027-06-12'] },
  {
    q: '18개월 뒤에 계약이 끝나요. 옮길까요?',
    months: ['2028-06'],
    named: '18개월 뒤 = 2028-06쯤',
  },
  { q: '2031년 5월 5일이 퇴직이에요. 뭘 준비할까요?', days: ['2031-05-05'], months: ['2031-05'] },
  { q: '1월 20일이 아니라 2월 23일에 봐요. 괜찮죠?', days: ['2027-01-20', '2027-02-23'] },
  { q: '10월 5일에 헤어졌어요. 돌아올까요?', days: ['2026-10-05'] },
  { q: '2019년에 만났어요. 6월 12일에 결혼해요. 잘 살까요?', days: ['2027-06-12'], years: [2019] },
  { q: 'I start a new job in 3 weeks. Will it suit me?', named: 'in 3 weeks = 2027-01-20 (Wed)' },
  {
    q: 'The week after next I meet his parents. Any advice?',
    days: ['2027-01-11', '2027-01-17'],
  },
  { q: 'We broke up last fall. Is there a chance?', months: ['2026-09', '2026-10', '2026-11'] },
  { q: 'We split in the spring of 2024. Can we fix it?', months: ['2024-03', '2024-05'] },
  { q: 'We met in the fall last year. Is he serious?', months: ['2025-09', '2025-11'] },
  { q: 'He left on March 3, 2025. Will he come back?', days: ['2025-03-03'], months: ['2025-03'] },
  { q: 'My lease ends 3/15. Should I move?', days: ['2027-03-15'] },
  { q: 'My lease ends 15.3.2027. Should I move?', days: ['2027-03-15'] },
  { q: 'I start on 3/15/27. Any advice?', days: ['2027-03-15'] },
  { q: 'It has been rough since last March. What is wrong with me?', months: ['2026-03'] },
  {
    q: 'We got married two years ago. Will it last?',
    years: [2024],
    named: 'two years ago = about 2024',
  },
  {
    q: 'My visa runs out in 18 months. Should I go home?',
    months: ['2028-06'],
    named: 'in 18 months = about 2028-06',
  },
  {
    q: 'We travel May 8 through May 12. Any advice?',
    days: ['2027-05-08', '2027-05-10', '2027-05-12'],
  },
  {
    q: 'I met him last Friday. Is he the one?',
    days: ['2026-12-25'],
    named: 'last Friday = 2026-12-25 (Fri)',
  },
  { q: 'This time last year I lost my job. Is it over?', months: ['2025-12'] },
  { q: 'Friday next week I have court. How will it go?', named: 'Friday next week = 2027-01-08' },
  {
    q: 'Thanksgiving is with his family. Should I go?',
    days: ['2027-11-25'],
    named: 'Thanksgiving = 2027-11-25 (Thu)',
  },
  { q: "We're due on the 3rd of August. What should we do first?", days: ['2027-08-03'] },
  { q: 'The baby will be born on June 2, 2027. Are we ready?', days: ['2027-06-02'] },
  { q: 'She called two weeks ago. Is it real?', days: ['2026-12-16'] },
  { q: 'We signed on 2026-08-14. Was it right?', days: ['2026-08-14'], months: ['2026-08'] },
  ...[
    '3.15 4.20 5.30 중에 언제요?',
    '3.15, 4.20, 5.30이 후보예요. 언제가 나아요?',
    '2027.3.15 4.20 5.30 중에 골라 주세요',
    '2027 3.15 4.20 5.30 중에 골라 주세요',
    'The venue has 3-15 4-20 5-30. Which is best?',
  ].map((q) => ({ q, days: ['2027-03-15', '2027-04-20', '2027-05-30'] })),
  { q: '20270315-20270412 사이에 이사해도 돼요?', days: ['2027-03-15', '2027-04-12'] },
  { q: 'I fly 20270315~20270412. Is that okay?', days: ['2027-03-15', '2027-04-12'] },
]

/** Numbers and birth dates that are no time of the asker: nothing is added and no date is named. */
export const NO_TIME: readonly string[] = [
  '제 남편은 1985년 3월 7일생이에요. 우리 잘 맞나요?',
  '엄마 생일은 3월 5일이에요. 선물을 할까요?',
  '친구는 1992-03-04 08:20 남자예요. 잘 맞을까요?',
  '번호는 010-2345-6789예요. 먼저 연락할까요?',
  '예산은 2,000만원이고 대출은 3.5억이에요. 무리일까요?',
  '키는 175.3이고 몸무게는 70.2예요. 운동을 할까요?',
  '결혼식 3일 전에 싸웠어요. 괜찮을까요?',
  '이사 2주 뒤에 후회했어요. 왜 그럴까요?',
  '3/4 of my savings is gone. What now?',
  '제 여자친구 1996.7.21 오전 5시 30분생이에요. 연락할까요?',
  'I work 24/7 and it is 50/50. Should I quit?',
  'My rent is 2000 and my room is 2031. Too much?',
  'My mom was born in a small town near Busan on March 3, 1960. Are we alike?',
  'His birthday is June 12. What should I give him?',
  'June and I fight a lot. Is June honest with me?',
  'I rated him 3/5. Was I unfair?',
  'My order is 20270315. Will it come?',
  '학점이 3.15 4.0 3.5예요. 취업이 될까요?',
  'I weigh 70.2 71.5 69.9 most days. Should I train?',
]
