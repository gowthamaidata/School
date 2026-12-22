'use client'

import { motion } from 'motion/react'
import { useMovement } from './motion-prefs'

// Each navigation surface gets a distinct layout ID so a hidden mobile tab
// never becomes the start position for a desktop highlight.
export function Selection({ group }: { group: string }) {
  const moving = useMovement()
  if (!moving) return <i className="selection" aria-hidden />
  return (
    <motion.i
      className="selection"
      layoutId={group}
      aria-hidden
      transition={{ type: 'spring', stiffness: 470, damping: 36 }}
    />
  )
}
