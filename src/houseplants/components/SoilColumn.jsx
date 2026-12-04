// Moisture drawn as soil: a cut-away of the pot where the dark, damp band sits
// at the bottom and sinks as the pot dries (pots dry from the top down). The
// dashed line is the plant's watering threshold. pct = null means no reading.
// label replaces the spoken description when the column shows something other
// than a live reading (e.g. a profile's watering point).
function SoilColumn({ pct, threshold, label }) {
  const known = pct != null
  label ??= known ? `Soil moisture ${Math.round(pct)}%, water at ${threshold}%` : 'No moisture reading'

  return (
    <div className={known ? 'hp-soil' : 'hp-soil hp-soil-unknown'} role="img" aria-label={label}>
      {known && <div className="hp-soil-wet" style={{ height: `${pct}%` }} />}
      {known && threshold != null && (
        <div className="hp-soil-threshold" style={{ bottom: `${threshold}%` }} />
      )}
    </div>
  )
}

export default SoilColumn
