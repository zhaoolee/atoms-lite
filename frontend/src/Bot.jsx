import React from 'react'

export function Bot({ size = 56 }) {
  return (
    <svg
      className="bot"
      style={{ width: size }}
      viewBox="0 0 26 23"
      aria-hidden="true"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <path d="M12 1h3v3h-1v2h6v2h2v2h2v8h-2v2h-3v2h-4v-2h-4v2H7v-2H4v-2H2v-8h2V8h2V6h7V4h-1zM0 12h2v4H0zm24 0h2v4h-2z" />
      <path fill="var(--surface)" d="M6 10h14v7H6z" />
      <path className="eyes" d="M8 11h2v4H8zm8 0h2v4h-2z" />
    </svg>
  )
}
