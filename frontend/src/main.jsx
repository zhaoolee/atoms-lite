import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  Github,
  PanelLeftOpen,
  PanelLeftClose,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Moon,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Trash2,
  UserRound,
  ListTodo,
  SquarePlus,
  Terminal,
  X,
  BookOpen,
  Clock3,
} from 'lucide-react'
import { Brand, GrokIcon, Mascot } from './Mascot'
import Scene from './Scene'
import Select from './Select'
import Workspace from './Workspace'
import SkillInstall from './SkillInstall'
import { api } from './api'
import './style.css'
import './login.css'

function Login({ enter, theme, dark }) {
  const [visible, reveal] = useState(false)
  const [error, fail] = useState('')
  const [pending, setPending] = useState(false)
  const [lit, setLit] = useState(false)
  const [glow, setGlow] = useState(false)
  const [leaving, setLeaving] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (pending) return
    fail('')
    setPending(true)
    try {
      await api('/auth/login', Object.fromEntries(new FormData(e.currentTarget)))
      const projects = await api('/projects')
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setLeaving(true)
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
      enter(projects)
    } catch (err) {
      fail(err.message)
    } finally {
      setPending(false)
    }
  }
  return (
    <main className="login" data-leaving={leaving}>
      <Scene dark={dark} lit={lit} glow={glow} />
      <header>
        <Brand />
        {theme}
      </header>
      <form className="login-form" onSubmit={submit} aria-busy={pending}>
        <GrokIcon size={40} />
        <h1>从一个想法开始</h1>
        <div className="login-fields">
          <label htmlFor="username">用户名</label>
          <div className="input">
            <UserRound />
            <input
              name="username"
              autoCapitalize="none"
              onChange={(e) => setGlow(Boolean(e.target.value.trim()))}
              id="username"
              autoComplete="username"
              placeholder="请输入用户名"
              required
            />
          </div>
          <label htmlFor="password">密码</label>
          <div className="input">
            <LockKeyhole />
            <input
              name="password"
              id="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              onChange={(e) => setLit(Boolean(e.target.value))}
              placeholder="请输入密码"
              required
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? '隐藏密码' : '显示密码'}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && <div role="alert">{error}</div>}
          <button aria-label="登录" disabled={pending} className="primary" type="submit">
            {pending ? (
              <LoaderCircle className="spin" />
            ) : (
              <>
                登录 <ArrowRight />
              </>
            )}
          </button>
        </div>
      </form>
    </main>
  )
}

const examples = [
  [SquarePlus, '计数器', '做一个简约的计数器，包含加一、减一和重置按钮，数字变化时有轻盈的动画。'],
  [
    BookOpen,
    '个人博客',
    '做一个叫「山间笔记」的个人博客。首页用白色背景，列出《第一场雪》和《林间散步》。点标题能读到正文，并能返回首页。',
  ],
  [ListTodo, '待办清单', '做一个干净的待办清单，可添加、完成、筛选、删除任务，并显示今日完成进度。'],
  [Clock3, '专注时钟', '设计一个像素风的专注时钟，能设置时间、开始、暂停和重置倒计时。'],
]

const narrowHome = window.matchMedia('(max-width: 760px)')

function ProjectIcon({ path }) {
  return path ? (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={path} fillRule="evenodd" />
    </svg>
  ) : <GrokIcon size={24} />
}

const author = 'zhaoolee'
const authorUrl = 'https://github.com/' + author
const sourceUrl = authorUrl + '/atoms-lite'

