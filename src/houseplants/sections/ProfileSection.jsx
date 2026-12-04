import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ProfileFacts from '../components/ProfileFacts'
import { updatePlant } from '../lib/api'
import { listNames } from '../lib/format'

// The plant's care profile at a glance: the same facts as its card on the
// Profiles page, which other plants share it, and two ways to change things:
// switch this plant to another profile, or edit the profile itself (which
// changes every plant sharing it, ESP-011).

function ProfileSection({ plant, profiles, onChanged }) {
  const navigate = useNavigate()
  const [choosing, setChoosing] = useState(false)
  const [picked, setPicked] = useState(plant.profileId)
  const [saving, setSaving] = useState(false)

  const profile = profiles.find(p => p.id === plant.profileId)
  const others = (profile?.plants ?? []).filter(p => p.id !== plant.id).map(p => p.name)

  async function switchProfile() {
    // Keeping the current profile is a valid choice: nothing to save, just close
    if (picked === plant.profileId) return setChoosing(false)
    setSaving(true)
    try {
      await updatePlant(plant.id, {
        name: plant.name,
        species: plant.species,
        location: plant.location,
        notes: plant.notes,
        profileId: picked,
      })
      setChoosing(false)
      onChanged()
    } catch (e) {
      alert(`Couldn't change the profile: ${e.message}`)
    }
    setSaving(false)
  }

  return (
    <section className="hp-section" id="profile">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Profile</h2>
      </div>

      {choosing ? (
        <>
          <p className="hp-form-intro">
            Pick the care plan that suits {plant.name}. Its Care check and charts switch straight away.
          </p>
          <div className="hp-profile-list" role="radiogroup" aria-label="Care profile">
            {profiles.map(p => (
              <label key={p.id} className="hp-profile">
                <input type="radio" name="detail-profile" checked={picked === p.id} onChange={() => setPicked(p.id)} />
                <span className="hp-profile-name">{p.name}</span>
                <span className="hp-profile-examples">
                  {p.description ? `${p.description}. ` : ''}Water at {p.dryThresholdPct}%
                </span>
              </label>
            ))}
          </div>
          <div className="hp-profile-actions">
            <button className="save-btn save-btn-sm" onClick={switchProfile} disabled={saving}>
              {saving ? 'Saving...' : 'Use this profile'}
            </button>
            <button className="ghost-btn" onClick={() => { setPicked(plant.profileId); setChoosing(false) }}>Cancel</button>
          </div>
        </>
      ) : profile ? (
        <>
          <p className="hp-profile-current">
            <span className="hp-profile-current-name">{profile.name}</span>
            {profile.description && <span className="hp-profile-current-desc">{profile.description}</span>}
          </p>
          <ProfileFacts profile={profile} />
          <p className="hp-card-meta">
            {others.length
              ? `Shared with ${listNames(others)}, so editing the profile changes ${others.length === 1 ? 'it' : 'them'} too.`
              : `Only ${plant.name} uses this profile.`}
          </p>
          <div className="hp-profile-actions">
            <button className="save-btn save-btn-sm" onClick={() => setChoosing(true)}>Change profile</button>
            <button
              className="ghost-btn"
              onClick={() => navigate('/plants/profiles', { state: { editId: profile.id, returnTo: `/plants/${plant.id}` } })}
            >
              Edit this profile
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hp-field-hint">This plant has no profile.</p>
          <button className="save-btn save-btn-sm" onClick={() => setChoosing(true)}>Choose a profile</button>
        </>
      )}
    </section>
  )
}

export default ProfileSection
