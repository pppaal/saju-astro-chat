/** Fixed words of the one question before the report. */
import type { QuestionWords } from './types'
import { b } from './words'

export const QUESTION: QuestionWords = {
  title: b('Are you single, or with someone?', '지금 만나는 사람이 있어요?'),
  single: b('Single', '혼자예요'),
  with: b('With someone', '만나는 사람이 있어요'),
  unsaid: b('Rather not say', '말하지 않을래요'),
  note: b(
    'You get both versions. You can switch at any time, for free.',
    '두 가지 글을 다 받아요. 언제든 무료로 바꿔 볼 수 있어요.'
  ),
  time: {
    title: b(
      'The face and the place need your birth time. Do you know it?',
      '얼굴과 장소는 태어난 시간이 있어야 나와요. 아세요?'
    ),
    add: b('Add my birth time', '태어난 시간 넣기'),
    skip: b("I don't know it", '몰라요'),
  },
  city: {
    title: b(
      'The face and the place need the city you were born in. Do you know it?',
      '얼굴과 장소는 태어난 도시가 있어야 나와요. 아세요?'
    ),
    add: b('Add the city', '태어난 도시 넣기'),
    skip: b("I don't know it", '몰라요'),
  },
}
