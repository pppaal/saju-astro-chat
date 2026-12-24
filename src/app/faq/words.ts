import { SITE_LINKS, type SiteLocale } from '@/components/site/links'
import { allFreeThings, paidThings } from '@/components/site/offers'
import type { Question } from '@/components/site/Questions'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { BONUS_CREDIT_EXPIRATION_MONTHS, CREDIT_PACKS, formatPrice } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'

/** What can be switched off. An answer never tells of something that is not there. */
export interface FaqSwitches {
  /** /2027 is on sale (isYearReportEnabled). */
  yearOpen: boolean
  /** Sign-in with a code by email (isEmailCodeLoginEnabled). */
  emailCode: boolean
}

export interface FaqWords {
  title: string
  /** Names the links to the groups for a screen reader. */
  topics: string
  groups: { id: string; title: string; questions: Question[] }[]
  contact: { title: string; text: string; button: string }
}

const { counselorTurn, compatibilityTurn, tarotReading, tarotFollowup, yearReport } = CREDIT_COSTS
const packs = Object.values(CREDIT_PACKS).filter((pack) => !pack.firstPurchaseOnly)
const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

/** A page by the name the menu gives it. */
const inMenu = (page: 'account' | 'tarotHistory', locale: SiteLocale) =>
  `[${SITE_LINKS[page][locale]}](${SITE_LINKS[page].href})`

/** Every answer is checked against the code. Numbers are the constants the code uses, never typed. */
export function faqWords(locale: SiteLocale, switches: FaqSwitches): FaqWords {
  return (locale === 'ko' ? ko : en)(switches)
}

