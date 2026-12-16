// One logical pixel grid for the skyline, lake reflection and sprites.
// Cache terrain separately so each frame only composites the moving layers.
const H = 400
const horizon = 248
const pad = 12

function randomSequence(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

function layer(width, height = H) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')
}

function pixels(ctx) {
  return (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
}

function fade(ctx, from, to, top, bottom) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  gradient.addColorStop(0, from)
  gradient.addColorStop(1, to)
  ctx.fillStyle = gradient
  ctx.fillRect(0, top, ctx.canvas.width, bottom - top)
}

function haze(ctx, x, y, size, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, size)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = gradient
  ctx.fillRect(x - size, y - size, size * 2, size * 2)
}

function disc(ctx, x, y, radius, color) {
  const dot = pixels(ctx)
  for (let i = -radius; i <= radius; i++) {
    const half = Math.round(Math.sqrt(radius * radius - i * i))
    dot(x - half, y + i, 2 * half, 1, color)
  }
}

function noise(x) {
  return 2.3 * Math.sin(x * 0.25) + 1.5 * Math.sin(x * 0.63) + 3.7 * Math.sin(x * 0.103)
}

function pine(dot, rng, x, y, height, ink, highlight) {
  const top = y - height
  const trunk = Math.max(1, Math.round(height / 33))
  dot(x - Math.floor(trunk / 2), top, trunk, height + 1, ink)
  for (let i = 1; i < height * 0.91; i++) {
    const t = i / height
    const spread = height * (0.016 + t * 0.2) * (0.44 + 0.56 * ((t * 8) % 1))
    const left = Math.round(spread * (0.65 + rng() * 0.67))
    const right = Math.round(spread * (0.65 + rng() * 0.67))
    dot(x - left, top + i, left + right + 1, 1, ink)
    if (left > 2) {
      dot(x - left - 1, top + i + 1, 2, 1, ink)
      dot(x + right, top + i + 1, 2, 1, ink)
      if (highlight && rng() > 0.58) dot(x + right - 2, top + i, 3, 1, highlight)
    }
  }
}

function ridge(ctx, points, color, rng, trees = 0, snow = null) {
  const dot = pixels(ctx)
  const phase = rng() * 90
  let j = 1
  for (let x = 0; x < ctx.canvas.width; x++) {
    const u = x / ctx.canvas.width
    while (u > points[j][0]) j++
    const [a, start] = points[j - 1]
    const [b, end] = points[j]
    const slope = (end - start) / (b - a)
    const top = Math.round(start + slope * (u - a) + noise(x + phase) * 0.62 + rng() * 2)
    dot(x, top, 1, horizon - top, color)
    if (snow) {
      const peak = (start < end ? a : b) * ctx.canvas.width
      for (let y = top; y < Math.min(horizon, top + 95); y++) {
        const depth = y - top
        const valley = b * ctx.canvas.width - Math.max(0, y - end) * 0.23 + noise(y + 30)
        const lit = x > peak - depth * 0.24 + noise(y) && (slope < 0 || x < valley)
        const streak = noise(x + y * 0.56) * 1.5 + noise(x - y * 0.43) + rng() * 4
        const cap = y < 166 + streak * 1.65 && depth < 37 + streak * 1.4
        if (depth < 52 + streak + rng() * 25) {
          const tone = cap ? (lit ? 0 : 1) : lit || streak > 9 ? 2 : 3
          dot(x, y, 1, 1, snow[tone])
        }
      }
    }
    if (trees && rng() > 0.4) pine(dot, rng, x, top + 3, 4 + trees * rng(), color)
  }
}

// The roof, front gable and verandah share an origin at the base of the cabin.
function cabin(ctx, x, y, ink, timber, trim) {
  const dot = pixels(ctx)
  dot(x - 25, y - 19, 50, 20, timber)
  for (let i = 2; i < 19; i += 3) dot(x - 25, y - i, 50, 1, ink)
  dot(x - 18, y - 35, 5, 15, ink)
  dot(x - 19, y - 36, 7, 2, ink)
  for (let i = 0; i < 16; i++) {
    dot(x - 14 - i, y - 33 + i, 29 + i * 2, 2, ink)
    if (i % 4 === 0) dot(x - 13 - i, y - 33 + i, 25, 1, timber)
    dot(x + 12 - i, y - 31 + i, i * 2 + 1, 1, timber)
    dot(x + 11 - i, y - 33 + i, 2, 2, trim)
    dot(x + 13 + i, y - 33 + i, 2, 2, trim)
  }
  dot(x - 26, y - 16, 2, 16, ink)
  dot(x + 24, y - 16, 2, 16, ink)
  dot(x + 8, y - 14, 8, 15, ink)
  dot(x + 14, y - 7, 1, 1, trim)
  dot(x - 28, y - 1, 56, 3, ink)
  for (let i = 0; i < 3; i++) dot(x + 5 - i, y + 2 + i * 2, 14 + i * 2, 1, trim)
}

