import { useEffect, useMemo, useRef, useState } from 'react'

export const REVEAL_SHUFFLE_MS = 3800
export const REVEAL_SHOW_MS = 7 * 60 * 1000
export const REVEAL_TOTAL_MS = REVEAL_SHUFFLE_MS + REVEAL_SHOW_MS

const SHUFFLE_START_TICK_MS = 65
const SHUFFLE_END_TICK_MS = 270

const SUNBURST_COLORS_BY_GAME = {
  LOTTO_ACTIVO: {
    rayPrimary: '#22c55e',
    raySecondary: '#073b1c',
    border: '#4ade80',
    badgeBg: '#16a34a',
    glow: 'rgba(34, 197, 94, 0.75)',
  },
  PATRONUS: {
    rayPrimary: '#c026d3',
    raySecondary: '#3b0764',
    border: '#e879f9',
    badgeBg: '#9333ea',
    glow: 'rgba(192, 38, 211, 0.8)',
  },
  TRIO_ACTIVO: {
    rayPrimary: '#f5c542',
    raySecondary: '#111111',
    border: '#fde047',
    badgeBg: '#eab308',
    glow: 'rgba(245, 197, 66, 0.8)',
  },
  LOTTO_INTER: {
    rayPrimary: '#ef4444',
    raySecondary: '#450a0a',
    border: '#f87171',
    badgeBg: '#dc2626',
    glow: 'rgba(239, 68, 68, 0.8)',
  },
}

const SUNBURST_WEDGES = Array.from({ length: 18 }, (_, index) => {
  const startDeg = index * 20
  const endDeg = startDeg + 10
  const r = 148
  const toRad = (deg) => (deg * Math.PI) / 180
  const x1 = (Math.cos(toRad(startDeg)) * r).toFixed(2)
  const y1 = (Math.sin(toRad(startDeg)) * r).toFixed(2)
  const x2 = (Math.cos(toRad(endDeg)) * r).toFixed(2)
  const y2 = (Math.sin(toRad(endDeg)) * r).toFixed(2)
  return `0,0 ${x1},${y1} ${x2},${y2}`
})

const SPARKS = Array.from({ length: 10 }, (_, index) => ({
  id: index,
  left: `${6 + ((index * 9.1) % 88)}%`,
  delay: `${(index % 5) * 0.24}s`,
  duration: `${1.8 + (index % 3) * 0.4}s`,
}))

const COINS = Array.from({ length: 14 }, (_, index) => ({
  id: index,
  left: `${4 + ((index * 6.9) % 92)}%`,
  delay: `${(index % 7) * 0.28}s`,
  duration: `${2.4 + (index % 4) * 0.42}s`,
  size: 28 + (index % 3) * 6,
  spinDuration: `${1.1 + (index % 3) * 0.28}s`,
}))

// Animalitos de Lotto Activo del 0 al 9 para los 3 rodillos de Trio Activo
const TRIO_REEL_DIGITS = [
  { digit: 0, name: 'Delfín', image: '/mock-api/games/lotto-activo/animalitos/0.png' },
  { digit: 1, name: 'Carnero', image: '/mock-api/games/lotto-activo/animalitos/1.png' },
  { digit: 2, name: 'Toro', image: '/mock-api/games/lotto-activo/animalitos/2.png' },
  { digit: 3, name: 'Ciempiés', image: '/mock-api/games/lotto-activo/animalitos/3.png' },
  { digit: 4, name: 'Alacrán', image: '/mock-api/games/lotto-activo/animalitos/4.png' },
  { digit: 5, name: 'León', image: '/mock-api/games/lotto-activo/animalitos/5.png' },
  { digit: 6, name: 'Rana', image: '/mock-api/games/lotto-activo/animalitos/6.png' },
  { digit: 7, name: 'Perico', image: '/mock-api/games/lotto-activo/animalitos/7.png' },
  { digit: 8, name: 'Ratón', image: '/mock-api/games/lotto-activo/animalitos/8.png' },
  { digit: 9, name: 'Águila', image: '/mock-api/games/lotto-activo/animalitos/9.png' },
]

