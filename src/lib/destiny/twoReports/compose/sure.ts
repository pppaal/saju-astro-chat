/** "How sure is each part?": one place for every doubt, so the pages above can speak plainly. */
import type { Bi, SurePart } from '../types'
import { b } from '../words'
import type { Frame } from './frame'

export function buildSure(x: Frame): SurePart {
  const { f, version } = x
  const { meta } = f.context.facts
  const single = version === 'single'
  const face = single && !!f.partner?.west
  const old: Bi[] = [
    ...(face
      ? [
          b(
            'The face, the build, the manner, the kind of work and the kind of place.',
            '얼굴, 체격, 성격, 하는 일의 종류, 만나는 곳의 종류.'
          ),
        ]
      : single
        ? [b('The build, the manner and who introduces you.', '체격, 성격, 누가 이어 주는지.')]
        : []),
    b(
      'Which months and days help you, and which ones press on you.',
      '어느 달과 날이 나에게 좋고, 어느 때가 부담이 되는지.'
    ),
  ]
  const own: Bi[] = [
    version === 'young'
      ? b('The words to say and the small everyday examples.', '할 말과 일상 속 작은 예시들.')
      : b(
          'The scene, the words to say and the small everyday examples.',
          '장면, 할 말, 일상 속 작은 예시들.'
        ),
    ...(face
      ? [
          b(
            'The one job we name. The old list has several.',
            '콕 집어 말한 직업 하나. 옛 책에는 여러 개가 있어요.'
          ),
          b(
            'In the drawing: the haircut, the glasses, the clothes and the small thing on the chest. It gives no hint of age or gender.',
            '그림에서 머리 모양, 안경, 옷, 가슴에 단 작은 물건. 나이나 성별을 그림에서 짐작하지는 마세요.'
          ),
        ]
      : [b('What the drawing shows.', '그림에 나오는 물건.')]),
    b(
      'Giving each month one order, and choosing one day when several are good.',
      '달마다 할 일을 하나로 정한 것, 좋은 날 여럿 가운데 하루를 고른 것.'
    ),
    ...(version === 'young'
      ? []
      : [
          b(
            'Counting signs to say whether the year is one for changing jobs.',
            '일을 옮길 해인지 신호의 수로 정한 것.'
          ),
        ]),
  ]
  const missing: Bi[] = [
    ...(single && !face
      ? [
          meta.timeUnknown
            ? b(
                'The face and the work. Both need the time you were born.',
                '얼굴과 하는 일. 둘 다 태어난 시간이 있어야 해요.'
              )
            : b(
                'The face and the work. Both need the city you were born in.',
                '얼굴과 하는 일. 둘 다 태어난 도시가 있어야 해요.'
              ),
        ]
      : []),
    ...(f.context.asc === null
      ? [
          version === 'young'
            ? b(
                'Two of the four signs of a change at school.',
                '학교에서 바뀐다는 신호 넷 가운데 둘.'
              )
            : b('Two of the four signs of a change at work.', '일이 바뀐다는 신호 넷 가운데 둘.'),
        ]
      : []),
    ...(f.timeEdge
      ? [
          b(
            'If your birth time is ten minutes off, the face and the place can change.',
            '태어난 시간이 10분만 달라도 얼굴과 장소가 바뀔 수 있어요.'
          ),
        ]
      : []),
  ]
  return {
    title: b('How sure is each part?', '부분마다 얼마나 확실한가요?'),
    groups: [
      {
        title: b('Calculated. Anyone can check it.', '계산한 것. 누구나 확인할 수 있어요.'),
        items: [
          b(
            'The animals and elements of your birthday, of each month and each day, and where the planets stand.',
            '내 사주 글자, 달과 날의 글자, 행성의 위치.'
          ),
        ],
      },
      { title: b('Old rules of saju and astrology', '사주와 점성술의 옛 규칙'), items: old },
      { title: b('Our own step', '우리가 더한 것'), items: own },
      ...(missing.length ? [{ title: b('Not known', '알 수 없는 것'), items: missing }] : []),
    ],
    last: b(
      'A reading, not a promise. It is not medical, legal or financial advice.',
      '약속이 아니라 풀이예요. 의료, 법률, 돈 문제의 조언도 아니에요.'
    ),
  }
}
