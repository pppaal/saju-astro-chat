import type { Version } from '@/lib/admin/counselorCompare/questions'
import type { TalkView } from '@/lib/admin/counselorCompare/view'
import { LETTERS, VERSION_NAME } from './TalkCard'

/** 여덟 질문을 다 고른 뒤에: 어느 상담사가 몇 번 나았는지. 한도에 걸려 일찍 끝났으면 답이 다 온 질문만 센다. */
export default function Summary({ talks: all, ended }: { talks: TalkView[]; ended: boolean }) {
  const talks = all.filter((t) => t.choice)
  if (!talks.length) return null
  if (!talks.every((t) => t.versions)) {
    const ready = ended ? all.filter((t) => LETTERS.every((l) => t.answers[l] === 'done')) : all
    return (
      <p className="mt-6 text-stone-600">
        질문 {ready.length}개 중에 {talks.length}개를 골랐어요. 다 고르면 어느 답이 어느
        상담사였는지 나와요.
      </p>
    )
  }
  const rows = (Object.keys(VERSION_NAME) as Version[]).map((version) => {
    const mine = (t: TalkView) => (l: string) => t.versions?.[l as '가'] === version
    return {
      version,
      best: talks.filter((t) => mine(t)(t.choice!.best)).length,
      good: talks.filter((t) => t.choice!.good.some(mine(t))).length,
    }
  })
  const same = talks.filter((t) => t.choice!.best === 'same').length
  return (
    <section
      aria-label="고른 결과"
      className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
    >
      <h2 className="text-lg font-semibold">고른 결과</h2>
      <table className="mt-3 w-full text-left">
        <thead className="text-sm text-stone-600">
          <tr>
            <th className="py-2 pr-3 font-medium">상담사</th>
            <th className="py-2 pr-3 font-medium">제일 좋았던 질문</th>
            <th className="py-2 font-medium">돈이 아깝지 않은 답</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.version} className="border-t border-stone-200">
              <th scope="row" className="py-3 pr-3 font-medium">
                {VERSION_NAME[r.version]}
              </th>
              <td className="py-3 pr-3 tabular-nums">{r.best}개</td>
              <td className="py-3 tabular-nums">{r.good}개</td>
            </tr>
          ))}
        </tbody>
      </table>
      {talks.length < all.length && (
        <p className="mt-2 text-sm text-stone-600">답이 셋 다 온 질문 {talks.length}개로 봤어요.</p>
      )}
      {same > 0 && <p className="mt-2 text-sm text-stone-600">비슷하다고 한 질문: {same}개</p>}
      <p className="mt-3 text-sm leading-relaxed text-stone-600">
        질문마다 답이 하나씩이라 우연이 섞여 있어요. 확실히 별로인 쪽을 빼는 데까지만 믿어 주세요.
      </p>
    </section>
  )
}
