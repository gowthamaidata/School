import type { Role } from '@/lib/data/types'

/** Small, two-colour school objects, sized for both tickets and register headers. */
export function SchoolEmblem({ role }: { role: Role }) {
  return (
    <svg className="school-emblem" viewBox="0 0 96 80" fill="none" stroke="currentColor"
      strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <ellipse cx="48" cy="70" rx="34" ry="5" fill="currentColor" opacity=".14" stroke="none" />
      <g className="emblem-object">
        {role === 'principal' && <g transform="rotate(-9 48 40)">
          <path d="M51 6a29 29 0 1 1-31 45" strokeWidth="5"/>
          <path d="M48 57v11m-17 1h34" strokeWidth="5"/>
          <circle cx="44" cy="31" r="24" fill="#76dfec"/>
          <path fill="#aeed85" d="M24 18 40 8l4 8-9 6 1 7-9 3-7-1Zm44 12L53 23l-9 7 1 8 7 3 1 11a24 24 0 0 0 15-22Z"/>
          <path stroke="white" strokeWidth="3" d="M27 28q2-10 12-13"/>
        </g>}
        {role === 'correspondent' && <g transform="rotate(8 48 40)">
          <rect x="22" y="11" width="52" height="56" rx="8" fill="#ae93ed"/>
          <rect x="28" y="17" width="40" height="44" rx="3" fill="#fffaf1"/>
          <rect x="37" y="6" width="22" height="12" rx="4" fill="#ffbc48"/>
          <path d="M36 51v-8m11 8V39m11 12V33" stroke="#8b60d0" strokeWidth="5"/>
          <path d="m34 36 11-9 5 3 11-8"/>
        </g>}
        {role === 'teacher' && <g transform="rotate(-7 48 40)">
          <path d="M28 53Q11 16 54 12L82 23 70 51 48 64Z" fill="#ffd26a"/>
          <path fill="#6b96f5" d="m10 15 37 8 38-8v46l-38 8-37-8Z"/>
          <path fill="#fff8da" d="M16 9q16 0 31 11Q63 10 79 9v46Q62 55 47 64 31 55 16 55Z"/>
          <path d="M47 20v44M24 23l15 5m-15 5 15 5m-15 5 15 5m17-20 15-5m-15 15 15-5m-15 15 15-5"/>
          <path d="m64 12 7-2v26l-4-3-4 4Z" fill="#f76d52"/>
        </g>}
        {role === 'admin' && <g transform="rotate(-8 48 40)">
          <path d="M34 27V15q0-6 6-6h15q6 0 6 6v12" strokeWidth="6"/>
          <rect x="13" y="20" width="70" height="44" rx="8" fill="#f98a42"/>
          <path d="M13 28q0-8 8-8h54q8 0 8 8v11q-33 12-70 0Z" fill="#ffcf67"/>
          <rect x="41" y="39" width="14" height="14" rx="3" fill="#fffbe8"/>
          <path d="M21 28h23" stroke="#fff6c7" strokeWidth="4"/>
        </g>}
        {role === 'student' && <g transform="rotate(9 48 40)">
          <path d="M40 15Q46-2 57 15" strokeWidth="5"/>
          <rect x="16" y="38" width="64" height="25" rx="6" fill="#ffcf5d"/>
          <path d="M24 61V33Q24 11 48 11T72 33v28q0 7-7 7H31q-7 0-7-7Z" fill="#ff7a7e"/>
          <path d="M31 31q1-12 14-13" stroke="#ffccaf" strokeWidth="4"/>
          <path fill="#ffe073" d="m48 19 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
          <rect x="31" y="42" width="34" height="20" rx="6" fill="#fff7d8"/>
          <path d="M31 49h34m-8 0v6"/>
        </g>}
        {role === 'parent' && <g transform="rotate(-7 48 40)">
          <path d="M21 36h54v29H21Z" fill="#fff5ce"/>
          <path d="M10 34 48 5l38 29-6 7-32-24-32 24Z" fill="#7fce75"/>
          <path fill="#ff8273" d="M48 55C20 40 40 24 48 36 57 24 75 40 48 55Z"/>
          <path d="M14 66h68"/>
        </g>}
      </g>
      <path d="M82 3v10m-5-5h10M9 58v8m-4-4h8" className="emblem-spark" />
    </svg>
  )
}