function windows(ctx, x, y, lit) {
  const dot = pixels(ctx)
  if (lit) haze(ctx, x - 9, y - 10, 29, '#ffdc8a66')
  const pane = lit ? '#fff2b9' : '#909598'
  for (const left of [-20, -8]) {
    for (const i of [0, 4]) {
      dot(x + left + i, y - 13, 3, 3, pane)
      dot(x + left + i, y - 9, 3, 3, pane)
    }
  }
  dot(x + 11, y - 23, 4, 4, pane)
}

function terrain(width, portrait, dark, house) {
  const rng = randomSequence(982)
  const far = layer(width, horizon)
  const forest = layer(width, horizon)
  const shore = layer(width)
  const frame = layer(width)
  const [snow, ice, light, rock, hills, pines, edge, trim, bark, ink, black] = dark
    ? [
        '#afb9d1',
        '#7887a7',
        '#475577',
        '#323d5b',
        '#303d5e',
        '#23304b',
        '#16223c',
        '#4d5972',
        '#22283b',
        '#101729',
        '#080b16',
      ]
    : [
        '#fafaf7',
        '#d5d8d8',
        '#b3b9bd',
        '#91999f',
        '#899196',
        '#656d73',
        '#41484d',
        '#888e91',
        '#373c41',
        '#1c2024',
        '#0b0e11',
      ]
  ridge(
    far,
    [
      [0, 122],
      [0.1, 159],
      [0.19, 137],
      [0.34, 163],
      [0.55, 151],
      [0.71, 175],
      [0.93, 118],
      [1, 148],
    ],
    ice,
    rng,
  )
  ridge(
    far,
    [
      [0, 155],
      [0.06, 133],
      [0.104, 151],
      [0.194, 101],
      [0.222, 127],
      [0.245, 121],
      [0.365, 181],
      [0.53, 192],
      [0.65, 157],
      [0.74, 182],
      [0.81, 142],
      [0.84, 151],
      [0.91, 116],
      [1, 157],
    ],
    light,
    rng,
    0,
    [snow, ice, light, rock],
  )
  fade(far, ice + '00', ice + 'cf', 140, horizon)
  ridge(
    far,
    [
      [0, 153],
      [0.11, 181],
      [0.165, 163],
      [0.38, 214],
      [0.58, 204],
      [0.81, 174],
      [0.91, 191],
      [1, 147],
    ],
    hills,
    rng,
    6,
  )
  fade(far, ice + '00', ice + '80', 175, horizon)
  ridge(
    forest,
    [
      [0, 169],
      [0.16, 212],
      [0.29, 209],
      [0.48, 245],
      [0.72, 230],
      [1, 152],
    ],
    pines,
    rng,
    12,
  )
  fade(forest, ice + '00', ice + '70', 195, horizon)
  ridge(
    forest,
    [
      [0, 207],
      [0.1, 230],
      [0.24, 235],
      [0.42, 246],
      [0.66, 247],
      [0.87, 230],
      [1, 199],
    ],
    edge,
    rng,
    10,
  )
  const trees = pixels(forest)
  for (let x = 0; x < width; x += 2) {
    const side = Math.min(x, width - x) / width
    if (side < 0.2) pine(trees, rng, x, horizon, (0.2 - side) * (125 + rng() * 230) + 5, ink)
  }
  trees(0, horizon - 1, width, 1, ink)
  const dot = pixels(shore)
  const [hx, hy] = house
  const bank = hx + (portrait ? 42 : 56)
  for (let x = 0; x < bank; x++) {
    const slope = hy + 6 - Math.max(0, hx - x) * 0.16 + noise(x) * 0.45
    const top = Math.round(Math.min(slope, hy + 1 + Math.max(0, Math.abs(x - hx) - 27)))
    dot(x, top, 1, hy + 13 - top, ink)
    if (x < hx - 27 && rng() > 0.64) pine(dot, rng, x, top, 30 + rng() * 64, ink, bark)
    if (x > hx + 25 && x < bank - 7 && rng() > 0.76) pine(dot, rng, x, top, 16 + rng() * 28, ink)
    dot(x, hy + 13, 1, rng() * 4, bark)
    if (rng() > 0.66) dot(x, top - 1, 1, 2, trim)
  }
  cabin(shore, hx, hy, ink, bark, trim)
  // Pier and its reflection.
  for (let x = bank - 7; x < bank + 34; x += 10) {
    dot(x, hy + 6, 2, 13, ink)
    dot(x, hy + 19, 2, 4, edge)
  }
  dot(bank - 12, hy + 10, 48, 2, ink)
  for (let i = 0; i < 65; i++) dot(rng() * (bank + 34), hy + 15 + rng() * 9, rng() * 6 + 1, 1, edge)

  const front = pixels(frame)
  for (let x = 0; x < width; x++) {
    const side = Math.min(x, width - x) / width
    const y = 305 + 90 * Math.pow(side * 2, 0.65) + noise(x) * 0.69
    front(x, y, 1, H - y + 8, ink)
    if (rng() > 0.68) pine(front, rng, x, y + 12, rng() * 23 + 8, ink)
    const base = y + 16 + noise(x * 0.45) + rng() * 5
    front(x, base, 1, H - base + 10, black)
    if (rng() > 0.58) front(x, base - 4, 2, rng() * 6 + 3, black)
  }
  for (const [u, base, height] of [
    [0.05, 333, 134],
    [0.022, 361, 226],
    [0.14, 380, 66],
    [0.935, 357, 168],
    [0.98, 355, 231],
    [0.865, 363, 90],
    [0.91, 382, 134],
    [0.815, 390, 52],
  ]) {
    pine(front, rng, u * width, base, portrait ? height * 0.48 : height, black, ink)
  }
  for (let i = 0; i < width * 0.14; i++) {
    const x = rng() * width
    const strength = Math.pow(Math.abs(x / width - 0.5) * 2, 2)
    pine(front, rng, x, H + 25, 40 + rng() * strength * (portrait ? 66 : 115), black)
  }
  return { far: far.canvas, forest: forest.canvas, shore: shore.canvas, frame: frame.canvas }
}
function sky(ctx, portrait, dark, compact) {
  const w = ctx.canvas.width
  const rng = randomSequence(41)
  const dot = pixels(ctx)
  fade(ctx, dark ? '#101429' : '#d9dfe3', dark ? '#7682a2' : '#fff9ec', 0, horizon)
  if (dark) {
    for (let i = 0; i < w * 0.28; i++) {
      const x = rng() * w,
        y = rng() * 156
      dot(x, y, 1, 1, rng() > 0.6 ? '#fffde7' : '#b2c3e6a0')
      if (i % 14 === 0) {
        dot(x - 1, y, 3, 1, '#fffde7cc')
        dot(x, y - 1, 1, 3, '#fffde7cc')
      }
    }
  }
  const x = Math.round(w * (portrait ? 0.7 : 0.785))
  const y = compact ? 30 : portrait ? 61 : 81
  const radius = compact ? 12 : portrait ? 16 : 31
  // Keep the disc opaque as its surrounding light fades.
  const half = radius + 1
  const sun = layer(half * 2, half * 2)
  sun.translate(half - x, half - y)
  disc(sun, x, y, radius, dark ? '#f2f4ff' : '#fffefa')
  if (dark) {
    const moon = pixels(sun)
    for (const [dx, dy, size] of [
      [-0.5, 0.22, 0.14],
      [-0.22, 0.42, 0.09],
      [0.33, -0.56, 0.11],
      [0.54, -0.43, 0.06],
    ]) {
      const s = Math.round(size * radius)
      moon(x + radius * dx, y + radius * dy, s * 2, s, '#d1d9ee')
      moon(x + radius * dx + 1, y + radius * dy - 1, s, s + 2, '#d1d9ee')
    }
  }
  return { sky: ctx.canvas, sun: sun.canvas, x, y, radius }
}

