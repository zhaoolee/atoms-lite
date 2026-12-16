import React, { useEffect, useState, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUp,
  Check,
  CodeXml,
  Download,
  Wrench,
  FileCode,
  Eye,
  History,
  LoaderCircle,
  LogOut,
  Monitor,
  Pencil,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Square,
  X,
} from 'lucide-react'
import { api } from './api'
import { Brand, GrokIcon } from './Mascot'
import ProjectFiles from './ProjectFiles'
import Select from './Select'
import BuildPip from './BuildPip'

const previewSteps = {
  '请求模型生成项目文件': '正在生成项目文件',
  '请求模型修改草稿': '正在修改草稿',
  '返回的文件格式有误，重新生成一次': '文件格式有误，正在重新生成',
  '安装 npm 依赖并用 Vite 构建模块': '正在安装依赖并构建项目',
  'Vite 构建成功 · 在浏览器中检查首页': '构建完成，正在检查首页',
  '检查入口和资源并加载首页': '正在检查资源并加载首页',
  '首页加载成功': '正在保存版本',
}

function outputLabel(progress) {
  const path = progress?.paths?.at(-1)
  if (path === 'index.html') return '正在编写页面结构'
  if (path === 'package.json') return '正在配置项目依赖'
  if (path?.endsWith('.css')) return '正在编写页面样式'
  if (/\.[jt]sx$/.test(path)) return '正在编写页面组件'
  if (/\.[jt]s$/.test(path)) return '正在编写交互逻辑'
  return {
    waiting: '等待模型响应',
    connected: '模型已连接，等待输出',
    analyzing: '模型正在分析需求',
    buffered: '等待模型返回完整文件',
    receiving: '正在接收模型输出',
  }[progress?.phase]
}

function OutputStats({ progress }) {
  if (!progress) return null
  const count = progress.characters
  return (
    <span className="output-stats">
      {progress.phase === 'analyzing' && progress.chunks > 0 && (
        <span>已收到 {progress.chunks.toLocaleString('zh-CN')} 个响应片段</span>
      )}
      {count > 0 && <span>已接收 {count.toLocaleString('zh-CN')} 字符</span>}
      {progress.idle_seconds >= 6 && ['receiving', 'analyzing'].includes(progress.phase) && (
        <span>{progress.idle_seconds} 秒前更新</span>
      )}
    </span>
  )
}

function LiveCode({ progress }) {
  const path = progress.paths.at(-1)
  return (
    <div className="live-code" data-testid="live-code">
      <div className="row">
        <FileCode aria-hidden="true" />
        <b title={path}>{path}</b>
        <span>第 {progress.paths.length} 个文件</span>
      </div>
      <code dir="ltr">
        {progress.tail.map((line, i) => {
          const number = progress.lines - progress.tail.length + i + 1
          return (
            <span className="live-line" key={number}>
              <span aria-hidden="true">{number}</span>
              <span><bdi>{line}</bdi></span>
            </span>
          )
        })}
      </code>
    </div>
  )
}

function taskLabel(task) {
  const step = task?.steps.at(-1)
  const progress = task?.state === 'running' ? task.progress : null
  const label = step?.startsWith('变更文件 · ') ? '正在准备预览' : previewSteps[step] || step
  return (step?.includes('重新生成一次') && progress ? '重新生成 · ' : '') +
    (outputLabel(progress) || label || '正在准备项目')
}

function PreviewProgress({ task, startedAt, compact }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000))
  const elapsed = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  const progress = task.state === 'running' ? task.progress : null
  const path = progress?.paths?.at(-1)
  return (
    <div className={compact ? 'generation compact' : 'generation'} data-testid="preview-progress">
      {compact ? <LoaderCircle className="spin" aria-hidden="true" /> : <GrokIcon />}
      <strong role="status">
        {taskLabel(task)}
      </strong>
      {path && (compact
        ? <span className="live-path" title={path}>{path}</span>
        : <LiveCode progress={progress} />)}
      {!compact && !path && <span className="pixel-wave" aria-hidden="true" />}
      <div className="progress-meta">
        <OutputStats progress={progress} />
        {Number.isFinite(seconds) && <span role="timer">已用时 {elapsed}</span>}
      </div>
    </div>
  )
}

