import { useEffect, useRef } from 'react'
import { createKoi } from './koiArt'

const STILL_AT = 7

function canBlur() {
  const c = document.createElement('canvas').getContext('2d')
  if (!c || !('filter' in c)) return false
  c.filter = 'blur(2px)'
  return c.filter === 'blur(2px)'
}

export default function KoiWallpaper({ start = true, paused = false }) {
  const canvasRef = useRef(null)
  const redraw = useRef(null)
  const live = useRef({ start, paused })
  live.current = { start, paused }

  useEffect(() => {
    const cv = canvasRef.current
    const ctx = cv.getContext('2d')
    if (!ctx) return undefined
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const koi = createKoi()
    const layer = document.createElement('canvas')
    const lctx = layer.getContext('2d')
    const blur = canBlur()
    const glow = blur ? document.createElement('canvas') : null
    const haze = blur ? document.createElement('canvas') : null
    let W = 0, H = 0, shade = null, raf = 0, last = 0, wait = 0, cost = 8, gap = 1 / 60, onScreen = true
    let t = still ? STILL_AT : 0, clock = t

    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      W = cv.clientWidth
      H = cv.clientHeight
      for (const c of [cv, layer]) {
        c.width = Math.max(1, Math.round(W * dpr))
        c.height = Math.max(1, Math.round(H * dpr))
      }
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const font = Math.max(6, W / 160) / 0.6
      lctx.font = `bold ${font.toFixed(1)}px ui-monospace, Menlo, Consolas, monospace`
      lctx.textBaseline = 'top'
      koi.layout(W, H, lctx.measureText('M').width, Math.round(font))
      shade = lctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2)
      shade.addColorStop(0, 'rgb(8, 11, 17)')
      shade.addColorStop(1, 'rgb(2, 3, 4)')
      if (glow) {
        glow.width = Math.max(1, Math.min(400, Math.round(layer.width / 3)))
        glow.height = Math.max(1, Math.round((glow.width * layer.height) / layer.width))
      }
      if (haze) {
        haze.width = 140
        haze.height = Math.max(1, Math.round((140 * layer.height) / layer.width))
      }
    }
    const bloom = (canvas, radius, strength) => {
      const g = canvas.getContext('2d')
      g.clearRect(0, 0, canvas.width, canvas.height)
      g.filter = `blur(${radius}px)`
      g.drawImage(layer, 0, 0, canvas.width, canvas.height)
      g.filter = 'none'
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = strength
      ctx.drawImage(canvas, 0, 0, cv.width, cv.height)
    }
    const draw = () => {
      const began = performance.now()
      lctx.globalAlpha = 1
      lctx.globalCompositeOperation = 'source-over'
      lctx.fillStyle = shade
      lctx.fillRect(0, 0, W, H)
      if (live.current.start) koi.draw(lctx, t, clock)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.drawImage(layer, 0, 0)
      if (glow) bloom(glow, 2.4, 0.85)
      if (haze) bloom(haze, 3, 0.5)
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      cost = cost * 0.9 + (performance.now() - began) * 0.1
      gap = cost > 12 ? 1 / 30 : cost < 8 ? 1 / 60 : gap
    }
    const frame = (now) => {
      raf = requestAnimationFrame(frame)
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
      last = now
      const L = live.current
      if (L.paused || !onScreen || document.visibilityState !== 'visible') return
      if (L.start) {
        t += dt
        clock += dt
      }
      wait += dt
      if (wait >= gap - 0.002) {
        wait = 0
        draw()
      }
    }

    size()
    draw()
    if (!still) raf = requestAnimationFrame(frame)
    redraw.current = draw
    const ro = new ResizeObserver(() => { size(); draw() })
    ro.observe(cv)
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting })
    io.observe(cv)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      redraw.current = null
    }
  }, [])

  useEffect(() => { redraw.current?.() }, [start])

  return <canvas ref={canvasRef} className="os-koi" />
}
