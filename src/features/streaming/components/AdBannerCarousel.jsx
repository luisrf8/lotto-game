import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const MIN_AD_DURATION_MS = 8000
const MAX_AD_DURATION_MS = 15000
const VIDEO_SAFETY_DURATION_MS = 10500
const TRANSITION_DURATION_MS = 850

const TRANSITION_CLASSES = [
  'ad-enter-zoom',
  'ad-enter-slide-right',
  'ad-enter-slide-left',
  'ad-enter-fade-up',
]

// Destellos sutiles repartidos en la pantalla de publicidad (para slides de imagen estatica)
const SPARKLE_POINTS = [
  { id: 'sp-1', left: '11%', top: '18%', size: 18, delay: '0.4s', duration: '3.2s' },
  { id: 'sp-2', left: '84%', top: '22%', size: 22, delay: '1.7s', duration: '3.8s' },
  { id: 'sp-3', left: '26%', top: '76%', size: 16, delay: '2.9s', duration: '3.4s' },
  { id: 'sp-4', left: '72%', top: '72%', size: 20, delay: '0.9s', duration: '4.1s' },
  { id: 'sp-5', left: '51%', top: '14%', size: 15, delay: '2.2s', duration: '3.6s' },
  { id: 'sp-6', left: '91%', top: '62%', size: 17, delay: '3.5s', duration: '3.3s' },
  { id: 'sp-7', left: '16%', top: '48%', size: 14, delay: '1.2s', duration: '4.4s' },
]

// Cache persistente en memoria de videos precargados como Blob URL (evita re-descargas y latencia de red)
const preloadedVideoBlobs = new Map()
const inFlightVideoFetches = new Map()

const preloadVideoToBlob = (rawUrl) => {
  if (!rawUrl) return Promise.resolve(null)
  const resolvedUrl = resolveDriveVideoUrl(rawUrl)
  if (preloadedVideoBlobs.has(rawUrl)) {
    return Promise.resolve(preloadedVideoBlobs.get(rawUrl))
  }
  if (inFlightVideoFetches.has(rawUrl)) {
    return inFlightVideoFetches.get(rawUrl)
  }

  const request = fetch(resolvedUrl, { method: 'GET', mode: 'cors', cache: 'force-cache' })
    .then((response) => {
      if (!response.ok) return null
      return response.blob()
    })
    .then((blob) => {
      if (!blob || blob.size === 0) return null
      const blobUrl = URL.createObjectURL(blob)
      preloadedVideoBlobs.set(rawUrl, blobUrl)
      return blobUrl
    })
    .catch(() => null)
    .finally(() => {
      inFlightVideoFetches.delete(rawUrl)
    })

  inFlightVideoFetches.set(rawUrl, request)
  return request
}

const resolveDriveVideoUrl = (rawUrl) => {
  if (!rawUrl) return null
  const driveId = extractDriveFileId(rawUrl)
  if (driveId && /drive\.google\.com/i.test(rawUrl)) {
    return `https://drive.usercontent.google.com/download?id=${driveId}&export=download`
  }
  return encodeURI(rawUrl)
}

const resolveVideoSource = (rawUrl) => {
  if (!rawUrl) return null
  return preloadedVideoBlobs.get(rawUrl) || resolveDriveVideoUrl(rawUrl)
}

const extractDriveFileId = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null
  const patterns = [
    /[?&]id=([a-zA-Z0-9_-]+)/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/,
    /\/d\/([a-zA-Z0-9_-]+)/,
  ]
  for (const pattern of patterns) {
    const match = rawUrl.match(pattern)
    if (match?.[1]) return match[1]
  }
  return null
}

const buildImageCandidates = (rawUrl) => {
  if (!rawUrl) return []
  const driveId = extractDriveFileId(rawUrl)
  if (!driveId) return [encodeURI(rawUrl)]

  return [
    `https://lh3.googleusercontent.com/d/${driveId}=w1920`,
    `https://drive.google.com/thumbnail?id=${driveId}&sz=w1920`,
    `https://drive.google.com/uc?export=view&id=${driveId}`,
  ]
}