function cloudBand(width, dark) {
  const clouds = layer(width, horizon)
  const dot = pixels(clouds)
  const color = dark ? '#b2bdde35' : '#ffffffe0'
  for (const [u, base, fraction] of [
    [0.04, 93, 0.11],
    [0.14, 62, 0.058],
    [0.32, 76, 0.091],
    [0.68, 57, 0.06],
    [0.84, 99, 0.09],
    [0.99, 76, 0.055],
  ]) {
    const span = width * fraction
    const x = width * u
    for (let i = -span; i < span; i++) {
      const h = Math.max(0, (1 - Math.abs(i) / span) * span * 0.21 + noise(i) * 0.65)
      dot(x + i, base - h, 1, h + 1, color)
    }
    dot(x - span - 10, base, span * 2 + 18, 1, color)
    dot(x - span * 0.75, base + 3, span * 0.8, 1, color)
  }
  return clouds.canvas
}

function wildlife(ctx, t, night, portrait) {
  const width = ctx.canvas.width
  const dot = pixels(ctx)
  if (night >= 0.5) {
    const progress = ((t + 1) % 12) / 1.6
    if (progress >= 1) return
    for (let i = 0; i < 25; i++) {
      ctx.globalAlpha = (2 * night - 1) * (1 - i / 25) * Math.sin(progress * Math.PI)
      dot(width * 0.32 - 65 * progress + i, 20 + 40 * progress - i * 0.6, 1, 1, '#ffffff')
    }
    ctx.globalAlpha = 1
    return
  }
  ctx.globalAlpha = 1 - 2 * night
  for (const [dx, dy, s] of [
    [0, 0, 2],
    [-24, 8, 1],
    [-16, -4, 1],
    [14, 12, 1],
    [33, 4, 1],
  ]) {
    const x = width * (portrait ? 0.28 : 0.22) + dx + Math.sin(t * 0.21) * 12
    const y = 72 + dy + Math.sin(t * 0.58 + dx) * 2
    const lift = Math.round(Math.sin(t * 4 + dy) * 0.85)
    dot(x - s, y, s * 2, 1, '#383e45')
    for (const side of [-1, 1]) {
      dot(x + side * s * 1.5 - s * 0.5, y - 1, s, 1, '#383e45')
      dot(x + side * s * 2.5 - s * 0.5, y - 1 - lift, s, 1, '#383e45')
    }
  }
  ctx.globalAlpha = 1
}

