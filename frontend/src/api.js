export async function api(path, data, method = data ? 'POST' : 'GET') {
  const res = await fetch('/api' + path, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
  })
  if (res.status === 204) return
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('signed-out'))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || body.detail || '服务暂不可用，请重试')
  return body
}
