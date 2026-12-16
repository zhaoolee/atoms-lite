import React, { useEffect, useRef, useState } from 'react'
import { PictureInPicture2, X } from 'lucide-react'

const results = {
  failed: '构建失败',
  stopped: '已停止',
  interrupted: '构建中断',
  succeeded: '构建完成',
}
const outcomes = { answered: '已回复', unchanged: '文件无变化', restored: '已恢复版本' }

function fit(ctx, text, width) {
  if (ctx.measureText(text).width <= width) return text
  const chars = Array.from(text)
  while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop()
  return chars.join('') + '…'
}

export function progressAge(progress) {
  if (!progress || !Number.isFinite(progress.idle_seconds)) return ''
  if (!progress.chunks && !progress.characters) return '等待首次输出'
  return progress.idle_seconds ? progress.idle_seconds + ' 秒前更新' : '刚刚更新'
}

function paint(canvas, { name, task, startedAt, label, current, offline, draft }) {
  const ctx = canvas.getContext('2d')
  const active = ['running', 'checking'].includes(task?.state)
  const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(startedAt)) / 1000))
  const timer = [Math.floor(elapsed / 60), elapsed % 60].map(n => String(n).padStart(2, '0')).join(':')
  const version = current ? 'V' + current : '暂无版本'
  const progress = !offline && task?.state === 'running' ? task.progress : null
  const step = task?.steps.at(-1) || ''
  const status = offline ? '连接中断，正在重试' : active ? label
    : outcomes[task?.outcome] || results[task?.state] || '等待任务'
  const path = progress?.paths?.at(-1)
  const detail = offline ? '正在重新获取项目状态' : active
    ? path || (task.mode === 'ask' ? '只读问答' : '已执行 ' + task.steps.length + ' 步')
    : draft ? '草稿已保留，可返回工作台修复' : current ? '当前版本  ·  ' + version : '返回工作台查看详情'
  ctx.fillStyle = '#161719'
  ctx.fillRect(0, 0, 720, 405)
  const text = (value, x, y, size, color, weight = 500, width = 632) => {
    ctx.font = weight + ' ' + size + 'px system-ui, sans-serif'
    ctx.fillStyle = color
    ctx.fillText(fit(ctx, value, width), x, y)
  }
  // Small pixel activity meter. Only draw completed stages from observed build events.
  const beat = Math.floor(Date.now() / 350)
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#f9fafb'
    const h = active && !offline ? [2, 4, 5, 3, 1][(beat + i) % 5] : [1, 2, 4, 2, 1][i]
    ctx.fillRect(44 + i * 11, 54 - h * 4, 7, h * 8)
  }
  text('Atoms Lite', 114, 66, 33, '#f6f6f6', 650)
  ctx.textAlign = 'right'
  text(active && Number.isFinite(elapsed) ? timer : version, 676, 66, 32, '#c7c9cd')
  ctx.textAlign = 'left'
  text(name, 44, progress ? 128 : 145, 34, '#bfc1c5')
  text(status, 44, progress ? 196 : 218, 52, '#fff', 650)
  text(detail, 44, progress ? 248 : 282, 30, '#bfc1c5')
  if (progress) {
    text((progress.characters || 0).toLocaleString('zh-CN') + ' 字符', 44, 302, 30, '#f6f6f6')
    ctx.textAlign = 'right'
    text(progressAge(progress), 676, 302, 30, '#c7c9cd')
    ctx.textAlign = 'left'
  }
  const stage = task?.state === 'succeeded' ? 4 : !active || offline ? 0 :
    step.includes('首页加载成功') ? 4 : task.state === 'checking'
      ? (step.startsWith('安装 npm') ? 2 : 3) : 1
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < stage ? '#f6f6f6' : '#404145'
    ctx.fillRect(44 + i * 161, 334, 149, 10)
  }
}

function release(video) {
  if (document.pictureInPictureElement === video) document.exitPictureInPicture().catch(() => {})
  video.pause()
  video.srcObject?.getTracks().forEach(track => track.stop())
  video.srcObject = null
}

export default function BuildPip({ enabled, onChange, ...info }) {
  const player = useRef(null)
  const surface = useRef(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const video = player.current
    const opened = () => onChange(true)
    const close = () => {
      release(video)
      surface.current = null
      onChange(false)
    }
    video.addEventListener('enterpictureinpicture', opened)
    video.addEventListener('leavepictureinpicture', close)
    window.addEventListener('pagehide', close)
    return () => {
      video.removeEventListener('enterpictureinpicture', opened)
      video.removeEventListener('leavepictureinpicture', close)
      window.removeEventListener('pagehide', close)
      release(video)
    }
  }, [onChange])

  useEffect(() => {
    if (!enabled || !surface.current) return
    const draw = () => {
      if (!surface.current) return
      paint(surface.current, info)
      player.current.srcObject?.getVideoTracks()[0]?.requestFrame?.()
    }
    draw()
    // Background tabs suspend requestAnimationFrame. Keep the video clock independent.
    if (['running', 'checking'].includes(info.task?.state)) {
      const timer = setInterval(draw, 350)
      return () => clearInterval(timer)
    }
  }, [enabled, info.name, info.task, info.current, info.label, info.offline, info.draft, info.startedAt])

  async function toggle() {
    const video = player.current
    setError('')
    if (document.pictureInPictureElement === video) {
      setPending(true)
      try {
        await document.exitPictureInPicture()
      } catch {
        setError('请点击画中画小窗上的关闭按钮。')
      } finally {
        setPending(false)
      }
      return
    }
    if (!document.pictureInPictureEnabled || !video.requestPictureInPicture ||
        !HTMLCanvasElement.prototype.captureStream) {
      setError('浏览器未开放视频画中画，请使用桌面 Chrome 或 Edge。')
      return
    }
    setPending(true)
    let timeout
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 720
      canvas.height = 405
      surface.current = canvas
      video.srcObject = canvas.captureStream(4)
      paint(canvas, info)
      await Promise.race([video.play(), new Promise((_, reject) => {
        timeout = setTimeout(reject, 4000)
      })])
      if (!player.current || !video.srcObject) return
      await video.requestPictureInPicture()
    } catch {
      release(video)
      surface.current = null
      onChange(false)
      setError('无法打开画中画，请允许此网站使用画中画后重试。')
    } finally {
      clearTimeout(timeout)
      setPending(false)
    }
  }

  const title = enabled ? '关闭画中画' : '开启画中画'
  return (
    <>
      <button type="button" className="ghost build-pip" aria-label={title} aria-pressed={enabled}
        disabled={pending} title={enabled ? '关闭画中画，任务会继续运行' : '开启画中画，切换标签页后查看构建进度'}
        onClick={toggle}>
        {enabled ? <X /> : <PictureInPicture2 />}<span>{title}</span>
      </button>
      <video muted playsInline ref={player} hidden aria-hidden="true" />
      {error && <button className="pip-notice" role="alert" onClick={() => setError('')}>{error}<X /></button>}
    </>
  )
}