function lake(ctx, reflection, t, lightX, lightStrength, night) {
  const w = ctx.canvas.width
  const rng = randomSequence(139)
  const dot = pixels(ctx)
  // Copy once so each scanline can sample the same unmodified skyline.
  reflection.drawImage(ctx.canvas, 0, 0)
  // Keep the still reflection underneath the moving ripples at both edges.
  ctx.save()
  ctx.translate(0, 2 * horizon)
  ctx.scale(1, -1)
  ctx.drawImage(reflection.canvas, 0, 0)
  ctx.restore()
  for (let y = horizon; y < H; y++) {
    const d = y - horizon
    const dx = Math.round((rng() - 0.5) * (2 + d * 0.16) + Math.sin(t * 1.8 + d * 0.62) * d * 0.034)
    if (dx) ctx.drawImage(reflection.canvas, 0, horizon - 1 - d, w, 1, dx, y, w, 1)
  }
  ctx.globalAlpha = 1 - night
  if (night < 1) fade(ctx, '#e1e5e490', '#323941b0', horizon, H)
  ctx.globalAlpha = night
  if (night > 0) fade(ctx, '#4357794f', '#121724de', horizon, H)
  ctx.globalAlpha = 1
  for (let y = horizon; y < H; y++) {
    const d = y - horizon
    for (let i = 0; i < w / 42; i++) {
      dot(
        rng() * w + Math.sin(t + d) * 2,
        y,
        rng() * (4 + d * 0.09),
        1,
        rng() > 0.5 ? '#ffffff38' : '#0a111c30',
      )
    }
    if (rng() > 0.22) {
      ctx.globalAlpha = lightStrength * (0.48 + 0.36 * Math.sin(d * 1.74 + t * 2))
      dot(
        lightX + (rng() - 0.5) * (d * 0.46 + 10) + Math.sin(d + t) * 4,
        y,
        rng() * (d * 0.12 + 3),
        1,
        '#fffff2',
      )
      ctx.globalAlpha = 1
    }
  }
}

