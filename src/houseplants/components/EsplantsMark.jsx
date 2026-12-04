// The ESPlants icon: a pot with a stem and two leaves, as one line drawing.
// Drawn in currentColor so it takes the color of the text around it (e.g.
// white on the active nav pill). Original artwork: docs/esplants/brand/.
// Decorative by default; pass a title when the icon stands alone.
function EsplantsMark({ className, title }) {
  return (
    <svg
      className={className}
      viewBox="0 0 120 112"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d="M60 34 C68 20 90 17 90 34 C90 51 68 48 60 34 C52 20 30 17 30 34 C30 51 52 48 60 34 Z" />
      <path d="M60 34 V70" />
      <path d="M34 70 H86 V78 H34 Z" />
      <path d="M39 78 L45 104 H75 L81 78" />
    </svg>
  )
}

export default EsplantsMark
