import { useCallback, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getHubs, getPlants, updateHub, updateSensor } from '../lib/api'
import { duration, mv, pct, tempF, timeAgo, wifi } from '../lib/format'
import usePolling from '../lib/usePolling'
import CalibrateProbe from './CalibrateProbe'

// /plants/hubs: each ESPlants hub with its health and environment readings, and
// every probe channel it has reported. Here probes get assigned to plants and
// calibrated (CalibrateProbe, shown in place of this page).

const ONLINE_WITHIN = 20 * 60 // uploads come every 15 min; check-ins every minute

// A hub is named after its room ("Landing"), and that name is the location of
// every plant on it (ESP-016), so naming it is the one setting it needs.
function HubHeader({ hub, now, onRenamed }) {
  const named = hub.name && hub.name !== hub.id
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(named ? hub.name : '')
  const online = hub.lastSeen && now - hub.lastSeen < ONLINE_WITHIN

  async function save() {
    try {
      await updateHub(hub.id, { name })
      setEditing(false)
      onRenamed()
    } catch (e) {
      alert(`Couldn't name the hub: ${e.message}`)
    }
  }

  if (editing) {
    return (
      <div className="hp-hub-rename">
        <div className="field-wrap">
          <label htmlFor={`hub-name-${hub.id}`}>Room name</label>
          <input id={`hub-name-${hub.id}`} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Landing" autoComplete="off" />
          <span className="hp-field-hint">Shown as the location of every plant on this hub.</span>
        </div>
        <div className="hp-hub-rename-actions">
          <button className="save-btn save-btn-sm" onClick={save}>Save</button>
          <button className="ghost-btn" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    )
  }

  return (
    <div className="hp-hub-header">
      <div>
        <h2 className="hp-hub-name">{named ? hub.name : 'ESPlants hub'}</h2>
        <p className="hp-subline">{named ? `ESPlants hub ${hub.id}` : `${hub.id}, not named yet`}</p>
      </div>
      <div className="hp-hub-header-side">
        <span className={online ? 'badge badge-green' : 'badge badge-gray'}>{online ? 'Online' : 'Offline'}</span>
        <Link to={`/plants/hubs/${hub.id}/live`} className="ghost-btn">Watch live</Link>
        <button className="ghost-btn" onClick={() => setEditing(true)}>{named ? 'Rename' : 'Name it'}</button>
      </div>
    </div>
  )
}

