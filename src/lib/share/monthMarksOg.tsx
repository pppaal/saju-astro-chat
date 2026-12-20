/**
 * 링크 미리보기(next/og · satori)용 달력 칸 — /r/{token} 의 달 공유 미리보기와 /calendar 의 예시 미리보기가
 * 같이 쓴다. satori 는 자식이 여럿인 div 마다 display:flex 가 필요하고 inline <svg> 가 불안정해서,
 * 칸은 flex 줄로, 아이콘은 data-URI <img>(dayMarks.markDataUri)로 그린다. 글자는 날짜 숫자 · 요일뿐.
 */
import { markDataUri, monthCells, type MarkKind, type MarkPalette } from './dayMarks'

export interface MonthMarksOgProps {
  kinds: readonly MarkKind[]
  firstDow: number
  /** 요일 머리 7개(일요일부터). */
  heads: readonly string[]
  /** 칸 한 변(px). */
  cell: number
  gap: number
  palette: MarkPalette
  /** 칸 바탕 — 표시별로 덮어쓸 수 있다. */
  cellBg: string
  softBg?: Partial<Record<MarkKind, string>>
  numColor: string
  headColor: string
}

export function MonthMarksOg(p: MonthMarksOgProps) {
  const rows = monthCells(p.kinds, p.firstDow)
  const icon = Math.round(p.cell * 0.5)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: p.gap }}>
      <div style={{ display: 'flex', gap: p.gap }}>
        {p.heads.map((h, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              width: p.cell,
              justifyContent: 'center',
              fontSize: Math.round(p.cell * 0.3),
              color: p.headColor,
            }}
          >
            {h}
          </div>
        ))}
      </div>
      {rows.map((row, r) => (
        <div key={r} style={{ display: 'flex', gap: p.gap }}>
          {row.map((c, i) => {
            if (!c)
              return <div key={i} style={{ display: 'flex', width: p.cell, height: p.cell }} />
            const bg = p.softBg?.[c.k] ?? p.cellBg
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  position: 'relative',
                  width: p.cell,
                  height: p.cell,
                  borderRadius: Math.round(p.cell * 0.2),
                  background: bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    position: 'absolute',
                    top: Math.round(p.cell * 0.06),
                    left: Math.round(p.cell * 0.1),
                    fontSize: Math.round(p.cell * 0.24),
                    color: p.numColor,
                  }}
                >
                  {String(c.d)}
                </div>
                {/* satori(next/og) 는 <img> 만 그린다 — next/image 를 쓸 수 없다. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={markDataUri(c.k, { ...p.palette, cutout: bg }, icon)}
                  alt=""
                  width={icon}
                  height={icon}
                  style={{ marginTop: Math.round(p.cell * 0.16) }}
                />
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
