// All text formatting for the Houseplants pages. Times from the server are Unix
// seconds; `now` is passed in (also Unix seconds) so output is predictable.

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// 1796356000 → "3 h ago"
export function timeAgo(ts, now) {
  const s = now - ts
  if (s < 90) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 36 * 3600) return `${Math.round(s / 3600)} h ago`
  return `${plural(Math.round(s / 86400), 'day')} ago`
}

// Days until the pot reaches its watering threshold → "dry in 18 h"
export function dryIn(days) {
  if (days == null) return null
  if (days <= 0) return 'dry now'
  if (days < 1) return `dry in ${Math.max(1, Math.round(days * 24))} h`
  const rounded = days < 3 ? Math.round(days * 10) / 10 : Math.round(days)
  return `dry in ${rounded} ${rounded === 1 ? 'day' : 'days'}`
}

export const pct = p => (p == null ? null : `${Math.round(p)}%`)

// ["A", "B", "C"] → "A, B and C"; more than 3 → "A, B and 2 others"
export function listNames(names) {
  if (names.length > 3) return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`
  if (names.length < 2) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// Sensors report °C; Garden Manager shows °F (decision ESP-009)
export const tempF = c => (c == null ? null : `${Math.round((c * 9) / 5 + 32)}°F`)

// Non-breaking space so "mV" never wraps away from its number
export const mv = v => (v == null ? null : `${Math.round(v).toLocaleString('en-US')}\u00a0mV`)

// WiFi signal (RSSI, dBm) in words; closer to 0 is stronger
export function wifi(rssi) {
  if (rssi == null) return null
  const word = rssi >= -60 ? 'strong' : rssi >= -70 ? 'good' : rssi >= -80 ? 'weak' : 'very weak'
  return `${word} (${rssi} dBm)`
}

// 93_600 seconds → "1 day"; 5_400 → "2 h"
export function duration(seconds) {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`
  if (seconds < 36 * 3600) return `${Math.round(seconds / 3600)} h`
  return plural(Math.round(seconds / 86400), 'day')
}

export const cToF = c => (c * 9) / 5 + 32

// How to refer to a hub in a sentence: "the Landing hub" once it's named after
// its room, "ESPlants hub hub-1" until then (ESP-016)
export const hubLabel = (name, id) => (name && name !== id ? `the ${name} hub` : `ESPlants hub ${id}`)
