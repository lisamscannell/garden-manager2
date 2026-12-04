import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ProfileFacts from '../components/ProfileFacts'
import SoilColumn from '../components/SoilColumn'
import { getProfiles } from '../lib/api'
import { listNames } from '../lib/format'
import ProfileForm from './ProfileForm'

// /plants/profiles: every care profile with its settings and the plants using
// it. Tapping one opens it for editing (page-as-form); "New profile" creates one.
// A plant's Profile section can link here with { editId, returnTo } in the
// route state: the profile opens straight away, and saving goes back to the plant.

function ProfileCard({ profile, onOpen }) {
  return (
    <article className="hp-card">
      {/* Same picture as the profile form: a fresh watering, and the watering point */}
      <SoilColumn
        pct={profile.soakToPct ?? profile.dryThresholdPct}
        threshold={profile.dryThresholdPct}
        label={`Watered up to ${profile.soakToPct ?? profile.dryThresholdPct}%, asks for water at ${profile.dryThresholdPct}%`}
      />
      <div className="hp-card-body">
        <div className="hp-card-top">
          <h3 className="hp-plant-name">
            <button className="hp-card-open" onClick={onOpen}>{profile.name}</button>
          </h3>
        </div>
        {profile.description && <p className="hp-card-location">{profile.description}</p>}
        <ProfileFacts profile={profile} />
        <p className="hp-card-meta">
          {profile.plants.length
            ? `Used by ${listNames(profile.plants.map(p => p.name))}`
            : 'Not used by any plant yet'}
        </p>
      </div>
    </article>
  )
}

function ProfileList() {
  const [profiles, setProfiles] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null) // null = list, 'new' = create form, or a profile
  const { state } = useLocation()
  const navigate = useNavigate()
  const openedFromPlant = useRef(false) // open the requested profile only once

  const load = useCallback(() => {
    getProfiles()
      .then(data => {
        setProfiles(data)
        setError(null)
        if (state?.editId && !openedFromPlant.current) {
          openedFromPlant.current = true
          setEditing(data.find(p => p.id === state.editId) ?? null)
        }
      })
      .catch(e => setError(e.message))
  }, [state])
  useEffect(load, [load])

  if (editing) {
    // Opened from a plant's page: go back there when done
    const done = () => {
      if (state?.returnTo) return navigate(state.returnTo)
      setEditing(null)
      load()
    }
    return (
      <ProfileForm
        profile={editing === 'new' ? null : editing}
        onSaved={done}
        onCancel={() => (state?.returnTo ? navigate(state.returnTo) : setEditing(null))}
      />
    )
  }

  if (error && !profiles) return <p className="hp-error">Couldn't load profiles: {error}</p>
  if (!profiles) return <p className="hp-loading">Loading profiles...</p>

  return (
    <div className="hp-page">
      <div className="hp-list-header">
        <h1 className="page-title">Care profiles</h1>
        <button className="save-btn save-btn-sm" onClick={() => setEditing('new')}>New profile</button>
      </div>
      <p className="hp-intro">
        A profile is a plant's care plan: when to water and how deeply, the light, air and
        temperature it likes, and how often to feed it. Each plant's Care check measures it against
        its profile and tells you what to change. Edit a profile and every plant using it follows.
      </p>
      {profiles.length === 0 ? (
        <p className="hp-intro">No profiles yet. Create one before adding plants.</p>
      ) : (
        <div className="hp-card-list hp-group">
          {profiles.map(p => <ProfileCard key={p.id} profile={p} onOpen={() => setEditing(p)} />)}
        </div>
      )}
    </div>
  )
}

export default ProfileList