const hexToRgb = (hex) => {
  const clean = String(hex || '#fde047').replace('#', '')
  const num = parseInt(clean, 16)
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  }
}

/**
 * Fuegos artificiales lineales realistas dibujados en Canvas 2D:
 * cohetes que suben con estela y estallan en trazos lineales luminosos con fisica y gravedad.
 */
const RealisticFireworksCanvas = ({ active }) => {
  const canvasRef = useRef(null)

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId = null
    // Resolucion interna al 45% (escalada suave por GPU) + tope 30 FPS para maxima fluidez en Android TV
    const SCALE = 0.45
    let width = (canvas.width = Math.max(320, Math.round((canvas.offsetWidth || 1728) * SCALE)))
    let height = (canvas.height = Math.max(180, Math.round((canvas.offsetHeight || 972) * SCALE)))

    const handleResize = () => {
      if (!canvas) return
      width = canvas.width = Math.max(320, Math.round((canvas.offsetWidth || 1728) * SCALE))
      height = canvas.height = Math.max(180, Math.round((canvas.offsetHeight || 972) * SCALE))
    }

    window.addEventListener('resize', handleResize)

    const palettes = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#fb923c', '#c084fc', '#ffffff']
    const rockets = []
    const sparks = []
    const MAX_SPARKS = 140
    const MAX_ROCKETS = 2
    const FRAME_INTERVAL_MS = 32 // ~30 FPS constantes sin saturar GPU Mali de Smart TV

    const createExplosion = (x, y, baseColor) => {
      const available = MAX_SPARKS - sparks.length
      if (available <= 6) return
      const rayCount = Math.min(available, 24 + Math.floor(Math.random() * 10))
      const secondaryColor = palettes[Math.floor(Math.random() * palettes.length)]

      for (let i = 0; i < rayCount; i += 1) {
        const angle = (Math.PI * 2 * i) / rayCount + (Math.random() - 0.5) * 0.1
        const speed = (2.8 + Math.random() * 5.2) * SCALE * 2
        const color = i % 5 === 0 ? '#ffffff' : i % 2 === 0 ? baseColor : secondaryColor
        const rgb = hexToRgb(color)

        sparks.push({
          x,
          y,
          prevX: x,
          prevY: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 0.095 * SCALE * 2,
          drag: 0.948,
          alpha: 1,
          decay: 0.024 + Math.random() * 0.016,
          lineWidth: 1.4 + Math.random() * 0.9,
          rgb,
        })
      }
    }

    const launchRocket = () => {
      if (rockets.length >= MAX_ROCKETS) return
      const startX = width * (0.14 + Math.random() * 0.72)
      const targetY = height * (0.15 + Math.random() * 0.38)
      const color = palettes[Math.floor(Math.random() * palettes.length)]
      rockets.push({
        x: startX,
        y: height + 6,
        prevX: startX,
        prevY: height + 6,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(11 + Math.random() * 3.5) * SCALE * 2,
        targetY,
        color,
        rgb: hexToRgb(color),
      })
    }

    // Estallidos iniciales inmediatos al revelar el ganador
    createExplosion(width * 0.22, height * 0.28, '#fde047')
    createExplosion(width * 0.78, height * 0.26, '#38bdf8')

    let lastLaunch = performance.now()
    let lastFrame = 0

    const render = (now) => {
      animationFrameId = requestAnimationFrame(render)
      if (now - lastFrame < FRAME_INTERVAL_MS) return
      lastFrame = now

      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)'
      ctx.fillRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'
      ctx.lineCap = 'round'

      if (now - lastLaunch > 920) {
        launchRocket()
        lastLaunch = now
      }

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i]
        r.prevX = r.x
        r.prevY = r.y
        r.x += r.vx
        r.y += r.vy
        r.vy += 0.22 * SCALE * 2

        ctx.beginPath()
        ctx.moveTo(r.prevX, r.prevY)
        ctx.lineTo(r.x, r.y)
        ctx.strokeStyle = `rgba(${r.rgb.r}, ${r.rgb.g}, ${r.rgb.b}, 0.95)`
        ctx.lineWidth = 1.8
        ctx.stroke()

        if (r.y <= r.targetY || r.vy >= -0.8) {
          createExplosion(r.x, r.y, r.color)
          rockets.splice(i, 1)
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i]
        p.prevX = p.x
        p.prevY = p.y
        p.vx *= p.drag
        p.vy = p.vy * p.drag + p.gravity
        p.x += p.vx
        p.y += p.vy
        p.alpha -= p.decay

        if (p.alpha <= 0.04) {
          sparks.splice(i, 1)
          continue
        }

        // Trazo lineal luminoso ligero (1 sola llamada de dibujo por chispa)
        ctx.beginPath()
        ctx.moveTo(p.prevX, p.prevY)
        ctx.lineTo(p.x - p.vx * 1.45, p.y - p.vy * 1.45)
        ctx.strokeStyle = `rgba(${p.rgb.r}, ${p.rgb.g}, ${p.rgb.b}, ${p.alpha})`
        ctx.lineWidth = p.lineWidth
        ctx.stroke()
      }
    }

    animationFrameId = requestAnimationFrame(render)

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId)
      window.removeEventListener('resize', handleResize)
    }
  }, [active])

  if (!active) return null

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[6] h-full w-full"
      aria-hidden="true"
    />
  )
}

