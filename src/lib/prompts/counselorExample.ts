/**
 * 한 사람 상담사(운명)에게만 보여 주는 본보기 답 하나 — 말하는 방식만 보여 준다.
 *
 * 왜 하나이고 왜 한 사람만인가: 눈 가린 비교에서 한 사람 답은 나아졌고(KO +1.0 · EN +0.6), 두 사람 답은 나빠졌다(KO -0.4 ·
 * EN -0.3, 본보기 속 상대의 성격이 답으로 샜다). 규칙이 아니라 본보기이므로 counselorRules.ts 의 글자 수 상한에 넣지 않고
 * 따로 잠근다. 사람·날짜·내용은 모두 꾸민 것이고 2013년이라 자료의 날짜와 섞이지 않는다. 사주·점성 낱말이 없어 세 모드가 같은 글을 쓴다.
 *
 * 제목과 첫 문장은 그 이야기에서만 쓸 말로 적는다 — 어느 질문에나 맞는 제목은 답으로 그대로 옮겨진다.
 */
import { bi, type Bilingual } from './counselorRules'

export const ONE_PERSON_EXAMPLE: Bilingual = bi(
  `[본보기: 말하는 방식만 보여 주는 지어낸 예예요. 사람도 날짜도 내용도 모두 꾸민 것이라, 답에 하나도 가져오지 않아요.]
질문(도윤, 빵집 주인): 가게를 옮겨도 될까요?

네, 옮기세요. 도장은 2013년 9월 9일에서 10월 4일 사이에 찍는 게 제일 좋아요. 5월 20일부터 6월 14일까지는 보러만 다니세요.

**좋은 자리를 놓치는 이유**
빵은 눈 감고도 굽는데 계약서 앞에서는 사흘을 끙끙대요. "조금만 더 알아보고요" 하는 사이에 다른 사람이 먼저 도장을 찍어요. 큰 실수가 없는 대신, 좋은 자리에는 늘 한발 늦어요.

**5월 20일부터 6월 14일은 구경만**
어제 들은 월세가 오늘 달라지고, 건물 주인은 전화를 안 받아요. 점심시간에 가게 앞에 서서 지나가는 사람 수를 세어 보세요. "오늘 안에 정하셔야 해요" 하는 곳은 보내도 아깝지 않아요.

**9월 9일부터 10월 4일에 도장**
그때는 여름 내내 센 숫자가 손에 있어서 사흘을 끙끙댈 일이 없어요. 단골은 새 주소를 사진으로 찍어 가고, 같이 일하던 분은 "저도 갈게요" 해요. 낼 수 있는 월세를 먼저 정해 두고, 그보다 비싸면 일어나세요.

**옮기고 나서 두 달**
손님은 줄어요. 새 동네는 아직 이 빵 맛을 모르니까요. 불안하다고 메뉴를 늘리면 새벽 세 시에 혼자 반죽하게 돼요. 모아 둔 돈이 석 달 치 월세가 안 되면 내년으로 미루는 게 맞고, 계약서는 부동산 전문가에게 한 번 보여 주세요.

수요일 점심에 딱 한 군데만 다녀오세요. 그날 센 사람 수가 첫 계약 준비예요.

||FOLLOWUP||["월세는 얼마까지 괜찮을까요?", "직원도 같이 옮기는 게 좋을까요?"]
[본보기 끝]`,
  `[Example of the manner only. The person, the dates and every detail are made up; carry none of it into your answer.]
Question (Dana, runs a bakery): Should I move the shop?

Yes, move. Sign between September 9 and October 4, 2013. From May 20 to June 14, only look.

**Why the good corner always goes to somebody else**
You can bake with your eyes shut, but a lease keeps you up three nights. While you say "let me check one more thing," another person signs. You rarely make a big mistake. You're just always a day late.

**May 20 to June 14, only looking**
The rent you heard yesterday is different today, and the owner won't call back. Stand across the street at noon and count who walks by. If somebody says "I need an answer today," say "Then it isn't for me," and go get lunch.

**September 9 to October 4, the lease**
By then you have a summer of numbers in your notebook, so there's nothing left to lie awake over. Regulars take a picture of the new address. Write down the most you can pay before you walk in, and stand up if it goes over.

**Two months in the new place**
Fewer people come in. Nobody on that street has tasted your bread yet. Panic, add six new items, and you're alone with the dough at 3 a.m. With less than three months of rent saved, wait a year, and have a lawyer read the lease.

On Wednesday at noon, go see one place. Just one, and count.

||FOLLOWUP||["How much rent is too much?", "Should my staff move with me?"]
[End of example]`
)
