import { useId, useState } from 'react'
import useWidth from '../lib/useWidth'
import { areaPath, dayTicks, durationTicks, linePath, linear, nearestIndex, niceTicks } from './scale'

// The workhorse time chart (decision ESP-007). Several series share one time
// axis, Gaggiuino style: up to two labelled value axes (left, right) plus
// series on their own hidden scale (e.g. light as a background area).
// A crosshair reads every series at once; the readout row above the chart
// doubles as the legend and shows the latest values when nothing is selected.
//
// Props:
//   from, to       time window (Unix seconds), or seconds since watering when
//   xMode          is 'sinceWatering' (the Cycles view; default 'time')
//   left, right    { domain: [min, max], format: v => text } (right is optional)
//   layers         drawn in order, each:
//     { id, kind: 'line' | 'area' | 'hline' | 'band', axis: 'left' | 'right' | 'own',
//       domain (for 'own'), points: [{ ts, v }], value (for hline),
//       low / high (for band: a shaded target range across the chart),
//       tone: 'wet' | 'air' | 'warm' | 'sun' | 'limit' | 'ghost' | 'compare' | 'forecast',
//       label, format, readout (false = drawn but left out of the readout),
//       target: { low, high, text } (stretches outside it get a soft highlight
//       under the line, and the readout flags values outside it) }
//     hlines and bands may have a `label`, drawn at the chart's right edge
//   markers        care events: [{ id, ts, label }]
//   maxGap         seconds between points that counts as an outage (line breaks)
//   height, ariaLabel

const M = { top: 12, bottom: 24, left: 36 }
// Crosshair within this many pixels of a marker shows it in the readout. In
// pixels, not time: on a phone one pixel can be over an hour of a 14-day chart.
const MARKER_NEAR_PX = 8

