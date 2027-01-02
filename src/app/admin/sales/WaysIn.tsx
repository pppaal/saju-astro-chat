'use client'

// 어느 글에서 왔나, 그리고 글을 몇 명이 봤나.

import type { LabelCounts, SalesReport } from '@/lib/sales/types'
import type { ReachView } from '@/lib/social/reach/types'
import { Fold, Inner, NUMBER } from './parts'
import * as words from './postWords'
import { cellText, countText, plain } from './words'

const HEAD = 'pb-2 pl-1 text-right align-bottom font-medium'

function Cells({ counts }: { counts: LabelCounts }) {
  return words.WAY_COLUMNS.map(({ step }) => (
    <td key={step} className={NUMBER}>
      <span className={typeof counts[step] === 'number' ? '' : 'text-xs text-stone-500'}>
        {cellText(counts[step])}
      </span>
    </td>
  ))
}

const Columns = () =>
  words.WAY_COLUMNS.map(({ step, head }) => (
    <th key={step} scope="col" className={`w-[14%] ${HEAD}`}>
      {head[0]} <br />
      {head[1]}
    </th>
  ))

/** 어느 글이 사람을 데려왔나. 본 사람 수는 글 옆에 두기만 한다. */
export function WaysIn({ report, reach }: { report: SalesReport; reach: ReachView | null }) {
  const { rows, nobody } = words.wayRows(report, reach?.reached)
  const texts = words.textLine(reach?.reached)
  const days = words.dayLines(report.labelDays)
  return (
    <Fold title="어디서 왔나" hint={words.postsHint(report)}>
      <p className="mb-2 text-[13px] text-stone-500">지난 28일이에요.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="pb-2 text-left align-bottom font-medium">
                어디서
              </th>
              <th scope="col" className={`w-[17%] ${HEAD}`}>
                글을 <br />본 수
              </th>
              <Columns />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-t border-stone-100 text-stone-900">
                <th scope="row" className="py-1.5 text-left align-baseline font-medium">
                  {row.name}
                  {row.more && (
                    <span className="block text-xs font-normal text-stone-500">{row.more}</span>
                  )}
                </th>
                <td className={NUMBER}>{row.reached === undefined ? '–' : plain(row.reached)}</td>
                <Cells counts={row.counts} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-1 border-t border-stone-200 pt-3 text-[13px] text-stone-600">
        {nobody.length > 0 && <li>아무도 안 온 곳: {nobody.join(', ')}.</li>}
        <li>{words.SEEN_NOTE}</li>
        {texts && <li>{texts}</li>}
        <li>{words.profileText(report.profileLink)}</li>
        <li>{words.WAYS_NOTE}</li>
      </ul>
      <Inner title="인스타그램 같은 앱 안에서" className="mt-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-stone-500">
              <th scope="col" className="pb-2 text-left align-bottom font-medium">
                어디로 열었나
              </th>
              <Columns />
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['앱 안', report.inApp.app],
                ['사파리, 크롬', report.inApp.browser],
              ] as const
            ).map(([name, counts]) => (
              <tr key={name} className="border-t border-stone-100 text-stone-900">
                <th scope="row" className="py-1.5 text-left font-medium">
                  {name}
                  <span className="block text-xs font-normal text-stone-500">
                    로그인 창 {countText(counts.signin, '명')}
                  </span>
                </th>
                <Cells counts={counts} />
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-stone-100 py-2 text-[13px] text-stone-600">
          앱 안에서는 구글 로그인이 안 돼요. ‘브라우저로 열기’를 누른 사람:{' '}
          {countText(report.openedOutside, '명')}
        </p>
      </Inner>
      {days.length > 0 && (
        <Inner title="날마다 보기">
          <ul className="space-y-1 pb-2 text-[13px]">
            {days.map(({ day, text }) => (
              <li key={day}>
                <span className="text-stone-500">{day}</span> {text}
              </li>
            ))}
          </ul>
        </Inner>
      )}
    </Fold>
  )
}

/** 글을 처음 본 사람과 팔로워. 참고하는 숫자라 AI는 읽지 않는다. */
export function Reach({ reach, now }: { reach: ReachView | null; now: string }) {
  const faults = reach ? words.reachFaults(reach) : []
  const rows = reach && reach.days.length > 0 ? words.reachRows(reach, now) : []
  const short = rows.filter((row) => row.onlyDays !== null)
  return (
    <Fold
      title="인스타그램과 쓰레드"
      hint={faults[0] ?? words.reachHint(reach, now)}
      warn={faults.length > 0}
    >
      {faults.map((fault) => (
        <p key={fault} className="mb-2 text-sm text-rose-700">
          {fault}
        </p>
      ))}
      {rows.length === 0 ? (
        <p className="text-sm text-stone-700">{words.reachHint(reach, now)}</p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-stone-500">
                <th scope="col" className="pb-2 text-left align-bottom font-medium">
                  처음 본 사람
                </th>
                <th scope="col" className={HEAD}>
                  어제
                </th>
                <th scope="col" className={HEAD}>
                  7일
                </th>
                <th scope="col" className={HEAD}>
                  프로필 <br />
                  열어 봄
                </th>
                <th scope="col" className={HEAD}>
                  팔로워
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-t border-stone-100 text-stone-900">
                  <th scope="row" className="py-2 text-left align-baseline font-medium">
                    {row.name}
                  </th>
                  <td className={NUMBER}>{row.yesterday}</td>
                  <td className={NUMBER}>{row.week}</td>
                  <td className={NUMBER}>{row.profile}</td>
                  <td className={NUMBER}>
                    {row.followers}
                    {row.change && (
                      <span className="block text-xs text-stone-500">7일에 {row.change}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-2 border-t border-stone-200 pt-3 text-sm text-stone-700">
            {rows.map((row) => (
              <li key={row.name}>
                <strong className="font-semibold">{row.name}:</strong> {row.rule}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-stone-500">
            {words.THREADS_NOTE}
            {short.map((row) => ` ${row.name}은 7일 가운데 ${row.onlyDays}일만 읽었어요.`)} 어제는
            미국 날짜예요. AI는 이 숫자를 보지 않아요.
          </p>
        </>
      )}
    </Fold>
  )
}
