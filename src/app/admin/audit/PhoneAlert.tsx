import Link from 'next/link'
import { ALERT_AUDIT, alertOf, casesOfNote } from '@/lib/admin/alertTexts'
import { repairPage } from '@/lib/money/kinds'

const LINK = 'text-stone-500 underline hover:text-stone-800'

/** 폰 알림 행이면 폰에 간 문장과 갈 곳, 아니면 null. */
export function phoneAlertOf(row: { action: string; targetId: string | null; metadata: unknown }) {
  if (row.action !== ALERT_AUDIT.action) return null
  const cases = casesOfNote(row.metadata)
  const alert = alertOf(row.targetId, cases)
  if (!alert) return null
  // 점검·복구 화면은 결제를 하나씩 받으므로, 여럿이면 결제마다 링크를 준다.
  const links =
    row.targetId === 'paid_no_credit' && cases.length > 1
      ? cases.map((payment, i) => ({ name: `결제 ${i + 1} 열기`, url: repairPage(payment) }))
      : [{ name: '화면 열기', url: alert.url }]
  return { body: alert.body, links }
}

/** 폰에 간 문장 그대로 보여 준다 — 알림을 켠 기기가 없으면 여기가 유일한 자리다. */
export default function PhoneAlert({ body, links }: NonNullable<ReturnType<typeof phoneAlertOf>>) {
  return (
    <>
      {body}
      {links.map(({ name, url }) => (
        <span key={url}>
          {' '}
          <Link href={url} className={LINK}>
            {name}
          </Link>
        </span>
      ))}
    </>
  )
}
