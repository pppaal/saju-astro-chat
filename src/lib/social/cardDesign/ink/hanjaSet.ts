// Every character InkHanja-900.ttf can draw (the font was subset to exactly these offline; a test checks this
// set against widths.ts HANJA, which scripts/social/build-ink-tables.py reads from the font itself).
export const HANJA_SET = new Set(
  Array.from(
    '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥木火土金水年月日時星緣運命天地陰陽週春夏秋冬'
  )
)
