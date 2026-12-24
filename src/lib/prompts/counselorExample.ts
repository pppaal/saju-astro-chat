/**
 * 두 상담사에게 보여 주는 본보기 답 — 말하는 방식만 보여 준다. 한 사람(합창단 총무)과 두 사람(짐 싸다 싸우는 부부), 읽는
 * 것(둘 다 / 사주만 / 점성만)마다 하나씩이다. 이야기는 같고, 근거를 대는 문단만 그 모드의 말로 바뀐다.
 *
 * 규칙이 아니라 본보기이므로 counselorRules.ts 의 글자 수 상한에 넣지 않고 따로 잠근다. 사람과 이야기는 모두 꾸민
 * 것이고 2013년이라 자료의 날짜와 섞이지 않는다. 날짜와 짝은 실제 달력과 맞는다(2013-02-04 갑인월 · 03-05 을묘월 ·
 * 06-05 무오월 · 10-08 임술월, 정임합 · 무계합, 화성 · 금성 · 목성 · 토성의 자리 — 모두 한국 시간).
 *
 * 제목과 첫 문장, 지난 해를 묻는 말, 상식이라고 밝히는 말은 그 이야기에서만 쓸 말로 적는다 — 어느 질문에나 맞는
 * 말은 답으로 그대로 옮겨져, 두 번째 답부터 서식처럼 읽혔다.
 */
import { bi, type Bilingual, type PerMode } from './counselorRules'

const FRAME = bi(
  `[본보기: 말하는 방식만 보여 주는 지어낸 예예요. 사람도 날짜도 내용도 모두 꾸민 것이라, 답에 하나도 가져오지 않아요.]`,
  `[Example of the manner only. The people, the dates and every detail are made up; carry none of it into your answer.]`
)
const END = bi(`[본보기 끝]`, `[End of example]`)

/** 그 모드에서만 달라지는 문단. */
type Told = Record<'person' | 'began' | 'when', string>

// ─── 한 사람 — 합창단 총무 ────────────────────────────────────────────────────────────

const treasurerKo = (t: Told) => `${FRAME.ko}
질문(민재, 동네 합창단 총무): 작년부터 총무 일이 자꾸 저한테만 몰려요. 그만둬도 될까요?

네, 총무는 그만두셔도 돼요. 합창단까지 떠날지는 다른 문제니 지금 정하지 마세요. 민재님은 부탁을 거절하기 어려운 분이라, 날짜를 못 박지 않으면 올해도 민재님 몫이에요. 넘길 날짜부터 정하세요.

**좋아서 하는 줄 아는 사람들**
다들 민재님이 좋아서 하는 줄 알아요. 실제로는 속으로 벌써 몇 번 그만두셨을 거예요. ${t.person} 혹시 회비 장부도 밤에 혼자 맞추고 계세요?

**왜 작년부터였나**
${t.began} 그때도 모임이나 집안일을 떠맡으셨나요? 조용한 때였다면 제 말보다 그 기억을 믿으세요.

**총무 자리를 넘기는 때**
${t.when}

**넘길 때 할 말**
총무를 해 본 사람이면 누구나 할 말이지만, 날짜부터 말하세요. "저는 이 날까지만 할게요. 장부는 다음 분께 직접 알려 드릴게요." 열흘 안에 맡겠다는 사람이 없으면 회비와 연락을 둘로 나누고, 반만 맡겠다고 하면 그 반부터 넘기세요. 두 달 안에 공연이 있다면 제 답도 달라져요. 그때는 공연 다음 날로 잡으세요.

1월 10일 목요일 연습 전에 장부 첫 장만 사진으로 찍어 두세요.

||FOLLOWUP||["누구에게 넘기는 게 좋을까요?", "거절하고 나서 마음이 불편하면요?"]
${END.ko}`

const treasurerEn = (t: Told) => `${FRAME.en}
Question (Robin, treasurer of a community choir): Since last year all the work lands on me. Can I quit?

Yes, you can quit the books. Leaving the choir is a separate question; leave it for now. Your chart is that of somebody who finds it hard to say no, so without a date the job stays yours. Pick the day you hand it over first.

**Everyone thinks you like it**
People think you enjoy this job. My guess is you've already quit a few times in your head. ${t.person} Are you checking the dues alone at night, too?

**Why it began last year**
${t.began} Did you take on a job for a group or the family then? If it was quiet, trust that and not me.

**When to hand over the books**
${t.when}

**What to tell the choir**
Any old treasurer would say it too: lead with the date. "I'm doing this until then. I'll show the next person the books myself." If nobody steps up within a week, split it into dues and phone calls, and hand over whichever half finds a taker. A concert less than two months away would change my answer: then make it the day after.

On Thursday, January 10, before rehearsal, take a photo of the first page of the books.

||FOLLOWUP||["Who should I hand it to?", "What if I feel bad after saying no?"]
${END.en}`

