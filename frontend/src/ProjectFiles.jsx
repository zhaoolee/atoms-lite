import React, { useState } from 'react'
import { ChevronRight, FileCode, Folder } from 'lucide-react'

const labels = { added: '新增', modified: '修改', deleted: '删除' }

function FileTree({ paths, prefix = '', active, onSelect, changes }) {
  const folders = new Map()
  const files = []
  for (const path of paths) {
    const slash = path.indexOf('/', prefix.length)
    if (slash < 0) files.push(path)
    else {
      const folder = path.slice(0, slash + 1)
      if (!folders.has(folder)) folders.set(folder, [])
      folders.get(folder).push(path)
    }
  }
  return (
    <>
      {files.map((path) => (
        <button
          key={path}
          title={path}
          aria-label={path}
          aria-current={path === active ? 'true' : undefined}
          onClick={() => onSelect(path)}
        >
          <FileCode />
          <span>{path.slice(prefix.length)}</span>
          {changes && <em>{labels[changes[path].status]}</em>}
        </button>
      ))}
      {[...folders].map(([folder, children]) => (
        <details key={folder} open>
          <summary>
            <ChevronRight />
            <Folder />
            <span>{folder.slice(prefix.length, -1)}</span>
          </summary>
          <div>
            <FileTree
              paths={children}
              prefix={folder}
              active={active}
              onSelect={onSelect}
              changes={changes}
            />
          </div>
        </details>
      ))}
    </>
  )
}

export default function ProjectFiles({ version, compare = false }) {
  const changes = compare ? version.changes : null
  const paths = Object.keys(changes || version.files)
  const [active, setActive] = useState(paths[0])
  const change = changes?.[active]
  const origin = version.from_draft ? '草稿' : version.parent ? 'V' + version.parent : ''
  const target = version.number ? 'V' + version.number : '草稿'
  if (!paths.length) return <div className="empty">本次没有文件改动</div>
  return (
    <div className="project-files">
      <aside className="file-tree" aria-label={compare ? '变更文件' : '项目文件'}>
        <div className="file-heading">
          {compare ? '变更文件' : '项目文件'} · {paths.length}
          {!compare && version.stack === 'react' && <em>React + Vite</em>}
        </div>
        <FileTree paths={paths} active={active} onSelect={setActive} changes={changes} />
      </aside>
      <section className="file-content">
        <div className="file-heading">
          <FileCode />
          <span title={active}>{active}</span>
          {compare && (
            <em>{origin && origin + ' → '}{target}</em>
          )}
        </div>
        {compare ? (
          <pre key={active} data-testid="file-diff">
            {change.diff.split('\n').map((line, i) => (
              <div key={i} className={line.startsWith('+') ? 'added' : line.startsWith('-') ? 'removed' : ''}>
                {line}
              </div>
            ))}
          </pre>
        ) : (
          <pre key={active} data-testid="file-source">{version.files[active]}</pre>
        )}
      </section>
    </div>
  )
}
