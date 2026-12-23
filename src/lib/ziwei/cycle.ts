/** Circular counting shared by every rule. Branches are 子=0 … 亥=11, stems 甲=0 … 癸=9. */

function mod(n: number, size: number): number {
  return ((n % size) + size) % size
}

export const mod12 = (n: number): number => mod(n, 12)
export const mod10 = (n: number): number => mod(n, 10)
export const mod60 = (n: number): number => mod(n, 60)

/** Position in the sexagenary cycle (甲子 = 0) of a lunar or Ipchun year number. */
export const sexagenaryOfYear = (year: number): number => mod60(year - 4)

/** Sexagenary index of a stem and branch. They must share parity, as every real pair does. */
export const sexagenaryOf = (stem: number, branch: number): number => mod60(6 * stem - 5 * branch)

/** 五虎遁: stem of the palace or month on `branch` in a year with `yearStem`. 子 and 丑 follow 亥. */
export const tigerStem = (yearStem: number, branch: number): number =>
  mod10((yearStem % 5) * 2 + 2 + mod12(branch - 2))

/** 五鼠遁: stem of the 時辰 `hour` on a day with `dayStem`. */
export const ratStem = (dayStem: number, hour: number): number => mod10((dayStem % 5) * 2 + hour)
