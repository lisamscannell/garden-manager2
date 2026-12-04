import { useState } from 'react'
import Field from '../components/Field'
import RangeField from '../components/RangeField'
import SoilColumn from '../components/SoilColumn'
import { createProfile, deleteProfile, updateProfile } from '../lib/api'
import { cToF, listNames } from '../lib/format'

// Create or edit a care profile: a plant's care plan. Every plant using the
// profile picks up changes (ESP-011), and each plant's Care check measures it
// against these settings (ESP-014), so each section says what the app does
// with it. Any setting but the watering point can be left blank to skip it.
// Values are kept as strings while editing, the way inputs give them back.
// Temperatures are typed in °F and stored in °C (ESP-009).

const EMPTY = {
  name: '', description: '', dryThresholdPct: '30', soakToPct: '85',
  dliMin: '', dliMax: '', rhMin: '', rhMax: '', tempMinF: '', tempMaxF: '', feedEveryWeeks: '',
}

const fToC = f => Math.round(((f - 32) * 5) / 9 * 10) / 10

function toForm(profile) {
  const s = v => (v == null ? '' : String(v))
  return {
    name: s(profile.name), description: s(profile.description),
    dryThresholdPct: s(profile.dryThresholdPct), soakToPct: profile.soakToPct == null ? '' : s(profile.soakToPct),
    dliMin: s(profile.dliMin), dliMax: s(profile.dliMax), rhMin: s(profile.rhMin), rhMax: s(profile.rhMax),
    tempMinF: profile.tempMinC == null ? '' : String(Math.round(cToF(profile.tempMinC))),
    tempMaxF: profile.tempMaxC == null ? '' : String(Math.round(cToF(profile.tempMaxC))),
    feedEveryWeeks: s(profile.feedEveryWeeks),
  }
}

const toNumber = v => (v === '' ? null : Number(v))

// Returns { field: message } for anything that can't be saved
function validate(form) {
  const errors = {}
  if (!form.name.trim()) errors.name = 'Give the profile a name'
  const range = (minKey, maxKey, lowest, highest, label) => {
    const lo = toNumber(form[minKey])
    const hi = toNumber(form[maxKey])
    const out = v => v != null && !(v >= lowest && v <= highest)
    if (out(lo) || out(hi)) errors[minKey] = `${label} must be between ${lowest} and ${highest}`
    else if (lo != null && hi != null && lo > hi) errors[minKey] = 'The highest value is below the lowest'
  }
  range('dliMin', 'dliMax', 0, 60, 'Daily light')
  range('rhMin', 'rhMax', 0, 100, 'Humidity')
  range('tempMinF', 'tempMaxF', 20, 120, 'Temperature')
  const feed = toNumber(form.feedEveryWeeks)
  if (feed != null && !(feed >= 1 && feed <= 52)) errors.feedEveryWeeks = 'Between 1 and 52 weeks'
  return errors
}

