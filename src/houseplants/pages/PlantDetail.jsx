import { useCallback, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import SoilColumn from '../components/SoilColumn'
import { addCareEvent, deleteCareEvent, getCareLog, getCycles, getEnvironment, getPlantReadings, getProbe, getProfiles } from '../lib/api'
import { dryIn, pct, timeAgo } from '../lib/format'
import usePolling from '../lib/usePolling'
import CareCheckSection from '../sections/CareCheckSection'
import CareLogSection from '../sections/CareLogSection'
import CycleSection from '../sections/CycleSection'
import EnvironmentSection from '../sections/EnvironmentSection'
import HistorySection from '../sections/HistorySection'
import ProbeSection from '../sections/ProbeSection'
import ProfileSection from '../sections/ProfileSection'
import PlantForm from './PlantForm'

// /plants/:id: everything about one plant, as a stack of independent sections
// (decision ESP-010). The page owns the data; sections only draw what they're given.

const STATUS_BADGE = {
  'Needs water': 'badge badge-orange',
  'Water soon': 'badge hp-badge-soon',
  OK: 'badge badge-green',
  'No data': 'badge badge-gray',
}

function PlantDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [cycles, setCycles] = useState(null)
  const [environment, setEnvironment] = useState(null)
  const [careLog, setCareLog] = useState(null)
  const [profiles, setProfiles] = useState(null)
  const [probe, setProbe] = useState(null)
  const [now, setNow] = useState(0)
  const [days, setDays] = useState(14)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [logging, setLogging] = useState(false)
  const [justLogged, setJustLogged] = useState(null) // the watering just logged, for Undo

  const load = useCallback(() => {
    Promise.all([getPlantReadings(id, days), getCycles(id), getEnvironment(id), getCareLog(id), getProfiles()])
      .then(async ([d, c, env, log, profileList]) => {
        // The probe's raw detail needs the sensor ID, which the readings bring
        setProbe(d.plant.sensorId ? await getProbe(d.plant.sensorId) : null)
        setProfiles(profileList)
        setData(d)
        setCycles(c)
        setEnvironment(env)
        setCareLog(log)
        setNow(Math.floor(Date.now() / 1000))
        setError(null)
      })
      .catch(e => setError(e.message))
  }, [id, days])
  usePolling(load, 5 * 60_000)

  async function logWatering() {
    setLogging(true)
    try {
      setJustLogged(await addCareEvent(id, { type: 'watered' }))
      load()
    } catch (e) {
      alert(`Couldn't log the watering: ${e.message}`)
    }
    setLogging(false)
  }

  async function undoWatering() {
    try {
      await deleteCareEvent(justLogged.id)
      setJustLogged(null)
      load()
    } catch (e) {
      alert(`Couldn't undo: ${e.message}`)
    }
  }

  if (error && !data) {
    return (
      <div className="hp-page">
        <p className="hp-error">Couldn't load this plant: {error}</p>
        <Link to="/plants" className="hp-inline-link">Back to all plants</Link>
      </div>
    )
  }
  if (!data) return <p className="hp-loading">Loading...</p>

  const { plant } = data

  if (editing) {
    return (
      <PlantForm
        plant={plant}
        onSaved={() => {
          setEditing(false)
          load()
        }}
        onDeleted={() => navigate('/plants')}
        onCancel={() => setEditing(false)}
      />
    )
  }

  const reporting = plant.status !== 'No data'

  return (
    <div className="hp-page hp-detail">
      <Link to="/plants" className="ghost-btn hp-back">← All plants</Link>

      <header className="hp-detail-header">
        <div className="hp-detail-soil">
          <SoilColumn pct={plant.currentPct} threshold={plant.dryThresholdPct} />
        </div>
        <div className="hp-detail-main">
          <h1 className="page-title hp-detail-name">{plant.name}</h1>
          <p className="hp-subline">
            {[plant.location, plant.profileName && `${plant.profileName} profile`].filter(Boolean).join(', ')}
          </p>
          <div className="hp-detail-reading">
            <span className={reporting ? 'hp-detail-pct' : 'hp-detail-pct stale'}>
              {plant.currentPct != null ? pct(plant.currentPct) : 'No reading'}
            </span>
            <span className={STATUS_BADGE[plant.status]}>{plant.status}</span>
          </div>
          <p className="hp-detail-facts">
            {reporting && plant.daysUntilDry > 0 && <span>Will be {dryIn(plant.daysUntilDry)}</span>}
            <span>Asks for water at {plant.dryThresholdPct}%</span>
            <span>{plant.lastWateredTs ? `Watered ${timeAgo(plant.lastWateredTs, now)}` : 'No watering recorded yet'}</span>
            {!reporting && plant.lastReadingTs && <span>Last reading {timeAgo(plant.lastReadingTs, now)}</span>}
          </p>
          <div className="hp-detail-actions">
            {justLogged ? (
              <span className="hp-logged">
                Watering logged. <button className="ghost-btn" onClick={undoWatering}>Undo</button>
              </span>
            ) : (
              <button className="save-btn save-btn-sm" onClick={logWatering} disabled={logging}>
                {logging ? 'Logging...' : 'I watered it'}
              </button>
            )}
            <button className="ghost-btn" onClick={() => setEditing(true)}>Edit plant</button>
          </div>
        </div>
      </header>

      <CareCheckSection plant={plant} now={now} onChanged={load} />
      <ProfileSection key={plant.profileId} plant={plant} profiles={profiles} onChanged={load} />
      <CycleSection cycles={cycles.cycles} thresholdPct={cycles.thresholdPct} now={now} />
      <HistorySection data={data} days={days} onDaysChange={setDays} now={now} />
      <EnvironmentSection environment={environment} profileName={plant.profileName} place={plant.location} />
      <CareLogSection plantId={plant.id} events={careLog} onChanged={load} />
      <ProbeSection plant={plant} probe={probe} now={now} />
    </div>
  )
}

export default PlantDetail
