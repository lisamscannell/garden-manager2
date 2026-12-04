// A target range on one row, even on phones: "Daily light  [lowest] to [highest]"
function RangeField({ label, unit, minProps, maxProps, error }) {
  return (
    <fieldset className="hp-range">
      <legend>{label}</legend>
      <div className="hp-range-inputs">
        <input {...minProps} aria-label={`${label}, lowest`} placeholder="lowest" />
        <span aria-hidden="true">to</span>
        <input {...maxProps} aria-label={`${label}, highest`} placeholder="highest" />
      </div>
      {error ? <span className="field-error">{error}</span> : <span className="hp-field-hint">{unit}</span>}
    </fieldset>
  )
}

export default RangeField