function SidebarFooter({ username, onSettings }) {
  return (
    <footer className="sidebar-footer">
      <a className="source-card" href={sourceUrl} target="_blank" rel="noopener noreferrer">
        <Github aria-hidden="true" />
        <span>
          <strong>在 GitHub 上查看源码</strong>
          <small>{author}/atoms-lite</small>
        </span>
        <ArrowUpRight aria-hidden="true" />
      </a>
      <button type="button" className="sidebar-account" aria-label="设置"
        aria-haspopup="dialog" title="设置" onClick={onSettings}>
        <svg className="account-avatar" viewBox="0 0 24 24" aria-hidden="true" shapeRendering="crispEdges">
          <path fill="var(--border)" d="M0 0H24V24H0Z" />
          <path fill="var(--surface)" d="M14 4H18V5H19V9H18V10H14V9H13V5H14Z" />
          <path fill="var(--muted)" d="M0 13H3V11H5V9H7V7H9V9H11V11H13V13H15V16H0Z" />
          <path fill="var(--ink)" d="M0 12H3V14H6V16H10V15H13V13H16V12H19V10H22V9H24V24H0Z" />
          <path fill="var(--surface)" d="M7 17H17V18H7ZM11 19H15V20H11ZM9 21H12V22H9Z" />
        </svg>
        <span className="account-name" title={username}>{username}</span>
        <SettingsIcon aria-hidden="true" />
      </button>
    </footer>
  )
}

function DeleteProject({ project, onDeleted, onClose }) {
  const dialog = useRef(null)
  const [pending, setPending] = useState(false)
  const [error, fail] = useState('')
  useEffect(() => {
    dialog.current.showModal()
  }, [])

  async function remove() {
    if (pending) return
    setPending(true)
    fail('')
    try {
      const query = new URLSearchParams({ updated_at: project.updated_at })
      await api('/projects/' + project.id + '?' + query, undefined, 'DELETE')
      dialog.current.close()
      onDeleted(project.id)
    } catch (err) {
      fail(err.message === '当前项目仍在生成' ? '请先打开项目停止生成，或等待任务结束后再删除。' : err.message)
      setPending(false)
    }
  }

  return (
    <dialog className="home-dialog delete-project" ref={dialog} aria-labelledby="delete-title"
      aria-describedby="delete-impact" onClose={onClose}
      onCancel={(event) => { if (pending) event.preventDefault() }}>
      <h2 id="delete-title">删除「{project.name}」？</h2>
      <p id="delete-impact">项目的对话、草稿和所有历史版本都将永久删除，无法恢复。</p>
      {error && <div role="alert">{error}</div>}
      <div className="row">
        <button className="ghost" disabled={pending} onClick={() => dialog.current.close()}>取消</button>
        <button className="confirm-delete" disabled={pending} onClick={remove}>
          {pending ? '正在删除…' : '删除项目'}
        </button>
      </div>
    </dialog>
  )
}

function Settings({ onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog className="home-dialog settings-dialog" ref={dialog} aria-label="设置" onClose={onClose}>
      <div className="settings-head">
        <h2>设置</h2>
        <button className="icon" aria-label="关闭设置" title="关闭设置"
          onClick={() => dialog.current.close()}>
          <X />
        </button>
      </div>
      <dl className="settings-info">
        <div>
          <dt>作者</dt>
          <dd>
            <a href={authorUrl} target="_blank" rel="noopener noreferrer">{author}<ArrowUpRight /></a>
          </dd>
        </div>
        <div>
          <dt>开源地址</dt>
          <dd>
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer">{sourceUrl}<ArrowUpRight /></a>
          </dd>
        </div>
      </dl>
    </dialog>
  )
}

function greetingAt(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return '上午好'
  if (hour >= 12 && hour < 17) return '下午好'
  if (hour >= 17 && hour < 19) return '傍晚好'
  if (hour >= 19 && hour < 23) return '晚上好'
  return '深夜里'
}

