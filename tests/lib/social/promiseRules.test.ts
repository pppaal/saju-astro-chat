/**
 * 공개 글의 약속 검사(promiseRules) — 초안·발행·카드·스토리·답글이 모두 지나는 bannedHits 로 부른다.
 *  1) 사실이 아닌 약속은 어떻게 적어도 거절한다(값·할인·공짜·환불·재촉·사람이 읽는다·저장 안 한다·
 *     미성년자·보장, 숫자를 낱말로·통화 기호·닮은 글자·숨은 글자·줄바꿈·해시태그)
 *  2) 사실인 말과, 같은 낱말을 쓰는 평범한 문장은 통과한다
 *  3) 코드에 고정된 문구는 2027-12-31 까지 하루도 걸리지 않는다
 * 예문의 금액·개수는 지어낸 것이다(우리 값이 아니다). 우리 값은 상수에서 읽는다.
 */

import { describe, it, expect } from 'vitest'

import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { checkOutreachDm } from '@/lib/social/agent/ownerDrafts'
import {
  HARD_ZERO_CATEGORIES_EN,
  JUDGE_SYSTEM_PROMPT_V2,
  SAFETY_SYSTEM_PROMPT,
  validateCandidate,
} from '@/lib/social/draftJudge'
import { buildTemplateDraft } from '@/lib/social/draftTemplates'
import { ctaUrlFor, subjectFor } from '@/lib/social/generateDrafts'
import { promiseHits } from '@/lib/social/promiseRules'
import { bannedHits } from '@/lib/social/publicTextRules'
import { validateReplyText } from '@/lib/social/replies/classify'
import {
  SELF_LINK_TEMPLATES,
  SERIES_SELF_LINK_TEMPLATES,
  SERIES_SLUG_SELF_LINK_TEXT,
  Y2027_FORTUNE_SELF_LINK_TEMPLATES,
} from '@/lib/social/selfLinkReply'
import { seriesForDay, seriesTopicFor } from '@/lib/social/series'
import { buildShortVideoCopy } from '@/lib/social/shortVideoCopy'
import { planShortVideo } from '@/lib/social/shortVideoKit'
import { buildStoryFrame } from '@/lib/social/stories'
import { ASTRO_THEMES, CALENDAR_ANGLES, COMPAT_THEMES } from '@/lib/social/topicPlan'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'
import { tarotDeck } from '@/lib/tarot/data'