function HubFacts({ hub, now }) {
  const s = hub.status
  const env = hub.latestEnv
  const facts = [
    ['Last heard from', hub.lastSeen ? timeAgo(hub.lastSeen, now) : 'never'],
    s?.rssi != null && ['WiFi', wifi(s.rssi)],
    s?.uptimeS != null && ['Running for', duration(s.uptimeS)],
    hub.firmware && ['Firmware', hub.firmware],
    s?.buffered > 1 && ['Waiting to upload', `${s.buffered} readings`],
    env && ['Air now', [tempF(env.tempC), env.rh != null && `${Math.round(env.rh)}% humidity`, env.lux != null && `${Math.round(env.lux)} lux`].filter(Boolean).join(', ')],
  ].filter(Boolean)
  return (
    <dl className="hp-facts">
      {facts.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  )
}

function ChannelRow({ sensor, plants, now, onAssign, onCalibrate }) {
  const calibrated = sensor.dryMv != null && sensor.wetMv != null
  return (
    <li className="hp-channel">
      <div className="hp-channel-top">
        <h3 className="hp-channel-name">Channel {sensor.channel}</h3>
        <span className="hp-channel-reading">
          {calibrated && sensor.pct != null ? `${pct(sensor.pct)}, ` : ''}{mv(sensor.lastMv)}
        </span>
      </div>
      <div className="hp-channel-assign">
        <label htmlFor={`assign-${sensor.id}`}>Plant</label>
        <select id={`assign-${sensor.id}`} value={sensor.plantId ?? ''} onChange={e => onAssign(sensor, e.target.value || null)}>
          <option value="">Not assigned</option>
          {plants.map(p => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.sensorId && p.sensorId !== sensor.id ? ` (move from channel ${Number(p.sensorId.split('-ch')[1])})` : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="hp-channel-cal">
        <span className="hp-channel-cal-text">
          {calibrated ? `Dry ${mv(sensor.dryMv)}, wet ${mv(sensor.wetMv)}` : 'Not calibrated yet'}
          {sensor.lastTs && <span className="hp-channel-age">Last reading {timeAgo(sensor.lastTs, now)}</span>}
        </span>
        <button className={calibrated ? 'ghost-btn' : 'save-btn save-btn-sm'} onClick={() => onCalibrate(sensor)}>
          {calibrated ? 'Recalibrate' : 'Calibrate'}
        </button>
      </div>
    </li>
  )
}

function HubSetup() {
  const [hubs, setHubs] = useState(null)
  const [plants, setPlants] = useState([])
  const [now, setNow] = useState(0)
  const [error, setError] = useState(null)
  const [calibrating, setCalibrating] = useState(null) // { hub, sensor } while calibrating
  // A plant's Probe section can link here with { calibrateId, returnTo }: open
  // that probe's calibration straight away, and go back to the plant when done
  const { state } = useLocation()
  const navigate = useNavigate()
  const openedFromPlant = useRef(false)

  const load = useCallback(() => {
    Promise.all([getHubs(), getPlants()])
      .then(([h, p]) => {
        setHubs(h)
        if (state?.calibrateId && !openedFromPlant.current) {
          openedFromPlant.current = true
          const hub = h.find(x => x.sensors.some(s => s.id === state.calibrateId))
          if (hub) setCalibrating({ hub, sensor: hub.sensors.find(s => s.id === state.calibrateId) })
        }
        setPlants([...p].sort((a, b) => a.name.localeCompare(b.name)))
        setNow(Math.floor(Date.now() / 1000))
        setError(null)
      })
      .catch(e => setError(e.message))
  }, [state])
  usePolling(load, 30_000)

  async function assign(sensor, plantId) {
    try {
      await updateSensor(sensor.id, { plantId })
      load()
    } catch (e) {
      alert(`Couldn't assign the probe: ${e.message}`)
    }
  }

  if (calibrating) {
    return (
      <CalibrateProbe
        hub={calibrating.hub}
        sensor={calibrating.sensor}
        plantName={calibrating.sensor.plantName}
        onDone={() => {
          if (state?.returnTo) return navigate(state.returnTo)
          setCalibrating(null)
          load()
        }}
      />
    )
  }

  if (error && !hubs) return <p className="hp-error">Couldn't load hubs: {error}</p>
  if (!hubs) return <p className="hp-loading">Loading hubs...</p>

  return (
    <div className="hp-page">
      <h1 className="page-title">Hubs</h1>
      <p className="hp-intro">
        Each ESPlants hub reads up to 16 soil probes. Assign each probe to the plant it's in,
        then calibrate it so its readings become a moisture percentage.
      </p>
      {error && <p className="hp-error">Couldn't refresh: {error}</p>}

      {hubs.length === 0 && (
        <p className="hp-intro">
          No ESPlants hub has reported yet. Plug it in; it shows up here within a minute of joining WiFi.
        </p>
      )}

      {hubs.map(hub => (
        <section key={hub.id} className="hp-hub">
          <HubHeader hub={hub} now={now} onRenamed={load} />
          <HubFacts hub={hub} now={now} />
          <h3 className="hp-hub-subtitle">Probes</h3>
          {hub.sensors.length === 0 ? (
            <p className="hp-field-hint">No probes have reported yet. Check they're plugged into the hub.</p>
          ) : (
            <ul className="hp-channels">
              {hub.sensors.map(s => (
                <ChannelRow
                  key={s.id}
                  sensor={s}
                  plants={plants}
                  now={now}
                  onAssign={assign}
                  onCalibrate={sensor => setCalibrating({ hub, sensor })}
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}

export default HubSetup
