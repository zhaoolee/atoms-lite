import React, { useEffect, useRef, useState } from 'react'
import './mascot.css'

export function GrokIcon({ size = 60 }) {
  return (
    <svg
      className="grok-icon"
      width={size}
      height={size}
      viewBox="11 10 28 28"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M11 38 19.7 29.3A7.7 7.7 0 0 1 26.9 16.6Q28.4 17 31.6 15.6A10.5 10.5 0 0 0 15.7 27.9Q16.9 31.1 11 38ZM39 10 22.7 26.4 31.9 20.5A7.7 7.7 0 0 1 23.7 31.6Q22.2 31.2 19 32.6A10.5 10.5 0 0 0 35 20.2Q33.8 16.6 39 10Z" />
    </svg>
  )
}

export function Brand() {
  return (
    <div className="brand">
      <GrokIcon size={28} />
      Atoms lite
    </div>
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
      aria-label="点亮爱心"
      title="点亮爱心"
      data-happy={happy}
      onClick={pet}
    >
      <GrokIcon />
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
