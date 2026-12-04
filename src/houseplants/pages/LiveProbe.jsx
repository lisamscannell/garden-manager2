import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Sparkline from '../charts/Sparkline'
import { getHubs } from '../lib/api'
import { hubLabel, mv, pct } from '../lib/format'
import { channelView, channelsIn } from '../lib/live'
import useLiveProbe from '../lib/useLiveProbe'

// /plants/hubs/:hubId/live (?ch=N highlights one channel): every probe on a hub
// streaming every 2 seconds, Gaggiuino-gauge style. Dip a probe in water and
// watch its number fall. Live mode runs while the page is open (useLiveProbe)
// and stops when you leave.

const time = ts => new Date(ts * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

function ChannelTile({ ch, sensor, view, now, highlighted }) {
  const name = sensor?.plantName ?? 'Not assigned'
  return (
    <li className={highlighted ? 'hp-live-tile highlighted' : 'hp-live-tile'} aria-current={highlighted || undefined}>
      <div className="hp-live-tile-head">
        <span className="hp-live-tile-ch">Channel {ch}</span>
        <span className={view.steady ? 'hp-live-state steady' : 'hp-live-state'}>
          {!view.streaming ? 'Waiting' : view.steady ? 'Steady' : 'Settling'}
        </span>
      </div>
      <p className="hp-live-tile-plant">{name}</p>
      <p className="hp-live-tile-value">
        {view.latest ? mv(view.latest.mv) : '-'}
        {view.latest?.pct != null && <span className="hp-live-tile-pct">{pct(view.latest.pct)}</span>}
      </p>
      {view.trace.length > 1 ? (
        <Sparkline points={view.trace} from={view.traceFrom} to={now} />
      ) : (
        <div className="hp-live-tile-empty" aria-hidden="true" />
      )}
    </li>
  )
}

function LiveProbe() {
  const { hubId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const highlight = params.get('ch') == null ? null : Number(params.get('ch'))
  const { samples, liveUntil, now, error, extend } = useLiveProbe(hubId)
  const [hub, setHub] = useState(null)

  // Hub name and which plant each channel belongs to
  useEffect(() => {
    getHubs().then(hubs => setHub(hubs.find(h => h.id === hubId) ?? null)).catch(() => {})
  }, [hubId])

  const sensors = Object.fromEntries((hub?.sensors ?? []).map(s => [s.channel, s]))
  const channels = [...new Set([...Object.keys(sensors).map(Number), ...channelsIn(samples)])].sort((a, b) => a - b)
  const streaming = channels.some(ch => channelView(samples, ch, now).streaming)
  const live = liveUntil > now

  return (
    <div className="hp-page hp-live-page">
      <button className="ghost-btn hp-back" onClick={() => navigate(-1)}>← Back</button>
      <h1 className="page-title">Live probes</h1>
      <p className="hp-subline">From {hub ? hubLabel(hub.name, hub.id) : hubId}, a reading every 2 seconds</p>

      <div className="hp-live-status" aria-live="polite">
        {error ? (
          <span>Couldn't reach the server: {error}</span>
        ) : now === 0 ? (
          <span>Starting live mode...</span>
        ) : !live ? (
          <>
            <span>Live mode has ended.</span>
            <button className="ghost-btn" onClick={extend}>Start again</button>
          </>
        ) : streaming ? (
          <>
            <span>Streaming until {time(liveUntil)}.</span>
            <button className="ghost-btn" onClick={extend}>Keep going</button>
          </>
        ) : (
          <span>Asking the hub to stream. This can take up to a minute.</span>
        )}
      </div>

      <ul className="hp-live-grid">
        {channels.map(ch => (
          <ChannelTile
            key={ch}
            ch={ch}
            sensor={sensors[ch]}
            view={channelView(samples, ch, now)}
            now={now}
            highlighted={ch === highlight}
          />
        ))}
      </ul>
      <p className="hp-field-hint hp-table-note">
        Lower millivolts mean wetter soil. Readings here aren't saved: they're for checking probes,
        so dipping one in water won't count as a watering.
      </p>
    </div>
  )
}

export default LiveProbe