/**
 * Cilindro tragamonedas 3D de Trio Activo con 3 columnas que giran con tira continua
 * de animalitos de Lotto Activo del 0 al 9 y frenan con rebote elastico en los 3 digitos del ganador.
 */
const TrioSlotMachineRoller = ({ targetNumberLabel }) => {
  const digits = useMemo(() => {
    const clean = String(targetNumberLabel || '000')
      .replace(/\D/g, '')
      .padStart(3, '0')
      .slice(-3)
    return [Number(clean[0]) || 0, Number(clean[1]) || 0, Number(clean[2]) || 0]
  }, [targetNumberLabel])

  // Tiempos escalonados en que frena cada columna (izquierda, centro, derecha)
  const stopTimes = useMemo(() => [2150, 2950, 3750], [])
  const [reelStates, setReelStates] = useState([
    { digit: 0, spinning: true, step: 0 },
    { digit: 3, spinning: true, step: 0 },
    { digit: 7, spinning: true, step: 0 },
  ])

  useEffect(() => {
    // Precarga los 10 animalitos (0-9) para que el giro del rodillo nunca parpadee ni se trabe en TV
    TRIO_REEL_DIGITS.forEach((item) => {
      const img = new Image()
      img.src = item.image
    })

    let cancelled = false
    const startAt = Date.now()

    const interval = setInterval(() => {
      if (cancelled) return
      const elapsed = Date.now() - startAt

      setReelStates((prev) =>
        prev.map((col, colIndex) => {
          if (elapsed >= stopTimes[colIndex]) {
            if (!col.spinning && col.digit === digits[colIndex]) return col
            return { digit: digits[colIndex], spinning: false, step: col.step + 1 }
          }
          return {
            digit: (col.digit + 1) % 10,
            spinning: true,
            step: col.step + 1,
          }
        }),
      )

      if (elapsed >= stopTimes[2] + 120) {
        clearInterval(interval)
      }
    }, 85)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [digits, stopTimes])

  return (
      <div className="relative z-20 flex w-full max-w-[1040px] items-center justify-center px-2 py-2">
        {/* Resplandor dorado trasero del cilindro (gradiente puro sin blur GPU costoso) */}
        <div
          className="pointer-events-none absolute -inset-6 z-0 rounded-full opacity-75"
          style={{
            background:
            'radial-gradient(ellipse at center, rgba(253,224,71,0.52) 0%, rgba(217,119,6,0.24) 45%, transparent 72%)',
          }}
        />

        {/* Aro metalico dorado izquierdo del tambor */}
        <div
          className="relative z-10 h-[330px] w-12 shrink-0 rounded-l-[32px] border-2 border-[#fef08a] shadow-2xl"
          style={{
              backgroundColor: '#d97706',
        backgroundImage:
        'linear-gradient(180deg, #78350f 0%, #f59e0b 18%, #fef08a 48%, #d97706 78%, #451a03 100%)',
        boxShadow: 'inset -4px 0 10px rgba(0,0,0,0.45), 0 16px 36px rgba(0,0,0,0.65)',
        }}
      />

      {/* Cuerpo cilindrico con las 3 columnas en fondo negro solido (sin 3D rotateX que provoca clipping en GPU Mali) */}
      <div
        className="relative z-10 grid flex-1 grid-cols-3 overflow-hidden border-y-4 border-[#fbbf24] shadow-[0_28px_70px_rgba(0,0,0,0.85)]"
        style={{
          backgroundColor: '#121212',
          backgroundImage:
            'linear-gradient(180deg, #050505 0%, #1b1b1b 18%, #262626 50%, #181818 82%, #040404 100%)',
        }}
      >
        {/* Sombra curva superior e inferior para efecto cilindro */}
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(0,0,0,0.68) 0%, rgba(255,255,255,0.04) 22%, rgba(253,224,71,0.08) 50%, rgba(255,255,255,0.04) 78%, rgba(0,0,0,0.72) 100%)',
          }}
        />

        {reelStates.map((col, colIndex) => {
          const prevItem = TRIO_REEL_DIGITS[(col.digit + 9) % 10]
          const currentItem = TRIO_REEL_DIGITS[col.digit] || TRIO_REEL_DIGITS[0]
          const nextItem = TRIO_REEL_DIGITS[(col.digit + 1) % 10]

          return (
            <div
              key={`trio-col-${colIndex}`}
              className="relative flex h-[320px] flex-col items-center justify-between overflow-hidden bg-[#141414] px-6 py-2.5"
              style={{
                borderRight: colIndex < 2 ? '6px solid #d97706' : 'none',
                boxShadow:
                  colIndex < 2
                    ? 'inset -2px 0 6px rgba(254, 240, 138, 0.75), inset 2px 0 6px rgba(0,0,0,0.22)'
                : 'inset 2px 0 6px rgba(0,0,0,0.22)',
              }}
            >
          {/* Destello dorado cuando la columna se clava en su resultado */ }
              {!col.spinning ? (
          <div
            className="trio-col-flash pointer-events-none absolute inset-0 z-10"
            style={{
              background:
              'radial-gradient(circle at 50% 50%, rgba(253,224,71,0.38) 0%, transparent 72%)',
            }}
          />
        ) : null}

        {/* Asomo superior plano 2D (compatible 100% con Android TV WebView sin artefactos Z-buffer) */}
        <div
                className={`flex h-14 w-full items-center justify-center opacity-40 scale-x-[0.84] scale-y-[0.72] ${col.spinning ? 'trio-reel-peek-spin' : ''
            }`}
        >
          <img
            src={prevItem.image}
            alt={prevItem.name}
            className="trio-animal-shadow h-full object-contain"
          />
        </div>

        {/* Animalito central del rodillo (0-9) */}
        <div
          key={`cell-${colIndex}-${col.spinning ? 'spin' : 'stop'}`}
                className={`relative z-10 flex w-full flex-1 flex-col items-center justify-center ${col.spinning ? 'trio-reel-spinning' : 'trio-reel-land'
            }`}
        >
            <div className="relative flex h-48 w-48 items-center justify-center">
              <img
                src={currentItem.image}
                alt={currentItem.name}
                className="trio-animal-shadow h-full w-full object-contain"
              />
            </div>
          </div>

          {/* Asomo inferior plano 2D */}
          <div
                className={`flex h-14 w-full items-center justify-center opacity-40 scale-x-[0.84] scale-y-[0.72] ${col.spinning ? 'trio-reel-peek-spin' : ''
              }`}
          >
            <img
              src={nextItem.image}
              alt={nextItem.name}
              className="trio-animal-shadow h-full object-contain"
            />
          </div>
        </div>
        )
        })}
      </div>

      {/* Aro metalico dorado derecho del tambor */}
      <div
        className="relative z-10 h-[330px] w-12 shrink-0 rounded-r-[32px] border-2 border-[#fef08a] shadow-2xl"
        style={{
            backgroundColor: '#d97706',
      backgroundImage:
      'linear-gradient(180deg, #78350f 0%, #f59e0b 18%, #fef08a 48%, #d97706 78%, #451a03 100%)',
      boxShadow: 'inset 4px 0 10px rgba(0,0,0,0.45), 0 16px 36px rgba(0,0,0,0.65)',
        }}
    />
    </div >
  )
}