function ProfileForm({ profile, onSaved, onCancel }) {
  const isEditing = Boolean(profile)
  const users = profile?.plants ?? []
  const [form, setForm] = useState(isEditing ? toForm(profile) : EMPTY)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }))
  const input = (field, extra = {}) => ({
    id: `profile-${field}`,
    value: form[field],
    onChange: e => set(field, e.target.value),
    className: errors[field] ? 'input-error' : undefined,
    ...extra,
  })
  const number = (min, max, step) => ({ type: 'number', inputMode: 'decimal', min, max, step })

  async function handleSave() {
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length) return

    const body = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      dryThresholdPct: Number(form.dryThresholdPct),
      soakToPct: toNumber(form.soakToPct),
      dliMin: toNumber(form.dliMin),
      dliMax: toNumber(form.dliMax),
      rhMin: toNumber(form.rhMin),
      rhMax: toNumber(form.rhMax),
      tempMinC: form.tempMinF === '' ? null : fToC(Number(form.tempMinF)),
      tempMaxC: form.tempMaxF === '' ? null : fToC(Number(form.tempMaxF)),
      feedEveryWeeks: toNumber(form.feedEveryWeeks),
    }
    setSaving(true)
    try {
      await (isEditing ? updateProfile(profile.id, body) : createProfile(body))
      onSaved()
    } catch (e) {
      alert(`Couldn't save the profile: ${e.message}`)
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!confirm(`Delete the ${profile.name} profile?`)) return
    try {
      await deleteProfile(profile.id)
      onSaved()
    } catch (e) {
      alert(`Couldn't delete the profile: ${e.message}`)
    }
  }

  const threshold = Number(form.dryThresholdPct)
  const soakTo = form.soakToPct === '' ? null : Number(form.soakToPct)

  return (
    <div className="seed-form-page hp-form">
      <div className="seed-form-header">
        <h1 className="page-title">{isEditing ? `Edit ${profile.name}` : 'New care profile'}</h1>
        <button className="ghost-btn" onClick={onCancel}>← Back to profiles</button>
      </div>

      {users.length > 0 && (
        <p className="hp-form-notice">
          Changes apply to {users.length === 1 ? 'the plant' : users.length === 2 ? 'both plants' : `all ${users.length} plants`} using
          this profile: {listNames(users.map(u => u.name))}.
        </p>
      )}

      <section className="form-section">
        <h2 className="form-section-title">About this profile</h2>
        <div className="form-grid">
          <Field id="profile-name" label="Name" error={errors.name} full>
            <input {...input('name')} autoComplete="off" />
          </Field>
          <Field id="profile-description" label="Good for" hint="Optional, e.g. the plants it suits" full>
            <input {...input('description')} autoComplete="off" />
          </Field>
        </div>
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Watering</h2>
        <p className="hp-form-intro">
          The plant asks for water when it dries to the watering point. After each watering, the
          Care check makes sure it soaked through, and flags waterings that came too late or too early.
        </p>
        <div className="hp-threshold">
          <div className="hp-threshold-preview">
            <SoilColumn
              pct={soakTo ?? threshold}
              threshold={threshold}
              label={`Watered up to ${soakTo ?? threshold}%, asks for water at ${threshold}%`}
            />
          </div>
          <div className="hp-threshold-controls">
            <label htmlFor="profile-dryThresholdPct" className="hp-threshold-label">
              Ask for water at <strong>{threshold}%</strong>
            </label>
            <input
              id="profile-dryThresholdPct"
              type="range" min="5" max="80" step="1"
              value={form.dryThresholdPct}
              onChange={e => set('dryThresholdPct', e.target.value)}
            />
            <label htmlFor="profile-soakToPct" className="hp-threshold-label">
              {soakTo == null ? 'Soak level not checked' : <>Soak to <strong>{soakTo}%</strong> or more</>}
            </label>
            <input
              id="profile-soakToPct"
              type="range" min={Math.min(95, threshold + 5)} max="100" step="1"
              value={form.soakToPct === '' ? threshold + 5 : form.soakToPct}
              onChange={e => set('soakToPct', e.target.value)}
            />
            <p className="hp-field-hint">
              The column shows a fresh watering (dark band) and the watering point (dashed line).
              Lower watering points let the pot dry out more between waterings.
            </p>
          </div>
        </div>
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Light</h2>
        <p className="hp-form-intro">
          The Care check compares the hub's daily light with this range and suggests a brighter or
          shadier spot. Leave blank to skip.
        </p>
        <RangeField
          label="Daily light"
          unit="mol/m² per day (est.). Low light 2 to 5, bright indirect 5 to 10, near a sunny window 10+"
          minProps={input('dliMin', number(0, 60, 0.5))}
          maxProps={input('dliMax', number(0, 60, 0.5))}
          error={errors.dliMin}
        />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Humidity</h2>
        <p className="hp-form-intro">
          The Care check flags air that's too dry (crispy brown leaf edges) or too humid (mold). The
          plant page also turns this range into a VPD target at your room's temperature.
          Leave blank to skip.
        </p>
        <RangeField
          label="Relative humidity"
          unit="%. Homes in winter are often 30 to 40%; most tropicals like 40 to 60%, ferns and calatheas more"
          minProps={input('rhMin', number(0, 100, 1))}
          maxProps={input('rhMax', number(0, 100, 1))}
          error={errors.rhMin}
        />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Temperature</h2>
        <p className="hp-form-intro">
          The Care check warns about cold nights by a window or heat from a vent or radiator.
          Leave blank to skip.
        </p>
        <RangeField
          label="Comfortable range"
          unit="°F"
          minProps={input('tempMinF', number(20, 120, 1))}
          maxProps={input('tempMaxF', number(20, 120, 1))}
          error={errors.tempMinF}
        />
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Feeding</h2>
        <p className="hp-form-intro">
          The Care check reminds you when feeding is due, March to September, and rests over winter.
          It counts from the last "Fertilized" entry in the plant's care log. Leave blank to skip.
        </p>
        <Field id="profile-feedEveryWeeks" label="Feed every" error={errors.feedEveryWeeks} hint="weeks in spring and summer">
          <input {...input('feedEveryWeeks', number(1, 52, 1))} />
        </Field>
      </section>

      <div className="form-actions">
        <button className="save-btn" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Create profile'}
        </button>
        <button className="ghost-btn" onClick={onCancel}>Cancel</button>
        {isEditing && (
          users.length
            ? <span className="hp-delete-note">In use, so it can't be deleted</span>
            : <button className="hp-delete-btn" onClick={handleDelete}>Delete profile</button>
        )}
      </div>
    </div>
  )
}

export default ProfileForm