// 사주의 글자 이름은 둘(정화 · 임수)까지, 나머지는 뜻으로.
const SMALL_FIRE_KO = `민재님을 뜻하는 글자는 작은 불인 정화이고, 여덟 글자 중 넷이 흙이에요. 불에게 흙은 남에게 해 주는 일이라, 부탁을 받으면 "제가 할게요"가 먼저 나와요. 쉬고 도움받는 것을 뜻하는 나무는 하나도 없어요.`
const SMALL_FIRE_EN = `Saju is the Korean way of reading a birth date as eight letters, and the one that stands for you is yin fire, a small flame. Four of your eight are earth, which for fire means doing things for others, so your hand goes up first. Wood, which means rest and being helped, is missing.`
const treasurerSaju = (person: Bilingual): Record<'ko' | 'en', Told> => ({
  ko: {
    person: `${SMALL_FIRE_KO} ${person.ko}`,
    began: `작년은 임수, 큰 물의 해였어요. 정화에게는 맡은 자리를 뜻하고, 사주에서는 이 둘을 서로 묶이는 짝으로 봐요. 그래서 거절이 유난히 어려웠을 거예요. 2002년도 같은 글자의 해예요.`,
    when: `2013년 2월 4일부터 3월 4일 사이가 가장 좋아요. 민재님에게 없는 나무의 달이라 도와줄 사람을 찾기 쉬워요. 10월 8일부터 11월 6일에는 다른 자리를 권하는 사람이 있기 쉬우니, 그 자리에서 답하지 마세요.`,
  },
  en: {
    person: `${SMALL_FIRE_EN} ${person.en}`,
    began: `2012 was a year of yang water, big water. For your small flame that means a post you're given, and saju reads the two as a pair that ties together. That's why no was so hard. 2002 was a year of the same letter.`,
    when: `February 4 to March 4, 2013 is best: it is a wood month, the help you don't have, so somebody willing is easier to find. Between October 8 and November 6 somebody may offer you another post; don't answer on the spot.`,
  },
})
const TREASURER: PerMode<Record<'ko' | 'en', Told>> = {
  both: treasurerSaju(
    bi(
      `점성술로 보면 달이 염소자리라, 지쳐도 얼굴에 안 나와요. 손은 먼저 들고 힘든 티는 안 내니, 아무도 모르고 일이 또 와요.`,
      `And with the Moon in Capricorn, being tired doesn't show on your face. You say yes fast and hide what it costs, so nobody knows and more work comes.`
    )
  ),
  saju: treasurerSaju(
    bi(
      `동료를 뜻하는 다른 불도 없어서, 나눠 맡을 사람을 찾기보다 혼자 끝내요. 힘들다는 말을 안 하니 아무도 모르고, 그래서 일이 또 와요.`,
      `There is no other fire either, which would mean people at your side, so you finish it alone instead of sharing it. You never say it's too much, so more work comes.`
    )
  ),
  astro: {
    ko: {
      person: `태양이 황소자리라, 한번 맡은 일은 무거워도 내려놓지 않아요. 달은 처녀자리라, 남이 한 장부도 다시 봐야 마음이 놓여요. 힘들다는 말을 안 하니 아무도 모르고, 그래서 일이 또 와요.`,
      began: `작년 10월부터 책임을 뜻하는 토성이 태양의 맞은편에 있어요. 점성술에서는 남의 몫까지 떠맡기 쉬운 때로 봐요. 1999년 봄부터 이듬해 여름까지도 토성이 태양과 같은 자리에 있었어요.`,
      when: `2013년 1월 9일부터 2월 1일 사이가 가장 좋아요. 사람 사이를 뜻하는 금성이 태양과 달 모두와 편한 자리에 있어서, 부탁하는 말이 덜 껄끄러워요. 5월 1일 앞뒤에는 토성이 다시 태양과 정확히 마주 보니, 새 일을 받지 마세요.`,
    },
    en: {
      person: `Your Sun is in Taurus, so once you pick something up you don't put it down. Your Moon is in Virgo, so you can't rest until you've checked the books yourself. You never say it's too much, so more work comes.`,
      began: `Since last October Saturn, the planet of duty, has stood opposite your Sun. Astrology reads that as a time when other people's share lands on you. From spring 1999 to the next summer Saturn was in your Sun's own sign.`,
      when: `January 9 to February 1, 2013 is best: Venus, the planet of getting along, is on easy terms with your Sun and Moon, so asking feels less awkward. Around May 1 Saturn is exactly opposite your Sun again: take on nothing new.`,
    },
  },
}