export function createLandscape(canvas) {
  const ctx = canvas.getContext('2d')
  const w = Math.max(180, Math.min(1080, Math.round((H * canvas.clientWidth) / canvas.clientHeight)))
  const width = w + pad * 2
  const portrait = w < 420
  const compact = portrait && canvas.clientHeight < 780
  const house = [Math.round(w * (portrait ? 0.24 : 0.165)) + pad, portrait ? 341 : 290]
  const reflection = layer(w, horizon)
  canvas.width = w
  canvas.height = H
  ctx.imageSmoothingEnabled = false
  const views = []
  function view(dark) {
    const index = Number(dark)
    if (!views[index]) {
      views[index] = {
        ...terrain(width, portrait, dark, house),
        ...sky(layer(width, horizon), portrait, dark, compact),
        clouds: cloudBand(width, dark),
      }
    }
    return views[index]
  }

  return ({ time, phase, lit, px, py, entrance, glow = 0 }) => {
    const night = phase * phase * (3 - 2 * phase)
    const day = night < 1 && view(false)
    const dusk = night > 0 && view(true)
    const put = (img, x = 0, y = 0) => ctx.drawImage(img, Math.round(x) - pad, Math.round(y))
    function mix(name, x = 0, y = 0) {
      if (day) put(day[name], x, y)
      if (dusk) {
        ctx.globalAlpha = night
        put(dusk[name], x, y)
        ctx.globalAlpha = 1
      }
    }

    mix('sky')
    // Each half travels between the resting position and a point behind the
    // ridge. Only switch sprites when the disc and its glow are both hidden.
    const moon = phase >= 0.5
    const body = moon ? dusk : day
    const travel = 2 * (moon ? 1 - phase : phase)
    const arc = 1 - Math.cos(travel * Math.PI / 2)
    const offset = Math.min(w * 0.09, body.radius * 2) * Math.sin(arc * Math.PI / 2)
    const lightX = body.x - pad + Math.round(moon ? -offset : offset)
    const lightY = body.y + Math.round(arc * (212 - body.y))
    const strength = 1 - arc * arc
    if (phase > 0 && phase < 1) {
      ctx.globalAlpha = (4 * night * (1 - night)) ** 2
      haze(ctx, body.x - pad, 162, 166, '#ffb978a3')
      ctx.globalAlpha = 1
    }
    if (glow > 0) {
      ctx.globalAlpha = glow * strength
      haze(ctx, lightX, lightY, body.radius * 3.8, moon ? '#c6d9ff75' : '#ffbd52cc')
    }
    ctx.globalAlpha = strength
    haze(ctx, lightX, lightY, body.radius * 2.9, moon ? '#aec5ff4d' : '#fff7dbc9')
    ctx.globalAlpha = 1
    ctx.drawImage(body.sun, lightX - body.sun.width / 2, lightY - body.sun.height / 2)
    mix('clouds', Math.sin(time * 0.07) * 11)
    wildlife(ctx, time, night, portrait)
    const rise = (delay) => Math.pow(Math.max(0, 1 - entrance * 1.45 + delay), 3)
    mix('far', px * 2, Math.max(0, py) + rise(0) * 18)
    mix('forest', px * 4, Math.max(0, py * 2) + rise(0.12) * 24)
    lake(ctx, reflection, time, lightX, strength, night)
    const offsetX = Math.round(px * 6)
    const offsetY = Math.round(py * 2 + rise(0.22) * 16)
    mix('shore', offsetX, offsetY)
    const x = house[0] - pad + offsetX
    const y = house[1] + offsetY
    windows(ctx, x, y, lit)
    if (lit) {
      const dot = pixels(ctx)
      for (let i = 0; i < 7; i++) {
        const k = (time * 5 + i * 4) % 28
        ctx.globalAlpha = 0.6 * (1 - k / 28)
        dot(x - 16 + Math.sin(k * 0.4 + time) * 2 + k * 0.3, y - 38 - k, 2 + k * 0.18, 2, '#ffffff')
      }
      ctx.globalAlpha = 1
    }
    mix('frame', px * 10, (py + 1) * 3 + rise(0.32) * 9)
  }
}
