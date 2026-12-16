import React from 'react'
import { ChevronDown } from 'lucide-react'

export default function Select({ children, ...props }) {
  return (
    <span className="select-shell">
      <select className="project-stack" {...props}>
        {children}
      </select>
      <ChevronDown className="select-chevron" size={14} aria-hidden="true" />
    </span>
  )
}
