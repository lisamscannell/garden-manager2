import { useCallback, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { deleteHub, getHubs, getPlants, updateHub, updateSensor } from '../lib/api'
import { duration, mv, pct, tempF, timeAgo, wifi } from '../lib/format'
import usePolling from '../lib/usePolling'
import CalibrateProbe from './CalibrateProbe'

// /plants/hubs: each ESPlants hub with its health and environment readings, and
// every probe channel it has reported. Here probes get assigned to plants and
// calibrated (CalibrateProbe, shown in place of this page).

// The firmware checks in every minute, so a few missed minutes means it's down.
// The simulator only checks in while running with --live.
const ONLINE_WITHIN = 3 * 60

// A hub is named after its room ("Landing"), and that name is the location of
// every plant on it (ESP-016), so naming it is the one setting it needs.
function HubHeader({ hub, now, onChanged }) {
  const named = hub.name && hub.name !== hub.id
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(named ? hub.name : '')
  const online = hub.lastSeen && now - hub.lastSeen < ONLINE_WITHIN

  async function save() {
    try {
      await updateHub(hub.id, { name })
      setEditing(false)
      onChanged()
    } catch (e) {
      alert(`Couldn't name the hub: ${e.message}`)
    }
  }

  async function remove() {
    const ok = confirm(
      `Remove ${named ? hub.name : hub.id}? Its probes and all their readings are deleted, and its plants become unassigned (their care logs are kept). If the hub is still plugged in, it comes back within a minute as a new, unnamed hub.`,
    )
    if (!ok) return
    try {
      await deleteHub(hub.id)
      onChanged()
    } catch (e) {
      alert(`Couldn't remove the hub: ${e.message}`)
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
          <button className="hp-delete-btn" onClick={remove}>Remove hub</button>
        </div>
      </div>
    )
  }

  return (
    <div className="hp-hub-header">
      <div>
        <h2 className="hp-hub-name">{named ? hub.name : 'ESPlants hub'}</h2>
        <p className="hp-subline">{named ? hub.id : `${hub.id}, not named yet`}</p>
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
    // Updates install by themselves (ESP-026); this only says where one stands
    hub.update && ['Update', hub.update.failed
      ? `${hub.update.version} didn't work, so the hub went back to ${hub.firmware}`
      : `${hub.update.version} is waiting; the hub installs it by itself`],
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

// Getting a hub onto WiFi happens on the hub itself, not in this app: a new
// hub can't reach the app until it's on WiFi. With no saved WiFi it opens its
// own setup network ("ESPlants-hub-2") with a page to pick the home WiFi
// (firmware: connectWiFi in uploader.cpp). These steps walk through that.
function AddHubSteps() {
  return (
    <ol className="hp-steps">
      <li className="hp-step">
        <h3 className="hp-step-title">Plug the hub in</h3>
        <p>Any USB phone charger works. Put it near the plants it will watch.</p>
      </li>
      <li className="hp-step">
        <h3 className="hp-step-title">Join the hub's own WiFi</h3>
        <p>
          On your phone, open WiFi settings and join the network that starts with <strong>ESPlants-</strong>.
          It has no password. If your phone says it has no internet, stay connected anyway.
        </p>
      </li>
      <li className="hp-step">
        <h3 className="hp-step-title">Pick your home WiFi</h3>
        <p>
          A setup page may open by itself; if it doesn't, open{' '}
          {/* New tab, so these steps stay open behind it */}
          <a href="http://192.168.4.1" target="_blank" rel="noreferrer">192.168.4.1</a>. Tap Choose
          your WiFi, tap your home network, type its password and tap Connect. The hub only works with
          2.4 GHz WiFi, so if your network shows up twice, pick the one without "5G".
        </p>
      </li>
      <li className="hp-step">
        <h3 className="hp-step-title">Wait for it here</h3>
        <p>
          The setup page says it's connecting and then stops updating: that's normal, the hub has closed
          its setup network to join yours. Your phone goes back to your normal WiFi, and the hub shows up
          on this page within a minute or two. Then name it after its room and set up its probes.
        </p>
      </li>
    </ol>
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
        <section className="hp-add-hub">
          <h2 className="hp-section-title">Set up your hub</h2>
          <p className="hp-intro">No ESPlants hub has reported yet. Here's how to get it onto your WiFi.</p>
          <AddHubSteps />
        </section>
      )}

      {hubs.map(hub => (
        <section key={hub.id} className="hp-hub">
          <HubHeader hub={hub} now={now} onChanged={load} />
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

      {hubs.length > 0 && (
        <details className="hp-add-hub">
          <summary>Add another hub, or move one to a new WiFi</summary>
          <p className="hp-intro">
            A new hub opens its setup network the first time it's plugged in. To move a hub to a new
            WiFi (a new router or password), hold its button while you plug it in and keep holding until
            its screen says WiFi setup (a couple of seconds); its setup network opens. Then:
          </p>
          <AddHubSteps />
        </details>
      )}
    </div>
  )
}

export default HubSetup
