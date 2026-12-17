'use client'

/**
 * "Dates follow ___ time" 의 도시 이름 — 서버가 짐작한 존(쿠키 없으면 IP 존)이 아니라 보는 사람 기기의 존.
 *
 * 첫 방문자는 쿠키가 없어 서버가 IP 존(예: Chicago)으로 날짜를 센다. FortuneZoneSync 는 날짜가 다를 때만
 * 새로 받으므로, 날짜가 같은 런던 · 로스앤젤레스 방문자에게도 'Chicago time' 이 남았다. 여기서는 서버가
 * 그린 이름을 먼저 그대로 그리고(하이드레이션 경고 없음), 마운트 뒤 화면의 날짜가 기기의 오늘과 같으면
 * 기기 존의 도시로 바꾼다(labelZone). 날짜가 다르면 그대로 두고 FortuneZoneSync 의 새로 받기를 기다린다.
 * 서버 요청을 더 하지 않는다.
 */

import { useEffect, useState } from 'react'
import { deviceTimeZone } from '@/lib/datetime/dayBasisShared'
import { labelZone, zoneCityLabel } from '@/lib/fortune/viewerZone'

export default function FortuneZoneCity({
  serverZone,
  serverDate,
}: {
  /** 서버가 날짜를 센 존(IANA). */
  serverZone: string
  /** 서버가 그린 날짜 'YYYY-MM-DD'. */
  serverDate: string
}) {
  const [zone, setZone] = useState(serverZone)
  useEffect(() => {
    setZone(labelZone(serverZone, serverDate, deviceTimeZone(), new Date()))
  }, [serverZone, serverDate])
  return <span data-testid="fortune-zone-city">{zoneCityLabel(zone)}</span>
}
