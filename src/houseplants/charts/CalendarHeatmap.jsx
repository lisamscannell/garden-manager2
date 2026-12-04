import { useState } from 'react'
import useWidth from '../lib/useWidth'

// A calendar of daily values, GitHub style: one column per week, one row per
// weekday. Used for daily light. With a target range, the hue says where a
// day sits (sand = below, sun = in range, terracotta = above) and below-target
// days are also shaded by how bright they were, so sunny and cloudy days still
// show when a spot is too dark all month. Without a target, days are shaded by
// brightness alone. Days with too little data are dashed.
//
// Props:
//   days       [{ date: 'YYYY-MM-DD', value, partial }]
//   low, high  target range (either may be null)
//   describe   day => text for the readout when a day is selected
//   summary    text for the readout when nothing is selected

const GAP = 3
const LABEL_W = 26
const ROW_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', '']

const parse = date => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Without a target: split the days into four brightness levels
function levelsOf(days) {
  const values = days.filter(d => !d.partial && d.value != null).map(d => d.value).sort((a, b) => a - b)
  const q = f => values[Math.floor(f * (values.length - 1))] ?? 0
  const cuts = [q(0.25), q(0.5), q(0.75)]
  return v => 1 + cuts.filter(c => v > c).length
}

function CalendarHeatmap({ days, low, high, describe, summary }) {
  const [ref, width] = useWidth()
  const [selected, setSelected] = useState(null)
  if (!days.length) return null

  const first = parse(days[0].date)
  const offset = first.getDay() // Sunday = 0: first column starts on a Sunday
  const weeks = Math.ceil((offset + days.length) / 7)
  const cell = Math.max(8, Math.min(18, Math.floor((width - LABEL_W) / weeks) - GAP))
  const level = levelsOf(days)
  const hasTarget = low != null || high != null

  const classFor = d => {
    if (d.partial || d.value == null) return 'hp-cal-cell partial'
    if (!hasTarget) return `hp-cal-cell level-${level(d.value)}`
    if (low != null && d.value < low) return `hp-cal-cell below level-${level(d.value)}`
    if (high != null && d.value > high) return 'hp-cal-cell above'
    return 'hp-cal-cell within'
  }

  // A month label over the first column of each month
  const months = []
  days.forEach((d, i) => {
    const date = parse(d.date)
    if (date.getDate() === 1 || i === 0) {
      months.push({ col: Math.floor((offset + i) / 7), text: date.toLocaleDateString('en-US', { month: 'short' }) })
    }
  })

  const height = 16 + 7 * (cell + GAP)
  return (
    <div className="hp-cal">
      <p className="hp-cal-readout" aria-live="polite">{selected ? describe(selected) : summary}</p>
      <div ref={ref} className="hp-cal-box">
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={summary} onPointerLeave={e => e.pointerType === 'mouse' && setSelected(null)}>
            {months.map(m => (
              <text key={`${m.col}${m.text}`} className="hp-axis-label" x={LABEL_W + m.col * (cell + GAP)} y={10}>{m.text}</text>
            ))}
            {ROW_LABELS.map((t, row) => t && (
              <text key={t} className="hp-axis-label" x={0} y={16 + row * (cell + GAP) + cell * 0.8}>{t}</text>
            ))}
            {days.map((d, i) => {
              const col = Math.floor((offset + i) / 7)
              const row = (offset + i) % 7
              return (
                <rect
                  key={d.date}
                  className={classFor(d) + (selected === d ? ' selected' : '')}
                  x={LABEL_W + col * (cell + GAP)}
                  y={16 + row * (cell + GAP)}
                  width={cell}
                  height={cell}
                  rx={2}
                  onPointerEnter={() => setSelected(d)}
                  onPointerDown={() => setSelected(d)}
                />
              )
            })}
          </svg>
        )}
      </div>
      <div className="hp-cal-legend" aria-hidden="true">
        {hasTarget ? (
          <>
            <span><i className="hp-cal-cell below" /> Below target</span>
            <span><i className="hp-cal-cell within" /> In target</span>
            <span><i className="hp-cal-cell above" /> Above</span>
          </>
        ) : (
          <span>Darker <i className="hp-cal-cell level-1" /><i className="hp-cal-cell level-2" /><i className="hp-cal-cell level-3" /><i className="hp-cal-cell level-4" /> Brighter</span>
        )}
        <span><i className="hp-cal-cell partial" /> Partial day</span>
      </div>
    </div>
  )
}

export default CalendarHeatmap
