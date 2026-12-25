/**
 * "When?" as a question about what to do soon (sheetExtras.askedTimes, turnNeeds.asksWhenToAct). Only then
 * come the next fourteen days, for two people the best three of them: a line of good days under "when will
 * he text me?" reads like a forecast of his text. Every question here follows a "should I?", because that is
 * what makes a bare "when?" a question about doing it.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { askedTimes } from '@/lib/destiny/sheetExtras'
import { asksOfLoveDay } from '@/lib/destiny/turnNeeds'

const ACT = [
  ['ok and when', 'is it worth asking for a raise'],
  ['so when?', 'Is it a good idea to sell the car?'],
  ['when tho', 'should i quit the gym'],
  ['And if yes, when exactly?', 'Can I ask for my deposit back?'],
  ['when do i do it', 'should i cut my hair'],
  ['When can we start?', 'Should we rent the bigger place?'],
  ['ok but when is the best time', 'should i move out'],
  ["when's good?", 'do i hand the shop over or keep it?'],
  ['when would be better, now or later?', 'is it worth it to switch banks'],
  ['when am i supposed to do that', 'should we get a dog'],
  ['how soon?', 'should i leave the band'],
  ['which day do i pick', 'do i return the couch or not'],
  ['when should i text him'],
  ['when can i bring it up again'],
  ['when can we talk to the kids about it'],
  ['when do i tell her about the loan'],
  ['When should we tell my parents we are moving in together?'],
  ["When's a good time to call my dad?"],
  ['How soon should I apply?'],
  ['when to send it to my boss?'],
  ['when will be a good time to ask'],
  ['when do you think i should ask her'],
  ['When should my husband tell his brother?'],
  ['He takes days when I text him. When do I say something?'],
  ['그럼 언제?', '거래처에서 저를 데려가고 싶대요. 옮겨도 될까요?'],
  ['언제쯤이 좋아요?', '헬스장 끊을까요 말까요?'],
  ['언제요?', '소파를 바꾸는 게 나을까요?'],
  ['언제가 나을까요?', '이사를 가야 할까요?'],
  ['언제 옮기면 돼요?', '방을 옮겨도 될까요?'],
  ['그러면 언제 하는 게 좋을까요', '머리 잘라도 돼요?'],
  ['언제쯤이면 될까요?', '차를 팔아도 될까요?'],
  ['언제부터 시작하면 좋아요?', '영어 학원을 다녀야 할까요?'],
  ['언제 그만둘 수 있어요?', '동호회를 그만둘까요?'],
  ['언제 말해요?', '엄마한테 비밀번호 바꾼다고 말해도 될까요?'],
  ['엄마한테 언제 말해요?'],
  ['언제 연락하는 게 좋을까요?'],
  ['민호한테 언제 말해요?'],
  ['언제 얘기 꺼낼까요?'],
  ['부모님께 언제 말씀드려야 할까요?'],
  ['사과는 언제 하면 좋을까요? 전화로 하려고요.'],
  ['제가 언제 연락할까요?'],
  ['남편이 언제 사장님한테 말하는 게 좋을까요?'],
  ['언제 답을 하면 좋겠어요?'],
  ['서류는 언제 접수해요?'],
  ['부모님 언제 찾아뵐까요?', '부모님 댁에 갈까요?'],
  ['회사는 언제 그만둘까요?', '이직해도 될까요?'],
  ['when do u think i should tell her'],
  ['when am i allowed to text him again'],
  ['when shud i text him'],
  ['Should I tell my landlord about the leak before the holidays? If so when?'],
  ['He asked for space. Should I message him? When?'],
  ['Tell me when.', 'should i sell the piano'],
  ['언제가 좋을지 알려주세요', '편지를 써도 될까요?'],
  ['언제 헤어지자고 해요?', '헤어지는 게 맞을까요?'],
  ['언제 시작하죠?', '운동을 해야 할까요?'],
  ['언제로 잡을까요?', '여행을 가도 될까요?'],
  ['언제쯤 만나는 게 좋아요?', '한번 더 만나 볼까요?'],
  ['승진 얘기 언제 꺼낼까요?'],
  ['그럼 언제쯤 말 걸까요?', '제가 먼저 말 걸어도 될까요?'],
  ['가게 언제 접어요?', '가게를 접는 게 나을까요?'],
  ['언제 알려줄까요?', '친구한테 알려줘도 될까요?'],
  ['엄마한테 언제 말해 줘야 해요?'],
] as const

/** About the past. */
const PAST = [
  ['when did it start?', 'should i call him about the roof?'],
  ['When was that?', 'Should I ask her again?'],
  ['when did he tell her?'],
  ['since when?', 'should i call her?'],
  ['what day was it', 'should i bring it up'],
  ['그게 언제였죠?', '그 얘기를 다시 꺼낼까요?'],
  ['언제 그랬어요?', '그만 만나는 게 나을까요?'],
  ['언제부터 그랬어요?', '병원에 가야 할까요?'],
  ['언제 전화했어요?'],
  ['처음 만난 게 언제죠?', '다시 연락해도 될까요?'],
  ['제가 언제 그런 말을 했어요?'],
  ['며칠 전에 연락했어요'],
  ['언제부터 잘못된 걸까요', '헤어질까요?'],
] as const