function Greeting() {
  const [greeting, setGreeting] = useState(() => greetingAt())
  useEffect(() => {
    let timer
    const sync = () => {
      const now = new Date()
      setGreeting(greetingAt(now))
      clearTimeout(timer)
      const next = new Date(now)
      next.setHours(now.getHours() + 1, 0, 0, 0)
      timer = setTimeout(sync, next - now)
    }
    const calibrate = () => {
      if (!document.hidden) sync()
    }
    sync()
    document.addEventListener('visibilitychange', calibrate)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', calibrate)
    }
  }, [])
  const sentence = greeting + '，你的创意从这里开始'
  return (
    <h1>
      {[...sentence].map((char, i) => (
        <span
          key={i}
          className={i <= greeting.length ? 'greeting-char greeting-accent' : 'greeting-char'}
          style={{ '--i': i }}
        >
          {char}
        </span>
      ))}
    </h1>
  )
}

function Home({ projects, open, theme, logout, onDeleted }) {
  const [text, setText] = useState('')
  const [stack, setStack] = useState('react')
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [mobile, setMobile] = useState(narrowHome.matches)
  const [collapsed, setCollapsed] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [skillOpen, setSkillOpen] = useState(false)
  const sidebar = useRef(null)
  const Sidebar = mobile ? 'dialog' : 'aside'
  useEffect(() => {
    const resize = () => setMobile(narrowHome.matches)
    narrowHome.addEventListener('change', resize)
    return () => narrowHome.removeEventListener('change', resize)
  }, [])
  const input = useRef(null),
    pending = useRef(null)
  async function send() {
    if (!text.trim() || busy) return
    if (pending.current?.prompt !== text.trim() || pending.current?.stack !== stack)
      pending.current = { stack, prompt: text.trim(), request_id: crypto.randomUUID() }
    setBusy(true)
    fail('')
    try {
      const result = await api('/projects', pending.current)
      open(result.project_id)
    } catch (err) {
      fail(err.message)
      setBusy(false)
    }
  }
  return (
    <main className="home">
      <Sidebar
        ref={sidebar}
        className="project-sidebar"
        aria-label="项目导航"
        hidden={!mobile && collapsed}
        onClick={(e) => {
          if (mobile && e.target === e.currentTarget) sidebar.current.close()
        }}
      >
        <div className="sidebar-body">
          <header>
            <Brand />
            <button className="icon" aria-label={mobile ? '关闭项目导航' : '收起项目导航'}
              onClick={() => mobile ? sidebar.current.close() : setCollapsed(true)}>
              {mobile ? <X /> : <PanelLeftClose />}
            </button>
          </header>
          <button className="new-project" disabled={busy} onClick={() => {
            if (mobile) sidebar.current.close()
            setText('')
            fail('')
            input.current.focus()
          }}>
            <Plus />新建项目
          </button>
          <h2 id="recent-title">最近项目</h2>
          <nav aria-labelledby="recent-title" className="project-list">
            {projects.items.length === 0 && <p>暂无项目</p>}
            {projects.items.map((p) => (
              <div className="project-row" key={p.id}>
                <a data-testid="project-link" href={'/projects/' + p.id} title={p.name}>
                  <ProjectIcon path={p.icon_path} />
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {p.current_no ? 'V' + p.current_no : '尚未生成'} ·{' '}
                      {new Date(p.updated_at).toLocaleDateString('zh-CN')}
                    </small>
                  </div>
                </a>
                <button className="icon remove-project" aria-label={'删除项目 ' + p.name}
                  title="删除项目" disabled={busy} onClick={() => setDeleting(p)}>
                  <Trash2 />
                </button>
              </div>
            ))}
          </nav>
          <SidebarFooter username={projects.username} onSettings={() => setSettingsOpen(true)} />
        </div>
      </Sidebar>
      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
      {skillOpen && <SkillInstall onClose={() => setSkillOpen(false)} />}
      {deleting && <DeleteProject project={deleting} onDeleted={onDeleted} onClose={() => setDeleting(null)} />}
      <header className="home-tools">
        {(mobile || collapsed) && (
          <div className="row">
            <button className="icon" aria-label="打开项目导航"
              onClick={() => mobile ? sidebar.current.showModal() : setCollapsed(false)}>
              <PanelLeftOpen />
            </button>
            <Brand />
          </div>
        )}
        <div className="row account-tools">
          <button className="ghost skill-entry" aria-haspopup="dialog" onClick={() => setSkillOpen(true)}>
            <Terminal />安装 Skill
          </button>
          {theme}
          <button className="ghost" aria-label="退出登录" onClick={logout}>
            <LogOut />
            <span>退出登录</span>
          </button>
        </div>
      </header>
      <section className="launch">
        <Mascot />
        <Greeting />
        <div className="composer">
          <textarea
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="project-prompt"
            placeholder="说出想法，生成一个可交付的产品..."
            aria-label="创建需求"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div className="composer-foot">
            <span className="model">
              <span className={'dot ' + (!projects.model ? 'inactive' : '')} />
              <span>{projects.model || '模型未配置'}</span>
            </span>
            <Select
              aria-label="项目技术栈"
              value={stack}
              disabled={busy}
              onChange={(e) => setStack(e.target.value)}
            >
              <option value="react">React + Vite</option>
              <option value="static">静态 HTML</option>
            </Select>
            <button
              className="send"
              aria-label="创建并生成"
              title="创建并生成"
              onClick={send}
              disabled={!text.trim() || busy}
            >
              {busy ? <LoaderCircle className="spin" /> : <ArrowUp />}
            </button>
          </div>
        </div>
        {error && <div role="alert">{error}</div>}
        <div className="examples">
          {examples.map(([Icon, label, value]) => (
            <button
              key={label}
              onClick={() => {
                setText(value)
                input.current.focus()
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}

function App() {
  const [projects, setProjects] = useState(null)
  const [offline, setOffline] = useState(false)
  const [dark, setDark] = useState(() => localStorage.theme === 'dark')
  const [id, setId] = useState(() => location.pathname.match(/^\/projects\/([a-f0-9-]+)$/)?.[1])
  useEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light'
    localStorage.theme = dark ? 'dark' : 'light'
  }, [dark])
  const theme = (
    <button
      className="icon theme-toggle"
      aria-label={dark ? '切换浅色' : '切换深色'}
      title="切换主题"
      onClick={() => setDark(!dark)}
    >
      <Sun aria-hidden="true" className={dark ? 'visible' : ''} />
      <Moon aria-hidden="true" className={dark ? '' : 'visible'} />
    </button>
  )
  function clear() {
    setProjects(false)
    setOffline(false)
    history.replaceState(null, '', '/')
    setId(null)
  }
  async function logout() {
    try {
      await api('/auth/logout', {})
      clear()
    } catch {
      location.reload()
    }
  }
  useEffect(() => {
    const reload = () => location.reload()
    const check = (e) => {
      if (e.persisted) reload()
    }
    window.addEventListener('signed-out', clear)
    window.addEventListener('popstate', reload)
    window.addEventListener('pageshow', check)
    api('/projects')
      .then(setProjects)
      .catch((e) => {
        if (!['请登录', '登录已过期'].includes(e.message)) setOffline(true)
      })
    return () => {
      window.removeEventListener('signed-out', clear)
      window.removeEventListener('popstate', reload)
      window.removeEventListener('pageshow', check)
    }
  }, [])
  if (offline)
    return (
      <div className="center">
        服务暂不可用
        <button className="ghost" onClick={() => location.reload()}>
          重新连接
        </button>
      </div>
    )
  if (projects === null)
    return (
      <div className="center">
        <LoaderCircle className="spin" />
      </div>
    )
  if (!projects) return <Login enter={setProjects} theme={theme} dark={dark} />
  if (id) return <Workspace id={id} theme={theme} logout={logout} />
  return (
    <Home
      projects={projects}
      onDeleted={(id) => setProjects((list) => ({
        ...list, items: list.items.filter((item) => item.id !== id),
      }))}
      theme={theme}
      logout={logout}
      open={(pid) => {
        history.pushState(null, '', '/projects/' + pid)
        setId(pid)
      }}
    />
  )
}
createRoot(document.getElementById('root')).render(<App />)