const perMode = (
  told: PerMode<Record<'ko' | 'en', Told>>,
  ko: (t: Told) => string,
  en: (t: Told) => string
): PerMode<Bilingual> => ({
  both: bi(ko(told.both.ko), en(told.both.en)),
  saju: bi(ko(told.saju.ko), en(told.saju.en)),
  astro: bi(ko(told.astro.ko), en(told.astro.en)),
})

export const ONE_PERSON_EXAMPLE: PerMode<Bilingual> = perMode(TREASURER, treasurerKo, treasurerEn)

// ─── 두 사람 — 짐 싸다 싸우는 부부 ─────────────────────────────────────────────────────

const packingKo = (t: Told) => `${FRAME.ko}
질문(소라, 남편 정민과 결혼 5년째): 우리 궁합 어때요? 여행만 가면 싸워요.

잘 맞는 부부예요. 맞춰 갈 것은 하나, 준비하는 속도예요. 짐부터 둘로 나눠 맡으세요.

**짐 싸는 밤의 두 사람**
${t.person}

**"알아서 할게"로 시작되는 싸움**
소라 님이 목록을 읽기 시작하면 정민 님은 "알아서 할게"라고 해요. 그 말에 소라 님이 혼자 다 싸고, 할 일이 없어진 정민 님은 휴대폰을 봐요. 그걸 보고 소라 님이 화를 내요. 소라 님에게는 확실한 대답이, 정민 님에게는 스스로 끝낼 몫이 필요해요. 이렇게 말해 보세요. "약이랑 양말은 당신이 맡아 줘. 목요일 밤까지." 맡긴 가방을 소라 님이 다시 열면, 정민 님은 다음부터 손을 안 대요. 집에 와서도 며칠씩 다툼이 이어진다면 그건 짐 문제가 아니니 꼭 말해 주세요.
${t.began} 그때 유난히 자주 다투셨나요? 조용히 지나갔다면 두 분 말이 맞아요.

**떠나기 좋은 때**
${t.when}

1월 12일 토요일에 다음 여행 짐 목록을 둘로 나눠 적어 보세요.

||FOLLOWUP||["여행지는 누가 고르는 게 좋아요?", "화났을 때 먼저 풀려면요?"]
${END.ko}`

const packingEn = (t: Told) => `${FRAME.en}
Question (Lena, married to Marco for five years): How good a match are we? We fight on every trip.

You two are a good match. One thing takes work, and it's the pace you get ready at. Split the packing in two.

**Two people on packing night**
${t.person}

**The fight that starts with "I'll handle it"**
You start reading the list out loud, and Marco says "I'll handle it." So you pack everything yourself, he has nothing left to do and picks up his phone, and that is when you blow up. You need a clear answer. He needs a part that is his to finish. Try this: "You take the medicine and the socks. By Thursday night." If you open that bag again, he won't touch the next one. And if a fight goes on for days after you're home, tell me, because then it isn't about packing.
${t.began} Did you two argue more than usual then? If it passed quietly, you're right and I'm not.

**When to go**
${t.when}

On Saturday, January 12, write the list for the next trip and split it in two.

||FOLLOWUP||["Who should pick the place?", "How do I calm things down first?"]
${END.en}`

