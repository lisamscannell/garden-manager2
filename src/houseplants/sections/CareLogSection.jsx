import { useState } from 'react'
import { addCareEvent, deleteCareEvent } from '../lib/api'

// The plant's care log: waterings (logged or detected from the probe),
// repotting, fertilizing, moving, pruning and free-text notes. Entries can be
// backdated ("I repotted it last Sunday") and deleted (e.g. a false detection).
// Every entry is also a marker on the charts above.

const TYPES = [
  ['watered', 'Watered'],
  ['repotted', 'Repotted'],
  ['fertilized', 'Fertilized'],
  ['moved', 'Moved'],
  ['pruned', 'Pruned'],
  ['note', 'Note'],
]
const NAME = Object.fromEntries(TYPES)
const FILTERS = [
  ['all', 'Everything'],
  ['care', 'Care'],
  ['watered', 'Waterings'],
]
const SHOW_FIRST = 8

const when = ts =>
  new Date(ts * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

// "YYYY-MM-DDTHH:mm" in local time, the format a datetime-local input wants
function localInputValue(date) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function AddEntry({ plantId, onAdded, onCancel }) {
  const [type, setType] = useState('repotted')
  const [at, setAt] = useState(() => localInputValue(new Date()))
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      await addCareEvent(plantId, {
        type,
        ts: Math.floor(new Date(at).getTime() / 1000),
        note: note.trim() || undefined,
      })
      onAdded()
    } catch (e) {
      alert(`Couldn't add to the log: ${e.message}`)
      setSaving(false)
    }
  }

  return (
    <div className="hp-log-add">
      <div className="hp-log-add-row">
        <div className="field-wrap">
          <label htmlFor="log-type">What</label>
          <select id="log-type" value={type} onChange={e => setType(e.target.value)}>
            {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="field-wrap">
          <label htmlFor="log-when">When</label>
          <input id="log-when" type="datetime-local" value={at} onChange={e => setAt(e.target.value)} />
        </div>
      </div>
      <div className="field-wrap">
        <label htmlFor="log-note">Note</label>
        <input id="log-note" value={note} onChange={e => setNote(e.target.value)} placeholder="Optional, e.g. moved to a 6-inch terracotta pot" />
      </div>
      <div className="hp-log-add-actions">
        <button className="save-btn save-btn-sm" onClick={save} disabled={saving || !at}>
          {saving ? 'Adding...' : 'Add to log'}
        </button>
        <button className="ghost-btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

function CareLogSection({ plantId, events, onChanged }) {
  const [filter, setFilter] = useState('all')
  const [showAll, setShowAll] = useState(false)
  const [adding, setAdding] = useState(false)

  const filtered = events.filter(e =>
    filter === 'all' ? true : filter === 'watered' ? e.type === 'watered' : e.type !== 'watered')
  const visible = showAll ? filtered : filtered.slice(0, SHOW_FIRST)

  async function remove(event) {
    const what = `${NAME[event.type] ?? event.type} on ${when(event.ts)}`
    if (!confirm(`Delete "${what}" from the log?`)) return
    try {
      await deleteCareEvent(event.id)
      onChanged()
    } catch (e) {
      alert(`Couldn't delete it: ${e.message}`)
    }
  }

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Care log</h2>
        {!adding && (
          <button className="save-btn save-btn-sm" onClick={() => setAdding(true)}>Add to log</button>
        )}
      </div>

      {adding && (
        <AddEntry
          plantId={plantId}
          onAdded={() => {
            setAdding(false)
            onChanged()
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      <div className="hp-segmented hp-log-filter" role="group" aria-label="Show">
        {FILTERS.map(([key, label]) => (
          <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="hp-field-hint hp-log-empty">
          {filter === 'care' ? 'No repotting, feeding or notes logged yet.' : 'Nothing logged yet.'}
        </p>
      ) : (
        <ul className="hp-log">
          {visible.map(e => (
            <li key={e.id} className={`hp-log-entry hp-log-${e.type}`}>
              <span className="hp-log-dot" aria-hidden="true" />
              <div className="hp-log-text">
                <span className="hp-log-what">
                  {NAME[e.type] ?? e.type}
                  {e.source === 'detected' && <span className="hp-log-source"> detected by the probe</span>}
                </span>
                <span className="hp-log-when">{when(e.ts)}</span>
                {e.note && <span className="hp-log-note">{e.note}</span>}
              </div>
              <button className="ghost-btn hp-log-delete" onClick={() => remove(e)} aria-label={`Delete ${NAME[e.type] ?? e.type} on ${when(e.ts)}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      {filtered.length > SHOW_FIRST && (
        <button className="ghost-btn" onClick={() => setShowAll(s => !s)}>
          {showAll ? 'Show fewer' : `Show all ${filtered.length}`}
        </button>
      )}
    </section>
  )
}

export default CareLogSection
