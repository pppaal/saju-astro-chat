/**
 * What stands under a shared life curve: ages, never years. The first year would be the birth year of the person who
 * sends it. Links made before this rule hold years, so both kinds of number come in here.
 */
export function lifeAges(marks: readonly string[] | undefined, isKo: boolean): string[] {
  const numbers = (marks ?? []).slice(0, 4).map(Number)
  if (numbers.some((n) => !Number.isInteger(n))) return []
  return numbers.map((n) => {
    const age = n - numbers[0]
    if (age === 0) return isKo ? '태어난 때' : 'Birth'
    return isKo ? `${age}세` : `Age ${age}`
  })
}
