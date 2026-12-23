import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Sparkline from '../charts/Sparkline'
import EsplantsMark from '../components/EsplantsMark'
import SoilColumn from '../components/SoilColumn'
import PlantForm from './PlantForm'
import { getPlants } from '../lib/api'
import { topIssue } from '../lib/careCheck'
import { dryIn, listNames, pct, timeAgo } from '../lib/format'
import usePolling from '../lib/usePolling'

// The server already sorts plants thirstiest first; these groups make that
// order visible. Keys are the status values the API returns, plus 'setup' for
// plants that can't report yet (no probe, or probe not calibrated).
const GROUPS = [
  ['Needs water', 'Needs water'],
  ['Water soon', 'Water soon'],
  ['OK', 'Doing fine'],
  ['No data', 'Not reporting'],
  ['setup', 'Needs setup'],
]
const groupOf = p => (!p.sensorId || !p.calibrated ? 'setup' : p.status)

const DAY = 86400

// The page opens by saying what matters most: who needs water. Plants that
// aren't reporting are left out, so stale readings never drive the advice.
function headline(plants) {
  const reporting = plants.filter(p => p.status !== 'No data')
  if (!reporting.length) {
    return plants.some(p => groupOf(p) === 'No data')
      ? 'No fresh readings. Check the ESPlants hub is plugged in and on WiFi.'
      : 'Give your plants a soil probe on the Hubs page to start tracking them.'
  }
  const names = status => reporting.filter(p => p.status === status).map(p => p.name)
  const needs = names('Needs water')
  if (needs.length) return `${listNames(needs)} ${needs.length === 1 ? 'needs' : 'need'} water.`
  const next = reporting.find(p => p.daysUntilDry != null)
  if (next) return `Nothing needs water right now. ${next.name} is next, ${dryIn(next.daysUntilDry)}.`
  return 'Nothing needs water right now.'
}

// One line under each card: what happened last, or what's wrong and what to do.
function detailLine(plant, now) {
  if (!plant.sensorId) return 'No probe assigned yet. Assign one on the Hubs page.'
  if (!plant.calibrated) return 'Probe needs calibrating: record a dry and a wet reading.'
  if (plant.status === 'No data') {
    return plant.lastReadingTs ? `Last reading ${timeAgo(plant.lastReadingTs, now)}` : 'No readings yet'
  }
  return plant.lastWateredTs ? `Watered ${timeAgo(plant.lastWateredTs, now)}` : 'No watering recorded yet'
}

function PlantCard({ plant, now, onOpen }) {
  const stale = plant.status === 'No data'
  return (
    <article className={stale ? 'hp-card hp-card-stale' : 'hp-card'}>
      <SoilColumn pct={plant.currentPct} threshold={plant.dryThresholdPct} />
      <div className="hp-card-body">
        <div className="hp-card-top">
          <h3 className="hp-plant-name">
            {/* The name is the real button; CSS stretches its click area over the whole card */}
            <button className="hp-card-open" onClick={onOpen}>{plant.name}</button>
          </h3>
          {plant.currentPct != null && <span className="hp-card-pct">{pct(plant.currentPct)}</span>}
        </div>
        {plant.location && <p className="hp-card-location">{plant.location}</p>}
        {plant.spark.length > 1 && (
          // Full width and the same 7-day window on every card, so trends line up down the page
          <Sparkline points={plant.spark} from={now - 7 * DAY} to={now} threshold={plant.dryThresholdPct} />
        )}
        <div className="hp-card-meta">
          <span>{detailLine(plant, now)}</span>
          {/* "dry now" would just repeat the Needs water heading */}
          {!stale && plant.daysUntilDry > 0 && (
            <span className="hp-card-forecast">{dryIn(plant.daysUntilDry)}</span>
          )}
        </div>
        {/* The Care check's most important problem, if any (ESP-014) */}
        {!stale && topIssue(plant.careCheck) && <p className="hp-card-issue">{topIssue(plant.careCheck)}</p>}
      </div>
    </article>
  )
}

function PlantList() {
  const [plants, setPlants] = useState(null)
  const [now, setNow] = useState(0)
  const [error, setError] = useState(null)
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(() => {
    getPlants()
      .then(data => {
        setPlants(data)
        setNow(Math.floor(Date.now() / 1000))
        setError(null)
      })
      .catch(e => setError(e.message))
  }, [])
  usePolling(load, 5 * 60_000)

  if (adding) {
    const close = () => {
      setAdding(false)
      load()
    }
    return <PlantForm plant={null} onSaved={close} onCancel={() => setAdding(false)} />
  }

  if (error && !plants) return <p className="hp-error">Couldn't load plants: {error}</p>
  if (!plants) return <p className="hp-loading">Loading plants...</p>

  const lastReading = Math.max(0, ...plants.map(p => p.lastReadingTs ?? 0))

  return (
    <div className="hp-page">
      <div className="hp-list-header">
        <h1 className="page-title">Houseplants</h1>
        <button className="save-btn save-btn-sm" onClick={() => setAdding(true)}>Add a plant</button>
      </div>

      {plants.length === 0 ? (
        <div className="hp-empty">
          <EsplantsMark className="hp-empty-mark" />
          <p className="hp-headline">No houseplants yet.</p>
          <p>Add your first plant, then connect it to a soil probe on your ESPlants hub.</p>
        </div>
      ) : (
        <>
          <p className="hp-headline">{headline(plants)}</p>
          {lastReading > 0 && <p className="hp-subline">Last reading {timeAgo(lastReading, now)}</p>}
          {error && <p className="hp-error">Couldn't refresh: {error}</p>}

          {GROUPS.map(([status, title]) => {
            const group = plants.filter(p => groupOf(p) === status)
            if (!group.length) return null
            return (
              <section key={status} className="hp-group">
                <h2 className="dashboard-section-title">{title}</h2>
                <div className="hp-card-list">
                  {group.map(p => <PlantCard key={p.id} plant={p} now={now} onOpen={() => navigate(`/plants/${p.id}`)} />)}
                </div>
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}

export default PlantList
