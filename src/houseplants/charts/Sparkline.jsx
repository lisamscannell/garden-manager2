// A tiny moisture trend line for plant cards. The x axis is fixed time
// (from..to, Unix seconds) so missing data shows as a gap instead of being
// squeezed out. No text inside, so the SVG can stretch to any width.

const W = 100
const H = 30
const MAX_GAP = 6 * 3600 // longer than this between points = outage, break the line

function Sparkline({ points, from, to, threshold }) {
  const x = ts => ((ts - from) / (to - from)) * W
  const y = pct => H - (pct / 100) * H

  // Build "M x y L x y ..." and start a new segment (M) after a gap
  let d = ''
  points.forEach((p, i) => {
    const gap = i === 0 || p.ts - points[i - 1].ts > MAX_GAP
    d += `${gap ? 'M' : 'L'}${x(p.ts).toFixed(2)} ${y(p.pct).toFixed(2)} `
  })

  return (
    <svg className="hp-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {threshold != null && (
        <line className="hp-spark-threshold" x1="0" x2={W} y1={y(threshold)} y2={y(threshold)} />
      )}
      <path className="hp-spark-line" d={d} />
    </svg>
  )
}

export default Sparkline
