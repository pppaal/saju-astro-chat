/**
 * Equation of time in minutes: true solar time minus mean solar time (-14 in mid February, +16 in
 * early November). Low-precision solar position of the Astronomical Almanac, good to a few seconds
 * between 1900 and 2050. The saju engine does not apply it (docs/SOLAR_TIME_CONVENTION.md); here it
 * serves the `true-solar` option and the notice that a birth sits near an hour boundary.
 */
const J2000_MS = Date.UTC(2000, 0, 1, 12)
const RAD = Math.PI / 180

export function equationOfTimeMinutes(utc: Date): number {
  const days = (utc.getTime() - J2000_MS) / 86_400_000
  const anomaly = (357.528 + 0.9856003 * days) * RAD
  const meanLongitude = 280.46 + 0.9856474 * days
  const longitude = (meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const obliquity = (23.439 - 0.0000004 * days) * RAD
  const rightAscension =
    Math.atan2(Math.cos(obliquity) * Math.sin(longitude), Math.cos(longitude)) / RAD
  const degrees = meanLongitude - rightAscension
  return (degrees - 360 * Math.round(degrees / 360)) * 4
}
