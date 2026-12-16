import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, KeyRound, Terminal, X } from 'lucide-react'
import { api } from './api'

const targets = { Codex: '.agents/skills', 'Claude Code': '.claude/skills', Pi: '.pi/agent/skills' }
const archive = '/api/skills/atoms-lite.zip'

function CopyField({ label, value, secret = false }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const field = useRef(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setManual(true)
      field.current.select()
    }
  }
  return (
    <>
      <div className="skill-copy">
        <input ref={field} aria-label={label} readOnly value={value} onFocus={e => e.target.select()}
          type={secret && !manual ? 'password' : 'text'} autoComplete="off" />
        <button className="icon" aria-label={'复制' + label} title={'复制' + label} onClick={copy}>
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
      {manual && <small>已选中，请手动复制。</small>}
    </>
  )
}

export default function SkillInstall({ onClose }) {
  const dialog = useRef(null)
  const [target, setTarget] = useState('Codex')
  const [session, setSession] = useState(null)
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const destination = '~/' + targets[target]
  const install = 'd=$(mktemp -d) && curl -fsS "' + location.origin + archive +
    '" -o "$d/atoms.zip" && mkdir -p ' + destination + ' && unzip -n "$d/atoms.zip" -d ' + destination
  const config = 'export ATOMS_LITE_URL="' + location.origin +
    '" && printf "Token: " && read -rs ATOMS_LITE_TOKEN && export ATOMS_LITE_TOKEN && echo'

  async function update(method) {
    setBusy(true)
    fail('')
    try {
      setSession(await api('/skill-token', undefined, method))
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    dialog.current.showModal()
    update('GET')
  }, [])
  return (
    <dialog className="home-dialog skill-dialog" ref={dialog} aria-label="安装 Skill" onClose={onClose}>
      <div className="settings-head">
        <h2><Terminal />安装 Skill</h2>
        <button className="icon" aria-label="关闭安装" onClick={() => dialog.current.close()}><X /></button>
      </div>
      <p>让你的智能体创建、修改和列出项目，跟踪构建、下载源码或恢复版本。</p>
      <section>
        <strong>1 · 安装到 {target}</strong>
        <div className="skill-targets">
          {Object.keys(targets).map(name => (
            <button key={name} aria-pressed={target === name} onClick={() => setTarget(name)}>{name}</button>
          ))}
        </div>
        <p>在 macOS 或 Linux 终端运行。需 Python 3.9+，不会覆盖已有文件。</p>
        <CopyField key={target} label="安装命令" value={install} />
        <a href={archive} download><Download />下载 ZIP <small>手动解压到 {destination}/</small></a>
      </section>
      <section>
        <strong>2 · 连接当前工作台</strong>
        <p>令牌可读写此账号的所有项目，生成会消耗模型额度。退出登录或会话到期后失效。</p>
        {session && (
          <div className="row skill-actions">
            <button disabled={busy} onClick={() => update('POST')}>
              <KeyRound />{session.active ? '重新生成令牌' : '生成令牌'}
            </button>
            {session.active && <button disabled={busy} onClick={() => update('DELETE')}>撤销令牌</button>}
          </div>
        )}
        {session?.active && <small>有效至 {new Date(session.expires).toLocaleString('zh-CN')}，重新生成将使旧令牌失效。</small>}
        {session?.token && <CopyField secret key={session.token} label="令牌" value={session.token} />}
        {error && <div role="alert">{error}</div>}
        <p>在 Bash 或 Zsh 中运行下面的命令，提示时粘贴令牌并回车。令牌只显示一次，请勿发到对话中。</p>
        <CopyField label="连接命令" value={config} />
      </section>
      <section>
        <strong>3 · 从同一终端启动 {target}</strong>
        <p>试着发送「使用 Atoms Lite 做一个能加一和重置的计数器，完成后给我项目链接」。</p>
      </section>
    </dialog>
  )
}
