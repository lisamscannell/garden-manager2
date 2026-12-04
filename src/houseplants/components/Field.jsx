// A labelled form field in Garden Manager's form style, with an optional hint
// and an error message that replaces the hint when present.
function Field({ id, label, error, hint, full, children }) {
  return (
    <div className={full ? 'field-wrap full-width' : 'field-wrap'}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="hp-field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

export default Field