const en = ({ yearOpen, emailCode }: FaqSwitches): FaqWords => ({
  title: 'Frequently asked questions',
  topics: 'Topics',
  groups: [
    {
      id: 'readings',
      title: 'About the readings',
      questions: [
        {
          title: 'How accurate is DestinyPal?',
          answer: [
            'Our code works out your charts and the dates by fixed rules, so the same birth details always give the same result.',
            'What that result means is another matter. Saju and astrology are old traditions, not science. Take a reading as something to think with, not as a fact about your future.',
          ],
        },
        {
          title: 'What is saju?',
          answer: [
            'Saju is the Korean form of the Four Pillars, a way to read a birth date that began in China about a thousand years ago. The year, month, day and hour you were born each become two characters, eight in all. From these, a reader describes a person and the timing of a life.',
          ],
        },
        {
          title: 'What does the AI do?',
          answer: [
            'It writes. Our code works out your charts and the dates first. Then the AI puts them into plain words and answers your question. In a tarot reading, it reads the cards you drew.',
            'It can make mistakes, so check anything important for yourself.',
          ],
        },
        {
          title: 'Do I need my exact birth time?',
          answer: [
            'No. Without it, we read three of the four saju pillars and leave out your rising sign, the houses and the Moon’s exact place. If you can find the time, add it. Many birth certificates show it.',
          ],
        },
        {
          title: 'What does the calendar show?',
          answer: [
            'Your good days and your take-it-easy days this month, each with its reasons from saju and astrology. Every day is compared with the other days of the same month. A mark is a tendency, not a prediction. [Open your calendar](/calendar)',
          ],
        },
        {
          title: 'What is the Destiny Counselor?',
          answer: [
            `It’s a chat about your own life. Ask in your own words, and the answer is built on your saju and your birth chart, or on just one of the two if you prefer. Each question uses ${credits(counselorTurn)}. [Ask a question](/destiny-counselor)`,
          ],
        },
        {
          title: 'How does a tarot reading work?',
          answer: [
            'Type your question, choose how many cards to draw, and pick them yourself. An AI reads each card by its place in the spread and by your question. It doesn’t use your birth date.',
            `You can ask more about the same reading for ${credits(tarotFollowup)} a question. [Draw your cards](/tarot)`,
          ],
        },
        {
          title: 'How does compatibility work?',
          answer: [
            'You enter two birth dates. Our code compares both people’s charts and shows where you get along, where you clash, and why. That report is free. [Compare two people](/compatibility/free)',
            `The Compatibility Counselor answers questions about the two of you for ${credits(compatibilityTurn)} each.`,
          ],
        },
        ...(yearOpen
          ? [
              twoReportsEnabled()
                ? {
                    title: 'What is the 2027 report?',
                    answer: [
                      `One thing to do each month of your year, with the days, the words to say and the reason for each. If you’re looking for somebody, it says when and where to look, and draws the face if you know your birth time. If you’re with someone, it’s about the two of you. Under 19, it’s about school and friends. Every date goes into your Apple, Google or Outlook calendar. It costs ${credits(yearReport)}, once.`,
                      'The free page shows the month to look, and why. [See yours](/2027)',
                    ],
                  }
                : {
                    title: 'What is the 2027 calendar?',
                    answer: [
                      `Your whole year on one page: the key weeks with their reasons, the marked days month by month, and a file for your Apple, Google or Outlook calendar. It costs ${credits(yearReport)}, once.`,
                      'The free preview shows your first key weeks in full. [See your free preview](/2027)',
                    ],
                  },
            ]
          : []),
        {
          title: 'How often should I get a reading?',
          answer: [
            'As often as it helps you think, and no more. Your calendar changes with the month, and the daily tarot card with the day. Asking the same question again and again rarely helps.',
          ],
        },
        {
          title: 'What is the best time for a tarot reading?',
          answer: [
            'There’s no best hour. Choose a moment when you can sit quietly, and put your question in one clear sentence.',
          ],
        },
      ],
    },
    {
      id: 'credits',
      title: 'Free and paid',
      questions: [
        {
          title: 'What can I use without paying?',
          answer: [
            'All of this is free and works without an account:',
            allFreeThings('en', { yearOpen }).map(({ href, label }) => `[${label}](${href})`),
          ],
        },
        {
          title: 'How do credits work?',
          answer: [
            'Credits pay for these:',
            paidThings('en', { yearOpen }).map(({ label, price }) => `${label}: ${price}`),
            `A tarot reading costs ${tarotReading.large} credits when you draw ${tarotReading.largeSpreadMinCards} cards or more. You see the price before you draw.`,
          ],
        },
        {
          title: 'How much do credits cost?',
          answer: [
            'You buy them in packs, and you pay once:',
            packs.map(
              ({ credits: n, pricing }) => `${n} credits: ${formatPrice(pricing.usd, 'USD', 'en')}`
            ),
            '[See the prices](/pricing)',
          ],
        },
        {
          title: 'How long do credits last?',
          answer: [
            `Credits you buy last ${BONUS_CREDIT_EXPIRATION_MONTHS} months. The ${SIGNUP_BONUS_CREDITS} free credits you get when you join last ${SIGNUP_BONUS_VALID_DAYS} days. The ones that expire first are used first.`,
          ],
        },
        {
          title: 'Will I be charged automatically?',
          answer: [
            'No. There’s no subscription and nothing renews. You pay only when you buy a pack yourself.',
          ],
        },
        {
          title: 'What payment methods are accepted?',
          answer: [
            'Credit and debit cards, through Stripe. The checkout page shows you any other ways to pay. We never see your card number.',
          ],
        },
      ],
    },
    {
      id: 'refunds',
      title: 'Refunds',
      questions: [
        {
          title: 'Can I get a refund?',
          answer: [
            `Yes, if you bought the pack in the last 7 days and haven’t used any of its credits. Open ${inMenu('account', 'en')}, find the pack under Purchase history and choose Refund.`,
            'The payment company keeps its fee: about 3.5% plus 300 Korean won, which is about 20 cents. The rest goes back the way you paid, in 5 to 10 business days. Once you’ve used one credit of a pack, it can’t be refunded. [Read the refund policy](/policy/refund)',
          ],
        },
        {
          title: 'What happens to my credit if a reading fails?',
          answer: [
            'If no answer comes because something went wrong on our side, the credit comes back by itself. Refresh the page and try again.',
            'If an answer stops halfway, [write to us](/contact) and tell us when it happened. A finished reading that you don’t like isn’t refunded.',
          ],
        },
      ],
    },
    {
      id: 'account',
      title: 'Your account',
      questions: [
        {
          title: 'Can I use DestinyPal without an account?',
          answer: [
            `Yes. Everything that’s free works without one. You only sign in to ask a counselor, get a tarot reading or buy credits. Signing in is free, and new accounts get ${SIGNUP_BONUS_CREDITS} credits.`,
          ],
        },
        {
          title: 'How do I reset my password?',
          answer: [
            emailCode
              ? 'There’s no DestinyPal password. You sign in with Google, or with a code we email you. To change your Google password, go to your Google account.'
              : 'There’s no DestinyPal password. You sign in with Google. To change your Google password, go to your Google account.',
          ],
        },
        {
          title: 'Can I see my earlier readings?',
          answer: [
            `Yes, when you’re signed in. Your tarot readings are under ${inMenu('tarotHistory', 'en')}. Your chats are in the menu of the counselor, under Past chats.`,
          ],
        },
        {
          title: 'How old do I have to be?',
          answer: [
            'At least 14, or 16 in the EU. If you’re under 18, ask a parent or guardian first.',
          ],
        },
        {
          title: 'How do I delete my account?',
          answer: [
            `Open ${inMenu('account', 'en')}, choose Delete account and type your email address to confirm. Your profile, the people you added, your chats and your readings are deleted right away. Credits you haven’t used are lost.`,
            'Payment records stay for 5 years, because the law requires it. Links you’ve shared keep working for up to 90 days. If you uploaded a photo, [write to us](/contact) and we’ll delete that too.',
          ],
        },
      ],
    },
    {
      id: 'data',
      title: 'Your data',
      questions: [
        {
          title: 'Is my data secure?',
          answer: [
            'Everything you send us is encrypted on its way. Without an account, your birth details are saved in your own browser. With an account, we store your profile, the people you add, your chats and your readings, so you can come back to them.',
            'Either way, we keep the birth details without a name for up to six months, so that charts open faster. [Read the privacy policy](/policy/privacy)',
          ],
        },
        {
          title: 'Is my data sold or used to train AI?',
          answer: [
            'No, neither. When you ask a question, it goes to the AI service that writes the answer, together with your chart. That service may not train on it either.',
          ],
        },
      ],
    },
    {
      id: 'site',
      title: 'Using the site',
      questions: [
        {
          title: 'Is DestinyPal available in my language?',
          answer: [
            `The site is in ${KO_ENABLED ? 'English and Korean' : 'English'}. You can ask the counselors in another language, such as Spanish, French or Korean, and the answer comes back in that language.`,
          ],
        },
        {
          title: 'Is there a mobile app?',
          answer: [
            'Not in the app stores. But you can put the site on your home screen, and it opens like an app. On an iPhone, tap Share, then Add to Home Screen. On Android, open the browser menu and tap Add to Home screen.',
          ],
        },
        {
          title: 'Why does my reading take a while?',
          answer: [
            'An AI writes it while you wait, and a long answer takes longer. If nothing has come after two minutes, refresh the page and try again.',
          ],
        },
        {
          title: 'Which browsers are supported?',
          answer: ['Up-to-date versions of Chrome, Safari, Edge and Firefox.'],
        },
      ],
    },
  ],
  contact: {
    title: 'Still have a question?',
    text: 'Write to us, and you’ll hear back within two business days.',
    button: 'Get in touch',
  },
})

