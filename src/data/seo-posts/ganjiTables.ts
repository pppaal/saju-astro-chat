// 일주 글(dayPillarPosts)이 쓰는 표 — 영어 이름, 색, 띠 동물, 오행 낱말.
// 순서·한글 음·오행은 tests/lib/saju/tableSsot.consistency.test.ts 가 정본(saju/constants)과 비교한다.

// 천간 (Heavenly Stems)
export const HEAVENLY_STEMS = [
  { ko: '갑', hanja: '甲', en: 'Jia', element: 'Wood', yin: false, color: 'Blue', colorKo: '청' },
  { ko: '을', hanja: '乙', en: 'Eul', element: 'Wood', yin: true, color: 'Blue', colorKo: '청' },
  { ko: '병', hanja: '丙', en: 'Byeong', element: 'Fire', yin: false, color: 'Red', colorKo: '적' },
  { ko: '정', hanja: '丁', en: 'Jeong', element: 'Fire', yin: true, color: 'Red', colorKo: '적' },
  { ko: '무', hanja: '戊', en: 'Mu', element: 'Earth', yin: false, color: 'Yellow', colorKo: '황' },
  { ko: '기', hanja: '己', en: 'Gi', element: 'Earth', yin: true, color: 'Yellow', colorKo: '황' },
  {
    ko: '경',
    hanja: '庚',
    en: 'Gyeong',
    element: 'Metal',
    yin: false,
    color: 'White',
    colorKo: '백',
  },
  { ko: '신', hanja: '辛', en: 'Sin', element: 'Metal', yin: true, color: 'White', colorKo: '백' },
  { ko: '임', hanja: '壬', en: 'Im', element: 'Water', yin: false, color: 'Black', colorKo: '흑' },
  { ko: '계', hanja: '癸', en: 'Gye', element: 'Water', yin: true, color: 'Black', colorKo: '흑' },
]

// 지지 (Earthly Branches) - 12띠
export const EARTHLY_BRANCHES = [
  {
    ko: '자',
    hanja: '子',
    en: 'Rat',
    animal: 'Rat',
    animalKo: '쥐',
    icon: '🐀',
    hiddenElement: 'Water',
  },
  {
    ko: '축',
    hanja: '丑',
    en: 'Ox',
    animal: 'Ox',
    animalKo: '소',
    icon: '🐂',
    hiddenElement: 'Earth',
  },
  {
    ko: '인',
    hanja: '寅',
    en: 'Tiger',
    animal: 'Tiger',
    animalKo: '호랑이',
    icon: '🐅',
    hiddenElement: 'Wood',
  },
  {
    ko: '묘',
    hanja: '卯',
    en: 'Rabbit',
    animal: 'Rabbit',
    animalKo: '토끼',
    icon: '🐇',
    hiddenElement: 'Wood',
  },
  {
    ko: '진',
    hanja: '辰',
    en: 'Dragon',
    animal: 'Dragon',
    animalKo: '용',
    icon: '🐉',
    hiddenElement: 'Earth',
  },
  {
    ko: '사',
    hanja: '巳',
    en: 'Snake',
    animal: 'Snake',
    animalKo: '뱀',
    icon: '🐍',
    hiddenElement: 'Fire',
  },
  {
    ko: '오',
    hanja: '午',
    en: 'Horse',
    animal: 'Horse',
    animalKo: '말',
    icon: '🐴',
    hiddenElement: 'Fire',
  },
  {
    ko: '미',
    hanja: '未',
    en: 'Goat',
    animal: 'Goat',
    animalKo: '양',
    icon: '🐐',
    hiddenElement: 'Earth',
  },
  {
    ko: '신',
    hanja: '申',
    en: 'Monkey',
    animal: 'Monkey',
    animalKo: '원숭이',
    icon: '🐵',
    hiddenElement: 'Metal',
  },
  {
    ko: '유',
    hanja: '酉',
    en: 'Rooster',
    animal: 'Rooster',
    animalKo: '닭',
    icon: '🐓',
    hiddenElement: 'Metal',
  },
  {
    ko: '술',
    hanja: '戌',
    en: 'Dog',
    animal: 'Dog',
    animalKo: '개',
    icon: '🐕',
    hiddenElement: 'Earth',
  },
  {
    ko: '해',
    hanja: '亥',
    en: 'Pig',
    animal: 'Pig',
    animalKo: '돼지',
    icon: '🐖',
    hiddenElement: 'Water',
  },
]

// 오행을 나타내는 낱말
export const ELEMENT_TRAITS = {
  Wood: {
    en: ['growth', 'creativity', 'flexibility', 'new beginnings'],
    ko: ['성장', '창의성', '유연성', '새로운 시작'],
  },
  Fire: {
    en: ['passion', 'transformation', 'visibility', 'action'],
    ko: ['열정', '변화', '가시성', '행동'],
  },
  Earth: {
    en: ['stability', 'nourishment', 'grounding', 'reliability'],
    ko: ['안정', '양육', '기반', '신뢰성'],
  },
  Metal: {
    en: ['refinement', 'precision', 'value', 'clarity'],
    ko: ['정제', '정밀함', '가치', '명확성'],
  },
  Water: {
    en: ['wisdom', 'flow', 'adaptability', 'depth'],
    ko: ['지혜', '흐름', '적응력', '깊이'],
  },
}