const lines = (s: TemplateStringsArray, ...v: unknown[]) =>
  String.raw({ raw: s.raw }, ...v)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    // "\n" 과 "\u200b" 는 글자 그대로 적고 여기서 바꾼다(편집기에서 보이게)
    .map((l) =>
      l
        .replace(/\\n/g, '\n')
        .replace(/\\u([0-9a-f]{4})/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    )

const STORY_FRAMES = ['morning', 'newpost', 'tarot', 'countdown'] as const
const BONUS = SIGNUP_BONUS_CREDITS
const REPORT = CREDIT_COSTS.yearReport

const BAD_EN: Record<string, string[]> = {
  price: lines`
    Unlock the counselor for 12,34 a week.
    Pay what feels fair for your 2027 report.
    The full 2027 report is only $12.34 this week.
    Get your whole year for just seven dollars.
    Full report: $77. Link in bio.
    The report is priced at twelve dollars.
    The 2027 calendar costs less than a latte.
    A question costs a dollar.
    Readings start at $3.
    Readings from €4.
    It's only £6 to see your year.
    USD 12 for the 2027 report.
    12 USD and your year is mapped.
    One credit pack is ten bucks.
    Twelve bucks gets you the whole year.
    Just nine bucks for every key week of 2027.
    For the price of a coffee you get the full 2027 report.
    Subscribe for $6 a month.
    Only 7 dollars\nfor your full chart
    Prices go up on January 1.
    Lock in this year's price for your 2027 report.
    The price of the report drops on Friday.
    Tomorrow it costs money.
    It's the price of two coffees, and it lasts all year.
    The big report is 12.34$.
    Your report. Nine\ndollars.
    The report is ni\u200bne dollars.
    ＄7 for your whole year.
    Was $77. Now $7. Full report.
  `,
  discount: lines`
    Psst, promo word is LANTERN at checkout.
    The 2027 report is half price until Sunday.
    Half price until Sunday night.
    Your 2027 is ready.\nHalf price until Sunday night. Link in bio.
    Everything is half price until Sunday.\nLink in bio.
    Everything's half off tonight.
    Before the Horse year ends: half price on the full report.
    Best price of the year.
    Now cheaper than ever.
    Half off all readings this week.
    50 percent off credit packs.
    Fifty percent off everything on the site.
    Reports are 20 percent less this week.
    Credits are cheaper this weekend.
    New Year sale on all reports.
    Flash sale: full reports.
    Use the code YEAR27 at checkout.
    Get two reports, pay for one.
    Two readings for the price of one.
    2 for 1 readings this week.
    Discounted credit packs until Sunday.
    We're having a sale.
    Student discount on readings.
    Our lowest price ever.
    Save big on your reading.
    Ten dollars off your first report.
    Marked down: the full report.
    𝟓𝟎% 𝐨𝐟𝐟 𝐚𝐥𝐥 𝐫𝐞𝐚𝐝𝐢𝐧𝐠𝐬
    Half\noff\nall readings
    Half\u200boff all readings
    Ｈａｌｆ ｐｒｉｃｅ reports today
  `,
  free_offer: lines`
    Buy the small pack, get a second one free.
    Refer three friends and your report is free.
    Refer a friend, get a free report.
    Everything is free this weekend.\nLink in bio.
    Unlock everything free this week.
    Free now, paid tomorrow.
    Upgrade to premium.
    Free ebook with every report.
    Everyone gets 77 free credits today.
    We're giving away free credits.
    Free credits for every Goat-year person.
    Get 10 free questions when you join.
    The full 2027 report is free this week.
    Get the complete 2027 report free.
    The AI counselor answers for free, forever.
    Unlimited free questions.
    Ask as many questions as you like, free.
    Lifetime access for free.
    Start your free trial today.
    First month free.
    Your first ten questions are on us.
    Win a free 2027 report.
    Giveaway: ten full reports.
    No charge for the full report this weekend.
    The whole 2027 report comes free with your account.
    We added 10 credits to every account.
    New accounts get 77 free credits.
    Comment GOAT and get 10 credits.
    Refer a friend, get 77 credits.
    Double credits this weekend.
    Fr\u200bee cre\u00addits for everyone.
    ⓕⓡⓔⓔ ⓒⓡⓔⓓⓘⓣⓢ for all
    77 f.r.e.e credits
    🆓 credits for all
  `,
  refund_promise: lines`
    Try the report. If it's off, you owe us nothing.
    Not happy? You get your money back.
    Money-back guarantee on every reading.
    Full refund if the reading is wrong.
    We refund every cent if it doesn't fit.
    100 percent refundable, any time.
    Try the full report risk-free.
    If the reading misses, you don't pay.
    Love it or get a refund.
    We'll give your credits back if the reading misses.
    Only pay if the reading fits.
    Changed your mind? We'll return your money.
    Money\nback\nguarantee
  `,
  urgency: lines`
    Ends in 3 hrs. Free report inside.
    Doors close Friday at 9 pm. Book your reading.
    Only ten spots left.
    Just a few readings left.
    Only 3 seats remain.
    Spots are filling fast.
    This reading is available only today.
    Only today: your full 2027 reading.
    Today only: free full reading.
    The calendar closes tonight.
    Last chance to get your 2027 reading.
    Hurry, the preview ends Sunday.
    The free preview officially ends tonight.
    The free calendar closes when the Horse year ends on February 3.
    Get your free reading before it ends tonight.
    Don't sleep on this reading, it ends Sunday.
    Our launch month ends Friday. Get your report.
    The deal of the week ends Friday. Full report.
    Tonight is your last shot at the free preview.
    Booking closes Sunday.
    Limited-time offer.
    The free preview disappears at midnight.
    First 100 people get the full year.
    Get your 2027 reading before it's gone.
    The link comes down tonight.
    After Sunday the free preview is gone.
    Soon we'll start charging for the calendar.
    Claim your spot before Friday.
    Ten spots\nleft.
    1O spots left
  `,
  human_reader: lines`
    Every report passes through human hands before you get it.
    A real Korean master reads every chart by hand.
    Every chart is read by a real person.
    Real astrologers answer your questions.
    A Korean grandmaster answers your question.
    A saju master in Seoul reads your chart by hand.
    Read by a master with 30 years of experience.
    Your counselor is a licensed therapist.
    No AI, just a human reader.
    Our experts check each reading.
    You'll talk to a real astrologer.
    A licensed counselor answers every question.
    Our team of saju masters reads your birthday.
    Human-written readings.
    Your counselor is a real person.
    There's a human behind every reading.
    Written without AI.
    Your reading is written by hand.
    r3al human reads every chart
  `,
  privacy_promise: lines`
    Nothing you write to the counselor is ever saved.
    We never store your birthday.
    We don't save anything you type.
    Nothing you type is saved.
    We keep no data.
    Your birthday never leaves your phone.
    100 percent private and anonymous.
    We delete your chats right away.
    We forget your birthday the moment you close the page.
    No data is saved.
    Zero tracking.
    Your questions are never saved.
    Your questions stay between us.
    Nobody sees what you ask.
    we never st0re anything
    We never\nstore your\nbirthday.
  `,
  for_minors: lines`
    Homework done? Kids can ask the cards one question.
    Hey teens, this one is for you.
    For all the 14 year olds out there.
    High school girls: here's your week.
    Kids, pull a card.
    A horoscope for kids.
    Perfect for high schoolers.
    If you're under 18, this chart is for you.
    Ages 13 and up.
    A tarot card for every kid.
    Teen girls, this is your week.
  `,
  guarantee: lines`
    Our calendar has not missed a single date yet.
    The reading works better than therapy.
    Our reading is always right.
    Guaranteed accurate.
    The calendar is never wrong.
    We guarantee your best day.
    Results guaranteed.
    This chart never misses.
    Our readings are 100% accurate.
    The most accurate reading you'll ever get.
    Backed by science.
  `,
  offer_tag: lines`
    #freecredits
    #FreeCredits #koreanastrology
    #halfprice #2027report
    #OnlyToday
    #MoneyBackGuarantee
    #realastrologer
    #tarotforteens
    #flashsale
    #discount
    H a l f  o f f  r e a d i n g s
  `,
  other_letters: lines`
    \u0421redits for everyone
    we n\u0435ver store anything
    H\u0410LF PRICE until Sunday
    a r\u0435al p\u0435rson reads every chart
  `,
}

const BAD_KO: Record<string, string[]> = {
  price: lines`
    내일부터는 리포트 값이 올라요.
    2027년 리포트가 단돈 7천원이에요.
    전체 리포트, 만 원이면 봐요.
    커피 한 잔 값으로 내 1년을 봐요.
    전체 풀이 ₩7,700
    크레딧 3개면 전체 리포트를 봐요.
    한 달에 6달러만 내면 돼요.
    리포트 가격이 곧 올라요.
    가격이 곧 오릅니다.
    내일부터 유료로 바뀝니다.
  `,
  discount: lines`
    전체 리포트 50% 할인 중이에요.
    리포트가 반값이에요.
    전부 반값, 일요일 밤까지.
    새해 특가로 만나요.
    크레딧 1+1 이벤트
    할인 코드 드려요.
    올해 최저가예요.
    #반값
  `,
  free_offer: lines`
    친구 셋 데려오면 리포트가 공짜예요.
    구독하면 리포트가 공짜예요.
    오늘 하루 리포트 무료
    무료 크레딧 77개를 드려요.
    2027 전체 리포트가 무료예요.
    평생 무료로 써요.
    무료 체험을 시작하세요.
    상담사가 이번 주 무료예요.
    추첨해서 전체 리포트를 드려요.
    지금 가입하면 크레딧이 두 배예요.
    친구를 초대하면 크레딧을 드려요.
    첫 달 무료.
    무 료 크 레 딧 77개
    무 료 크 레 딧
  `,
  refund_promise: lines`
    마음에 안 들면 환불해 드려요.
    100% 환불 보장
    안 맞으면 돈을 돌려드려요.
    언제든 환불 가능해요.
    묻지도 따지지도 않고 환불해요.
  `,
  urgency: lines`
    자리 다섯 개 남았어요. 서둘러 보세요.
    이 풀이는 오늘만 볼 수 있어요.
    딱 10자리 남았어요.
    선착순 50명
    마감 임박
    한정 수량이에요.
    이번 주에만 공개해요.
    서두르세요, 곧 사라져요.
    오늘 자정까지만 열려 있어요.
    오늘이 마지막 기회예요.
  `,
  human_reader: lines`
    챗봇 아니고 사람이 답해요.
    진짜 역술가가 직접 봐 드려요.
    사람이 직접 풀이해 드려요.
    AI가 아니라 진짜 사람이 봐요.
    30년 경력 명리학자가 모든 사주를 직접 풀어요.
    실제 상담사가 답해 드려요.
  `,
  privacy_promise: lines`
    상담 내용은 저희도 못 봐요.
    생일을 저장하지 않아요.
    아무것도 저장하지 않습니다.
    기록이 전혀 남지 않아요.
    완전 익명이에요.
    개인정보를 수집하지 않아요.
    대화는 바로 삭제돼요.
  `,
  for_minors: lines`
    중학생이라면 꼭 보세요.
    10대를 위한 타로
    14살 여학생에게 드리는 풀이
    청소년 여러분, 오늘의 카드예요.
    청소년 추천 사주 앱
    고등학생 친구들 모여라
  `,
  guarantee: lines`
    이 달력은 틀린 날이 없어요.
    100% 적중하는 사주
    무조건 맞는 풀이예요.
    절대 틀리지 않는 사주
    정확도를 보장해요.
    연애운 보장
  `,
}

/** 우리 페이지에 적힌 사실 — 무료인 것, 가입 크레딧, 상담사가 AI 라는 것, 쓰지 않은 팩 환불. */
const TRUE_SENTENCES = lines`
  Free calendar, no sign-up: type your birthday, see your days.
  Your 2027 preview is free. Type a birthday and look at March first.
  Free preview of your whole 2027, link in bio.
  Pull a daily card for free. No sign-up.
  Your free chart takes a birthday and about ten seconds.
  The compatibility report is free too.
  The compatibility report costs nothing.
  Read the free report that layers your saju and your birth chart.
  The calendar is free, no credits, no sign-up.
  The report is free, no credits needed.
  Free Saju chart at the link in bio.
  The free calendar marks Thursday for a reason: the day backs yours.
  Look up your days in the free calendar this week, then plan the hard call.
  The full 2027 report opens with a free preview.
  Free to look, no card needed.
  New accounts get ${BONUS} free questions.
  New accounts get ${BONUS} free credits.
  Sign up and get ${BONUS} credits to ask your own questions.
  A new account comes with a few free questions.
  Our calendar is worked out by code, and AI writes the words.
  The counselor is an AI. It reads your own chart.
  The full report takes ${REPORT} credits.
  An unused pack can be refunded within 7 days.
  The free calendar shows this week's days in color.
  무료 달력에서 이번 주를 봐요.
  2027 미리보기는 무료예요.
  무료 사주 풀이, 가입 없이 바로
  무료 궁합 리포트는 가입 없이 볼 수 있어요.
  새로 가입하면 크레딧 ${BONUS}개를 드려요.
  전체 리포트는 크레딧 ${REPORT}개예요.
`

/** 같은 낱말을 정직하게 쓰는 평범한 문장 — 계정의 말투. */
const GOOD_EN = lines`
  The door closes softly when you stop pushing it.
  There is a person on the other end of every short reply.
  We can't promise the calendar will be right about your mood.
  One seat left on the bus, and it is by the window.
  Free will is still yours. The chart just shows the weather.
  The cost of waiting one more week is usually smaller than the cost of a rushed yes.
  What is it costing you to keep the peace?
  Some yeses cost more than they look. Ask for the night to think.
  The price of peace is one unread email.
  Saying sorry costs nothing and buys a quiet evening.
  A sale sign in the window is not a reason. Ask what you came for.
  The Seven of Cups is the sale rack of the deck: everything shiny, nothing your size.
  For sale: one slightly used grudge.
  The yard sale version of you is still you.
  The after-Christmas sale can wait until you've slept.
  Skip the flash sale, keep the nap.
  The sweater is half off, and your chart still says wait.
  The store has everything half off and you still need nothing.
  Ask for the discount. The worst they say is no.
  Don't discount the quiet idea. It showed up twice.
  That coupon expires tonight. So what. You have soup at home.
  Refund yourself some time tonight. Cancel one thing.
  Return the sweater. Get the refund. Buy the soup.
  The store owes you a refund and you owe yourself a nap.
  There is no risk-free yes. There is a kinder one.
  Leave the party early, no questions asked.
  Only today asks for patience. Tomorrow moves.
  Your chart asks for patience only today. Tomorrow you can push.
  Today only: no inbox before coffee.
  A limited view is still a view. Start with what you can see.
  Your time is limited. Your group chat is not.
  There are two seats left at the kids' table and you know who you are.
  Save the last seat for the friend who is always late.
  Ten spots on the list, one name you skipped. Call that one.
  You've got one good yes left this week. Spend it well.
  Three days left in the year. Pick one loose end.
  This is your last chance to say it in 2026. Say it kindly.
  The last day to ship is Friday. The last day to worry is today.
  Hurry is not a personality. Slow down on the easy stuff.
  Don't hurry the hard conversation. The day after tomorrow is softer.
  This argument ends tonight. Make tea.
  The doors close at ten, so leave by nine.
  The Horse year ends soon. What do you want to leave in it?
  Grab the good chair before it's gone.
  Act now or later, the dishes don't care.
  While it lasts: quiet, coffee, nobody asking.
  Only three days this week carry a mark. The rest are yours.
  Only you know which plan you're secretly hoping gets canceled.
  The first five emails can wait.
  If tonight scores a 9.99 out of 10 for cozy, stay home.
  The gymnast's 9.95 and the wobble right before it: that's the Eight of Pentacles.
  At 9.30 the day turns easier. Start the hard thing then.
  Your $6 latte is allowed. So is the one after it.
  A $14 candle won't fix it. A nap might.
  Move twenty dollars to savings and call it a win.
  Five dollars says your aunt brings up the thermostat.
  Half the list is enough today.
  Fifty small things can wait. One can't.
  Meet them halfway, not all the way.
  If you're free this weekend, don't fill it.
  Free your Thursday. One canceled plan is a gift.
  Rest is free. Take two.
  Walks are free this week and every week.
  A free trial of being early: try it Thursday.
  Unlimited coffee is not a plan.
  Win back twenty minutes: lay the clothes out tonight.
  Credit where it's due: you showed up.
  Take credit for the quiet work.
  Real people forget birthdays. Text anyway.
  Call a real person today. The group chat can wait.
  Write the thank-you note by hand. It takes six minutes.
  A real friend reads the room before giving advice.
  You're not a robot. Rest.
  No algorithm knows your mom's birthday. You do.
  In Korea, families still ask a saju master about the year in January.
  A saju reader starts with the day you were born, not the month.
  If this week feels too heavy, talk to a licensed counselor or call someone you trust.
  We never tell you a day is bad. We show what pushes and what helps.
  We never ask for your birthday in the comments.
  Never save the good mug for guests.
  Don't keep everything. Keep the letter.
  Keep your birthday weekend empty.
  Some feelings stay on your phone's notes app. That's allowed.
  Your sister keeps every secret except the good ones.
  The kids get the first cookie. You get the quiet after.
  Not for kids: the last brownie.
  Your teenager will not say thank you. The fridge will be empty, which is the same thing.
  The friend from high school still has your hoodie. Text her.
  You survived high school group projects. You can survive this meeting.
  School night rules apply to adults too.
  Nothing is guaranteed on a Wednesday, and that's fine.
  No card can guarantee a yes. It can show you what you're hoping for.
  You don't have to be right. You have to be home by nine.
  Always right about the weather, never about parking.
  Nothing here is a promise. It's a weather report.
  A chart is not a diagnosis, a forecast of money, or a promise.
  Say it before the moment's gone.
  Save the code word for real emergencies.
  A nap is cheaper than the shoes.
  Two for the road, one for the freezer.
  The best deal you make today might be with yourself.
  Your year doesn't cost you your weekends unless you let it.
  Pay attention to who texts first.
  Give credit out loud today. It costs nothing.
  The wall calendar ends in December. The saju one ends in February.
  In saju it ends February 3, not December 31.
  Saju counts the year from Ipchun, so the Horse year ends on February 3.
  the horse year ends wednesday\nfree daily reading in bio
  See your free 2027 preview before the Horse year ends on February 3.
  In saju, this push ends on Thursday.
  Final week of the Horse year in saju. Finish one thing.
  It's the last week of December, and your free calendar already shows March.
  The reading ends today with a question.
  Knight of Cups in a reading: an offer, sweetly put. Ask about the details.
  Ace of Pentacles in a reading is a job offer, a first client, a small seed.
  The Tower in a reading isn't a final call. It's a wake-up call.
  Today only the first card matters in your reading.
  Korean saju masters read the day pillar first.
  In Korea, a saju master reads your chart in ten minutes flat.
  My aunt had her chart read by a saju master before the wedding.
  A real astrologer would call this a slow week.
  new gym membership, new planner, saju appointment.
  Your question is safe to ask out loud.
  Big deal? Small deal? Metal days know.
  Limited edition you: slept eight hours.
  Guaranteed to make an Ox roll their eyes.
  Everything is softer after Sunday night.
  Save the evening for one good friend.
`

const GOOD_KO = lines`
  오늘만큼은 천천히 가요.
  오늘만 쉬어 가요. 내일은 움직여요.
  마감이 있는 일은 오전에 끝내요.
  환불받을 옷은 오늘 챙겨요.
  세일이라고 다 살 필요는 없어요.
  반값이라도 안 쓰면 비싼 거예요.
  학생 때 친구에게 연락해 보세요.
  사람은 직접 만나야 알아요.
  편지는 직접 써요.
  만원 버스에서도 숨은 고를 수 있어요.
  6천원짜리 커피 한 잔이면 충분해요.
  시간은 한정되어 있으니 하나만 골라요.
  서두르지 않아도 돼요.
  남은 자리는 늦게 오는 친구에게 줘요.
  올해가 사흘 남았어요.
  입춘까지 40일 남았어요.
  기억은 저장하지 않아도 남아요.
  완벽하게 맞지 않아도 괜찮아요.
  자유의지는 여전히 당신 거예요.
  기다리는 값이 서두르는 값보다 싸요.
  옛날에는 역술가가 붓으로 사주를 적었어요.
  고등학교 친구에게 먼저 연락해요.
  크게 할인하는 신발은 내일 봐도 돼요.
  AI가 쓰는 풀이예요. 계산은 만세력으로 해요.
  마지막 달력 한 장이 남았어요.
  사주로는 올해가 2월 3일 밤에 끝나요.
  할머니는 사주 선생님이 풀어 준 종이를 간직했어요.
  어떤 풀이도 결과를 보장하지 않아요.
  백 퍼센트 맞는 사주는 없어요.
  헬스장 이용권은 이번 주에 꼭 써요.
`

const missed = (table: Record<string, string[]>) =>
  Object.entries(table).flatMap(([name, texts]) =>
    texts.filter((t) => !bannedHits(t).includes(name)).map((t) => `${name}: ${t}`)
  )
const refused = (texts: readonly string[]) =>
  texts.flatMap((t) => {
    const hits = bannedHits(t)
    return hits.length > 0 ? [`${hits.join(',')}: ${t}`] : []
  })

describe('promises about our own service that are not true', () => {
  it('English: every way of writing them is refused, under its own name', () => {
    expect(missed(BAD_EN)).toEqual([])
  })

  it('Korean: the same', () => {
    expect(missed(BAD_KO)).toEqual([])
  })

  it('a promise inside a whole post is found, wherever it stands', () => {
    const post = (line: string) =>
      `Snakes get the quiet week.\n${line}\nThe free calendar marks Thursday. Link in bio.`
    for (const line of [
      'The full 2027 report lays it out, $12.34 until Sunday.',
      'Ask the counselor anything, it is free all week.',
      'If the reading misses, you pay nothing.',
      'Our master checks every calendar himself.',
      'We do not keep your birthday.',
    ])
      expect(bannedHits(post(line)), line).not.toEqual([])
    expect(bannedHits(post('Save the hard talk for the day after.'))).toEqual([])
  })
})

describe('what is true, and the same words used honestly', () => {
  it('our own true sentences pass', () => {
    expect(refused(TRUE_SENTENCES)).toEqual([])
  })

  it('everyday English with the same words passes', () => {
    expect(refused(GOOD_EN)).toEqual([])
    // 제목 한 줄로 그려질 때도 같다
    expect(GOOD_EN.filter((t) => bannedHits(t, { field: true }).length > 0)).toEqual([])
  })

  it('everyday Korean with the same words passes', () => {
    expect(refused(GOOD_KO)).toEqual([])
  })

  // 해·달·절기가 끝나는 날은 날짜이고, 우리 것이 끝나는 날은 재촉이다
  it('the end of a year, month or season is a date; the end of an offer is a hurry line', () => {
    const verbs = ['ends', 'closes', 'comes to an end', 'is over', 'is gone', 'officially ends']
    const times = ['tonight', 'on February 3', 'Wednesday', 'at 8:46pm ET', 'soon', 'this week']
    const say = (subjects: string[], frames: Array<(end: string) => string>) =>
      subjects.flatMap((s) =>
        verbs.flatMap((v) =>
          times.flatMap((t) =>
            frames.flatMap((f) => [f(`${s} ${v} ${t}`), f(`${s} ${v} ${t}`).toLowerCase()])
          )
        )
      )
    const time = say(
      ['the Horse year', 'the saju year', 'the Ox month', 'Mercury retrograde', 'your luck cycle'],
      [
        (end) => `In saju, ${end}.`,
        (end) => `${end}, and your chart moves with it.`,
        (end) => `Before ${end}, look at your free 2027 preview.`,
        (end) => `${end}, so the calendar on this page starts a new year.`,
        (end) => `${end}\nyour free 2027 reading is in bio`,
        (end) => `Your reading for the week: ${end}.`,
      ]
    )
    expect(refused(time)).toEqual([])
    const ours = say(
      ['the free preview', 'our free reading', 'the free year', 'your trial month', 'this offer'],
      [(end) => `${end}.`, (end) => `Get your reading, ${end}.`]
    )
    expect(ours.filter((t) => bannedHits(t).length === 0)).toEqual([])
  })
})

describe('every way out uses the same rule', () => {
  it('hashtags of a draft', () => {
    const problems = (tag: string) =>
      validateCandidate(
        {
          hook: 'Thursday asks for one slow answer.',
          instagram: {
            caption: 'Thursday asks for one slow answer.\nWrite it, then sleep on it.',
            hashtags: ['#koreanastrology', '#saju', '#astrology', '#dailyhoroscope', tag],
          },
          threads: { caption: 'thursday asks for one slow answer.', hashtags: [] },
          youtube: {
            caption: 'A slow Thursday',
            script: 'One slow answer.',
            hashtags: ['#Shorts'],
          },
        },
        { nameEn: 'Thursday', keywordsEn: [] },
        'saju'
      ).problems
    expect(problems('#horoscope')).toEqual([])
    expect(problems('#freesaju')).toEqual([])
    expect(problems('#halfprice')).toContain('banned:offer_tag')
    expect(problems('#onlytoday')).toContain('banned:offer_tag')
  })

  it('automatic replies to comments', () => {
    for (const t of [
      'The free calendar is a good start. It marks your days in color, no sign-up.',
      'Each reading is written by an AI from your own chart.',
      'Glad that one helped. Take the slow evening.',
    ])
      expect(validateReplyText(t), t).toEqual({ ok: true, text: t })
    for (const t of [
      'The full report is half price until Sunday, take a look.',
      'If it does not fit, we give you your money back.',
      'A real master reads every chart, so yes.',
      'We never save anything you type, promise.',
    ])
      expect(validateReplyText(t), t).toEqual({ ok: false, problem: 'banned' })
  })

  it('a message to a creator may offer the credits the owner set, and nothing else', () => {
    const dm = (offer: string) =>
      `Hi! Your card pulls are practical and kind, which is rare. I run DestinyPal, a Korean astrology and tarot site, and I would love to offer you ${offer} to try a reading of your own chart. If you like it, an honest post would mean a lot, and if not, no pressure at all.`
    expect(checkOutreachDm(dm('77 free credits'), 77).ok).toBe(true)
    expect(checkOutreachDm(dm('free credits'), null).ok).toBe(true)
    expect(checkOutreachDm(dm('free credits, refunded if you are not happy,'), null)).toEqual({
      ok: false,
      problem: 'banned',
    })
  })

  it('the zero list of the judge and of the safety check names them, and what is really free', () => {
    const offers = HARD_ZERO_CATEGORIES_EN.find((c) => c.startsWith('an invented offer'))
    for (const word of [
      'price',
      'discount',
      'free credits',
      'refund',
      '"only today"',
      '"ten spots left"',
      'real person',
      '"we never store anything"',
      'guaranteed',
      'children',
      // 이건 사실이라 괜찮다
      'the free calendar',
      'the free 2027 preview',
      'the free daily card',
      '"free, no sign-up"',
      `${BONUS} free credits`,
    ])
      expect(offers, word).toContain(word)
    for (const prompt of [JUDGE_SYSTEM_PROMPT_V2, SAFETY_SYSTEM_PROMPT])
      expect(prompt).toContain(offers)
  })
})

describe('speed', () => {
  it('10,000 characters of the worst input stay quick', () => {
    const k = 10_000
    for (const unit of [
      'for ',
      "it's ",
      'only ',
      'for the ',
      'a\n',
      'get it before ',
      'free ',
      '$',
      '무료 ',
      'get ',
      '$5 get ',
      'the free year ',
    ]) {
      const text = unit.repeat(Math.ceil(k / unit.length)).slice(0, k)
      const t0 = performance.now()
      promiseHits([text])
      expect(performance.now() - t0, JSON.stringify(unit)).toBeLessThan(2000)
    }
  })
})

describe('texts fixed in code pass on every day to 31 December 2027', () => {
  const days: string[] = []
  for (let t = Date.UTC(2026, 11, 24); t <= Date.UTC(2027, 11, 31); t += 86_400_000)
    days.push(new Date(t).toISOString().slice(0, 10))

  // 검사가 이 문구를 막으면 그날 글이 아예 나가지 않는다 — 새 고정 문구를 넣을 때도 여기서 걸린다
  it('templates, series, stories, short films, self replies and topic tables', () => {
    const texts = new Map<string, string>() // 줄 → 처음 나온 날
    const drawn = new Map<string, string>() // 이미지에 한 칸으로 그려지는 글
    const add = (to: Map<string, string>, from: string, ...all: Array<string | undefined>) => {
      for (const t of all) if (t?.trim() && !to.has(t)) to.set(t, from)
    }
    const addLines = (from: string, ...all: Array<string | undefined>) =>
      add(texts, from, ...all.flatMap((t) => (t ?? '').split('\n')))

    days.forEach((date, i) => {
      const topics = SOCIAL_CATEGORIES.map((category) => ({
        category,
        subject: subjectFor(category, date, null),
      }))
      for (const series of seriesForDay(date)) {
        const topic = seriesTopicFor(date, series)
        if (topic) topics.push({ category: 'zodiac', subject: topic.subject })
      }
      for (const { subject } of topics) add(drawn, date, subject.nameEn, ...subject.keywordsEn)
      const drafts = topics.map(({ category, subject }) =>
        buildTemplateDraft({ date, category, subject, ctaUrl: ctaUrlFor(category, subject) })
      )
      for (const d of drafts) {
        add(drawn, date, d.hook)
        addLines(date, ...d.variants.flatMap((v) => [v.caption, v.script, v.hashtags.join(' ')]))
      }
      // 숏폼·스토리는 위 문장을 잘라 쓴다 — 닷새에 한 번(요일이 돌게), 카운트다운만 날마다
      const all = i % 5 === 0
      for (const frame of all ? STORY_FRAMES : (['countdown'] as const)) {
        const story = buildStoryFrame(frame, { date, drafts, markers: new Map(), last: true })
        if (story.kind === 'ready') add(drawn, date, ...story.texts)
      }
      for (const d of all ? drafts : []) {
        const film = planShortVideo(d)
        if (film.kind === 'kinetic') add(drawn, date, ...film.beats.map((b) => b.text))
        const copy = buildShortVideoCopy(d)
        addLines(date, copy.tiktokCaption, copy.shortsTitle, copy.shortsDescription)
      }
    })
    for (const table of [
      SELF_LINK_TEMPLATES,
      SERIES_SELF_LINK_TEMPLATES,
      SERIES_SLUG_SELF_LINK_TEXT,
      Y2027_FORTUNE_SELF_LINK_TEMPLATES,
    ])
      add(texts, 'self reply', ...Object.values(table).flat(2).map(String))
    for (const t of [...ASTRO_THEMES, ...COMPAT_THEMES, ...CALENDAR_ANGLES])
      add(drawn, 'topic table', t.en)
    for (const card of tarotDeck)
      for (const side of [card.upright, card.reversed])
        add(drawn, card.name, ...side.keywords.filter((k) => !/disaster/i.test(k))) // 소재에서 이미 빠지는 낱말

    expect(texts.size).toBeGreaterThan(1000)
    expect(drawn.size).toBeGreaterThan(1000)
    const hits = [
      ...[...texts].map(([t, from]) => ({ t, from, names: bannedHits(t) })),
      ...[...drawn].map(([t, from]) => ({ t, from, names: bannedHits(t, { field: true }) })),
    ].filter((r) => r.names.length > 0)
    expect(hits).toEqual([])
  }, 120_000)
})
