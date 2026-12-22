'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useMovement } from './motion-prefs'

gsap.registerPlugin(useGSAP)

// Each layer has a static composition, including the bus at the school gate.
// The clock tower and road stay fixed while the wind and traffic pass through.
export function Campus() {
  const scene = useRef<SVGSVGElement>(null)
  const moving = useMovement()
  const setPlayback = useRef<((enabled: boolean) => void) | null>(null)

  useGSAP(() => {
    if (!scene.current) return
    const svg = scene.current
    const wind = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
    wind.to('.cloud-bank', { x: 95, duration: 15 })
      .to('.high-cloud', { x: -120, duration: 15 }, 0)
      .to('.palm-top', { rotation: 6, transformOrigin: '50% 48%', duration: 2.3,
        repeat: 5, yoyo: true, stagger: 0.21 }, 0)
      .to('.kite', { rotation: 12, y: -19, x: 15, duration: 3.6, repeat: 3, yoyo: true }, 0)
    const flock = gsap.timeline({ repeat: -1 })
    flock.fromTo('.campus-birds', { x: -80, y: 16, opacity: 0 }, { x: 380, y: -80, duration: 12, ease: 'none' })
      .to('.campus-birds', { opacity: 1, duration: 1 }, 0)
      .to('.campus-birds', { opacity: 0, duration: 1 }, 10)
    const traffic = gsap.timeline({ repeat: -1, defaults: { ease: 'none' } })
    // Rotate tyres by the distance travelled at each stage (r = 18).
    const drive = (x: number, duration: number, ease: string) => {
      traffic.to('.school-bus', { x, duration, ease })
        .to('.wheel', { rotation: x * 180 / (Math.PI * 18), duration, ease, transformOrigin: '50% 50%' }, '<')
    }
    gsap.set('.school-bus', { x: -330 })
    gsap.set('.wheel', { rotation: -330 * 180 / (Math.PI * 18), transformOrigin: '50% 50%' })
    drive(825, 6, 'power1.out')
    traffic.to('.bus-cabin', { y: 2.5, repeat: 1, yoyo: true, duration: 0.22, ease: 'sine.inOut' })
      .to('.bus-door', { scaleX: 0.1, transformOrigin: '0% 50%', duration: 0.35 })
      .to('.bus-door', { scaleX: 1, duration: 0.35 }, '+=2')
    drive(1650, 4.3, 'power1.in')
    // Start partway along the approach, matching the server-rendered pose.
    traffic.seek(2.45)
    let visible = false
    let enabled = false
    const sync = () => {
      const paused = !visible || !enabled || document.hidden
      for (const animation of [wind, traffic, flock]) animation.paused(paused)
    }
    setPlayback.current = value => { enabled = value; sync() }
    sync()
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(svg)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      setPlayback.current = null
    }
  }, { scope: scene })

  // Pause at the current frame instead of rewinding the bus on every toggle.
  useGSAP(() => { setPlayback.current?.(moving) }, { dependencies: [moving] })

  return (
    <svg aria-hidden="true" className="campus-art" ref={scene} viewBox="0 0 1600 520" fill="none">
      <defs>
        <linearGradient id="campus-wall" x2="0" y2="1">
          <stop stopColor="#fff4d1"/><stop offset="1" stopColor="#ffc683"/>
        </linearGradient>
        <linearGradient id="campus-roof" x2="0" y2="1">
          <stop stopColor="#ff9556"/><stop offset="1" stopColor="#da5a3e"/>
        </linearGradient>
        <linearGradient id="campus-bus" x2="0" y2="1">
          <stop stopColor="#ffe672"/><stop offset=".75" stopColor="#ffbc26"/><stop offset="1" stopColor="#f28a23"/>
        </linearGradient>
        <g id="cloud" fill="#fffef4">
          <path d="M0 40Q0 25 31 26Q46-11 82 10Q113-4 129 26Q162 22 168 40Z"/>
          <rect x="125" y="49" width="75" height="5" rx="2.5"/>
        </g>
        <g id="campus-tree">
          <rect x="-5" y="-63" width="10" height="65" fill="#345f51"/>
          <path fill="#15755d" d="M-11-20Q-54-22-39-67Q-49-118-2-128Q41-131 36-78Q63-23 9-20Z"/>
          <path fill="#46a65f" d="M-39-67Q-49-118-2-128Q27-127 31-99Q-3-90-4-43Q-31-35-39-67"/>
          <path d="M-31-88q5-23 21-27" stroke="#93ce66" strokeWidth="6" strokeLinecap="round"/>
          <path d="M0-7v-71m0 34 19-20m-19 8-16-16" stroke="#284e43" strokeWidth="5" strokeLinecap="round"/>
        </g>
        <g id="school-wing">
          <path d="M0 0H244V147H0Z" fill="url(#campus-wall)"/>
          <path d="M0 0H244V147H0Z" fill="#ce6c38" opacity=".2"/>
          {[0, 68].map(y => <g key={y} transform={`translate(0 ${y})`}>
            <path d="M0 0H244V9H0Z" fill="#cd703e"/>
            {Array.from({length: 5}, (_, i) => (
              <g key={i} transform={`translate(${i*46+12} 12)`}>
                <path d="M0 52V19A18 18 0 0 1 36 19V52" fill="#16566a" stroke="#fff1c4" strokeWidth="5"/>
                <path d="M4 51V20Q5 5 19 5L19 51Z" fill="#327787"/>
                <path d="M18 3V50M0 21H36" stroke="#e3b076" strokeWidth="3"/>
                <path d="M-5 37H41M-5 47H41" stroke="#ffedc1" strokeWidth="4"/>
              </g>
            ))}
            <path d="M-6 58H245V68H-6Z" fill="#fff5d1"/>
          </g>)}
          <path d="M-16 0 10-37H247V0Z" fill="url(#campus-roof)"/>
          {Array.from({length: 14}, (_, i) => <path key={i} d={`M${i*17+13} -35l-14 32`} stroke="#cc5138" strokeWidth="3" opacity=".5"/>)}
          <path d="M-16 0H246" stroke="#983e32" strokeWidth="6"/>
        </g>
        <g id="campus-bush">
          <path d="M0 0q-8-21 16-24Q33-69 74-29Q104-34 106 0Z" fill="#177054"/>
          <path d="M0-3q-8-17 16-21Q31-60 65-37Q39-34 33-17Q14-19 0-3" fill="#7abc4d"/>
          <path d="M17-13h3m12-14h4m42 14h4m-10-6h1" stroke="#ffb548" strokeLinecap="round" strokeWidth="6"/>
        </g>
      </defs>

      <g className="daylight">
        <circle cx="941" cy="212" r="110" fill="#fff5bb" opacity=".4"/>
        <circle cx="941" cy="212" r="88" fill="#ffcd59"/>
        <circle cx="941" cy="212" r="74" fill="#ffe784"/>
      </g>
      <g className="moonlight">
        <path d="M935 131a62 62 0 1 0 67 73 57 57 0 0 1-67-73" fill="#fff4cd"/>
        {[60,162,383,550,721,824,1012,1240,1392,1532].map((x,i) =>
          <circle key={x} cx={x} cy={50+i*93%190} r="2.4" fill="#fff6c9"/>)}
      </g>
      <g className="cloud-bank">
        <use href="#cloud" transform="translate(694 188) scale(.74)"/>
        <use href="#cloud" transform="translate(1256 127) scale(1.18)"/>
        <use href="#cloud" transform="translate(-100 267)"/>
      </g>
      <g className="high-cloud">
        <use href="#cloud" transform="translate(779 62) scale(.66)"/>
        <use href="#cloud" transform="translate(1480 204) scale(.84)"/>
      </g>
      <g className="campus-birds" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
        <path d="M742 134q11-2 19 7 5-13 17-15M797 115q12-1 17 6 6-10 16-10M795 153q8 0 13 6 4-9 12-10"/>
      </g>
      <g className="kite">
        <path d="M681 122q-33 54-7 89t-12 80" stroke="#2c6577" strokeWidth="1.5"/>
        <path fill="#ff8357" d="m681 125-20-40 36-16 12 35Z"/>
        <path fill="#ffcc43" d="m681 125 16-56-36 16 48 19Z"/>
        <path fill="#ec5143" d="m664 145 15-4-4 14zm-13 31 17-7v14z"/>
      </g>
      <g className="landscape">
        <path fill="#8acbc0" d="M0 298q168 41 320 25 177-26 275 5 92-10 161-66 36-30 70-8 95 71 189 54 135-58 240-22 120 8 197-54 55-43 148-16v195H0Z"/>
        <path fill="#4daaa1" d="M0 321q150-57 336 19 73 30 216-4 60-31 96-28 65 12 125-18 58-28 111 18 60 50 220 52 318-54 496-98v140H0Z"/>
        <path fill="#23887a" d="M0 345q201-41 376 20 140 9 299-31 127-26 221 12 327 15 704-61v139H0Z"/>
        {[40,162,260,342,409,496,606,714,778,1452,1533,1590].map((x,i) =>
          <use href="#campus-tree" key={x} transform={`translate(${x} 400) scale(${.32+(i*7%5)*.085})`}/>)}
        <path fill="#a7ce52" d="M0 394h1600v45H0z"/>
        <g transform="translate(1110 251)">
          <use href="#school-wing" x="-296"/>
          <use href="#school-wing" transform="translate(296 0) scale(-1 1)"/>
          <path fill="#da8955" d="M-102-23h204v169h-204Z"/>
          <path fill="url(#campus-wall)" d="M-81-55H81v201H-81Z"/>
          <path d="M0-104v-84" stroke="#654341" strokeWidth="5"/>
          <g className="flag" transform="translate(2 -185)">
            <path fill="#ff8a3c" d="M0 0q21-7 42 0t29 0v14H0Z"/>
            <path fill="#fff" d="M0 13q21-7 42 0t29 0v15H0Z"/>
            <path fill="#138748" d="M0 27q21-7 42 0t29 0v13q-8 7-29 0T0 40Z"/>
            <circle cx="34" cy="18" r="5" stroke="#203b84" strokeWidth="1.5"/>
          </g>
          <path d="M-99-53 0-130 99-53Z" fill="url(#campus-roof)"/>
          <path d="M-99-53H99" stroke="#ae4532" strokeWidth="9"/>
          <path d="M-53 5V-49L0-94 53-49V5Z" fill="#fff2c5"/>
          <circle cy="-36" r="34" fill="#23545d"/>
          <circle cy="-36" r="27" fill="#fffaf0"/>
          <path d="M0-54v18l14 8" stroke="#23545d" strokeWidth="5" strokeLinecap="round"/>
          <path d="M-107 29-80 6H80l27 23Z" fill="#e65e3d"/>
          <path d="M-106 29h212v10h-212Z" fill="#ac5135"/>
          <path d="M-62 145V92a62 55 0 1 1 124 0v53Z" fill="#e4914e"/>
          <path d="M-47 145V96a47 45 0 1 1 94 0v49Z" fill="#24495c"/>
          <path d="M-33 145V99a33 32 0 1 1 66 0v46Z" fill="#317486"/>
          <path d="M0 68v77M-38 99h76" stroke="#ffdf93" strokeWidth="4"/>
          {[-83,62].map(x => <g key={x} transform={`translate(${x} 39)`}>
            <path fill="#fff3cd" d="M0 0H21V101H0Z"/>
            <path fill="#c77542" d="M-4 0H25V8H-4ZM-4 92H25V101H-4Z"/>
          </g>)}
          <path stroke="#ffc28a" strokeWidth="8" d="M-91 143H91M-99 151H99"/>
        </g>
        {[10,706,1445,1570].map((x,i) => (
          <g key={x} transform={`translate(${x} 407) scale(${[.54,.78,1.04,.7][i]})`}>
            <path d="M-6 0Q-35-141 0-228Q-15-128 14 0Z" fill="#8e4f38"/>
            <path d="M-7-8Q-28-114-10-194" stroke="#f2a15f" strokeWidth="6" strokeDasharray="8 5"/>
            <g transform="translate(0 -224)">
              <g className="palm-top">
                {[-135,-86,-44,1,55,103,146].map((angle,j) =>
                  <path key={angle} transform={`rotate(${angle})`} fill={['#096658','#128461','#5eb752','#319955','#75c24a','#16855b','#0a674f'][j]}
                    d="M0 0Q-14-61 67-75L49-64l9 2-19 10 10 1-22 12 8 1-18 12 6 3Z"/>)}
                <circle r="10" fill="#795032"/><circle cx="13" cy="7" r="8" fill="#b27430"/>
              </g>
            </g>
          </g>
        ))}
        <use href="#campus-tree" transform="translate(25 413) scale(.93)"/>
        <use href="#campus-tree" transform="translate(795 404) scale(1.14)"/>
        <use href="#campus-tree" transform="translate(1494 401) scale(1.17)"/>
        <path d="M0 385H1013M1206 385H1600" stroke="#fff2d2" strokeWidth="28" strokeDasharray="7 12"/>
        <path d="M0 382H1013M1206 382H1600" stroke="#fff2d2" strokeWidth="5"/>
        <path d="M1034 402h152l44 30H993Z" fill="#ffe5b1"/>
        {[0,94,195,257,433,525,632,711,786,876,917,1205,1290,1366,1440,1530].map((x,i) =>
          <use key={x} href="#campus-bush" transform={`translate(${x} 412) scale(1 ${.65+i%4*.2})`}/>)}
      </g>
      <path fill="#f2cb87" d="M0 417h1600v30H0z"/>
      <path fill="#406077" d="M0 433h1600v87H0z"/>
      <path d="M0 437H1600" stroke="#233f51" strokeWidth="10"/>
      <path d="M0 482h1600" stroke="#faedae" strokeWidth="5" strokeDasharray="51 54"/>
      <path d="M1022 481h190" stroke="#fffae3" strokeWidth="68" strokeDasharray="18 14" opacity=".8"/>
      <path d="M0 515H1600" stroke="#ffca74" strokeWidth="10"/>
      <g className="school-bus" transform="translate(421 0)">
        <ellipse cx="129" cy="477" rx="130" ry="9" fill="#162e46" opacity=".5"/>
        <g className="bus-cabin">
          <path d="M0 450v-69q0-16 17-16h174q14 0 19 12l13 39 23 5q11 2 11 14v24H1Z" fill="url(#campus-bus)" stroke="#613f27" strokeWidth="3"/>
          <path d="M6 431H160m49 0h42" stroke="#48393b" strokeWidth="5"/>
          <path d="M8 378h143" stroke="#f89523" strokeWidth="7"/>
          {Array.from({length: 5},(_,i)=><g key={i} transform={`translate(${9+30*i} 385)`}>
            <rect width="26" height="32" rx="4" fill="#24445b"/>
            <path d="M3 3h20v25H3" fill="#5993a4"/>
            <circle cx="13" cy="17" r="8" fill="#432f35"/>
            <circle cx="14" cy="19" r="6" fill={i%2 ? '#dc8a55' : '#a65e39'}/>
            <path d="M4 32q9-14 19 0" fill="#ffefd6"/>
          </g>)}
          <path d="M163 383h29v74h-29Z" fill="#223b4e"/>
          <g className="bus-door">
            <path d="M164 383h27v74h-27Z" fill="#f7a726"/>
            <path d="M168 388h19v55h-19Z" fill="#355a71"/>
            <path d="M177 387v65" stroke="#ffa927" strokeWidth="3"/>
          </g>
          <path d="M196 383h10l12 34h-22Z" fill="#1c4058"/>
          <path d="M-3 455h264" stroke="#203648" strokeWidth="10" strokeLinecap="round"/>
          <path d="M247 439h10" stroke="#fff8ad" strokeWidth="10"/>
          <path d="M0 441h8" stroke="#d24b2a" strokeWidth="12"/>
        </g>
        {[50,213].map(x => <g key={x} transform={`translate(${x} 460)`}>
          <g className="wheel">
            <circle r="19" fill="#162e40"/><circle r="10" fill="#c7dae0"/>
            <path d="M0-9V9M-9 0H9" stroke="#577487" strokeWidth="3"/>
            <circle r="4" fill="#274252"/>
          </g>
        </g>)}
      </g>
    </svg>
  )
}
