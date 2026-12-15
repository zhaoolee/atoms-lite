import React, { useEffect, useRef, useState } from 'react'
import './mascot.css'
import clawd from './clawd.svg'

export function PixelCrab({ compact = false }) {
  return (
    <img
      className="pixel-crab"
      src={clawd}
      alt={compact ? '' : 'Clawd'}
      width={compact ? 34 : 102}
      height={compact ? 20 : 60}
      draggable="false"
    />
  )
}

export function Mascot() {
  const [happy, setHappy] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  function pet() {
    clearTimeout(timer.current)
    setHappy(true)
    timer.current = setTimeout(() => setHappy(false), 1100)
  }

  return (
    <button
      className="mascot"
      type="button"
      aria-label="摸摸小螃蟹"
      title="摸摸小螃蟹"
      data-happy={happy}
      onClick={pet}
    >
      <PixelCrab />
      {happy && (
        <svg
          className="mascot-heart"
          data-testid="mascot-heart"
          viewBox="0 0 7 6"
          width="14"
          height="12"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          <g fill="currentColor">
            <rect x="1" y="0" width="2" height="1" />
            <rect x="4" y="0" width="2" height="1" />
            <rect x="0" y="1" width="7" height="2" />
            <rect x="1" y="3" width="5" height="1" />
            <rect x="2" y="4" width="3" height="1" />
            <rect x="3" y="5" width="1" height="1" />
          </g>
          <rect x="1" y="1" width="1" height="1" fill="var(--surface)" />
        </svg>
      )}
    </button>
  )
}
