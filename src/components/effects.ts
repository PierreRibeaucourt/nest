/** Effets ponctuels : une gerbe de confettis aux couleurs des catégories. */

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Une gerbe de confettis depuis un point de l'écran. `big` : la fête de fin de journée,
 * plus de confettis, qui montent plus haut et retombent plus lentement.
 */
export function confetti(colors: string[], x = innerWidth / 2, y = innerHeight * 0.45, big = false) {
  if (reduced() || !colors.length) return
  const canvas = document.createElement('canvas')
  const dpr = devicePixelRatio || 1
  canvas.width = innerWidth * dpr
  canvas.height = innerHeight * dpr
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '70',
  })
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const n = big ? 90 : 28
  const parts = Array.from({ length: n }, (_, i) => {
    const a = big ? -Math.PI / 2 + (Math.random() - 0.5) * 2.2 : (i / n) * Math.PI * 2 + Math.random() * 0.3
    const v = big ? 9 + Math.random() * 9 : 3.5 + Math.random() * 4.5
    return {
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - (big ? 2 : 3),
      r: (big ? 3 : 2) + Math.random() * 2.5,
      c: colors[i % colors.length],
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      round: i % 3 === 0,
      wobble: Math.random() * Math.PI * 2,
    }
  })
  const life = big ? 2400 : 1100
  const start = performance.now()
  const frame = (t: number) => {
    const k = (t - start) / life
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    for (const p of parts) {
      p.vy += big ? 0.26 : 0.22
      p.vx *= big ? 0.975 : 0.985
      if (big && p.vy > 2.4) p.vy = 2.4
      p.wobble += 0.12
      p.x += p.vx + (big ? Math.sin(p.wobble) * 0.6 : 0)
      p.y += p.vy
      p.rot += p.vr
      ctx.globalAlpha = Math.max(0, 1 - k * k * k)
      ctx.fillStyle = p.c
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      if (p.round) {
        ctx.beginPath()
        ctx.arc(0, 0, p.r, 0, Math.PI * 2)
        ctx.fill()
      } else ctx.fillRect(-p.r, -p.r / 2.2, p.r * 2, p.r / 1.1)
      ctx.restore()
    }
    if (k < 1) requestAnimationFrame(frame)
    else canvas.remove()
  }
  requestAnimationFrame(frame)
}

/** Centre d'un élément, pour y faire partir une gerbe. */
export function centerOf(el: Element | null): [number, number] | [] {
  if (!el) return []
  const r = el.getBoundingClientRect()
  return [r.left + r.width / 2, r.top + r.height / 2]
}
