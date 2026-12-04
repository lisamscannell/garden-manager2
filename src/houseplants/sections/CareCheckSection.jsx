import { useState } from 'react'
import { addCareEvent } from '../lib/api'
import { LABELS, describe } from '../lib/careCheck'

// The Care check (ESP-014): the plant measured against its care profile, one
// row per part of the plan, each with what to do about it. Problems come
// first. When feeding is due, the row offers to log it right there.

const MARK = { ok: '✓', attention: '!', unknown: '–' }
const ORDER = { attention: 0, unknown: 1, ok: 2 }

function CareCheckSection({ plant, now, onChanged }) {
  const [logging, setLogging] = useState(false)
  const checks = [...plant.careCheck].sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const problems = checks.filter(c => c.status === 'attention').length

  async function logFeeding() {
    setLogging(true)
    try {
      await addCareEvent(plant.id, { type: 'fertilized' })
      onChanged()
    } catch (e) {
      alert(`Couldn't log the feeding: ${e.message}`)
    }
    setLogging(false)
  }

  return (
    <section className="hp-section">
      <div className="hp-section-head">
        <h2 className="hp-section-title">Care check</h2>
        {plant.profileName && (
          // Jumps to the Profile section just below, where it can be seen and changed
          <a href="#profile" className="hp-overlay-note hp-inline-link">{plant.profileName} profile</a>
        )}
      </div>

      {checks.length === 0 ? (
        <p className="hp-field-hint">
          The Care check starts once the plant has a calibrated probe. Set that up on the Hubs page.
        </p>
      ) : (
        <>
          <p className="hp-check-summary">
            {problems === 0
              ? 'Everything matches its care profile.'
              : `${problems} ${problems === 1 ? 'thing needs' : 'things need'} attention.`}
          </p>
          <ul className="hp-checks">
            {checks.map(c => (
              <li key={c.key} className={`hp-check hp-check-${c.status}`}>
                <span className="hp-check-mark" aria-hidden="true">{MARK[c.status]}</span>
                <span className="hp-check-label">
                  {LABELS[c.key]}
                  <span className="hp-visually-hidden">
                    {c.status === 'attention' ? ', needs attention' : c.status === 'ok' ? ', fine' : ', not judged yet'}
                  </span>
                </span>
                <span className="hp-check-text">
                  {describe(c, now)}
                  {c.key === 'feeding' && ['due', 'neverLogged'].includes(c.reason) && (
                    <button className="ghost-btn hp-check-action" onClick={logFeeding} disabled={logging}>
                      {logging ? 'Logging...' : 'I fed it'}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export default CareCheckSection
