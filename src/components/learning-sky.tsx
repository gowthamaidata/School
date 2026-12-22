'use client'

import { useRef } from 'react'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { useMovement } from './motion-prefs'

/** Space flight reacts to the pointer without causing React renders per frame. */
export function LearningSky() {
  const moving = useMovement()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const dx = useSpring(x, { stiffness: 110, damping: 17 })
  const dy = useSpring(y, { stiffness: 110, damping: 17 })
  const bounds = useRef<DOMRect | null>(null)
  return (
    <svg aria-hidden="true" className="learning-sky" viewBox="0 0 460 260" fill="none"
      onPointerEnter={e => { bounds.current = e.currentTarget.getBoundingClientRect() }}
      onPointerMove={e => {
        if (!moving || e.pointerType !== 'mouse' || !bounds.current) return
        const box = bounds.current
        x.set(((e.clientX - box.left) / box.width - .5) * 64)
        y.set(((e.clientY - box.top) / box.height - .5) * 40)
      }}
      onPointerLeave={() => { x.set(0); y.set(0) }}
    >
      <defs>
        <linearGradient id="planet" x2=".4" y2="1">
          <stop stopColor="#ffa65a"/><stop offset=".65" stopColor="#fd6586"/><stop offset="1" stopColor="#b747aa"/>
        </linearGradient>
        <linearGradient id="hull">
          <stop stopColor="#bbcdf7"/><stop offset=".34" stopColor="#fff"/><stop offset=".72" stopColor="#fff7e3"/><stop offset="1" stopColor="#b3c3f8"/>
        </linearGradient>
        <linearGradient id="nozzle" x2="1" y2="1">
          <stop stopColor="#ffda72"/><stop offset=".58" stopColor="#ff914d"/><stop offset="1" stopColor="#f8545c"/>
        </linearGradient>
        <radialGradient id="visor" cx=".28" cy=".24" r=".8">
          <stop stopColor="#52e2ed"/><stop offset=".52" stopColor="#1683bc"/><stop offset="1" stopColor="#283478"/>
        </radialGradient>
        <path id="spark" d="M0-10Q2 0 8 0 1 1 0 10-1 1-8 0-1-1 0-10" fill="#fff2ab"/>
      </defs>
      <path d="M-30 255Q62 123 352 68T544 5" stroke="#abc7ff" strokeWidth="1.5" strokeDasharray="5 9" opacity=".65"/>
      <g className="sky-stars">
        {Array.from({length: 37},(_,i)=><circle key={i} cx={i*131%463} cy={i*i*7%243} fill="#d5e3ff" r={i%3===0 ? 2 : 1.1}/>)}
        <use href="#spark" x="177" y="42"/><use href="#spark" x="346" y="153"/><use href="#spark" x="402" y="42"/>
        <use href="#spark" x="213" y="211"/><use href="#spark" x="56" y="178"/>
      </g>
      <g transform="rotate(-24 80 95)">
        <circle cx="80" cy="95" r="36" fill="url(#planet)"/>
        <path d="M51 76q29 8 59 0M45 88q33 11 70 0" stroke="#ffcf89" strokeWidth="5" opacity=".57"/>
        <path d="M47 90C-33 96 20 119 118 106Q188 94 114 90" stroke="#ffe3af" strokeWidth="6"/>
      </g>
      <g className="space-rock">
        <circle cx="406" cy="235" r="65" fill="#7086ed"/>
        <circle cx="414" cy="244" r="61" fill="#4656ba"/>
        <path d="M376 197a15 10-22 1 0 1 0m50 15a9 9 0 1 0 1 0m-55 20a7 6 0 1 0 1 0" fill="#293a88"/>
      </g>
      <g className="launch">
        <motion.g style={moving ? { x: dx, y: dy } : {}}>
          <g transform="translate(252 111) rotate(43)">
            <path d="M-17 40Q-38 70 0 128Q38 70 17 40" fill="#ff763b" className="plume"/>
            <path d="M-10 44Q-25 69 0 106Q25 69 10 44" fill="#ffde56" className="plume"/>
            <path d="M-9 44Q-14 64 0 84Q14 64 9 44" fill="#fffdd4"/>
            <path d="M-31 7Q-69 32-57 77L-26 46H26L57 77Q69 32 31 7" fill="#ff7161"/>
            <path d="M-28 33H28L22 58H-22Z" fill="#152452"/>
            <path d="M0-105Q-58-54-31 44H31Q58-54 0-105Z" fill="url(#hull)"/>
            <path d="M0-105Q-18-89-29-60Q0-52 29-60Q18-89 0-105Z" fill="url(#nozzle)"/>
            <circle cy="-16" r="25" fill="#b6c7ea"/>
            <circle cy="-17" r="21" fill="url(#visor)" stroke="#34407d" strokeWidth="3"/>
            <path d="M-12-19Q-11-27-4-29" stroke="white" strokeWidth="4" strokeLinecap="round"/>
            <path d="M-31 44H31L34 33H-34Z" fill="#f65153"/>
            <path d="M0 11Q-15 39 0 78Q15 39 0 11Z" fill="url(#nozzle)"/>
          </g>
        </motion.g>
      </g>
    </svg>
  )
}