const ko = ({ yearOpen, emailCode }: FaqSwitches): FaqWords => ({
  title: '자주 묻는 질문',
  topics: '주제',
  groups: [
    {
      id: 'readings',
      title: '리딩에 대해',
      questions: [
        {
          title: 'DestinyPal은 얼마나 정확한가요?',
          answer: [
            '코드가 정해진 규칙으로 차트와 날짜를 계산해요. 그래서 같은 출생 정보에는 언제나 같은 결과가 나와요.',
            '그 결과가 무엇을 뜻하는지는 다른 문제예요. 사주와 점성술은 과학이 아니라 오래된 전통이에요. 미래에 대한 사실이 아니라 생각할 거리로 봐 주세요.',
          ],
        },
        {
          title: '사주가 무엇인가요?',
          answer: [
            '사주는 약 천 년 전 중국에서 시작된 사주팔자를 한국에서 이어 온 방식이에요. 태어난 해, 달, 날, 시간이 각각 두 글자가 되어 모두 여덟 글자가 돼요. 이 글자로 사람의 성격과 인생의 때를 읽어요.',
          ],
        },
        {
          title: 'AI는 무엇을 하나요?',
          answer: [
            '글을 써요. 먼저 코드가 차트와 날짜를 계산해요. 그다음 AI가 그것을 쉬운 말로 옮기고 질문에 답해요. 타로 리딩에서는 직접 뽑은 카드를 읽어요.',
            '틀릴 때도 있으니, 중요한 일은 꼭 직접 확인해 주세요.',
          ],
        },
        {
          title: '태어난 시간을 정확히 알아야 하나요?',
          answer: [
            '아니요. 시간이 없으면 사주 네 기둥 중 세 기둥을 읽고, 상승궁과 하우스, 달의 정확한 위치는 빼요. 시간을 찾을 수 있으면 넣어 주세요. 출생 증명서에 적혀 있는 경우가 많아요.',
          ],
        },
        {
          title: '달력은 무엇을 보여 주나요?',
          answer: [
            '이번 달 좋은 날과 쉬어 갈 날을, 사주와 점성술에서 나온 이유와 함께 보여 줘요. 하루하루를 같은 달의 다른 날과 비교해요. 표시는 경향이지 예언이 아니에요. [달력 열기](/calendar)',
          ],
        },
        {
          title: '운명 상담사가 무엇인가요?',
          answer: [
            `내 인생에 대해 나누는 채팅이에요. 궁금한 걸 그대로 물어보면 사주와 출생 차트를 바탕으로 답해요. 둘 중 하나만 고를 수도 있어요. 질문 하나에 ${counselorTurn}크레딧이에요. [질문하기](/destiny-counselor)`,
          ],
        },
        {
          title: '타로 리딩은 어떻게 하나요?',
          answer: [
            '질문을 적고, 카드를 몇 장 뽑을지 정하고, 직접 골라요. AI가 카드를 놓인 자리와 질문에 맞춰 읽어요. 생년월일은 쓰지 않아요.',
            `같은 리딩에 이어서 물어볼 수 있고, 질문 하나에 ${tarotFollowup}크레딧이에요. [카드 뽑기](/tarot)`,
          ],
        },
        {
          title: '궁합은 어떻게 보나요?',
          answer: [
            '두 사람의 생년월일을 넣으면 코드가 두 차트를 비교해서, 잘 맞는 곳과 부딪치는 곳을 이유와 함께 보여 줘요. 이 리포트는 무료예요. [두 사람 맞춰 보기](/compatibility/free)',
            `궁합 상담사는 두 사람에 대한 질문에 답해요. 질문 하나에 ${compatibilityTurn}크레딧이에요.`,
          ],
        },
        ...(yearOpen
          ? [
              twoReportsEnabled()
                ? {
                    title: '2027 리포트가 무엇인가요?',
                    answer: [
                      `한 해 동안 달마다 할 일 하나를 날짜, 할 말, 이유와 함께 알려 줘요. 만날 사람을 찾고 있으면 언제 어디를 볼지 알려 주고, 태어난 시간을 알면 얼굴도 그려 줘요. 만나는 사람이 있으면 둘의 이야기이고, 19살 미만이면 학교와 친구 이야기예요. 모든 날짜는 애플·구글·아웃룩 달력에 넣을 수 있어요. ${yearReport}크레딧이고, 한 번만 내요.`,
                      '무료 페이지에서는 눈여겨볼 달과 그 이유를 볼 수 있어요. [내 것 보기](/2027)',
                    ],
                  }
                : {
                    title: '2027 달력이 무엇인가요?',
                    answer: [
                      `한 해 전체를 한 페이지로 보여 줘요. 중요한 주와 그 이유, 달마다 표시된 날, 그리고 애플·구글·아웃룩 달력에 넣는 파일이 있어요. ${yearReport}크레딧이고, 한 번만 내요.`,
                      '무료 미리보기에서는 처음 나오는 중요한 주를 전부 볼 수 있어요. [무료 미리보기 보기](/2027)',
                    ],
                  },
            ]
          : []),
        {
          title: '리딩은 얼마나 자주 받는 게 좋나요?',
          answer: [
            '생각을 정리하는 데 도움이 될 만큼만 받으세요. 달력은 달마다, 오늘의 타로 카드는 날마다 바뀌어요. 같은 질문을 자꾸 되풀이하는 건 별로 도움이 되지 않아요.',
          ],
        },
        {
          title: '타로 리딩은 언제 하는 게 좋나요?',
          answer: [
            '정해진 시간은 없어요. 조용히 앉아 있을 수 있을 때, 질문을 또렷한 한 문장으로 적어 보세요.',
          ],
        },
      ],
    },
    {
      id: 'credits',
      title: '무료와 유료',
      questions: [
        {
          title: '돈을 내지 않고 무엇을 쓸 수 있나요?',
          answer: [
            '모두 무료이고 계정도 필요 없어요.',
            allFreeThings('ko', { yearOpen }).map(({ href, label }) => `[${label}](${href})`),
          ],
        },
        {
          title: '크레딧은 어디에 쓰나요?',
          answer: [
            '크레딧은 이런 데 써요.',
            paidThings('ko', { yearOpen }).map(({ label, price }) => `${label}: ${price}`),
            `타로 리딩은 ${tarotReading.largeSpreadMinCards}장부터 ${tarotReading.large}크레딧이에요. 카드를 뽑기 전에 가격이 보여요.`,
          ],
        },
        {
          title: '크레딧은 얼마인가요?',
          answer: [
            '팩으로 사고, 한 번만 결제해요.',
            packs.map(
              ({ credits: n, pricing }) => `${n}크레딧: ${formatPrice(pricing.krw, 'KRW', 'ko')}`
            ),
            '[가격 보기](/pricing)',
          ],
        },
        {
          title: '크레딧은 언제까지 쓸 수 있나요?',
          answer: [
            `산 크레딧은 ${BONUS_CREDIT_EXPIRATION_MONTHS}개월, 가입할 때 드리는 무료 ${SIGNUP_BONUS_CREDITS}크레딧은 ${SIGNUP_BONUS_VALID_DAYS}일 동안 쓸 수 있어요. 먼저 끝나는 크레딧부터 써요.`,
          ],
        },
        {
          title: '자동으로 결제되나요?',
          answer: ['아니요. 구독도 자동 갱신도 없어요. 직접 팩을 살 때만 결제돼요.'],
        },
        {
          title: '어떤 결제 방법을 쓸 수 있나요?',
          answer: [
            'Stripe를 통해 신용카드와 체크카드로 결제해요. 다른 결제 방법이 있으면 결제 화면에 보여요. 저희는 카드 번호를 볼 수 없어요.',
          ],
        },
      ],
    },
    {
      id: 'refunds',
      title: '환불',
      questions: [
        {
          title: '환불받을 수 있나요?',
          answer: [
            `네, 산 지 7일 안이고 그 팩의 크레딧을 하나도 쓰지 않았다면 받을 수 있어요. ${inMenu('account', 'ko')}를 열고, 구매 내역에서 그 팩의 환불을 눌러 주세요.`,
            '결제 회사 수수료인 약 3.5%와 300원은 빼고 돌려드려요. 결제한 방법 그대로, 영업일 기준 5~10일 안에 들어와요. 한 크레딧이라도 쓴 팩은 환불되지 않아요. [환불 정책 읽기](/policy/refund)',
          ],
        },
        {
          title: '리딩이 실패하면 크레딧은 어떻게 되나요?',
          answer: [
            '저희 쪽 문제로 답이 나오지 않았다면 크레딧이 저절로 돌아와요. 새로 고침하고 다시 해 보세요.',
            '답이 중간에 끊겼다면 언제 그랬는지 적어서 [문의해 주세요](/contact). 끝까지 나온 리딩은 마음에 들지 않아도 환불되지 않아요.',
          ],
        },
      ],
    },
    {
      id: 'account',
      title: '내 계정',
      questions: [
        {
          title: '계정 없이 쓸 수 있나요?',
          answer: [
            `네. 무료인 것은 모두 계정 없이 쓸 수 있어요. 상담사에게 묻거나, 타로 리딩을 받거나, 크레딧을 살 때만 로그인해요. 로그인은 무료이고, 새 계정에는 ${SIGNUP_BONUS_CREDITS}크레딧을 드려요.`,
          ],
        },
        {
          title: '비밀번호는 어떻게 다시 정하나요?',
          answer: [
            emailCode
              ? 'DestinyPal에는 비밀번호가 없어요. Google 계정이나 이메일로 보내 드리는 코드로 로그인해요. Google 비밀번호는 Google 계정에서 바꿀 수 있어요.'
              : 'DestinyPal에는 비밀번호가 없어요. Google 계정으로 로그인해요. Google 비밀번호는 Google 계정에서 바꿀 수 있어요.',
          ],
        },
        {
          title: '지난 리딩을 다시 볼 수 있나요?',
          answer: [
            `네, 로그인하면 볼 수 있어요. 타로 리딩은 ${inMenu('tarotHistory', 'ko')}에 있어요. 상담 대화는 상담사 메뉴의 지난 대화에 있어요.`,
          ],
        },
        {
          title: '몇 살부터 쓸 수 있나요?',
          answer: [
            '만 14세부터, EU에서는 만 16세부터예요. 만 18세 미만이면 먼저 보호자의 동의를 받아 주세요.',
          ],
        },
        {
          title: '계정은 어떻게 삭제하나요?',
          answer: [
            `${inMenu('account', 'ko')}를 열고 계정 삭제를 누른 다음, 확인을 위해 이메일 주소를 적어 주세요. 프로필, 추가한 사람, 대화, 리딩이 바로 삭제돼요. 쓰지 않은 크레딧은 사라져요.`,
            '결제 기록은 법에 따라 5년 동안 남아요. 공유한 링크는 최대 90일까지 열려요. 사진을 올린 적이 있다면 [문의해 주세요](/contact). 사진도 지워 드려요.',
          ],
        },
      ],
    },
    {
      id: 'data',
      title: '내 정보와 보안',
      questions: [
        {
          title: '내 데이터는 안전한가요?',
          answer: [
            '보내는 모든 정보는 오가는 동안 암호화돼요. 계정이 없으면 출생 정보는 내 브라우저에 저장돼요. 계정이 있으면 프로필, 추가한 사람, 대화, 리딩을 보관해서 다시 볼 수 있게 해 드려요.',
            '어느 쪽이든 차트가 빨리 열리도록 출생 정보를 이름 없이 최대 6개월 동안 보관해요. [개인정보처리방침 읽기](/policy/privacy)',
          ],
        },
        {
          title: '내 데이터를 팔거나 AI 학습에 쓰나요?',
          answer: [
            '아니요, 둘 다 하지 않아요. 질문을 하면 그 질문이 차트와 함께 답을 쓰는 AI 서비스로 전달돼요. 그 서비스도 이 내용을 학습에 쓸 수 없어요.',
          ],
        },
      ],
    },
    {
      id: 'site',
      title: '사이트 이용',
      questions: [
        {
          title: '내가 쓰는 언어로 볼 수 있나요?',
          answer: [
            `사이트는 ${KO_ENABLED ? '영어와 한국어로' : '영어로'} 되어 있어요. 상담사에게는 스페인어, 프랑스어, 한국어 같은 다른 언어로 물어볼 수 있고, 그 언어로 답해 드려요.`,
          ],
        },
        {
          title: '모바일 앱이 있나요?',
          answer: [
            '앱 스토어에는 없어요. 대신 사이트를 홈 화면에 추가하면 앱처럼 열려요. 아이폰에서는 공유를 누른 다음 홈 화면에 추가를 누르세요. 안드로이드에서는 브라우저 메뉴에서 홈 화면에 추가를 누르세요.',
          ],
        },
        {
          title: '리딩이 왜 오래 걸리나요?',
          answer: [
            '기다리는 동안 AI가 글을 쓰고 있어요. 긴 답은 더 오래 걸려요. 2분이 지나도 아무것도 나오지 않으면 새로 고침하고 다시 해 보세요.',
          ],
        },
        {
          title: '어떤 브라우저를 지원하나요?',
          answer: ['최신 버전의 Chrome, Safari, Edge, Firefox를 지원해요.'],
        },
      ],
    },
  ],
  contact: {
    title: '아직 궁금한 점이 있나요?',
    text: '문의해 주시면 영업일 기준 2일 안에 답해 드려요.',
    button: '문의하기',
  },
})