const AnimalFace = ({ sources, label, className = '' }) => {
  const [sourceIndex, setSourceIndex] = useState(0)
  const source = sources[sourceIndex]

  useEffect(() => {
    setSourceIndex(0)
  }, [sources])

  if (!source) {
    return (
      <span className={`flex items-center justify-center font-heading text-white ${className}`}>
        {label}
      </span>
    )
  }

  return (
    <img
      src={source}
      alt={label}
      className={`object-contain ${className}`}
      onError={() => setSourceIndex((current) => current + 1)}
    />
  )
}

/**
 * Animacion de "obteniendo resultado": se expande desde el centro hasta abarcar el 90%
 * de la pantalla con rayos radiales girando segun el color del juego, lluvia de monedas
 * doradas, fuegos artificiales lineales realistas y el animalito (o rodillo 3D en Trio Activo).
 */
export const ResultRevealOverlay = ({ winner, game, theme, getImageSources, digits = 2, onDone }) => {
  const [phase, setPhase] = useState('shuffle')
  const [shuffleItem, setShuffleItem] = useState(null)

  const pool = useMemo(() => {
    const items = (game?.animalitos || []).filter((item) => item && item.number !== undefined)
    return items.length > 0 ? items : [winner]
  }, [game?.animalitos, winner])

  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    let cancelled = false
    let timer = null
    const startedAt = Date.now()

    const tick = () => {
      if (cancelled) return
      const elapsed = Date.now() - startedAt

      if (elapsed >= REVEAL_SHUFFLE_MS) {
        setPhase('reveal')
        return
      }

      const progress = elapsed / REVEAL_SHUFFLE_MS
      const delay =
        SHUFFLE_START_TICK_MS +
        (SHUFFLE_END_TICK_MS - SHUFFLE_START_TICK_MS) * progress * progress
      setShuffleItem(pool[Math.floor(Math.random() * pool.length)])
      timer = setTimeout(tick, delay)
    }

    tick()
    const doneTimer = setTimeout(() => onDoneRef.current?.(), REVEAL_TOTAL_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
      clearTimeout(doneTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shown = phase === 'reveal' ? winner : shuffleItem || pool[0]
  const winnerTripleLabel = String(winner?.number ?? '')
    .replace(/\D/g, '')
    .padStart(3, '0')
    .slice(-3)
  const numberLabel = String(shown?.number ?? '').padStart(digits, '0')
  const sources = useMemo(
    () => getImageSources?.(shown?.number, shown?.name).filter(Boolean) || [],
    [getImageSources, shown?.name, shown?.number],
  )
  const isReveal = phase === 'reveal'
  const palette = SUNBURST_COLORS_BY_GAME[game?.id] || SUNBURST_COLORS_BY_GAME.LOTTO_ACTIVO
  const isTrio = game?.id === 'TRIO_ACTIVO'

  const winnerTimeLabel = useMemo(() => {
    const raw = winner?.horario || winner?.time || winner?.drawnAt || ''
    if (!raw) return ''
    const str = String(raw).trim()
    const match = str.match(/(?:T|\s|^)(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?))?/i)
    if (!match) return str

    const hours = Number(match[1])
    const minutes = match[2]
    const explicitMeridiem = (match[3] || '').toLowerCase()
    const suffix = explicitMeridiem
      ? explicitMeridiem.startsWith('p')
        ? 'PM'
        : 'AM'
      : hours >= 12
        ? 'PM'
        : 'AM'
    const h12 = hours % 12 || 12
    return `${String(h12).padStart(2, '0')}:${minutes} ${suffix}`
  }, [winner?.drawnAt, winner?.horario, winner?.time])

  return (
    <div className="result-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80">
      <div
        className="result-expand-center relative flex h-[90%] w-[90%] flex-col items-center justify-between overflow-hidden rounded-[36px] border-2 px-6 py-8 text-center"
        style={{
          borderColor: palette.border,
          boxShadow: `0 0 90px ${palette.glow}, inset 0 0 60px rgba(0,0,0,0.65)`,
          backgroundColor: palette.raySecondary,
        }}
      >
          {/* Rayos radiales giratorios SVG 360° en capa de fondo aislada (z-0) */}
          <div className="pointer-events-none absolute inset-0 z-0 isolate flex items-center justify-center overflow-hidden">
            <svg
              viewBox="-100 -100 200 200"
              className="result-sunburst-spin h-[2100px] w-[2100px] shrink-0 opacity-90"
              aria-hidden="true"
            >
              {SUNBURST_WEDGES.map((points, idx) => (
                <polygon key={`ray-${idx}`} points={points} fill={palette.rayPrimary} />
              ))}
            </svg>
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.82) 100%)',
              }}
            />
          </div>

          {/* Lluvia de monedas doradas */}
          <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden="true">
            {COINS.map((coin) => (
              <span
                key={`coin-${coin.id}`}
                className="result-coin-fall"
                style={{
                  left: coin.left,
                  width: `${coin.size}px`,
                  height: `${coin.size}px`,
                  animationDelay: coin.delay,
                  animationDuration: coin.duration,
                }}
              >
                <span
                  className="result-coin-disc"
                  style={{ animationDuration: coin.spinDuration }}
                >
                  $
                </span>
              </span>
            ))}
          </div>

          {/* Fuegos artificiales lineales realistas en Canvas + chispas al revelar */}
          <RealisticFireworksCanvas active={isReveal} />
          {isReveal ? (
            <div className="pointer-events-none absolute inset-0 z-[6] overflow-hidden" aria-hidden="true">
              {SPARKS.map((spark) => (
                <span
                  key={spark.id}
                  className="result-spark"
                  style={{
                    left: spark.left,
                    animationDelay: spark.delay,
                    animationDuration: spark.duration,
                    background: theme?.accent || '#f5c542',
                  }}
                />
              ))}
            </div>
          ) : null}

          {/* Encabezado del sorteo con el logo del juego */}
            <div className="relative z-20 flex flex-col items-center gap-1.5 [transform:translate3d(0,0,0)]">
              {game?.logo || game?.assets?.logo ? (
                <div className="result-pop mb-1 flex h-20 w-20 items-center justify-center md:h-28 md:w-28">
                  <img
                    src={game.logo || game.assets?.logo}
                    alt={`Logo ${game?.name || 'Juego'}`}
                    className="h-full w-full object-contain drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)]"
                    style={{
                      filter: `drop-shadow(0 0 18px ${palette.border}) drop-shadow(0 6px 14px rgba(0,0,0,0.85))`,
                    }}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-center gap-2">
                <span
                  className="rounded-full border px-4 py-1 font-heading text-xs uppercase tracking-[0.28em] text-white/95 md:text-sm"
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    borderColor: palette.border,
                  }}
                >
                  {game?.name || 'Sorteo en vivo'}
                </span>
                {winnerTimeLabel ? (
                  <span
                    className="rounded-full border px-3.5 py-1 font-heading text-xs uppercase tracking-[0.18em] md:text-sm"
                    style={{
                      backgroundColor: 'rgba(0,0,0,0.65)',
                      borderColor: theme?.accent || '#f5c542',
                      color: theme?.accent || '#f5c542',
                    }}
                  >
                    Sorteo {winnerTimeLabel}
                  </span>
                ) : null}
              </div>
              <p
                className="mt-0.5 font-heading text-lg uppercase tracking-[0.26em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] md:text-2xl"
                style={{ color: theme?.accent || '#f5c542' }}
              >
                {isReveal
                  ? winnerTimeLabel
                    ? `¡Resultado oficial · ${winnerTimeLabel}!`
                    : '¡Resultado oficial!'
                  : 'Obteniendo resultado'}
                {isReveal ? null : <span className="result-ellipsis" />}
              </p>
            </div>

            {/* Centro: Cilindro de 3 rodillos (0-9) para Trio Activo o Animalito para los demas juegos */}
            {isTrio ? (
              <TrioSlotMachineRoller targetNumberLabel={winnerTripleLabel} />
            ) : (
              <div
                className={`relative z-10 flex h-[54%] min-h-[200px] aspect-square items-center justify-center ${isReveal ? 'result-pop' : 'result-shake'
                  }`}
              >
                <div
                  className="pointer-events-none absolute inset-[-14%] rounded-full opacity-80"
                  style={{
                    background: `radial-gradient(circle, rgba(255,255,255,0.8) 0%, ${palette.rayPrimary} 42%, transparent 72%)`,
                  }}
                />
                <AnimalFace
                  sources={sources}
                  label={numberLabel}
                  className="relative z-10 h-full w-full text-8xl"
                />
              </div>
            )}

            {/* Parte inferior: SOLO LOS NUMEROS para Trio Activo, o Nombre + Numero para los demas */}
            {isTrio ? (
                <div
                  className="relative z-20 flex flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#fde047] bg-[#0b0b0b] px-10 py-3 shadow-[0_0_28px_rgba(245,197,66,0.45)] [transform:translate3d(0,0,0)]"
                >
                  <span
              className={`font-heading text-7xl tracking-[0.24em] text-[#fde047] ${isReveal ? 'result-pop' : ''
                      }`}
                  >
                    {isReveal ? winnerTripleLabel : '· · ·'}
                  </span>
                  {isReveal && winnerTimeLabel ? (
                      <span className="font-heading text-base uppercase tracking-[0.22em] text-white/80">
                        {winnerTimeLabel}
                      </span>
            ) : null}
                    </div>
                  ) : (
                      <div className="relative z-20 flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/25 bg-[#0b0b0b]/90 px-6 py-3 [transform:translate3d(0,0,0)]">
                        <div className="flex flex-wrap items-center justify-center gap-4">
                          <span className="font-heading text-4xl uppercase tracking-[0.06em] text-white md:text-6xl">
                            {isReveal ? shown?.name || numberLabel : '· · ·'}
                          </span>
                          {isReveal ? (
                            <span
                              className="result-pop inline-flex h-14 min-w-14 items-center justify-center rounded-xl border-2 border-white/80 px-3 font-heading text-3xl text-white shadow-lg md:h-16 md:min-w-16 md:text-5xl"
                              style={{ backgroundColor: palette.badgeBg }}
                            >
                              {numberLabel}
                            </span>
                          ) : null}
                        </div>
                        {isReveal && winnerTimeLabel ? (
                          <span
                            className="font-heading text-base uppercase tracking-[0.22em] md:text-xl"
                            style={{ color: theme?.accent || '#f5c542' }}
                          >
                            Hora del sorteo: {winnerTimeLabel}
                          </span>
                        ) : null}
                      </div>
        )}
                    </div>
    </div>
                )
}
