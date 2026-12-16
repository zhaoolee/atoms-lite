import React, { useLayoutEffect, useRef } from 'react'
import { createLandscape } from './landscape'

export default function Scene({ dark, lit, glow }) {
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
    let phase = Number(dark)
    let halo = 0
    const target = { dark, lit, glow: Boolean(glow), x: 0, y: 0 }
    function tick(now) {
      if (document.hidden) return
      if (!motion.matches) frame = requestAnimationFrame(tick)
      const switching = phase !== Number(target.dark)
      if (now - last < (switching ? 15 : 45) && !motion.matches) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!motion.matches) time += dt
      const mix = 1 - Math.exp(-dt * 6)
      x += (target.x - x) * mix
      y += (target.y - y) * mix
      // A single reversible playhead keeps a second click on the current arc.
      const step = dt / 1.9
      phase = target.dark ? Math.min(1, phase + step) : Math.max(0, phase - step)
      const glowStep = dt / 0.55
      halo += Math.max(-glowStep, Math.min(glowStep, Number(target.glow) - halo))
      if (motion.matches) {
        phase = Number(target.dark)
        halo = Number(target.glow)
      }
      draw({
        time,
        phase,
        lit: target.lit,
        glow: halo,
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
      if (target.dark === next.dark && target.lit === next.lit && target.glow === next.glow)
        return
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

  useLayoutEffect(() => controls.current({ dark, lit, glow: Boolean(glow) }), [dark, lit, glow])
  return <canvas ref={canvas} aria-hidden="true" className="scene" />
}