/** When something will come by itself. */
const HAPPENS = [
  ['when does it pay off', 'should i keep the shop?'],
  ['When will it get better?', 'Should I keep the shop?'],
  ['when will it be ok?', 'should i keep the shop?'],
  ['when is it going to be over', 'should i wait it out?'],
  ['when will i get the job', 'should i ask them again?'],
  ['When do I stop missing him?', 'Should I delete his number?'],
  ['when do i meet someone', 'should i move to a new city?'],
  ['When can I expect results?', 'Should I start the diet?'],
  ['How soon will I feel better?', 'Should I take the break?'],
  ['so when?', 'can we be happy again'],
  ['언제쯤 괜찮아질까요?', '가게를 계속해도 될까요?'],
  ['언제 풀려요?', '가게를 계속해도 될까요?'],
  ['언제쯤 마음이 편해져요?', '번호를 지울까요?'],
  ['언제 취직돼요?', '자격증을 따야 할까요?'],
  ['언제 끝날까요?', '좀 더 버텨야 할까요?'],
  ['언제 좋은 사람 만날까요?', '소개팅 앱을 지울까요?'],
  ['언제 팔릴까요?', '집을 내놓는 게 나을까요?'],
  ['언제쯤 결과가 나와요?', '다시 물어봐도 될까요?'],
  ['언제까지 기다려요?', '더 기다려야 할까요?'],
  ['언제까지 이렇게 살아요?', '이사를 가야 할까요?'],
  ['그럼 언제 돈이 들어와요?', '가게를 해도 될까요?'],
  ['그 사람 마음은 언제 바뀔까요?', '기다려도 될까요?'],
  ['언제쯤요?', '저 이번에 합격할까요?'],
  ['when do i get my money back', 'should i call the bank'],
  ['when can i start trusting him again', 'should i take him back'],
  ['언제쯤 잊을 수 있을까요?', '번호를 지울까요?'],
  ['언제 살 빠져요?', '다이어트를 시작할까요?'],
  ['승진 언제 해요?', '이 회사를 계속 다녀도 될까요?'],
  ['언제쯤 다시 잘 지낼 수 있을까요?', '제가 먼저 연락할까요?'],
  ['언제쯤이면 덜 힘들까요', '헤어지는 게 나을까요?'],
  ['언제 자리 잡을까요?', '이직해도 될까요?'],
  ['언제 빚 다 갚아요?', '가게를 접을까요?'],
  ['언제쯤 안 싸울까요?', '같이 살아도 될까요?'],
] as const

/** What somebody else will do. */
const OTHERS = [
  ['when will he text me'],
  ['When is she going to call?'],
  ['when does he say it back', 'should i say it first?'],
  ["when's he gonna apologize"],
  ['how soon will they reply?'],
  ['What day will he call?', 'Should I wait for him?'],
  ['when can i expect his answer?', 'should i wait?'],
  ['언제 연락 와요?'],
  ['언제쯤 전화가 올까요?'],
  ['그 사람은 언제 연락할까요?'],
  ['남자친구가 언제 사과할까요?'],
  ['민호가 언제 먼저 말할까요?'],
  ['오빠 언제 답장할까요?'],
  ['언제 연락 줄까요?'],
  ['언제 저한테 연락할까요?'],
  ['언제쯤 답장을 받을 수 있을까요?'],
  ['언제 돌아와요?', '기다려도 될까요?'],
  ['Will she text me first? If yes when?'],
  ['Is he going to leave me? When?', 'Should I apologize?'],
  ['그 사람이 연락할까요? 언제요?', '기다려도 될까요?'],
  ['남편이 먼저 말할까요? 언제쯤요?'],
  ['저한테 언제 솔직하게 말할까요 그 사람'],
  ['언제 전화한대요?'],
  ['결과 언제 알려줘요?', '다시 물어봐도 될까요?'],
  ['언제 용서해 줄까요?', '먼저 사과할까요?'],
] as const

