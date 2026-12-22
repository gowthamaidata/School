/** Companion to a visible numerical value. Never invent progress for missing data. */
export function Gauge({ value }: { value: number }) {
  const percent = Math.max(0, Math.min(100, value))
  return (
    <svg className="gauge" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="6" aria-hidden="true">
      <circle cx="32" cy="32" r="27" opacity=".18" />
      <circle cx="32" cy="32" r="27" pathLength="100" transform="rotate(-90 32 32)"
        strokeDasharray="100" strokeDashoffset={100 - percent} strokeLinecap={percent > 0 ? 'round' : 'butt'} />
    </svg>
  )
}
