import { useEffect, useRef, useState } from 'react'

// Measures an element's width and keeps it up to date as the window resizes.
// Charts draw in real pixels at this width, so text never gets stretched.
// Usage: const [ref, width] = useWidth(); <div ref={ref}>...</div>
export default function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}