/** "When" that asks nothing. */
const JOINING = [
  ['when i was young i could say anything'],
  ['When I text him he takes days to answer. Is that normal?'],
  ['he gets loud when i ask', 'should i stay with him?'],
  ['i feel sick when i call her'],
  ['even when i tell him no?', 'should i stay?'],
  ["i'll do it when i can", 'should i call the bank?'],
  ['thats when i called him'],
  ['언제나 제가 먼저 연락해요'],
  ['언제든 말해도 돼요?'],
  ['언제나 그래요', '제가 참아야 할까요?'],
  ['언제 한번 밥 먹자고 얘기할게요'],
  ['며칠째 연락이 없어요'],
] as const

const at = {
  birthYear: 1990,
  today: '2026-12-26',
  timeZone: 'Asia/Seoul',
  names: ['지수', '민호'],
}
/** One person gets the fourteen days, two people the best of them. */
const near = ([said, before]: readonly string[]) => {
  const texts = before ? [said, before] : [said]
  return [true, false].map((fortnight) => askedTimes(texts, { ...at, fortnight }).soon)
}
const first = (rows: ReadonlyArray<readonly string[]>) =>
  rows.map((r) => [r.join(' < '), r] as const)

describe('when to do it: the next days', () => {
  it.each(first(ACT))('%s', (_, row) => expect(near(row)).toEqual([true, true]))
})
describe.each([
  ['the past', PAST],
  ['what comes by itself', HAPPENS],
  ['what somebody else does', OTHERS],
  ['when as a joining word', JOINING],
] as const)('%s: no days', (_, rows) => {
  it.each(first(rows))('%s', (_name, row) => expect(near(row)).toEqual([false, false]))
})

it('has thirty questions and more in each language', () => {
  const all = [...ACT, ...PAST, ...HAPPENS, ...OTHERS, ...JOINING].map(([said]) => said)
  expect(new Set(all).size).toBeGreaterThanOrEqual(all.length - 1)
  const ko = all.filter((s) => /[가-힣]/.test(s)).length
  expect(Math.min(ko, all.length - ko)).toBeGreaterThanOrEqual(30)
})

it('a day word still brings the days, whoever acts', () => {
  expect(askedTimes(['그 사람 오늘 언제 연락 올까요?'], at).soon).toBe(true)
  expect(askedTimes(['when will he call, today or tomorrow?'], at).soon).toBe(true)
})

describe('a talk is no love day, whatever it is about', () => {
  it.each([
    ['언제쯤이 좋아요?', '결혼하기로 했는데 부모님께 언제 말씀드려야 할까요?'],
    ['부모님께 결혼한다고 언제 말해요?'],
    ['So when?', "We're getting married. Should I tell my ex?"],
    ['when do we tell my mom about the engagement'],
    ['프러포즈를 받았는데 부모님께는 언제 말할까요?'],
    ['그럼 언제 말해요?', '봄에 식을 올리는데 예식장 얘기를 아직 못 했어요.'],
  ])('%s', (...texts) => expect(asksOfLoveDay(texts)).toBe(false))
  it.each([
    ['언제가 좋아요?', '프러포즈하면서 뭐라고 말할까요?'],
    ['언제 결혼하자고 말할까요?'],
    ['when do i ask her to marry me'],
    ['Which day?', 'He told my dad already. When should we have the wedding?'],
    ['when should i ask her out on a second date'],
    // 'Tell me' is said to the counselor.
    ['결혼식을 5월에 하려는데 언제가 좋을지 알려주세요'],
    ['5월에 결혼하려고 해요. 언제가 좋은지 말해 주세요'],
    ['tell me when we should get married in may'],
    ['We want to marry in June. Can you tell me when?'],
  ])('%s: a love day', (...texts) => expect(asksOfLoveDay(texts)).toBe(true))
})
