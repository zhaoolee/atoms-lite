import React, { useLayoutEffect, useRef } from 'react'
import { createLandscape } from './landscape'

export default function Scene({ dark, lit }) {
  const canvas = useRef(null)
  const controls = useRef(null)

  useLayoutEffect(() => {
    const element = canvas.current
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let draw = createLandscape(element)
    let width = element.clientWidth
    let height = element.clientHeight
    let frame
    let last = performance.now()
    let time = 0
    let x = 0,
      y = 0
    let night = Number(dark)
    const target = { dark, lit, x: 0, y: 0 }
    function tick(now) {
      if (document.hidden) return
      if (!motion.matches) frame = requestAnimationFrame(tick)
      if (now - last < 45 && !motion.matches) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!motion.matches) time += dt
      const mix = 1 - Math.exp(-dt * 6)
      x += (target.x - x) * mix
      y += (target.y - y) * mix
      const step = dt / 0.95
      night += Math.max(-step, Math.min(step, Number(target.dark) - night))
      if (motion.matches) night = Number(target.dark)
      draw({
        time,
        night,
        lit: target.lit,
        px: motion.matches ? 0 : x,
        py: motion.matches ? 0 : y,
        entrance: motion.matches ? 1 : Math.min(1, time / 1.1),
      })
    }
    function restart() {
      cancelAnimationFrame(frame)
      last = performance.now() - 50
      tick(performance.now())
    }
    controls.current = (next) => {
      if (target.dark === next.dark && target.lit === next.lit) return
      Object.assign(target, next)
      if (motion.matches) restart()
    }
    function move(event) {
      if (event.pointerType !== 'mouse' || motion.matches) return
      target.x = 1 - (2 * event.clientX) / window.innerWidth
      target.y = 1 - (2 * event.clientY) / window.innerHeight
    }
    const observer = new ResizeObserver(() => {
      if (width === element.clientWidth && height === element.clientHeight) return
      width = element.clientWidth
      height = element.clientHeight
      draw = createLandscape(element)
      restart()
    })
    observer.observe(element)
    window.addEventListener('pointermove', move)
    motion.addEventListener('change', restart)
    document.addEventListener('visibilitychange', restart)
    restart()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      motion.removeEventListener('change', restart)
      document.removeEventListener('visibilitychange', restart)
    }
  }, [])

  useLayoutEffect(() => controls.current({ dark, lit }), [dark, lit])
  return <canvas ref={canvas} aria-hidden="true" className="scene" />
}
