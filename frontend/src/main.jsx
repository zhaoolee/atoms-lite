import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Moon,
  Plus,
  Sun,
  UserRound,
  ListTodo,
  SquarePlus,
  BookOpen,
  Clock3,
} from 'lucide-react'
import { Mascot, PixelCrab } from './Mascot'
import Scene from './Scene'
import Workspace from './Workspace'
import { api } from './api'
import './style.css'
import './login.css'

function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
        {[0, 60, 120].map((r) => (
          <ellipse
            key={r}
            cx="18"
            cy="18"
            rx="16"
            ry="6.7"
            stroke="currentColor"
            strokeWidth="2.1"
            transform={'rotate(' + r + ' 18 18)'}
          />
        ))}
        <circle cx="18" cy="18" r="2.6" fill="currentColor" />
      </svg>
      Atoms<span>Lite</span>
    </div>
  )
}

function Login({ enter, theme, dark }) {
  const [visible, reveal] = useState(false)
  const [error, fail] = useState('')
  const [pending, setPending] = useState(false)
  const [lit, setLit] = useState(false)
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
      <Scene dark={dark} lit={lit} />
      <header>
        <Brand />
        {theme}
      </header>
      <form className="login-form" onSubmit={submit} aria-busy={pending}>
        <PixelCrab />
        <h1>从一个想法开始</h1>
        <p>登录 Atoms Lite，继续你的创作。</p>
        <div className="login-fields">
          <label htmlFor="username">用户名</label>
          <div className="input">
            <UserRound />
            <input
              name="username"
              autoCapitalize="none"
              onChange={(e) => setLit(Boolean(e.target.value.trim()))}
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

function Home({ projects, open, theme, logout }) {
  const [text, setText] = useState('')
  const [stack, setStack] = useState('react')
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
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
      <header>
        <Brand />
        <div className="row">
          {theme}
          <button className="ghost" onClick={logout}>
            <LogOut />
            退出登录
          </button>
        </div>
      </header>
      <section className="launch">
        <Mascot />
        <h1>今天，想创造什么？</h1>
        <div className="composer">
          <textarea
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="project-prompt"
            placeholder="描述你的想法，生成一个可交互的网页…"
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
            <select
              className="project-stack"
              aria-label="项目技术栈"
              value={stack}
              disabled={busy}
              onChange={(e) => setStack(e.target.value)}
            >
              <option value="react">React + Vite</option>
              <option value="static">静态 HTML</option>
            </select>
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
      <section className="recent">
        <h2>
          <LayoutGrid />
          最近项目
        </h2>
        <div className="project-grid">
          {projects.items.map((p) => (
            <a data-testid="project-link" href={'/projects/' + p.id} key={p.id}>
              <div className="mini">
                <PixelCrab compact />
              </div>
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.current_no ? 'V' + p.current_no : '尚未生成'} ·{' '}
                  {new Date(p.updated_at).toLocaleDateString('zh-CN')}
                </small>
              </div>
              <ChevronRight />
            </a>
          ))}
          <button
            className="new"
            onClick={() => {
              setText('')
              input.current.focus()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <Plus />
            新建项目
          </button>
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
      className="icon"
      aria-label={dark ? '切换浅色' : '切换深色'}
      title="切换主题"
      onClick={() => setDark(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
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
