import { useCallback, useEffect, useState } from 'react'
import { getLive, startLive } from './api'
import usePolling from './usePolling'

// Puts a hub in live probe mode while the page is open, and polls its samples
// every 2 s. Leaving the page stops live mode, so the hub goes back to normal
// 15-minute readings. Used by the Calibrate and Live Probe pages.
// Returns { samples, liveUntil, now, error, extend } where extend() asks for
// another `minutes` of streaming without losing the samples so far.
export default function useLiveProbe(hubId, minutes = 10) {
  const [samples, setSamples] = useState([])
  const [liveUntil, setLiveUntil] = useState(0)
  const [now, setNow] = useState(0)
  const [error, setError] = useState(null)

  useEffect(() => {
    startLive(hubId, minutes).catch(e => setError(e.message))
    return () => {
      startLive(hubId, 0).catch(() => {})
    }
  }, [hubId, minutes])

  const load = useCallback(() => {
    getLive(hubId)
      .then(data => {
        setNow(Math.floor(Date.now() / 1000))
        setSamples(data.samples)
        setLiveUntil(data.liveUntil)
        setError(null)
      })
      .catch(e => setError(e.message))
  }, [hubId])
  usePolling(load, 2000)

  const extend = useCallback(() => {
    startLive(hubId, minutes)
      .then(d => setLiveUntil(d.liveUntil))
      .catch(e => setError(e.message))
  }, [hubId, minutes])

  return { samples, liveUntil, now, error, extend }
}