const pickSlideDuration = (minMs = MIN_AD_DURATION_MS, maxMs = MAX_AD_DURATION_MS) => {
  const safeMin = Math.max(8000, Number(minMs) || MIN_AD_DURATION_MS)
  const safeMax = Math.max(safeMin, Math.min(15000, Number(maxMs) || MAX_AD_DURATION_MS))
  return safeMin + Math.floor(Math.random() * (safeMax - safeMin + 1))
}

const buildHoppingCoin = (id) => {
  const fromLeft = Math.random() > 0.5
  return {
    id,
    left: fromLeft ? `${10 + Math.floor(Math.random() * 28)}%` : `${62 + Math.floor(Math.random() * 28)}%`,
    size: 30 + Math.floor(Math.random() * 14),
    variant: fromLeft ? 'ad-coin-hop-right' : 'ad-coin-hop-left',
    durationMs: 2500 + Math.floor(Math.random() * 700),
  }
}

const createSlotPayload = (slide, slideIndex, transitionCount = 0) => {
  if (!slide) return null
  return {
    slide,
    slideIndex,
    videoSrc: slide.video ? resolveVideoSource(slide.video) : null,
    enterClass: TRANSITION_CLASSES[transitionCount % TRANSITION_CLASSES.length],
    uid: `${slide.id || slideIndex}-${transitionCount}`,
  }
}

/**
 * Carrusel animado de publicidad para TV con doble buffer A/B y precarga en segundo plano:
 * - Descarga los MP4 secuencialmente en segundo plano a Blob URLs en memoria.
 * - Mantiene 2 slots de renderizado (A/B): mientras uno se muestra activo, el otro
 *   ya tiene el siguiente video cargado, decodificado y listo en 2do plano (frame 0).
 * - Al cambiar de publicidad, intercambia los slots al instante sin pantallazos negros ni cortes.
 * - Si algun video falla o aun no decodifica, muestra la imagen HD de respaldo sin errores.
 */
