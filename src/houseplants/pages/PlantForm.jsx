import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Field from '../components/Field'
import { createPlant, deletePlant, getProfiles, updatePlant } from '../lib/api'

// Add or edit a plant. Rendered in place of the page that opened it (the
// app's page-as-form pattern). Watering point and targets come from the care
// profile, which is managed on the Profiles page (decision ESP-011).

const EMPTY = { name: '', species: '', location: '', notes: '', profileId: '' }

const toForm = plant =>
  Object.fromEntries(Object.keys(EMPTY).map(k => [k, plant[k] == null ? '' : String(plant[k])]))

// onDeleted (optional) runs after a delete; without it, onSaved does.
function PlantForm({ plant, onSaved, onDeleted, onCancel }) {
  const isEditing = Boolean(plant)
  const [form, setForm] = useState(isEditing ? toForm(plant) : EMPTY)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [profiles, setProfiles] = useState(null)

  useEffect(() => {
    getProfiles().then(setProfiles).catch(e => alert(`Couldn't load care profiles: ${e.message}`))
  }, [])

  const set = (field, value) => setForm(f => ({ ...f, [field]: value }))
  const input = field => ({
    id: `plant-${field}`,
    value: form[field],
    onChange: e => set(field, e.target.value),
    className: errors[field] ? 'input-error' : undefined,
  })

  async function handleSave() {
    const found = {}
    if (!form.name.trim()) found.name = 'Give the plant a name'
    if (!form.profileId) found.profileId = 'Pick a care profile'
    setErrors(found)
    if (Object.keys(found).length) return

    const body = {
      name: form.name.trim(),
      species: form.species.trim() || null,
      location: form.location.trim() || null,
      notes: form.notes.trim() || null,
      profileId: form.profileId,
    }
    setSaving(true)
    try {
      await (isEditing ? updatePlant(plant.id, body) : createPlant(body))
      onSaved()
    } catch (e) {
      alert(`Couldn't save the plant: ${e.message}`)
      setSaving(false)
    }
  }

  async function handleDelete() {
    const ok = confirm(
      `Delete ${plant.name}? Its watering and care history will be deleted, and its probe becomes unassigned. Sensor readings are kept.`,
    )
    if (!ok) return
    try {
      await deletePlant(plant.id)
      ;(onDeleted ?? onSaved)()
    } catch (e) {
      alert(`Couldn't delete the plant: ${e.message}`)
    }
  }

  return (
    <div className="seed-form-page hp-form">
      <div className="seed-form-header">
        <h1 className="page-title">{isEditing ? `Edit ${plant.name}` : 'Add a plant'}</h1>
        <button className="ghost-btn" onClick={onCancel}>← Back to plants</button>
      </div>

      <section className="form-section">
        <h2 className="form-section-title">About this plant</h2>
        <div className="form-grid">
          <Field id="plant-name" label="Name" error={errors.name} full>
            <input {...input('name')} autoComplete="off" />
          </Field>
          <Field id="plant-species" label="Species" hint="Optional">
            <input {...input('species')} autoComplete="off" />
          </Field>
          <Field id="plant-location" label="Where it lives" hint="Optional">
            <input {...input('location')} autoComplete="off" />
          </Field>
          <Field id="plant-notes" label="Notes" full>
            <textarea {...input('notes')} rows={2} />
          </Field>
        </div>
      </section>

      <section className="form-section">
        <h2 className="form-section-title">Care profile</h2>
        <p className="hp-form-intro">
          Sets when it asks for water and what light and air it likes.{' '}
          <Link to="/plants/profiles" className="hp-inline-link">Manage profiles</Link>
        </p>
        {!profiles ? (
          <p className="hp-field-hint">Loading profiles...</p>
        ) : (
          <div className="hp-profile-list" role="radiogroup" aria-label="Care profile">
            {profiles.map(p => (
              <label key={p.id} className="hp-profile">
                <input
                  type="radio"
                  name="care-profile"
                  checked={form.profileId === p.id}
                  onChange={() => set('profileId', p.id)}
                />
                <span className="hp-profile-name">{p.name}</span>
                <span className="hp-profile-examples">
                  {p.description ? `${p.description}. ` : ''}Water at {p.dryThresholdPct}%
                </span>
              </label>
            ))}
          </div>
        )}
        {errors.profileId && <p className="field-error hp-profile-error">{errors.profileId}</p>}
      </section>

      {isEditing && (
        <section className="form-section">
          <h2 className="form-section-title">Soil probe</h2>
          <p className="hp-form-intro">
            {plant.sensorId
              ? `Channel ${Number(plant.sensorId.split('-ch')[1])} on ${plant.hubId}${plant.calibrated ? '' : ', not calibrated yet'}. Change it on the Hubs page.`
              : 'No probe assigned yet. Assign one on the Hubs page.'}
          </p>
        </section>
      )}

      <div className="form-actions">
        <button className="save-btn" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Add plant'}
        </button>
        <button className="ghost-btn" onClick={onCancel}>Cancel</button>
        {isEditing && (
          <button className="hp-delete-btn" onClick={handleDelete}>Delete plant</button>
        )}
      </div>
    </div>
  )
}

export default PlantForm
