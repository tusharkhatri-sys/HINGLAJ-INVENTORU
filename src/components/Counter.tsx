'use client'

import { useEffect, useState } from 'react'
import { useInView } from 'framer-motion'
import { useRef } from 'react'

interface CounterProps {
  from: number
  to: number
  duration?: number
  prefix?: string
  suffix?: string
}

export default function Counter({ from, to, duration = 1.5, prefix = '', suffix = '' }: CounterProps) {
  const [count, setCount] = useState(from)
  const ref = useRef(null)
  const isInView = useInView(ref, { once: true, margin: "-50px" })

  useEffect(() => {
    if (isInView) {
      let startTimestamp: number | null = null
      const step = (timestamp: number) => {
        if (!startTimestamp) startTimestamp = timestamp
        const progress = Math.min((timestamp - startTimestamp) / (duration * 1000), 1)
        
        // Easing function (easeOutExpo)
        const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress)
        
        setCount(Math.floor(easeProgress * (to - from) + from))
        
        if (progress < 1) {
          window.requestAnimationFrame(step)
        } else {
          setCount(to)
        }
      }
      window.requestAnimationFrame(step)
    }
  }, [from, to, duration, isInView])

  return (
    <span ref={ref} className="font-semibold tabular-nums">
      {prefix}{count.toLocaleString()}{suffix}
    </span>
  )
}