export const AdBannerCarousel = ({
  slides = [],
  selectedGameId,
  accentColor = '#f5c542',
  backgroundImage,
  minDurationMs = MIN_AD_DURATION_MS,
  maxDurationMs = MAX_AD_DURATION_MS,
  paused = false,
}) => {
  // Clave estable basada en el contenido real de las publicidades (inmune a re-renders del polling)
  const slidesSignature = (Array.isArray(slides) ? slides : [])
    .filter((s) => s?.image || s?.video)
    .map((s) => `${s.id || ''}:${s.image || ''}:${s.video || ''}`)
    .join('|')

  const orderedSlides = useMemo(() => {
    const valid = (Array.isArray(slides) ? slides : []).filter((s) => s?.image || s?.video)
    if (valid.length <= 1 || !selectedGameId) return valid

    const matchIndex = valid.findIndex((s) => s.gameId === selectedGameId)
    if (matchIndex <= 0) return valid

    return [...valid.slice(matchIndex), ...valid.slice(0, matchIndex)]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesSignature, selectedGameId])

  const orderedSlidesRef = useRef(orderedSlides)
  orderedSlidesRef.current = orderedSlides

  const slidesCount = orderedSlides.length

  const [currentIndex, setCurrentIndex] = useState(0)
  const [activeSlot, setActiveSlot] = useState('A')
  const [transitionCount, setTransitionCount] = useState(0)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [slots, setSlots] = useState(() => ({
    A: createSlotPayload(orderedSlides[0] || null, 0, 0),
    B: orderedSlides.length > 1 ? createSlotPayload(orderedSlides[1], 1, 0) : null,
  }))
  const [videoReadyBySlot, setVideoReadyBySlot] = useState({ A: false, B: false })
  const [videoFailedBySlot, setVideoFailedBySlot] = useState({ A: false, B: false })
  const [slideDurationMs, setSlideDurationMs] = useState(() =>
    pickSlideDuration(minDurationMs, maxDurationMs),
  )
  const [hoppingCoins, setHoppingCoins] = useState([])

  const coinIdRef = useRef(0)
  const videoRefA = useRef(null)
  const videoRefB = useRef(null)
  const activeSlotRef = useRef(activeSlot)
  activeSlotRef.current = activeSlot
  const currentIndexRef = useRef(currentIndex)
  currentIndexRef.current = currentIndex
  const transitionCountRef = useRef(transitionCount)
  transitionCountRef.current = transitionCount
  const advancedTokenRef = useRef(-1)
  const hasInitializedRef = useRef(false)

  const getVideoRef = useCallback((slotKey) => (slotKey === 'A' ? videoRefA : videoRefB), [])

  // Reinicia los slots A/B solo cuando cambia el juego seleccionado o la lista real de publicidades
  useEffect(() => {
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true
      return
    }
    const list = orderedSlidesRef.current
    const nextTransition = transitionCountRef.current + 1
    advancedTokenRef.current = -1

    setCurrentIndex(0)
    setActiveSlot('A')
    setIsTransitioning(false)
    setTransitionCount(nextTransition)
    setVideoReadyBySlot({ A: false, B: false })
    setVideoFailedBySlot({ A: false, B: false })
    setSlideDurationMs(pickSlideDuration(minDurationMs, maxDurationMs))
    setSlots({
      A: createSlotPayload(list[0] || null, 0, nextTransition),
      B: list.length > 1 ? createSlotPayload(list[1], 1, nextTransition) : null,
    })
  }, [selectedGameId, slidesSignature, minDurationMs, maxDurationMs])

  // Precarga todas las imagenes secuencialmente (evita saturar Google Drive con 20 peticiones simultaneas)
  // y descarga los videos MP4 secuencialmente en segundo plano
  useEffect(() => {
    let cancelled = false
    const list = orderedSlidesRef.current

    const preloadImagesSequentially = async () => {
      for (let i = 0; i < list.length; i += 1) {
        if (cancelled) return
        const candidates = buildImageCandidates(list[i]?.image)
        if (candidates.length === 0) continue

        await new Promise((resolve) => {
          const img = new Image()
          img.referrerPolicy = 'no-referrer'
          img.onload = resolve
          img.onerror = resolve
          img.src = candidates[0]
        })
      }
    }

    const preloadVideosSequentially = async () => {
      for (let i = 0; i < list.length; i += 1) {
        if (cancelled) return
        const videoUrl = list[i]?.video
        if (!videoUrl) continue
        await preloadVideoToBlob(videoUrl)
      }
    }

    preloadImagesSequentially()
    preloadVideosSequentially()

    return () => {
      cancelled = true
    }
  }, [selectedGameId, slidesSignature])

  // Sincroniza play/pause de ambos slots: el activo reproduce (salvo en pausa por modal ganador), el standby queda pausado en 0s
  useEffect(() => {
    const activeKey = activeSlot
    const standbyKey = activeSlot === 'A' ? 'B' : 'A'

    const activeEl = getVideoRef(activeKey).current
    const standbyEl = getVideoRef(standbyKey).current

    if (activeEl && slots[activeKey]?.videoSrc && !videoFailedBySlot[activeKey]) {
      try {
        if (paused) {
          activeEl.pause()
        } else {
          if (activeEl.currentTime > 0.25 && activeEl.paused) {
            activeEl.currentTime = 0
          }
          const playPromise = activeEl.play()
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {})
          }
        }
      } catch {
        // Ignorar errores de reproduccion mientras termina de cargar
      }
    }

    if (standbyEl && !isTransitioning && slots[standbyKey]?.videoSrc) {
      try {
        standbyEl.pause()
        if (standbyEl.readyState >= 1 && standbyEl.currentTime > 0.05) {
          standbyEl.currentTime = 0
        }
      } catch {
        // Ignorar errores al resetear el video en standby
      }
    }
  }, [activeSlot, isTransitioning, slots, videoFailedBySlot, getVideoRef, paused])

  // Funcion unica y segura para avanzar al siguiente slide usando el slot pre-renderizado en 2do plano
  const advanceSlide = useCallback(() => {
    const list = orderedSlidesRef.current
    if (list.length <= 1) return

    const token = transitionCountRef.current
    if (advancedTokenRef.current === token) return
    advancedTokenRef.current = token

    const nextIndex = (currentIndexRef.current + 1) % list.length
    const prevSlotKey = activeSlotRef.current
    const nextSlotKey = prevSlotKey === 'A' ? 'B' : 'A'
    const nextTransition = token + 1

    // Arranca el video del slot standby inmediatamente (ya esta decodificado en el DOM)
    const nextVideoEl = getVideoRef(nextSlotKey).current
    if (nextVideoEl) {
      try {
        nextVideoEl.currentTime = 0
        const p = nextVideoEl.play()
        if (p && typeof p.catch === 'function') {
          p.catch(() => {})
        }
      } catch {
        // Fallback automatico a la imagen si falla
      }
    }

    setSlots((prev) => {
      const existingNext = prev[nextSlotKey]
      const expectedSlide = list[nextIndex]
      const matchesExpected =
        existingNext &&
        existingNext.slideIndex === nextIndex &&
        existingNext.slide?.id === expectedSlide?.id

      return {
        ...prev,
        [nextSlotKey]: matchesExpected
          ? {
              ...existingNext,
              enterClass: TRANSITION_CLASSES[nextTransition % TRANSITION_CLASSES.length],
              uid: `${expectedSlide?.id || nextIndex}-${nextTransition}`,
            }
          : createSlotPayload(expectedSlide, nextIndex, nextTransition),
      }
    })

    setCurrentIndex(nextIndex)
    setActiveSlot(nextSlotKey)
    setIsTransitioning(true)
    setTransitionCount(nextTransition)
    setSlideDurationMs(pickSlideDuration(minDurationMs, maxDurationMs))
  }, [getVideoRef, minDurationMs, maxDurationMs])

  // Cuando termina el crossfade (850ms), prepara el slot oculto con el PROXIMO slide en 2do plano
  useEffect(() => {
    if (!isTransitioning) return

    const timer = setTimeout(() => {
      setIsTransitioning(false)

      const list = orderedSlidesRef.current
      if (list.length <= 1) return

      const standbySlotKey = activeSlotRef.current === 'A' ? 'B' : 'A'
      const upcomingIndex = (currentIndexRef.current + 1) % list.length
      const upcomingSlide = list[upcomingIndex]

      const standbyVideoEl = getVideoRef(standbySlotKey).current
      if (standbyVideoEl) {
        try {
          standbyVideoEl.pause()
        } catch {
          // Ignorar
        }
      }

      setVideoReadyBySlot((prev) => ({ ...prev, [standbySlotKey]: false }))
      setVideoFailedBySlot((prev) => ({ ...prev, [standbySlotKey]: false }))
      setSlots((prev) => ({
        ...prev,
        [standbySlotKey]: createSlotPayload(upcomingSlide, upcomingIndex, transitionCountRef.current),
      }))
    }, TRANSITION_DURATION_MS)

    return () => clearTimeout(timer)
  }, [isTransitioning, transitionCount, getVideoRef])

  const activePayload = slots[activeSlot]
  const activeSlide = activePayload?.slide || null
  const isActiveVideoActive =
    Boolean(activePayload?.videoSrc) && !videoFailedBySlot[activeSlot]

  // Temporizador inteligente:
  // - Para videos (8s): espera a onEnded, con respaldo de seguridad a 10.5s si el navegador pausa/retrasa.
  // - Para imagenes estaticas: rota aleatoriamente entre 8 y 15 segundos.
  useEffect(() => {
    if (slidesCount <= 1 || paused) return

    const waitMs = isActiveVideoActive ? VIDEO_SAFETY_DURATION_MS : slideDurationMs
    const timer = setTimeout(() => {
      advanceSlide()
    }, waitMs)

    return () => clearTimeout(timer)
  }, [currentIndex, transitionCount, slideDurationMs, slidesCount, isActiveVideoActive, advanceSlide, paused])

  // Monedita dorada brincando de vez en cuando (solo en slides de imagen estatica; los MP4 ya traen sus monedas 3D)
  useEffect(() => {
    let cancelled = false
    let spawnTimer = null
    const cleanupTimers = new Set()

    const scheduleCoin = (initialDelayMs) => {
      const waitMs = initialDelayMs ?? 4500 + Math.floor(Math.random() * 4200)
      spawnTimer = setTimeout(() => {
        if (cancelled) return
        coinIdRef.current += 1
        const coin = buildHoppingCoin(coinIdRef.current)
        setHoppingCoins((prev) => [...prev.slice(-2), coin])

        const removeTimer = setTimeout(() => {
          setHoppingCoins((prev) => prev.filter((item) => item.id !== coin.id))
          cleanupTimers.delete(removeTimer)
        }, coin.durationMs + 150)
        cleanupTimers.add(removeTimer)

        scheduleCoin()
      }, waitMs)
    }

    scheduleCoin(2600)

    return () => {
      cancelled = true
      clearTimeout(spawnTimer)
      cleanupTimers.forEach((t) => clearTimeout(t))
    }
  }, [])

  if (!activeSlide) {
    return <div className="absolute inset-0" style={{ backgroundImage }} />
  }

  const showStaticImageFx = !paused && (!isActiveVideoActive || !videoReadyBySlot[activeSlot])

  const renderSlot = (slotKey) => {
    const payload = slots[slotKey]
    if (!payload?.slide) return null

    const isFront = activeSlot === slotKey
    const isExiting = !isFront && isTransitioning
    const isStandby = !isFront && !isTransitioning
    const videoRef = getVideoRef(slotKey)
    const hasVideo = Boolean(payload.videoSrc) && !videoFailedBySlot[slotKey]
    const isVideoVisible = hasVideo && videoReadyBySlot[slotKey]

    let layerClass = 'pointer-events-none absolute inset-0 z-0 opacity-[0.01]'
    if (isFront) {
      layerClass = `absolute inset-0 z-[2] ${payload.enterClass}`
    } else if (isExiting) {
      layerClass = 'ad-exit-fade pointer-events-none absolute inset-0 z-[1]'
    }

    return (
      <div
        key={`slot-${slotKey}`}
        className={layerClass}
        aria-hidden={isStandby ? 'true' : undefined}
      >
        {/* Imagen HD siempre presente como base instantanea y respaldo sin pantallazos negros */}
        {(() => {
          const imageCandidates = buildImageCandidates(payload.slide.image)
          if (imageCandidates.length === 0) return null
          return (
            <img
              key={`${payload.slideIndex}-${imageCandidates[0]}`}
              src={imageCandidates[0]}
              alt={payload.slide.title || 'Publicidad'}
              referrerPolicy="no-referrer"
              data-fallback-index="0"
              className="block h-full w-full object-fill"
              onError={(event) => {
                const currentIdx = Number(event.currentTarget.dataset.fallbackIndex || '0')
                const nextIdx = currentIdx + 1
                const nextSrc = imageCandidates[nextIdx]
                if (nextSrc) {
                  event.currentTarget.dataset.fallbackIndex = String(nextIdx)
                  event.currentTarget.src = nextSrc
                }
              }}
            />
          )
        })()}

        {/* Video MP4 pre-renderizado en 2do plano y promovido al frente al instante */}
        {hasVideo ? (
          <video
            ref={videoRef}
            key={`${payload.slideIndex}-${payload.videoSrc}`}
            src={payload.videoSrc}
            poster={payload.slide.image || undefined}
            className={`pointer-events-none absolute inset-0 block h-full w-full object-fill transition-opacity duration-200 ${
              isVideoVisible ? 'opacity-100' : 'opacity-0'
            }`}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            preload="auto"
            autoPlay={isFront}
            muted
            playsInline
            loop={slidesCount <= 1}
            controls={false}
            tabIndex={-1}
            disablePictureInPicture
            controlsList="nodownload noplaybackrate noremoteplayback"
            onLoadedData={(event) => {
              setVideoReadyBySlot((prev) => (prev[slotKey] ? prev : { ...prev, [slotKey]: true }))
              if (activeSlotRef.current === slotKey) {
                const p = event.currentTarget.play()
                if (p && typeof p.catch === 'function') p.catch(() => {})
              } else {
                event.currentTarget.pause()
                try {
                  event.currentTarget.currentTime = 0
                } catch {
                  // Ignorar
                }
              }
            }}
            onCanPlay={(event) => {
              setVideoReadyBySlot((prev) => (prev[slotKey] ? prev : { ...prev, [slotKey]: true }))
              if (activeSlotRef.current === slotKey && event.currentTarget.paused) {
                const p = event.currentTarget.play()
                if (p && typeof p.catch === 'function') p.catch(() => {})
              }
            }}
            onPlaying={() => {
              setVideoReadyBySlot((prev) => (prev[slotKey] ? prev : { ...prev, [slotKey]: true }))
            }}
            onEnded={() => {
              if (activeSlotRef.current === slotKey && slidesCount > 1) {
                advanceSlide()
              }
            }}
            onError={() => {
              setVideoFailedBySlot((prev) => ({ ...prev, [slotKey]: true }))
            }}
          />
        ) : null}
      </div>
    )
  }

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundImage }}
    >
      {/* Doble buffer A/B: un slot activo y el siguiente precargado y decodificado en 2do plano */}
      {renderSlot('A')}
      {renderSlot('B')}

      {/* Destello luminoso suave al cambiar de publicidad */}
      <div
        key={`flash-${transitionCount}`}
        className="ad-transition-flash pointer-events-none absolute inset-0 z-[4]"
        aria-hidden="true"
      />

      {/* Efectos CSS adicionales para slides de imagen estatica (los videos MP4 ya los traen renderizados) */}
      {showStaticImageFx ? (
        <>
          <div
            className="pointer-events-none absolute inset-0 z-[5] overflow-hidden"
            aria-hidden="true"
          >
            <div className="ad-sheen-sweep" />
          </div>

          <div
            className="pointer-events-none absolute inset-0 z-[6] overflow-hidden"
            aria-hidden="true"
          >
            {SPARKLE_POINTS.map((sp) => (
              <span
                key={sp.id}
                className="ad-sparkle-star"
                style={{
                  left: sp.left,
                  top: sp.top,
                  width: `${sp.size}px`,
                  height: `${sp.size}px`,
                  animationDelay: sp.delay,
                  animationDuration: sp.duration,
                  '--sparkle-color': accentColor,
                }}
              />
            ))}
          </div>

          <div
            className="pointer-events-none absolute inset-0 z-[7] overflow-hidden"
            aria-hidden="true"
          >
            {hoppingCoins.map((coin) => (
              <span
                key={`hop-coin-${coin.id}`}
                className={`ad-hop-coin ${coin.variant}`}
                style={{
                  left: coin.left,
                  width: `${coin.size}px`,
                  height: `${coin.size}px`,
                  animationDuration: `${coin.durationMs}ms`,
                }}
              >
                <span className="ad-hop-coin-disc">$</span>
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
