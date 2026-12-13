export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[29px] font-extrabold leading-none tracking-[-.055em]">
      <svg viewBox="0 0 44 44" width="40" height="40" aria-hidden="true">
        <rect width="44" height="44" rx="13" fill="#007769" />
        <circle cx="22" cy="12" r="4" fill="#ffce68" />
        <path fill="#fff" d="M7 14q9 0 14 6v15Q16 30 7 29z" />
        <path fill="#8af3d4" d="M37 14q-9 0-14 6v15q5-5 14-6z" />
      </svg>
      <span className={compact ? 'sr-only' : ''}>Palli</span>
    </span>
  )
}
