/**
 * Fireworks over the Events hero: a small 2D canvas, a burst every second or so,
 * each a ring of sparks that fall, fade and leave a short trail. It only draws
 * while the hero is on screen and the tab is visible, at most 1.5x pixel density,
 * and a few dozen sparks at a time, so it costs next to nothing. Returns stop().
 */
const COLOURS = ['#f3d58e', '#ffe7b0', '#ff6b6b', '#d9b062', '#fff4dc', '#ff9a5c']

interface Spark {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  life: number
  max: number
  c: string
  w: number
}

export function startFireworks(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')
  if (!g) return () => {}
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  let w = 0
  let h = 0
  const size = () => {
    w = canvas.clientWidth
    h = canvas.clientHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  size()
  const ro = new ResizeObserver(size)
  ro.observe(canvas)

  const sparks: Spark[] = []
  let next = 400
  let last = performance.now()
  let raf = 0
  let onScreen = true

  const burst = () => {
    const x = w * (0.12 + Math.random() * 0.76)
    const y = h * (0.12 + Math.random() * 0.3)
    const n = 34 + Math.floor(Math.random() * 16)
    const c = COLOURS[Math.floor(Math.random() * COLOURS.length)]
    const speed = 120 + Math.random() * 90
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2
      const v = speed * (0.6 + Math.random() * 0.5)
      const max = 1.1 + Math.random() * 0.7
      sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, c, w: 1.2 + Math.random() * 1.2 })
    }
  }

  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    next -= dt * 1000
    if (next <= 0) {
      burst()
      next = 900 + Math.random() * 900
    }
    g.clearRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.px = s.x
      s.py = s.y
      s.vx *= 1 - 1.6 * dt
      s.vy = s.vy * (1 - 1.6 * dt) + 90 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      if (s.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      const k = s.life / s.max
      g.strokeStyle = s.c
      g.globalAlpha = k * k
      g.lineWidth = s.w
      g.beginPath()
      g.moveTo(s.px - s.vx * 0.03, s.py - s.vy * 0.03)
      g.lineTo(s.x, s.y)
      g.stroke()
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    raf = requestAnimationFrame(frame)
  }

  const run = () => {
    if (raf || !onScreen || document.hidden) return
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  const pause = () => {
    cancelAnimationFrame(raf)
    raf = 0
  }
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting
    if (onScreen) run()
    else pause()
  })
  io.observe(canvas)
  const vis = () => (document.hidden ? pause() : run())
  document.addEventListener('visibilitychange', vis)
  run()

  return () => {
    pause()
    io.disconnect()
    ro.disconnect()
    document.removeEventListener('visibilitychange', vis)
    g.clearRect(0, 0, w, h)
  }
}