export default function Workspace({ id, theme, logout }) {
  const path = '/projects/' + id
  const [project, show] = useState(null)
  const [version, setVersion] = useState(null)
  const [tab, select] = useState('preview')
  const [draft, write] = useState('')
  const [mode, setMode] = useState('edit')
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  const [mobile, size] = useState(false)
  const [historyOpen, history] = useState(false)
  const [changed, diff] = useState(null)
  const [reload, refresh] = useState(0)
  const [frameKey, resetFrame] = useState(0)
  const bottom = useRef(null),
    pending = useRef(null)
  const current = project?.current_no
  const savedDraft = project?.draft_id
  const last = project?.tasks.at(-1)
  const running = ['running', 'checking'].includes(last?.state)
  const generating = running && last.mode !== 'ask'
  const [chat, setChat] = useState(true)
  const [pip, setPip] = useState(false)
  const [offline, setOffline] = useState(false)
  const startedAt = project?.messages.findLast(
    (m) => m.task_id === last?.id && m.role === 'user',
  )?.created_at

  useEffect(() => {
    let disposed = false,
      timer
    async function update() {
      try {
        const p = await api(path)
        if (disposed) return
        show(p)
        setOffline(false)
        warn('')
        if (['running', 'checking'].includes(p.tasks.at(-1)?.state)) timer = setTimeout(update, 850)
        else if (pip) timer = setTimeout(update, 3000)
      } catch (e) {
        if (!disposed) {
          setOffline(true)
          warn(e.message)
          timer = setTimeout(update, 3500)
        }
      }
    }
    update()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [path, reload, pip])

  useEffect(() => {
    let stale = false
    if (current && current !== version?.number) {
      api(path + '/versions/' + current)
        .then((v) => {
          if (!stale) {
            setVersion(v)
            select('preview')
            setChat(false)
          }
        })
        .catch((e) => {
          if (!stale) warn(e.message)
        })
    }
    return () => {
      stale = true
    }
  }, [current, reload])
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [project?.messages.length, last?.steps.length, last?.progress?.paths?.length])
  async function act(fn) {
    if (busy) return
    setBusy(true)
    warn('')
    try {
      await fn()
      refresh((i) => i + 1)
    } catch (e) {
      warn(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function send(repair = false) {
    const prompt = repair ? '请根据检查反馈修复草稿，保留原有需求和可用功能。' : draft.trim()
    if (!prompt || running || busy) return
    const command = { prompt, current_no: current, mode: repair ? 'edit' : mode }
    if (command.mode === 'edit') command.draft_id = savedDraft
    if (Object.entries(command).some(([key, value]) => pending.current?.[key] !== value))
      pending.current = { ...command, request_id: crypto.randomUUID() }
    await act(async () => {
      await api(path + '/tasks', pending.current)
      pending.current = null
      if (!repair) write('')
      if (command.mode === 'edit') select('preview')
    })
  }
  async function inspect(n, taskId) {
    try {
      const target = taskId
        ? await api(path + '/tasks/' + taskId + '/diff')
        : n === version?.number ? version : await api(path + '/versions/' + n)
      diff(target)
      select('diff')
      history(false)
      setChat(false)
    } catch (e) {
      warn(e.message)
    }
  }
  function rename() {
    const name = window.prompt('重命名项目', project.name)?.trim()
    if (name && name !== project.name) act(() => api(path, { name }, 'PATCH'))
  }
  function restore(n) {
    const impact = savedDraft ? '恢复后将放弃当前草稿。' : ''
    if (window.confirm('要恢复到 V' + n + ' 吗？当前版本将保留在历史中。' + impact)) {
      history(false)
      act(() => api(path + '/versions/' + n + '/restore', { current_no: current, draft_id: savedDraft }))
    }
  }
  function discardDraft() {
    if (!window.confirm('放弃未交付的草稿？已保存的版本不会改变。')) return
    act(async () => {
      await api(path + '/drafts/' + savedDraft, undefined, 'DELETE')
      if (tab === 'diff' && !changed.number) select('preview')
    })
  }
  if (!project)
    return (
      <div className="center">
        {error || '正在打开项目…'} <a href="/">返回首页</a>
      </div>
    )
  return (
    <main className={'workspace ' + (chat ? 'chat-mobile' : 'view-mobile')}>
      <header>
        <div className="row project-title">
          <a className="icon" href="/" aria-label="所有项目">
            <ArrowLeft />
          </a>
          <button className="name" onClick={rename}>
            <strong>{project.name}</strong>
            <Pencil />
          </button>
          {current && (
            <span className="tag" data-testid="current-version">
              V{current}
            </span>
          )}
        </div>
        <div className="row">
          <button className="ghost small-only" onClick={() => setChat(!chat)}>
            {chat ? '预览' : '对话'}
          </button>
          <BuildPip enabled={pip} onChange={setPip} name={project.name} task={last}
            label={taskLabel(last)} startedAt={startedAt} current={current} draft={savedDraft} offline={offline} />
          <button className="icon" title="历史版本" aria-label="历史版本" onClick={() => history(true)}>
            <History />
          </button>
          {theme}
          <button className="icon" aria-label="退出登录" title="退出登录" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </header>
      {error && (
        <button
          role="alert"
          onClick={() => {
            warn('')
            refresh((i) => i + 1)
          }}
        >
          {error} · 点击刷新
        </button>
      )}
      <section className="studio">
        <div className="chat">
          <div className="feed">
            {project.messages.map((m) => {
              const t = project.tasks.find((a) => a.id === m.task_id)
              const v = project.versions.find((a) => a.task_id === m.task_id)
              if (m.role === 'assistant')
                return (
                  <div key={m.seq} className="answer">
                    <p>{m.body}</p>
                    {v && (
                      <button className="diff" data-testid="show-diff" onClick={() => inspect(v.number)}>
                        <FileCode />V{v.number} · 查看代码差异
                      </button>
                    )}
                    {v && t?.input_draft && (
                      <button className="diff" onClick={() => inspect(null, t.id)}>
                        <FileCode />仅看本次修改
                      </button>
                    )}
                    {['failed', 'interrupted'].includes(t?.state) && t.id !== savedDraft && (
                      <button
                        className="diff"
                        onClick={() =>
                          write(
                            project.messages.find((u) => u.task_id === m.task_id && u.role === 'user')
                              ?.body || '',
                          )
                        }
                      >
                        <RefreshCw />
                        重新编辑
                      </button>
                    )}
                  </div>
                )
              return (
                <div key={m.seq} className="turn">
                  <div data-testid="user-message" className="bubble">
                    {t?.mode === 'ask' && <small>只读提问</small>}
                    {m.body}
                  </div>
                  <div className="sender">
                    <Brand />
                  </div>
                  {t?.steps.map((s, i) => (
                    <div data-testid="tool-step" className="step" key={i}>
                      {i !== t.steps.length - 1 || t.state === 'succeeded' ? (
                        <Check />
                      ) : running && t.id === last.id ? (
                        <LoaderCircle className="spin" />
                      ) : (
                        <X />
                      )}
                      {s}
                    </div>
                  ))}
                  {generating && t === last && t.state === 'running' && t.progress && (
                    <div className="output-files" data-testid="output-files">
                      {t.progress.paths?.map((path) => (
                        <div className="row" key={path}><FileCode aria-hidden="true" />{path}</div>
                      ))}
                      <div>{outputLabel(t.progress)}</div>
                      <OutputStats progress={t.progress} />
                    </div>
                  )}
                </div>
              )
            })}
            <div ref={bottom} />
          </div>
          {savedDraft && !running && (
            <section className="draft-notice" aria-label="未交付草稿">
              <strong>已保留草稿</strong>
              <span>{current ? '预览仍为 V' + current : '还没有可用预览'}</span>
              <div className="row">
                <button onClick={() => inspect(null, savedDraft)}>查看差异</button>
                <button disabled={busy} onClick={discardDraft}>放弃草稿</button>
                <button disabled={busy} onClick={() => send(true)}><Wrench />修复草稿</button>
              </div>
            </section>
          )}
          <div className="composer">
            <textarea
              aria-label="继续修改"
              data-testid="chat-input"
              value={draft}
              onChange={(e) => write(e.target.value)}
              placeholder={mode === 'ask' ? '询问已保存的版本，不修改文件…' : savedDraft ? '继续修改草稿…' : '描述下一处修改…'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            <div className="composer-foot">
              <div className="row">
                <Select
                  aria-label="对话模式"
                  disabled={busy || running || !current}
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="edit">修改</option>
                  <option value="ask">只读提问</option>
                </Select>
                <span>{running ? '正在处理…' : mode === 'edit' && savedDraft ? '基于草稿' : current ? '基于 V' + current : '新项目'}</span>
              </div>
              {running ? (
                <button
                  className="send"
                  disabled={busy}
                  aria-label="停止"
                  onClick={() => act(() => api(path + '/tasks/' + last.id + '/stop', {}))}
                >
                  <Square size={14} fill="currentColor" />
                </button>
              ) : (
                <button
                  className="send"
                  aria-label="发送"
                  onClick={() => send()}
                  disabled={busy || !draft.trim()}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="viewer">
          <nav>
            <button
              className={tab === 'preview' ? 'selected' : ''}
              data-testid="preview-tab"
              onClick={() => select('preview')}
            >
              <Eye />
              预览
            </button>
            <button className={tab === 'code' ? 'selected' : ''} onClick={() => select('code')}>
              <CodeXml />
              代码
            </button>
            {tab === 'diff' && <span className="tag">{changed.number ? 'V' + changed.number : '草稿'} 差异</span>}
            <div className="spacer" />
            {version && tab !== 'diff' && (
              <span data-testid="preview-version" className="tag">
                V{version.number}
              </span>
            )}
            {version && tab !== 'diff' && (
              <a className="icon" title="下载源码和离线预览" aria-label="下载源码和离线预览"
                href={'/api' + path + '/versions/' + version.number + '/export'} download>
                <Download />
              </a>
            )}
            {tab === 'preview' && (
              <>
                <button className="icon" title="切换屏幕尺寸" onClick={() => size(!mobile)}>
                  {mobile ? <Monitor /> : <Smartphone />}
                </button>
                <button
                  className="icon"
                  title="重新加载预览"
                  onClick={() => {
                    resetFrame((i) => i + 1)
                    refresh((i) => i + 1)
                  }}
                >
                  <RefreshCw />
                </button>
              </>
            )}
          </nav>
          <div className="stage" hidden={tab !== 'preview'}>
            {generating && (
              <PreviewProgress
                key={last.id}
                task={last}
                startedAt={startedAt}
                compact={!!version}
              />
            )}
            {version ? (
              <iframe
                key={version.number + '-' + frameKey}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                title="项目预览"
                className={mobile ? 'narrow' : ''}
                srcDoc={version.html}
                data-testid="project-preview"
              />
            ) : !generating && (
              <div className="empty">
                <GrokIcon />
                {current && !error ? '正在加载预览…' : '暂无可用预览'}
              </div>
            )}
          </div>
          {tab === 'code' && (version ? (
            <ProjectFiles key={version.number} version={version} />
          ) : (
            <div className="empty">还没有生成文件</div>
          ))}
          {tab === 'diff' && <ProjectFiles key={changed.number + '-' + changed.from_draft} version={changed} compare />}
        </div>
      </section>
      {historyOpen && (
        <div className="veil" onClick={() => history(false)}>
          <section
            className="history"
            role="dialog"
            aria-label="版本历史"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>版本历史</h2>
              <div className="spacer" />
              <button className="icon" onClick={() => history(false)}>
                <X />
              </button>
            </div>
            {!current && <p>成功生成后，版本会保存在这里。</p>}
            {project.versions.map((v) => (
              <div className="version" key={v.number}>
                <div>
                  <strong>
                    V{v.number} {v.number === current ? '· 当前' : ''}
                  </strong>
                  <small>
                    {v.parent ? '基于 V' + v.parent + ' · ' : ''}
                    {new Date(v.created_at).toLocaleString('zh-CN')}
                  </small>
                </div>
                <a className="icon" title="下载源码和离线预览" aria-label={'下载 V' + v.number}
                  href={'/api' + path + '/versions/' + v.number + '/export'} download>
                  <Download />
                </a>
                <button className="ghost" onClick={() => inspect(v.number)}>
                  差异
                </button>
                {v.number !== current && (
                  <button disabled={busy || running} className="ghost" onClick={() => restore(v.number)}>
                    <RotateCcw />
                    恢复
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}
    </main>
  )
}
