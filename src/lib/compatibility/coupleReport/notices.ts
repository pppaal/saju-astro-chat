/**
 * The fixed sentences around the couple report that must be true word for word: what a link keeps,
 * what we cannot promise, what happens under 18. No engine code in here, so the page can import it.
 *
 * Do not soften them. "Signs, not birthdays" behind a link is true. "Nobody can find out your
 * birthdays" is not: the signs and animals in the reasons leave one or two possible dates.
 */
import type { Bi } from './types'

export const COUPLE_NOTICES = {
  /** Form, under the headline. */
  formLine: {
    en: 'Two birth dates, read the Korean way (saju) and by Western astrology: how the two of you fit, with the reasons.',
    ko: '생일 두 개를 사주와 서양 점성술로 읽어요. 두 분이 어떻게 맞는지, 이유와 함께요.',
  },
  /** Form. The only place that talks about a score. */
  noScore: {
    en: 'There’s no score here. Two birthdays can’t tell you if you belong together. They can tell you what’s easy and what takes work.',
    ko: '여기에는 점수가 없어요. 생일 두 개로 둘이 맞는 사람인지는 알 수 없어요. 뭐가 쉽고 뭐에 노력이 필요한지는 알 수 있어요.',
  },
  /** Form, under the button. */
  notKept: {
    en: 'We don’t keep the birthdays, unless you ask the other person to add theirs.',
    ko: '생일은 저장하지 않아요. 상대에게 생일을 넣어 달라고 부탁할 때만 보관해요.',
  },
  /** Form, folded questions. */
  gunghap: {
    en: 'In Korea, some families still take two birthdays to a reader before a wedding. It’s called gunghap.',
    ko: '한국에는 지금도 결혼 전에 두 사람의 생일로 궁합을 보는 집이 있어요.',
  },
  /** Report, above the first row. */
  tap: {
    en: 'We’ve never met you two. Tap what it got right.',
    ko: '저희는 두 분을 만난 적이 없어요. 맞은 걸 눌러 보세요.',
  },
  /** Right under the first button that makes a link to a report. Only names somebody typed go along. */
  link: {
    en: 'Anyone with the link sees first names and this text. Delete it any time, or it’s gone after 90 days. It shows signs, not birthdays, though somebody who knows astrology could work those out.',
    ko: '링크가 있으면 누구나 이름과 이 글을 볼 수 있어요. 언제든 지울 수 있고, 90일 뒤에는 사라져요. 별자리와 띠는 나오지만 생일은 안 나와요. 점성술을 잘 아는 사람은 거기서 생일을 알아낼 수 있어요.',
  },
  linkOneName: {
    en: 'Anyone with the link sees the name you typed and this text. Delete it any time, or it’s gone after 90 days. It shows signs, not birthdays, though somebody who knows astrology could work those out.',
    ko: '링크가 있으면 누구나 적어 주신 이름과 이 글을 볼 수 있어요. 언제든 지울 수 있고, 90일 뒤에는 사라져요. 별자리와 띠는 나오지만 생일은 안 나와요. 점성술을 잘 아는 사람은 거기서 생일을 알아낼 수 있어요.',
  },
  linkNoName: {
    en: 'Anyone with the link sees this text. Delete it any time, or it’s gone after 90 days. It shows signs, not birthdays, though somebody who knows astrology could work those out.',
    ko: '링크가 있으면 누구나 이 글을 볼 수 있어요. 언제든 지울 수 있고, 90일 뒤에는 사라져요. 별자리와 띠는 나오지만 생일은 안 나와요. 점성술을 잘 아는 사람은 거기서 생일을 알아낼 수 있어요.',
  },
  /** The same for a crush: only the visitor's name is in that link. */
  linkCrush: {
    en: 'Anyone with the link can read this for 90 days: your first name and the text. The other name stays out of it.',
    ko: '링크가 있는 사람은 누구나 90일 동안 내 이름과 이 글을 읽을 수 있어요. 상대 이름은 들어가지 않아요.',
  },
  linkCrushNoName: {
    en: 'Anyone with the link can read this for 90 days. No name is in it.',
    ko: '링크가 있는 사람은 누구나 90일 동안 이 글을 읽을 수 있어요. 이름은 들어가지 않아요.',
  },
  /** Under the other buttons of the same page, after one of the sentences above. */
  linkAgain: {
    en: 'Anyone with the link can read it for 90 days.',
    ko: '링크가 있는 사람은 누구나 90일 동안 읽을 수 있어요.',
  },
  /** Invite window, right above "Make the link". Pressing the button is the yes. */
  invite: {
    en: 'We keep your first name, birthday and anything else you typed for 90 days, so they only add theirs. They see your name and the reading. We don’t show your birthday, but it can be worked out from the reading.',
    ko: '이름과 생일, 그 밖에 적어 주신 것을 90일 동안 보관해요. 그래서 상대는 자기 생일만 넣으면 돼요. 상대는 이름과 풀이를 봐요. 생일은 보여 주지 않지만, 풀이에서 알아낼 수는 있어요.',
  },
  /** After "Delete this link". */
  deleted: {
    en: 'Deleted. A preview already shown in a chat can stay there.',
    ko: '지웠어요. 채팅방에 이미 뜬 미리보기는 그대로 남을 수 있어요.',
  },
  /** Bottom of the shared page. */
  aboutYou: {
    en: 'Is this about you and you don’t want it here? Tell us and we delete it.',
    ko: '이 글이 본인 이야기인데 여기 있는 게 싫으신가요? 알려 주시면 지울게요.',
  },
  /** One of the two is under 18 and the friends version is on the screen. */
  under18: {
    en: 'One of you is under 18, so this is the friends version, and it stays on this phone.',
    ko: '두 분 중 한 분이 만 18세가 안 되어서 친구용 글이에요. 이 글은 이 휴대폰에만 있어요.',
  },
  /** An adult and somebody under 18 with "dating", "married" or "a crush": no report. */
  refusedUnder18: {
    en: 'One of you is under 18, so we only read friends and family here.',
    ko: '두 분 중 한 분이 만 18세가 안 되어서, 여기서는 친구와 가족으로만 풀이해요.',
  },
  /** Second, smaller choice next to the main button. */
  sendToFriend: {
    en: 'Send it to a friend instead',
    ko: '다른 친구에게 보내기',
  },
  /** After a friends report. */
  restOfTheGroup: {
    en: 'Do one with the rest of the group',
    ko: '다른 친구들과도 해 보기',
  },
  /** Counselor row. The price itself is checked against the code by a test. */
  counselorPrice: {
    en: 'One question, one credit. New accounts start with 5.',
    ko: '질문 하나에 1크레딧이에요. 새로 가입하면 5크레딧으로 시작해요.',
  },
} as const satisfies Record<string, Bi>
