import { useEffect } from 'react'

// Calls load() now, then every `ms` while the tab is visible, and again when the
// tab comes back into view. Pages use it so a plant's status changes on its own
// (readings arrive every 15 minutes). load must be stable: wrap it in useCallback.
export default function usePolling(load, ms) {
  useEffect(() => {
    load()
    const refreshIfVisible = () => {
      if (!document.hidden) load()
    }
    const id = setInterval(refreshIfVisible, ms)
    document.addEventListener('visibilitychange', refreshIfVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refreshIfVisible)
    }
  }, [load, ms])
}