// Axis and readout labels for the two x modes
const LABELS = {
  time: {
    tick: ts => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    at: ts => new Date(ts * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
  },
  sinceWatering: {
    tick: s => `${Math.round(s / 86400)} d`,
    at: s => {
      const days = Math.floor(s / 86400)
      const hours = Math.round((s % 86400) / 3600)
      return `${days ? `${days} d ` : ''}${hours} h after watering`
    },
  },
}

function XYChart({ from, to, xMode = 'time', left, right, layers, markers = [], maxGap = 2 * 3600, height = 240, ariaLabel }) {
  const label = LABELS[xMode]
  const [ref, width] = useWidth()
  const [hoverTs, setHoverTs] = useState(null)
  const clipId = useId() // unique per chart, safe inside url(#...)

  const mr = right ? 40 : 12
  const pw = Math.max(0, width - M.left - mr)
  const ph = height - M.top - M.bottom
  const x = linear([from, to], [M.left, M.left + pw])
  const yFor = layer => {
    const domain = layer.axis === 'own' ? layer.domain : (layer.axis === 'right' ? right : left).domain
    return linear(domain, [M.top + ph, M.top])
  }
  // Readout and legend order: lines first in the order given, background areas last
  const visible = l => l.readout !== false
  const lines = layers.filter(l => l.kind === 'line' && visible(l)).concat(layers.filter(l => l.kind === 'area' && visible(l)))

  // Value of each series at the crosshair, or its latest value
  const readAt = layer => {
    if (!layer.points.length) return null
    const i = hoverTs == null ? layer.points.length - 1 : nearestIndex(layer.points, hoverTs)
    const p = layer.points[i]
    // Don't report a value across an outage
    return hoverTs != null && Math.abs(p.ts - hoverTs) > maxGap ? null : p
  }
  // "below 55 to 75%" when a value is outside its series' target range
  const outside = (layer, v) => {
    const t = layer.target
    if (!t) return null
    if (t.low != null && v < t.low) return `below ${t.text}`
    if (t.high != null && v > t.high) return `above ${t.text}`
    return null
  }
  const marker = hoverTs == null ? null : markers.find(m => Math.abs(x(m.ts) - x(hoverTs)) <= MARKER_NEAR_PX)

  // Pointer → time, clamped to the window
  const tsAt = clientX => {
    const box = ref.current.getBoundingClientRect()
    const px = Math.min(M.left + pw, Math.max(M.left, clientX - box.left))
    return from + ((px - M.left) / pw) * (to - from)
  }
  const onKey = e => {
    const step = (to - from) / 96
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const start = hoverTs ?? to
      setHoverTs(Math.min(to, Math.max(from, start + (e.key === 'ArrowLeft' ? -step : step))))
    } else if (e.key === 'Escape') setHoverTs(null)
  }

  return (
    <div className="hp-chart">
      <div className="hp-chart-readout" aria-live="polite">
        {/* The event shares the time's slot, so the chart doesn't jump while dragging */}
        <span className="hp-chart-time">
          {hoverTs == null ? 'Latest' : label.at(hoverTs)}
          {marker && <span className="hp-chart-event">, {marker.label}</span>}
        </span>
        {lines.map(layer => {
          const p = readAt(layer)
          return (
            <span key={layer.id} className="hp-chart-value">
              <span className={`hp-swatch hp-tone-${layer.tone}`} aria-hidden="true" />
              {layer.label} <strong>{p ? layer.format(p.v) : 'none'}</strong>
              {p && outside(layer, p.v) && <span className="hp-chart-out"> {outside(layer, p.v)}</span>}
            </span>
          )
        })}
      </div>

      <div ref={ref} className="hp-chart-box">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            onPointerMove={e => setHoverTs(tsAt(e.clientX))}
            onPointerDown={e => setHoverTs(tsAt(e.clientX))}
            onPointerLeave={e => e.pointerType === 'mouse' && setHoverTs(null)}
            onKeyDown={onKey}
            onBlur={() => setHoverTs(null)}
          >
            <defs>
              <clipPath id={clipId}>
                <rect x={M.left} y={M.top} width={pw} height={ph} />
              </clipPath>
            </defs>

            {/* Grid: left-axis values across, local midnights down */}
            {niceTicks(left.domain[0], left.domain[1], 4).map(v => {
              const y = linear(left.domain, [M.top + ph, M.top])(v)
              return (
                <g key={`l${v}`}>
                  <line className="hp-grid" x1={M.left} x2={M.left + pw} y1={y} y2={y} />
                  <text className="hp-axis-label" x={M.left - 6} y={y} textAnchor="end" dominantBaseline="middle">
                    {left.format(v)}
                  </text>
                </g>
              )
            })}
            {right &&
              niceTicks(right.domain[0], right.domain[1], 4).map(v => (
                <text
                  key={`r${v}`}
                  className="hp-axis-label hp-axis-right"
                  x={M.left + pw + 6}
                  y={linear(right.domain, [M.top + ph, M.top])(v)}
                  dominantBaseline="middle"
                >
                  {right.format(v)}
                </text>
              ))}
            {(xMode === 'time' ? dayTicks : durationTicks)(from, to, Math.max(3, Math.floor(pw / 52))).map(t => (
              <g key={t}>
                <line className="hp-grid hp-grid-day" x1={x(t)} x2={x(t)} y1={M.top} y2={M.top + ph} />
                <text className="hp-axis-label" x={x(t)} y={height - 6} textAnchor="middle">{label.tick(t)}</text>
              </g>
            ))}

            <g clipPath={`url(#${clipId})`}>
              {layers.map(layer => {
                const y = yFor(layer)
                if (layer.kind === 'hline') {
                  return (
                    <line key={layer.id} className={`hp-hline hp-tone-${layer.tone}`}
                      x1={M.left} x2={M.left + pw} y1={y(layer.value)} y2={y(layer.value)} />
                  )
                }
                if (layer.kind === 'band') {
                  const top = y(layer.high)
                  return (
                    <rect key={layer.id} className={`hp-band hp-tone-${layer.tone}`}
                      x={M.left} width={pw} y={top} height={Math.max(0, y(layer.low) - top)} />
                  )
                }
                if (layer.kind === 'area') {
                  return <path key={layer.id} className={`hp-area hp-tone-${layer.tone}`} d={areaPath(layer.points, x, y, M.top + ph, maxGap)} />
                }
                if (!layer.target) {
                  return <path key={layer.id} className={`hp-line hp-tone-${layer.tone}`} d={linePath(layer.points, x, y, maxGap)} />
                }
                // Out-of-range stretches: the same line with in-range points
                // removed (linePath breaks at missing values), drawn under it
                const outOnly = layer.points.map(p => (outside(layer, p.v) ? p : { ts: p.ts, v: null }))
                return (
                  <g key={layer.id}>
                    <path className="hp-out-line" d={linePath(outOnly, x, y, maxGap)} />
                    <path className={`hp-line hp-tone-${layer.tone}`} d={linePath(layer.points, x, y, maxGap)} />
                  </g>
                )
              })}

              {/* Reference-line labels go on top of everything, so lines never hide them */}
              {layers.filter(l => l.kind === 'hline' && l.label).map(layer => (
                <text key={`${layer.id}-label`} className={`hp-hline-label hp-tone-${layer.tone}`}
                  x={M.left + 4} y={yFor(layer)(layer.value) - 4}>
                  {layer.label}
                </text>
              ))}

              {/* Care events: a faint line down the chart and a dot at the top */}
              {markers.map(m => (
                <g key={m.id} className={`hp-marker hp-marker-${m.kind}`}>
                  <line x1={x(m.ts)} x2={x(m.ts)} y1={M.top} y2={M.top + ph} />
                  <circle cx={x(m.ts)} cy={M.top + 4} r={4} />
                </g>
              ))}

              {hoverTs != null && (
                <g className="hp-crosshair">
                  <line x1={x(hoverTs)} x2={x(hoverTs)} y1={M.top} y2={M.top + ph} />
                  {lines.filter(l => l.kind === 'line').map(layer => {
                    const p = readAt(layer)
                    return p && <circle key={layer.id} className={`hp-tone-${layer.tone}`} cx={x(p.ts)} cy={yFor(layer)(p.v)} r={3.5} />
                  })}
                </g>
              )}
            </g>
          </svg>
        )}
      </div>
    </div>
  )
}

export default XYChart
