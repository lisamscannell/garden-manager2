import { cToF } from '../lib/format'

// A care profile's settings as a short fact list. Shared by the profile cards
// on the Profiles page and the Profile section on each plant's page, so the
// two always show the same thing. Blank settings (not checked) are left out.

const range = (lo, hi, unit) => {
  if (lo == null && hi == null) return null
  const u = /^[°%]/.test(unit) ? unit : ` ${unit}` // "85°F" and "60%", but "10 mol/day"
  if (lo == null) return `up to ${hi}${u}`
  if (hi == null) return `at least ${lo}${u}`
  return `${lo} to ${hi}${u}`
}

function ProfileFacts({ profile }) {
  const F = c => (c == null ? null : Math.round(cToF(c)))
  const light = range(profile.dliMin, profile.dliMax, 'mol/day')
  const humidity = range(profile.rhMin, profile.rhMax, '%')
  const temp = range(F(profile.tempMinC), F(profile.tempMaxC), '°F')
  return (
    <dl className="hp-profile-facts">
      <div><dt>Water at</dt><dd>{profile.dryThresholdPct}% moisture</dd></div>
      {profile.soakToPct != null && <div><dt>Soak to</dt><dd>{profile.soakToPct}% or more</dd></div>}
      {light && <div><dt>Daily light</dt><dd>{light} (est.)</dd></div>}
      {humidity && <div><dt>Humidity</dt><dd>{humidity}</dd></div>}
      {temp && <div><dt>Temperature</dt><dd>{temp}</dd></div>}
      {profile.feedEveryWeeks != null && (
        <div><dt>Feeding</dt><dd>every {profile.feedEveryWeeks} weeks, March to September</dd></div>
      )}
    </dl>
  )
}

export default ProfileFacts