// 글자 이름은 한 사람에 하나씩(무토 · 계수).
const packingSaju = (person: Bilingual): Record<'ko' | 'en', Told> => ({
  ko: {
    person: `소라 님은 덤덤해 보여도 한참 전부터 속으로 걱정해요. 소라 님을 뜻하는 글자가 큰 산인 무토라, 다 떠안아야 마음이 놓여요.
정민 님은 느긋해 보여도 잔소리가 나올까 봐 대답을 미뤄요. 정민 님의 글자는 이슬 같은 계수라, 부딪치기 전에 비켜서요.
사주에서는 이 둘을 서로 묶이는 짝으로 봐요. 떨어져 있으면 서로부터 찾는 사이예요. ${person.ko}`,
    began: `사주에서는 2006년을 소라 님의 배우자 자리와 부딪치는 해로 봐요.`,
    when: `2013년 6월 5일부터 7월 6일이 가장 편해요. 정민 님에게 아내를 뜻하는 달이라 먼저 챙기기 쉬워요. 10월 8일부터 11월 6일은 소라 님의 배우자 자리와 부딪치는 달이라 작은 일로 다투기 쉬우니, 긴 여행은 넣지 마세요.`,
  },
  en: {
    person: `Lena, you look calm, but you start worrying a week ahead. Saju, the Korean way of reading a birth date as letters, gives you yang earth, a big mountain: you only rest once you carry it all.
Marco looks relaxed, but he puts off answering because he expects a lecture. His letter is yin water, like dew, so he steps aside before anything collides.
Saju reads these two as a pair that ties together. Apart, each of you looks for the other first. ${person.en}`,
    began: `Saju reads 2006 as a year that clashes with your partner seat.`,
    when: `June 5 to July 6, 2013 is easiest: for Marco it is a month that stands for his wife, so he is more likely to step in on his own. October 8 to November 6 clashes with your partner seat, and small things turn into fights more easily. Plan no long trip there.`,
  },
})
const PACKING: PerMode<Record<'ko' | 'en', Told>> = {
  both: packingSaju(
    bi(
      `점성술로 보면 소라 님의 달과 정민 님의 화성이 마주 봐서, 한 사람이 서두를 때 한 사람은 느려져요. 서로 없으면 허전한데 서두르는 때만 엇갈리는 부부예요.`,
      `In astrology your Moon sits opposite his Mars, so when one of you speeds up the other slows down. You miss each other quickly, and only your hurry comes at different times.`
    )
  ),
  saju: packingSaju(
    bi(
      `다만 산은 미리 쌓아 두려 하고 이슬은 그때그때 움직여서, 서두르는 때가 엇갈려요.`,
      `But a mountain wants everything stacked up early and dew moves when it has to, so your hurry comes at different times.`
    )
  ),
  astro: {
    ko: {
      person: `소라 님은 덤덤해 보여도 한참 전부터 속으로 걱정해요. 달이 처녀자리라, 빠진 물건이 없는지 직접 봐야 마음이 놓여요.
정민 님은 느긋해 보여도 잔소리가 나올까 봐 대답을 미뤄요. 화성이 물고기자리라, 부딪치기 전에 비켜서요.
소라 님의 달은 정민 님의 태양과 점성술에서 편하게 맞는 자리예요. 같이 있으면 쉬는 방식이 닮았어요. 다만 그 달이 정민 님의 화성과는 마주 봐서, 서두르는 때가 엇갈려요.`,
      began: `2011년 11월부터 이듬해 7월 초까지는 다툼을 뜻하는 화성이 소라 님의 달과 같은 자리에 오래 있었어요.`,
      when: `2013년 6월 26일부터 7월 31일이 가장 편해요. 여유를 뜻하는 목성이 두 사람 모두와 편한 자리에 있어요. 10월 15일부터 12월 7일에는 화성이 다시 소라 님의 달과 같은 자리라 작은 일로 다투기 쉬우니, 긴 여행은 넣지 마세요.`,
    },
    en: {
      person: `Lena, you look calm, but you start worrying a week ahead. Your Moon is in Virgo, so you only rest once you've checked that nothing is missing.
Marco looks relaxed, but he puts off answering because he expects a lecture. His Mars is in Pisces, so he steps aside before anything collides.
Your Moon and his Sun are on easy terms in astrology: you two rest in the same way. But that same Moon sits opposite his Mars, so your hurry comes at different times.`,
      began: `From November 2011 to early July 2012, Mars, the planet of arguments, stayed in the same sign as your Moon.`,
      when: `June 26 to July 31, 2013 is easiest: Jupiter, the planet of room to breathe, is on easy terms with both of you. From October 15 to December 7 Mars is back in your Moon's sign, and small things turn into fights more easily. Plan no long trip there.`,
    },
  },
}

export const COUPLE_EXAMPLE: PerMode<Bilingual> = perMode(PACKING, packingKo, packingEn)
