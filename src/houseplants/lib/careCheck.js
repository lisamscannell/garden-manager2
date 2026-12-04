// Turns the server's Care check verdicts (see careCheck in server/analytics.js
// and decision ESP-014) into plain sentences that say what to do. The server
// decides; this file only words it, so units (°F) and phrasing live here.

import { cToF, timeAgo } from './format.js'

export const LABELS = {
  watering: 'Watering',
  soaking: 'Soaking',
  light: 'Light',
  air: 'Humidity',
  temperature: 'Temperature',
  feeding: 'Feeding',
}

const DAY = 86400
const F = c => `${Math.round(cToF(c))}°F`
const sig = v => Number(Number(v).toPrecision(2)) // 0.2134 → 0.21, 12.4 → 12
const range = (lo, hi, unit = '') =>
  lo != null && hi != null ? `${lo} to ${hi}${unit}` : lo != null ? `at least ${lo}${unit}` : `up to ${hi}${unit}`
const weeks = w => `every ${w} week${w === 1 ? '' : 's'}`

// One sentence for a check. now (Unix seconds) is needed for feeding times.
export function describe(c, now) {
  switch (`${c.key}:${c.reason}`) {
    case 'watering:needsNow': return `Needs water now: it's at or below ${c.thresholdPct}%.`
    case 'watering:noCycle': return 'Judged after one full watering cycle.'
    case 'watering:late': return `Waited too long last time: ${c.hoursBelow} h below ${c.thresholdPct}%, down to ${c.lowestPct}%. Water when it asks.`
    case 'watering:early': return `Watered early last time, still at ${c.lowestPct}%. It asks at ${c.thresholdPct}%; letting it dry a little more gives the roots air.`
    case 'watering:onTime': return `On time: the last cycle bottomed out at ${c.lowestPct}%.`

    case 'soaking:noCycle': return `Judged after the next watering. Aim for ${c.soakToPct}% or more.`
    case 'soaking:shallow': return `The last watering only reached ${c.peakPct}%. Water slowly until it drains from the bottom; aim for ${c.soakToPct}% or more.`
    case 'soaking:good': return `The last watering reached ${c.peakPct}% (aim for ${c.soakToPct}% or more).`

    case 'light:dark': return `Too dark: ${sig(c.value)} mol a day against ${range(c.low, c.high)} (est.). Move it closer to a bright window or add a grow light.`
    case 'light:bright': return `Too bright: ${sig(c.value)} mol a day against ${range(c.low, c.high)} (est.). A sheer curtain helps; watch for scorched leaves.`
    case 'light:ok': return `${sig(c.value)} mol a day (est.), within ${range(c.low, c.high)}.`
    case 'light:noData': return 'Judged after a full day of light readings.'

    case 'air:dry': return `Air too dry: ${Math.round(c.value)}% humidity, likes ${range(c.low, c.high, '%')}. A humidifier or a pebble tray helps.`
    case 'air:humid': return `Very humid: ${Math.round(c.value)}% humidity, likes ${range(c.low, c.high, '%')}. Good airflow helps prevent mold.`
    case 'air:ok': return `${Math.round(c.value)}% humidity, within ${range(c.low, c.high, '%')}.`
    case 'air:noData': return 'Judged after a full day of humidity readings.'

    case 'temperature:cold': return `Got down to ${F(c.lowC)}, below its ${F(c.minC)} minimum. Keep it away from cold windows at night.`
    case 'temperature:hot': return `Reached ${F(c.highC)}, above its ${F(c.maxC)} maximum. Keep it away from heaters and hot glass.`
    case 'temperature:ok': return `${F(c.lowC)} to ${F(c.highC)} this week, within its range.`
    case 'temperature:noData': return 'Judged after a full day of temperature readings.'

    case 'feeding:resting': return `Resting for winter: no feeding until March, then ${weeks(c.everyWeeks)}.`
    case 'feeding:neverLogged': return `No feeding logged yet. Feed ${weeks(c.everyWeeks)} in spring and summer, and log it so the app can remind you.`
    case 'feeding:due': return `Due: last fed ${timeAgo(c.lastFedTs, now)}, ${weeks(c.everyWeeks)}.`
    case 'feeding:fed': return `Fed ${timeAgo(c.lastFedTs, now)}. Next due in ${Math.max(1, Math.round((c.dueTs - now) / DAY))} days.`
    default: return ''
  }
}

// The one issue to show on a plant card, most harmful first. "Needs water"
// is left out: the plant list already groups plants by that.
const PRIORITY = ['temperature', 'soaking', 'feeding', 'light', 'air', 'watering']
const SHORT = {
  'temperature:cold': 'Getting too cold',
  'temperature:hot': 'Getting too hot',
  'soaking:shallow': "Last watering didn't soak through",
  'feeding:due': 'Due for feeding',
  'light:dark': 'Too dark for its profile',
  'light:bright': 'Too bright for its profile',
  'air:dry': 'Air too dry for its profile',
  'air:humid': 'Too humid for its profile',
  'watering:late': 'Watered late last time',
  'watering:early': 'Watered early last time',
}
export function topIssue(checks) {
  for (const key of PRIORITY) {
    const c = checks.find(x => x.key === key && x.status === 'attention')
    if (c && SHORT[`${c.key}:${c.reason}`]) return SHORT[`${c.key}:${c.reason}`]
  }
  return null
}
