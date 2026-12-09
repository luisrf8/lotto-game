import { Panel } from '@/components/ui/Panel'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GameSelectorButton } from '@/features/games/components/GameSelectorButton'
import { ApiMonitorView } from '@/features/games/components/ApiMonitorView'
import { useGameVisuals } from '@/features/games/hooks/useGameVisuals'
import { AdBannerCarousel } from '@/features/streaming/components/AdBannerCarousel'
import { REVEAL_TOTAL_MS, ResultRevealOverlay } from '@/features/streaming/components/ResultRevealOverlay'
import playClothImage from '@/assets/PAÑO -2 ajustado.png'

const formatCountdown = (ms) => {
  const totalSeconds = Math.max(Math.floor(ms / 1000), 0)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

const drawTimeFormat = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

const formatTo12HourAmPm = (rawTime) => {
  if (!rawTime) return ''
  const str = String(rawTime).trim()
  const match = str.match(/(?:T|\s|^)(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?))?/i)
  if (!match) return str

  let hours = Number(match[1])
  const minutes = match[2]
  const explicitMeridiem = (match[3] || '').toLowerCase()

  if (explicitMeridiem) {
    const suffix = explicitMeridiem.startsWith('p') ? 'PM' : 'AM'
    const h12 = hours % 12 || 12
    return `${String(h12).padStart(2, '0')}:${minutes} ${suffix}`
  }

  const suffix = hours >= 12 ? 'PM' : 'AM'
  const h12 = hours % 12 || 12
  return `${String(h12).padStart(2, '0')}:${minutes} ${suffix}`
}

const buildFallbackTime = (baseDate, offsetIndex) => {
  const fallback = new Date(baseDate.getTime() - offsetIndex * 60 * 60 * 1000)
  return drawTimeFormat.format(fallback)
}

const DRIVE_FILE_ID_PATTERNS = [/\/file\/d\/([^/]+)/i, /[?&]id=([^&#]+)/i]
const DEFAULT_WINNER_MEDIA_DURATION_MS = 25000
const WINNER_MEDIA_REPEAT_COUNT = 2
const WINNER_MODAL_ANIMATION_MS = 360
const DEFAULT_AD_ROTATION_MS = 12000
const GAME_SWITCH_LOADING_MS = 650
const FORCE_WINNER_MODAL_FOR_EDIT = false
// const FORCE_WINNER_MODAL_FOR_EDIT = true // Activa esta linea (y comenta la de arriba) para modo edicion.

const getDriveFileId = (source) => {
  if (!source) return null

  for (const pattern of DRIVE_FILE_ID_PATTERNS) {
    const match = source.match(pattern)
    if (match?.[1]) return match[1]
  }

  return null
}

const buildWinnerMediaSource = (source) => {
  const driveFileId = getDriveFileId(source)

  if (driveFileId) {
    return {
      kind: 'video',
      src: `https://drive.google.com/uc?export=download&id=${driveFileId}`,
      durationMs: DEFAULT_WINNER_MEDIA_DURATION_MS,
    }
  }

  return {
    kind: 'video',
    src: source,
  }
}

const resolveWinnerVideoSource = (winnerVideos, winnerNumber) => {
  if (!winnerVideos || winnerNumber === undefined || winnerNumber === null) return null

  if (Array.isArray(winnerVideos)) {
    const numericIndex = Number(winnerNumber)
    const nextVideo = Number.isNaN(numericIndex) ? null : winnerVideos[numericIndex]
    return typeof nextVideo === 'string' ? nextVideo : nextVideo?.url || null
  }

  const normalizedNumber = String(winnerNumber)
  const paddedNumber = normalizedNumber.padStart(2, '0')
  const candidates = [normalizedNumber, paddedNumber]

  for (const key of candidates) {
    const entry = winnerVideos[key]
    if (!entry) continue
    return typeof entry === 'string' ? entry : entry?.url || null
  }

  return null
}

const resolveFirstWinnerVideoSource = (winnerVideos) => {
  if (!winnerVideos) return null

  if (Array.isArray(winnerVideos)) {
    const firstEntry = winnerVideos.find(Boolean)
    return typeof firstEntry === 'string' ? firstEntry : firstEntry?.url || null
  }

  const firstEntry = Object.values(winnerVideos).find(Boolean)
  return typeof firstEntry === 'string' ? firstEntry : firstEntry?.url || null
}

const buildPatronusNameVariants = (winnerName) => {
  if (!winnerName) return []

  const raw = String(winnerName).trim()
  const compact = raw.replace(/\s+/g, '')
  const titleCase = compact
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())
  const plain = compact.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const plainTitleCase = plain
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase())

  return [...new Set([compact, titleCase, plain, plainTitleCase])].filter(Boolean)
}

const resolveWinnerAnimalImageSources = (selectedGame, winnerNumber, winnerName) => {
  const resolver = selectedGame?.assets?.animalitoImageResolver
  const defaultSources = typeof resolver === 'function' ? resolver(winnerNumber).filter(Boolean) : []

  if (selectedGame?.id !== 'PATRONUS') {
    return defaultSources
  }

  const winnerNumberLabel = String(winnerNumber ?? '').padStart(selectedGame?.assets?.animalitoDigits || 2, '0')
  const patronusBasePath = '/mock-api/games/patronus/animalitos'
  const nameVariants = buildPatronusNameVariants(winnerName)
  const numberVariants = [...new Set([String(winnerNumber ?? ''), winnerNumberLabel])].filter(Boolean)

  const numberAndNameSources = numberVariants.flatMap((numberCandidate) =>
    nameVariants.flatMap((nameCandidate) => [
      `${patronusBasePath}/Webp/${numberCandidate}-${nameCandidate}.webp`,
      `${patronusBasePath}/png/${numberCandidate}-${nameCandidate}.png`,
    ]),
  )

  return [...new Set([...numberAndNameSources, ...defaultSources])]
}

const buildHeroSlides = (game, ads = []) => {
  const adSlides = (Array.isArray(ads) ? ads : [])
    .filter((ad) => ad?.image || ad?.video)
    .map((ad) => ({
      id: ad.id || ad.title || ad.video || ad.image,
      type: 'ad',
      title: ad.title || 'Publicidad',
      gameId: ad.gameId || null,
      image: ad.image || null,
      video: ad.video || null,
    }))

  if (adSlides.length > 0) {
    return adSlides
  }

  const gameAssets = game?.assets || {}
  const gameSlides = []

  if (gameAssets.ruleta) {
    gameSlides.push({
      id: `${game.id}-ruleta`,
      type: 'ruleta',
      title: 'Ruleta del juego',
      image: gameAssets.ruleta,
    })
  }

  if (Array.isArray(gameAssets.tabloide)) {
    gameAssets.tabloide.forEach((tabloideImage, index) => {
      if (!tabloideImage) return
      gameSlides.push({
        id: `${game.id}-tabloide-${index}`,
        type: 'tabloide',
        title: `Tabloide ${index + 1}`,
        image: tabloideImage,
      })
    })
  }

  return gameSlides
}

const HERO_BACKGROUNDS = {
  LOTTO_ACTIVO:
    'radial-gradient(circle at 78% 18%, rgba(120,230,120,0.42), transparent 34%), radial-gradient(circle at 12% 85%, rgba(0,0,0,0.45), transparent 45%), radial-gradient(ellipse at 50% 55%, rgba(40,160,70,0.55), transparent 70%), linear-gradient(135deg, #0b3d1e 0%, #1a7a3a 50%, #0a2e17 100%)',
  PATRONUS:
    'radial-gradient(circle at 80% 15%, rgba(255,215,90,0.35), transparent 22%), radial-gradient(circle at 15% 80%, rgba(255,120,230,0.40), transparent 38%), radial-gradient(ellipse at 50% 55%, rgba(190,60,200,0.55), transparent 70%), linear-gradient(135deg, #3a0a55 0%, #8a1fa8 50%, #4a0f6e 100%)',
  TRIO_ACTIVO:
    'radial-gradient(circle at 85% 20%, rgba(255,200,60,0.30), transparent 28%), radial-gradient(circle at 15% 75%, rgba(255,190,50,0.20), transparent 30%), radial-gradient(ellipse at 50% 55%, rgba(60,60,60,0.55), transparent 70%), linear-gradient(135deg, #000000 0%, #1c1c1c 50%, #050505 100%)',
  LOTTO_INTER:
    'radial-gradient(circle at 78% 18%, rgba(255,120,120,0.42), transparent 34%), radial-gradient(circle at 12% 85%, rgba(0,0,0,0.45), transparent 45%), radial-gradient(ellipse at 50% 55%, rgba(210,40,50,0.55), transparent 70%), linear-gradient(135deg, #4a0a10 0%, #b3121f 50%, #350509 100%)',
}
const DEFAULT_HERO_BACKGROUND = HERO_BACKGROUNDS.LOTTO_ACTIVO
const buildTheme = (dark, scrollThumb = '#22c55e', scrollThumbHover = '#4ade80') => ({
  header: `${dark}fa`,
  sidebar: `${dark}eb`,
  panel: `${dark}f2`,
  card: 'rgba(255,255,255,0.09)',
  cardActive: 'rgba(255,255,255,0.18)',
  border: 'rgba(255,255,255,0.20)',
  text: '#ffffff',
  muted: 'rgba(255,255,255,0.68)',
  accent: '#f5c542',
  scrollTrack: `${dark}cc`,
  scrollThumb,
  scrollThumbHover,
  scrollBorder: 'rgba(245, 197, 66, 0.45)',
})
const GAME_THEMES = {
  LOTTO_ACTIVO: buildTheme('#03150a', 'linear-gradient(180deg, #22c55e 0%, #15803d 100%)', '#4ade80'),
  PATRONUS: {
    ...buildTheme('#4a0b50', 'linear-gradient(180deg, #d946ef 0%, #86198f 100%)', '#e879f9'),
    header: 'linear-gradient(90deg, #5c0f63f5 0%, #781670f5 100%)',
    sidebar: 'linear-gradient(180deg, #64116af0 0%, #4a0b50f0 100%)',
    panel: '#6a136ff2',
    scrollTrack: '#3b0742dd',
  },
  TRIO_ACTIVO: buildTheme('#030303', 'linear-gradient(180deg, #f5c542 0%, #b45309 100%)', '#fde047'),
  LOTTO_INTER: buildTheme('#1a0306', 'linear-gradient(180deg, #ef4444 0%, #991b1b 100%)', '#f87171'),
}
const PLAY_CLOTH_IMAGE = playClothImage

// Ventana de aviso: 5 minutos antes de cada sorteo y permanece activo hasta recibir el resultado.
const WAITING_WINDOW_MS = 5 * 60 * 1000
const POST_DRAW_WAIT_MAX_MS = 45 * 60 * 1000
const FIRST_DRAW_HOUR = 8
const LAST_DRAW_HOUR = 19
// Minuto de cada hora en que sortea cada juego (orden = prioridad de cambio automatico).
const DRAW_MINUTE_BY_GAME = {
  LOTTO_ACTIVO: 0,
  PATRONUS: 0,
  TRIO_ACTIVO: 0,
  LOTTO_INTER: 30,
}

const getNextDrawTimestampForGame = (gameId, nowMs) => {
  const minute = DRAW_MINUTE_BY_GAME[gameId] ?? 0
  const now = new Date(nowMs)

  for (let hour = FIRST_DRAW_HOUR; hour <= LAST_DRAW_HOUR; hour += 1) {
    const drawAt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hour,
      minute,
      0,
      0,
    ).getTime()
    if (drawAt > nowMs) return drawAt
  }

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return new Date(
    tomorrow.getFullYear(),
    tomorrow.getMonth(),
    tomorrow.getDate(),
    FIRST_DRAW_HOUR,
    minute,
    0,
    0,
  ).getTime()
}

const parseSlotMinutes = (rawTime) => {
  if (!rawTime) return null
  const str = String(rawTime).trim()
  const match = str.match(/(?:T|\s|^)(\d{1,2}):(\d{2})(?:\s*(a\.?\s*m\.?|p\.?\s*m\.?))?/i)
  if (!match) return null

  let h = Number(match[1])
  const m = Number(match[2])
  const meridiem = (match[3] || '').toLowerCase()

  if (meridiem.startsWith('p') && h < 12) h += 12
  if (meridiem.startsWith('a') && h === 12) h = 0

  return h * 60 + m
}

const hasGameResultForSlot = (resultsByGame, gameId, hour, minute) => {
  const list = resultsByGame?.[gameId] || []
  if (list.length === 0) return false

  const targetMinutes = hour * 60 + minute

  return list.some((entry) => {
    const animal = entry?.animal || entry
    // Si viene sin horario explicito (fallback), no cuenta como resultado oficial del sorteo.
    const explicitTime = animal?.horario || entry?.horario
    if (!explicitTime) return false

    const entryMinutes = parseSlotMinutes(explicitTime)
    if (entryMinutes === null) return false

    return Math.abs(entryMinutes - targetMinutes) <= 5
  })
}

const getWaitingGameIds = (nowMs, resultsByGame) => {
  const now = new Date(nowMs)

  return Object.entries(DRAW_MINUTE_BY_GAME)
    .filter(([gameId, minute]) => {
      // Mientras el juego todavia no haya cargado su lista inicial de resultados hoy,
      // no lo marcamos como "esperando" a menos que falten <= 5 min para el sorteo.
      const list = resultsByGame?.[gameId]
      const hasLoadedInitialResults = Array.isArray(list) && list.length > 0

      // Evaluamos unicamente el sorteo mas cercano de ESTE juego (el que viene en <= 5 min o el que acaba de pasar).
      let candidateHour = null
      let candidateDrawAt = null
      let isBeforeDraw = false

      for (let hour = FIRST_DRAW_HOUR; hour <= LAST_DRAW_HOUR; hour += 1) {
        const drawAt = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          hour,
          minute,
          0,
          0,
        ).getTime()
        const remaining = drawAt - nowMs
        const elapsed = nowMs - drawAt

        if (remaining > 0 && remaining <= WAITING_WINDOW_MS) {
          candidateHour = hour
          candidateDrawAt = drawAt
          isBeforeDraw = true
          break
        }

        if (elapsed >= 0 && elapsed <= POST_DRAW_WAIT_MAX_MS) {
          candidateHour = hour
          candidateDrawAt = drawAt
          isBeforeDraw = false
        }
      }

      if (candidateHour === null || candidateDrawAt === null) return false

      // Si ya paso la hora del sorteo pero aun no se ha terminado la primera carga de este juego
      // al abrir/recargar la pagina, esperamos a que termine la carga inicial para no dar falsos positivos.
      if (!isBeforeDraw && !hasLoadedInitialResults) {
        return false
      }

      return !hasGameResultForSlot(resultsByGame, gameId, candidateHour, minute)
    })
    .map(([gameId]) => gameId)
}

// Verifica si el juego seleccionado ya paso su hora de sorteo pero aun no ha recibido el resultado de ese sorteo.
const isGameMissingPreviousDrawResult = (gameId, nowMs, resultsByGame) => {
  if (!gameId) return false
  const minute = DRAW_MINUTE_BY_GAME[gameId]
  if (minute === undefined) return false

  const list = resultsByGame?.[gameId]
  if (!Array.isArray(list) || list.length === 0) return false

  const now = new Date(nowMs)
  let latestElapsedHour = null

  for (let hour = FIRST_DRAW_HOUR; hour <= LAST_DRAW_HOUR; hour += 1) {
    const drawAt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hour,
      minute,
      0,
      0,
    ).getTime()
    const elapsed = nowMs - drawAt

    if (elapsed >= 0 && elapsed <= POST_DRAW_WAIT_MAX_MS) {
      latestElapsedHour = hour
    }
  }

  if (latestElapsedHour === null) return false

  return !hasGameResultForSlot(resultsByGame, gameId, latestElapsedHour, minute)
}
const VIEW_MODES = {
  GAME: 'GAME',
  API_MONITOR: 'API_MONITOR',
}

export const VideoPlayer = ({
  game,
  latestResult,
  resultsByGame,
  loadingByGame = {},
  syncMeta,
  winnerEvent,
  games = [],
  currentGame,
  onSelectGame,
}) => {
  const [heroIndex, setHeroIndex] = useState(0)
  const [winnerVideoPlayback, setWinnerVideoPlayback] = useState(null)
  const [revealEvent, setRevealEvent] = useState(null)
  const handledWinnerEventRef = useRef(null)
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false)
  const [focusedMenuIndex, setFocusedMenuIndex] = useState(0)
  const [isSwitchingGame, setIsSwitchingGame] = useState(false)
  const [viewMode, setViewMode] = useState(VIEW_MODES.GAME)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const previousWaitingIdsRef = useRef([])
  const previousSelectedGameIdRef = useRef(null)
  const winnersScrollRef = useRef(null)
  const gameSelectorButtonRef = useRef(null)

  const visualGames = useGameVisuals(games)

  const animalitos = game?.animalitos || []
  const selectedGameId = currentGame && currentGame !== 'SIMULTANEOUS' ? currentGame : game?.id
  const selectedGame = useMemo(
    () => visualGames.find((item) => item.id === selectedGameId) || game,
    [game, selectedGameId, visualGames],
  )
  const nextDrawForSelectedGame = useMemo(
    () => getNextDrawTimestampForGame(selectedGame?.id, nowMs),
    [selectedGame?.id, nowMs],
  )
  const countdown = formatCountdown(Math.max(nextDrawForSelectedGame - nowMs, 0))
  const adRotationMs =
    typeof syncMeta.adRotationMs === 'number' && syncMeta.adRotationMs > 0
      ? syncMeta.adRotationMs
      : DEFAULT_AD_ROTATION_MS
  const winnerVideos = syncMeta.winnerVideosByGame?.[selectedGame?.id] || {}
  const heroSlides = useMemo(() => buildHeroSlides(selectedGame, syncMeta.ads), [selectedGame, syncMeta.ads])
  const activeHeroSlide = heroSlides.length > 0 ? heroSlides[heroIndex % heroSlides.length] : null
  const heroPalette = selectedGame?.palette || {
    primary: '#1c7d50',
    secondary: '#d7a72c',
    accent: '#0f6f42',
    surface: '#f8fbff',
    text: '#081016',
  }
  const isTrioActivo = selectedGame?.id === 'TRIO_ACTIVO'
  const heroBackground = HERO_BACKGROUNDS[selectedGame?.id] || DEFAULT_HERO_BACKGROUND
  const theme = GAME_THEMES[selectedGame?.id] || GAME_THEMES.LOTTO_ACTIVO

  useEffect(() => {
    document.body.style.backgroundImage = heroBackground
    document.body.style.backgroundColor = '#000000'
  }, [heroBackground])
  const countdownNumberColor = theme.accent
  const isLoadingResults =
    Boolean(loadingByGame[selectedGame?.id]) &&
    (!resultsByGame?.[selectedGame?.id] || resultsByGame[selectedGame.id].length === 0)

  const winnerFeed = useMemo(() => {
    const gameResults = resultsByGame?.[selectedGame?.id] || []
    const expectedMinute = DRAW_MINUTE_BY_GAME[selectedGame?.id]

    const validGameResults = gameResults.filter((entry) => {
      const animal = entry?.animal || entry
      const explicitTime = animal?.horario || entry?.horario
      if (!explicitTime || expectedMinute === undefined) return true
      const slotMinutes = parseSlotMinutes(explicitTime)
      if (slotMinutes === null) return true
      return Math.abs((slotMinutes % 60) - expectedMinute) <= 5
    })

    const sortedResults = [...validGameResults].sort((a, b) => {
      const animalA = a.animal || a
      const animalB = b.animal || b
      const timeA = a.drawnAt || animalA.drawnAt || animalA.horario || a.horario || ''
      const timeB = b.drawnAt || animalB.drawnAt || animalB.horario || b.horario || ''

      if (timeA && timeB) {
        if (timeA < timeB) return 1
        if (timeA > timeB) return -1
      }
      return 0
    })

    return sortedResults.map((entry) => {
      const animal = entry.animal || entry
      const horarioStr = animal.horario || entry.horario
      const drawnAtStr = entry.drawnAt || animal.drawnAt

      let formattedTime = ''
      if (horarioStr) {
        formattedTime = formatTo12HourAmPm(horarioStr)
      } else if (drawnAtStr) {
        const fromString = formatTo12HourAmPm(drawnAtStr)
        if (fromString && fromString !== String(drawnAtStr).trim()) {
          formattedTime = fromString
        } else {
          const d = new Date(drawnAtStr)
          if (!Number.isNaN(d.getTime())) {
            formattedTime = drawTimeFormat.format(d)
          }
        }
      }

      return {
        ...animal,
        time: formattedTime || '--:--',
      }
    })
  }, [resultsByGame, selectedGame])
  const gamePanoImage = selectedGame?.assets?.pano || PLAY_CLOTH_IMAGE

  const handleSelectGame = (gameId) => {
    if (!gameId) {
      setIsGameMenuOpen(false)
      return
    }

    if (gameId === selectedGameId) {
      setViewMode(VIEW_MODES.GAME)
      setIsGameMenuOpen(false)
      return
    }

    setViewMode(VIEW_MODES.GAME)
    setIsSwitchingGame(true)
    onSelectGame?.(gameId)
    setIsGameMenuOpen(false)
  }

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const waitingGameIds = useMemo(
    () => getWaitingGameIds(nowMs, resultsByGame),
    [nowMs, resultsByGame],
  )
  const isSelectedGameAwaitingPastDraw = useMemo(
    () => isGameMissingPreviousDrawResult(selectedGame?.id, nowMs, resultsByGame),
    [nowMs, resultsByGame, selectedGame?.id],
  )
  const waitingKey = waitingGameIds.join('|')
  const waitingGameNames = waitingGameIds
    .map((id) => visualGames.find((item) => item.id === id)?.name)
    .filter(Boolean)

  const previousResultCountByGameRef = useRef({})
  const initialLoadedByGameRef = useRef({})

  const triggerWinnerReveal = useCallback(
    (gameId, winner) => {
      if (!gameId || !winner) return
      const todayKey = new Date().toLocaleDateString('en-CA')
      const signature = `${todayKey}-${gameId}-${String(winner.number ?? '')}-${winner.horario || winner.drawnAt || ''}`
      if (handledWinnerEventRef.current === signature) return

      try {
        const seenRaw = sessionStorage.getItem('lotto_seen_winner_reveals')
        const seenList = seenRaw ? JSON.parse(seenRaw) : []
        if (Array.isArray(seenList) && seenList.includes(signature)) {
          handledWinnerEventRef.current = signature
          return
        }
        const nextSeen = [...(Array.isArray(seenList) ? seenList : []), signature].slice(-60)
        sessionStorage.setItem('lotto_seen_winner_reveals', JSON.stringify(nextSeen))
      } catch {
        // Ignorar errores de sessionStorage
      }

      handledWinnerEventRef.current = signature

      // Cambiamos de juego de forma instantanea (sin pantalla de "Cargando juego..." encima)
      if (gameId !== selectedGameId) {
        previousSelectedGameIdRef.current = gameId
        setIsSwitchingGame(false)
        setViewMode(VIEW_MODES.GAME)
        onSelectGame?.(gameId)
      }

      setRevealEvent({ key: signature, gameId, winner, startedAt: Date.now() })

      const eventGameVideos = syncMeta.winnerVideosByGame?.[gameId] || winnerVideos
      const src = resolveWinnerVideoSource(eventGameVideos, winner.number)
      if (!src) return

      setTimeout(() => {
        setWinnerVideoPlayback({
          ...buildWinnerMediaSource(src),
          key: `${Date.now()}-${winner.number ?? 'winner'}`,
          playCount: 1,
          status: 'enter',
        })
      }, REVEAL_TOTAL_MS)
    },
    [onSelectGame, selectedGameId, syncMeta.winnerVideosByGame, winnerVideos],
  )

  // Al entrar un juego en su ventana de 5 minutos, cambia a ese juego una sola vez.
  useEffect(() => {
    const previous = previousWaitingIdsRef.current
    previousWaitingIdsRef.current = waitingGameIds

    const entering = waitingGameIds.filter((id) => !previous.includes(id))
    if (entering.length === 0) return
    if (waitingGameIds.includes(selectedGameId) && previous.length === 0 && entering.includes(selectedGameId)) return

    const target = waitingGameIds.includes(selectedGameId) ? null : entering[0]
    if (target) handleSelectGame(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingKey])

  // Detector de nuevo resultado en vivo: ignora la primera carga (al abrir o recargar la pagina)
  // y solo dispara la animacion cuando un juego que ya habia cargado recibe un resultado adicional.
  useEffect(() => {
    if (!resultsByGame) return

    for (const [gameId, list] of Object.entries(resultsByGame)) {
      if (!Array.isArray(list)) continue

      const officialList = list.filter((entry) => {
        const animal = entry?.animal || entry
        return Boolean(animal?.horario || entry?.horario)
      })
      if (officialList.length === 0) {
        // Si el dia nuevo empezo sin resultados aun, reinicia el contador a 0 para animar el 1er sorteo del dia
        if (initialLoadedByGameRef.current[gameId]) {
          previousResultCountByGameRef.current[gameId] = 0
        }
        continue
      }

      const count = officialList.length

      // Si es la primera vez que llegan resultados de este juego tras cargar/recargar la pagina,
      // solo registramos los resultados existentes como ya vistos y NO disparamos animacion.
      if (!initialLoadedByGameRef.current[gameId]) {
        initialLoadedByGameRef.current[gameId] = true
        previousResultCountByGameRef.current[gameId] = count
        try {
          const todayKey = new Date().toLocaleDateString('en-CA')
          const newestEntry = officialList[0]
          const newest = newestEntry?.animal || newestEntry
          if (newest) {
            const sig = `${todayKey}-${gameId}-${String(newest.number ?? '')}-${newest.horario || newestEntry?.horario || ''}`
            const seenRaw = sessionStorage.getItem('lotto_seen_winner_reveals')
            const seenList = seenRaw ? JSON.parse(seenRaw) : []
            if (Array.isArray(seenList) && !seenList.includes(sig)) {
              sessionStorage.setItem(
                'lotto_seen_winner_reveals',
                JSON.stringify([...seenList, sig].slice(-60)),
              )
            }
          }
        } catch {
          // Ignorar errores de sessionStorage
        }
        continue
      }

      const prevCount = previousResultCountByGameRef.current[gameId] ?? count
      previousResultCountByGameRef.current[gameId] = count

      if (count > prevCount) {
        const newestEntry = officialList[0]
        const newest = newestEntry?.animal || newestEntry
        if (!newest) continue
        triggerWinnerReveal(gameId, {
          ...newest,
          horario: newest.horario || newestEntry?.horario,
        })
        break
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultsByGame])

  const handleOpenApiMonitor = () => {
    setViewMode(VIEW_MODES.API_MONITOR)
    setIsGameMenuOpen(false)
  }

  // Navegacion con control remoto Android TV / Google TV (D-Pad, OK/Enter, Atras, CH+/CH-)
  useEffect(() => {
    const totalMenuItems = visualGames.length + 1

    const openMenuAtActiveGame = () => {
      if (viewMode === VIEW_MODES.API_MONITOR) {
        setFocusedMenuIndex(0)
      } else {
        const idx = visualGames.findIndex((item) => item.id === selectedGame?.id)
        setFocusedMenuIndex(idx >= 0 ? idx + 1 : 1)
      }
      setIsGameMenuOpen(true)
    }

    const handleKeyDown = (event) => {
      const targetTag = event.target?.tagName
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
        return
      }

      const { key } = event

      if (isGameMenuOpen) {
        if (key === 'ArrowDown') {
          event.preventDefault()
          setFocusedMenuIndex((prev) => (prev + 1) % totalMenuItems)
          return
        }
        if (key === 'ArrowUp') {
          event.preventDefault()
          setFocusedMenuIndex((prev) => (prev - 1 + totalMenuItems) % totalMenuItems)
          return
        }
        if (key === 'Enter' || key === ' ' || key === 'Select') {
          event.preventDefault()
          if (focusedMenuIndex === 0) {
            handleOpenApiMonitor()
          } else {
            const chosen = visualGames[focusedMenuIndex - 1]
            if (chosen) handleSelectGame(chosen.id)
          }
          gameSelectorButtonRef.current?.focus()
          return
        }
        if (key === 'Escape' || key === 'Backspace' || key === 'GoBack' || key === 'BrowserBack' || key === 'ArrowLeft') {
          event.preventDefault()
          setIsGameMenuOpen(false)
          gameSelectorButtonRef.current?.focus()
          return
        }
        return
      }

      if (key === 'Escape' || key === 'Backspace' || key === 'GoBack' || key === 'BrowserBack') {
        if (viewMode === VIEW_MODES.API_MONITOR) {
          event.preventDefault()
          setViewMode(VIEW_MODES.GAME)
          return
        }
        if (revealEvent) {
          event.preventDefault()
          setRevealEvent(null)
          return
        }
        return
      }

      if (key === 'Enter' || key === 'Select') {
        if (viewMode === VIEW_MODES.API_MONITOR) return
        event.preventDefault()
        openMenuAtActiveGame()
        return
      }

      if (key === 'ArrowRight' || key === 'ChannelUp' || key === 'PageUp') {
        if (visualGames.length === 0) return
        event.preventDefault()
        const currentIndex = visualGames.findIndex((item) => item.id === selectedGame?.id)
        const nextGame = visualGames[(currentIndex + 1) % visualGames.length]
        if (nextGame) handleSelectGame(nextGame.id)
        return
      }

      if (key === 'ArrowLeft' || key === 'ChannelDown' || key === 'PageDown') {
        if (visualGames.length === 0) return
        event.preventDefault()
        const currentIndex = visualGames.findIndex((item) => item.id === selectedGame?.id)
        const prevIndex = currentIndex <= 0 ? visualGames.length - 1 : currentIndex - 1
        const prevGame = visualGames[prevIndex]
        if (prevGame) handleSelectGame(prevGame.id)
        return
      }

      if (key === 'ArrowDown' || key === 'ArrowUp') {
        const container = winnersScrollRef.current
        if (!container) return
        event.preventDefault()
        container.scrollBy({
          top: key === 'ArrowDown' ? 140 : -140,
          behavior: 'smooth',
        })
      }
    }

    // Hook usado por la app WebView de Android TV para saber si "Atras" fue consumido por la UI
    window.__LOTTO_TV_HANDLE_BACK__ = () => {
      if (isGameMenuOpen) {
        setIsGameMenuOpen(false)
        return true
      }
      if (viewMode === VIEW_MODES.API_MONITOR) {
        setViewMode(VIEW_MODES.GAME)
        return true
      }
      if (revealEvent) {
        setRevealEvent(null)
        return true
      }
      return false
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      delete window.__LOTTO_TV_HANDLE_BACK__
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGameMenuOpen, focusedMenuIndex, visualGames, selectedGame?.id, viewMode, revealEvent])

  useEffect(() => {
    if (heroSlides.length <= 1) return
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length)
    }, adRotationMs)
    return () => clearInterval(timer)
  }, [adRotationMs, heroSlides.length])

  useEffect(() => {
    setHeroIndex(0)
  }, [selectedGameId, heroSlides.length])

  useEffect(() => {
    if (!selectedGameId) return

    if (!previousSelectedGameIdRef.current) {
      previousSelectedGameIdRef.current = selectedGameId
      return
    }

    if (previousSelectedGameIdRef.current === selectedGameId) return

    previousSelectedGameIdRef.current = selectedGameId
    setIsSwitchingGame(true)

    const timer = setTimeout(() => {
      setIsSwitchingGame(false)
    }, GAME_SWITCH_LOADING_MS)

    return () => clearTimeout(timer)
  }, [selectedGameId])

  useEffect(() => {
    if (!FORCE_WINNER_MODAL_FOR_EDIT || winnerVideoPlayback) return

    const firstVideoSrc = resolveFirstWinnerVideoSource(winnerVideos)
    if (!firstVideoSrc) return

    setWinnerVideoPlayback({
      ...buildWinnerMediaSource(firstVideoSrc),
      key: 'forced-preview-winner-video',
      playCount: 1,
      status: 'open',
    })
  }, [winnerVideoPlayback, winnerVideos])

  useEffect(() => {
    if (FORCE_WINNER_MODAL_FOR_EDIT) return
    if (!winnerEvent || winnerEvent.type !== 'winner') return
    triggerWinnerReveal(winnerEvent.gameId, winnerEvent.winner)
  }, [winnerEvent, triggerWinnerReveal])

  const revealGame = useMemo(
    () => visualGames.find((item) => item.id === revealEvent?.gameId) || selectedGame,
    [revealEvent?.gameId, selectedGame, visualGames],
  )
  const getRevealImageSources = useCallback(
    (number, name) => resolveWinnerAnimalImageSources(revealGame, number, name),
    [revealGame],
  )
  const handleRevealDone = useCallback(() => setRevealEvent(null), [])

  // Respaldo de seguridad: la animacion de resultado nunca dura puesta mas de 7 minutos.
  useEffect(() => {
    if (!revealEvent) return
    const timer = setTimeout(() => {
      setRevealEvent(null)
    }, REVEAL_TOTAL_MS)
    return () => clearTimeout(timer)
  }, [revealEvent?.key])

  useEffect(() => {
    if (!winnerVideoPlayback || winnerVideoPlayback.status !== 'enter') return

    const timer = setTimeout(() => {
      setWinnerVideoPlayback((current) => {
        if (!current || current.status !== 'enter') return current
        return {
          ...current,
          status: 'open',
        }
      })
    }, 20)

    return () => clearTimeout(timer)
  }, [winnerVideoPlayback])

  useEffect(() => {
    if (!winnerVideoPlayback || winnerVideoPlayback.status !== 'exit') return

    const timer = setTimeout(() => {
      setWinnerVideoPlayback((current) => (current?.status === 'exit' ? null : current))
    }, WINNER_MODAL_ANIMATION_MS)

    return () => clearTimeout(timer)
  }, [winnerVideoPlayback])

  const handleWinnerVideoError = () => {
    setWinnerVideoPlayback((current) => {
      if (!current) return null
      if (FORCE_WINNER_MODAL_FOR_EDIT && current.key === 'forced-preview-winner-video') {
        return current
      }
      return {
        ...current,
        status: 'exit',
      }
    })
  }

  const handleWinnerVideoEnded = () => {
    setWinnerVideoPlayback((current) => {
      if (!current || current.kind !== 'video') return null
      if (FORCE_WINNER_MODAL_FOR_EDIT && current.key === 'forced-preview-winner-video') {
        return current
      }
      if (current.playCount >= WINNER_MEDIA_REPEAT_COUNT) {
        return {
          ...current,
          status: 'exit',
        }
      }

      return {
        ...current,
        playCount: current.playCount + 1,
        key: `${current.key}-loop-${current.playCount + 1}`,
      }
    })
  }

  useEffect(() => {
    if (!activeHeroSlide?.image) return

    const preload = new Image()
    preload.src = encodeURI(activeHeroSlide.image)
  }, [activeHeroSlide])

  const paddedCountdown = countdown.split(':')
  const winnerModalClassName = winnerVideoPlayback?.status === 'open'
    ? 'scale-100 opacity-100 rotate-0'
    : winnerVideoPlayback?.status === 'exit'
      ? 'scale-50 opacity-0 rotate-[-4deg]'
      : 'scale-50 opacity-0 rotate-[4deg]'

  return (
    <Panel className="h-full w-full overflow-hidden !rounded-none !border-0 !bg-transparent !shadow-none">
      <div className="relative flex h-full min-h-0 flex-col overflow-hidden text-white" style={{ backgroundImage: heroBackground }}>
        {isSwitchingGame && !revealEvent ? (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/60 backdrop-blur-[2px]">
            <span
              className="h-12 w-12 animate-spin rounded-full border-4 border-t-transparent"
              style={{ borderColor: `${heroPalette.primary}66`, borderTopColor: 'transparent' }}
            />
            <p className="font-heading text-xs uppercase tracking-[0.2em] text-white">Cargando juego...</p>
          </div>
        ) : null}

        <header
          className="border-b px-2"
          style={{ background: theme.header, borderColor: theme.border }}
        >
          <div className="flex flex-nowrap items-center justify-between gap-3">
            <div className="relative w-[304px] shrink-0">
              <button
                ref={gameSelectorButtonRef}
                type="button"
                onClick={() => {
                  const idx = visualGames.findIndex((item) => item.id === selectedGame?.id)
                  setFocusedMenuIndex(idx >= 0 ? idx + 1 : 1)
                  setIsGameMenuOpen((prev) => !prev)
                }}
                className="tv-focusable my-1 inline-flex w-full items-center gap-2 rounded-md border px-2 py-2 font-heading text-[18px] uppercase transition bg-white/10"
                style={{
                  borderColor: '#7e7e7e59',
                  color: '#ffffff',
                  boxShadow: `0 12px 24px ${heroPalette.primary}1f`,
                }}
              >
                {selectedGame?.logo ? (
                  <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center">
                    <img
                      src={selectedGame.logo}
                      alt={`Logo ${selectedGame?.name || 'Lotto Activo'}`}
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate text-left text-white">
                  {viewMode === VIEW_MODES.API_MONITOR ? 'Monitor API' : selectedGame?.name || 'Lotto Activo'}
                </span>
              </button>

              {isGameMenuOpen ? (
                <div className="absolute z-30 mt-2 min-w-[280px] rounded-md border border-[#c9d2de] bg-white p-1.5 shadow-[0_12px_28px_rgba(15,28,45,0.28)]">
                  <button
                    type="button"
                    onClick={handleOpenApiMonitor}
                    className={`mb-1 w-full rounded-lg border px-3 py-2 text-left text-sm font-semibold uppercase tracking-[0.12em] transition ${focusedMenuIndex === 0 ? 'ring-4 ring-[#f5c542] scale-[1.01]' : ''
                      } ${viewMode === VIEW_MODES.API_MONITOR
                        ? 'border-[#1f7b5c] bg-[#e2f3ec] text-[#1f6d52]'
                        : 'border-[#d2d8e1] bg-[#f7f8fb] text-[#334a62] hover:border-[#96b8a8]'
                      }`}
                  >
                    Monitor API
                  </button>

                  {visualGames.map((item, idx) => (
                    <GameSelectorButton
                      key={`selector-${item.id}`}
                      game={item}
                      active={item.id === selectedGame?.id}
                      compact
                      className={focusedMenuIndex === idx + 1 ? 'ring-4 ring-[#f5c542] scale-[1.01]' : ''}
                      onClick={() => handleSelectGame(item.id)}
                    />
                  ))}
                </div>
              ) : null}
            </div>

            {waitingGameIds.length > 0 ? (
              <div
                className="waiting-badge flex items-center gap-2 rounded-full border px-4 py-1.5"
                style={{ background: theme.card, borderColor: theme.accent, color: theme.accent }}
              >
                <span className="flex items-end gap-[3px]" aria-hidden="true">
                  <span className="waiting-dot" style={{ background: theme.accent }} />
                  <span className="waiting-dot" style={{ background: theme.accent, animationDelay: '0.15s' }} />
                  <span className="waiting-dot" style={{ background: theme.accent, animationDelay: '0.3s' }} />
                </span>
                <span className="waiting-text font-heading text-sm uppercase tracking-[0.14em]">
                  Esperando resultado
                </span>
                <span className="inline text-xs font-semibold uppercase tracking-[0.1em] text-white/80">
                  {waitingGameNames.join(' · ')}
                </span>
              </div>
            ) : null}

            <div className="text-right">
              <p className="font-heading text-xs uppercase tracking-[0.22em] text-white/80">
                Siguiente sorteo
              </p>
              {isSelectedGameAwaitingPastDraw ? (
                <div
                  className="mt-1 flex items-center gap-2 rounded-md border px-3.5 py-2.5"
                  style={{ background: theme.card, borderColor: theme.accent, color: theme.accent }}
                >
                  <span className="flex items-end gap-[3px]" aria-hidden="true">
                    <span className="waiting-dot" style={{ background: theme.accent }} />
                    <span className="waiting-dot" style={{ background: theme.accent, animationDelay: '0.15s' }} />
                    <span className="waiting-dot" style={{ background: theme.accent, animationDelay: '0.3s' }} />
                  </span>
                  <span className="font-heading text-base uppercase leading-none tracking-[0.12em] md:text-lg">
                    Esperando resultados
                  </span>
                </div>
              ) : (
                <div className="mt-1 flex items-center rounded-md border border-white/20 bg-white/10 px-3 py-1.5">
                  {paddedCountdown.map((chunk, index) => (
                    <div key={`clock-${chunk}-${index}`} className="flex items-center">
                      {index > 0 && (
                        <span className="px-0.5 font-heading text-4xl" style={{ color: countdownNumberColor }}>
                          :
                        </span>
                      )}
                      <span className="font-heading text-4xl leading-none" style={{ color: countdownNumberColor }}>
                        {chunk}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </header>

        {viewMode === VIEW_MODES.API_MONITOR ? (
          <ApiMonitorView />
        ) : (
          <div
            className={`grid min-h-0 flex-1 gap-0 ${isTrioActivo
              ? 'grid-cols-[320px_1fr]'
              : 'grid-cols-[320px_1fr_240px]'
              }`}
          >
            <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r" style={{ background: theme.sidebar, borderColor: theme.border }}>
              <div className="border-b px-3 py-3" style={{ borderColor: theme.border }}>
                <p className="font-heading text-2xl uppercase tracking-[0.12em]" style={{ color: theme.accent }}>Ganadores</p>
              </div>

              <div
                ref={winnersScrollRef}
                className="game-themed-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-2 py-3"
                style={{
                  '--scroll-track': theme.scrollTrack,
                  '--scroll-thumb': theme.scrollThumb,
                  '--scroll-thumb-hover': theme.scrollThumbHover,
                  '--scroll-border': theme.scrollBorder,
                }}
              >
                {isLoadingResults || winnerFeed.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed px-3 py-6 text-center"
                    style={{ background: theme.card, borderColor: theme.border }}
                  >
                    <span
                      className="h-6 w-6 animate-spin rounded-full border-2 border-t-transparent"
                      style={{ borderColor: heroPalette.primary, borderTopColor: 'transparent' }}
                    />
                    <p className="font-heading text-xs uppercase tracking-[0.12em] text-white/80">
                      Cargando resultados...
                    </p>
                  </div>
                ) : (
                  winnerFeed.map((item, index) => {
                    const winnerImageSources = resolveWinnerAnimalImageSources(selectedGame, item.number, item.name)
                    const winnerImageSource = winnerImageSources[0]
                    const winnerNumberLabel = String(item.number).padStart(
                      selectedGame?.assets?.animalitoDigits || 2,
                      '0',
                    )
                    const itemKey = `winner-${selectedGame?.id || 'game'}-${item.number}-${item.time}-${index}`

                    if (isTrioActivo) {
                      const cleanTriple = winnerNumberLabel.replace(/\D/g, '').padStart(3, '0').slice(-3)
                      const trioDigits = [
                        Number(cleanTriple[0]) || 0,
                        Number(cleanTriple[1]) || 0,
                        Number(cleanTriple[2]) || 0,
                      ]

                      return (
                        <button
                          key={itemKey}
                          type="button"
                          onClick={() => handleSelectGame(currentGame || game?.id)}
                          className={`w-full rounded-md border px-2.5 py-2 text-left transition ${index === 0
                            ? 'border-[#f5c542] bg-white/20 shadow-[0_0_18px_rgba(245,197,66,0.22)]'
                            : 'border-white/20 bg-white/10'
                            }`}
                        >
                          <div className="flex items-center gap-2.5">
                            {/* Mini rodillo 3D con los 3 animalitos (0-9) de Lotto Activo */}
                            <div className="relative flex shrink-0 items-center">
                              <span
                                className="h-16 w-2 shrink-0 rounded-l-lg border border-[#fef08a]"
                                style={{
                                  background:
                                    'linear-gradient(180deg, #78350f 0%, #f59e0b 20%, #fef08a 50%, #d97706 80%, #451a03 100%)',
                                }}
                              />
                              <div
                                className="relative grid h-16 w-[162px] grid-cols-3 overflow-hidden border-y-2 border-[#fbbf24] shadow-md"
                                style={{
                                  background:
                                    'linear-gradient(180deg, #050505 0%, #1c1c1c 22%, #262626 50%, #171717 78%, #040404 100%)',
                                }}
                              >
                                <div
                                  className="pointer-events-none absolute inset-0 z-10"
                                  style={{
                                    background:
                                      'linear-gradient(180deg, rgba(0,0,0,0.65) 0%, rgba(255,255,255,0.06) 24%, rgba(253,224,71,0.08) 50%, rgba(255,255,255,0.04) 76%, rgba(0,0,0,0.7) 100%)',
                                  }}
                                />
                                {trioDigits.map((digit, colIdx) => (
                                  <div
                                    key={`${itemKey}-d-${colIdx}`}
                                    className="relative flex h-full items-center justify-center p-0.5"
                                    style={{
                                      borderRight: colIdx < 2 ? '2px solid #d97706' : 'none',
                                    }}
                                  >
                                    <img
                                      src={`/mock-api/games/lotto-activo/animalitos/${digit}.png`}
                                      alt={`Dígito ${digit}`}
                                      className="h-[54px] w-[54px] object-contain"
                                      loading="lazy"
                                    />
                                  </div>
                                ))}
                              </div>
                              <span
                                className="h-16 w-2 shrink-0 rounded-r-lg border border-[#fef08a]"
                                style={{
                                  background:
                                    'linear-gradient(180deg, #78350f 0%, #f59e0b 20%, #fef08a 50%, #d97706 80%, #451a03 100%)',
                                }}
                              />
                            </div>

                            {/* Numero triple en placa dorada y hora AM/PM */}
                            <div className="min-w-0 flex-1 text-right">
                              <span className="inline-flex items-center justify-center rounded-lg border border-[#fde047]/80 bg-black/75 px-2.5 py-1 font-heading text-2xl leading-none tracking-[0.14em] text-[#fde047] shadow-[0_0_12px_rgba(245,197,66,0.3)]">
                                {cleanTriple}
                              </span>
                              <p className="mt-1.5 font-heading text-sm text-white/75">{item.time}</p>
                            </div>
                          </div>
                        </button>
                      )
                    }

                    return (
                      <button
                        key={itemKey}
                        type="button"
                        onClick={() => handleSelectGame(currentGame || game?.id)}
                        className={`w-full rounded-md border px-2 py-2 text-left transition ${index === 0
                          ? 'border-[#f5c542] bg-white/20'
                          : 'border-white/20 bg-white/10'
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="relative inline-flex h-20 w-20 shrink-0 items-center justify-center">
                            {winnerImageSource ? (
                              <img
                                key={`img-${itemKey}-${winnerImageSource}`}
                                src={winnerImageSource}
                                alt={item.name || `Ganador ${winnerNumberLabel}`}
                                className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_0_6px_rgba(245,197,66,0.9)] drop-shadow-[0_0_14px_rgba(245,197,66,0.55)]"
                                data-fallback-index="0"
                                loading="lazy"
                                onError={(event) => {
                                  const currentIndex = Number(event.currentTarget.dataset.fallbackIndex || '0')
                                  const nextIndex = currentIndex + 1
                                  const nextSource = winnerImageSources[nextIndex]

                                  if (nextSource) {
                                    event.currentTarget.dataset.fallbackIndex = String(nextIndex)
                                    event.currentTarget.src = nextSource
                                    return
                                  }

                                  event.currentTarget.style.display = 'none'
                                }}
                              />
                            ) : null}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <div className="flex min-w-0 items-center gap-1">
                                <p
                                  className="max-w-[15rem] truncate font-heading text-2xl uppercase leading-none text-white"
                                  title={isTrioActivo ? winnerNumberLabel : item.name}
                                >
                                  {isTrioActivo ? winnerNumberLabel : item.name}
                                </p>
                                {!isTrioActivo ? (
                                  <span
                                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md font-heading text-lg leading-none text-white"
                                    style={{ backgroundColor: heroPalette.primary }}
                                  >
                                    {winnerNumberLabel}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <p className="mt-1 font-heading text-base text-white/65">{item.time}</p>
                          </div>
                        </div>
                      </button>
                    )
                  }))}
              </div>

              <div className="shrink-0 border-t px-3 py-4" style={{ borderColor: theme.border }}>
                <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: theme.accent }}>
                  Servidor activo
                </p>
              </div>
            </aside>

            <main className="flex min-h-0 min-w-0 flex-col overflow-hidden">
              <section className="relative min-h-[300px] flex-1 overflow-hidden">
                {heroSlides.length > 0 && heroSlides[0].type === 'ad' ? (
                  <AdBannerCarousel
                    slides={heroSlides}
                    selectedGameId={selectedGame?.id}
                    accentColor={theme.accent}
                    backgroundImage={heroBackground}
                    minDurationMs={syncMeta.adMinDurationMs}
                    maxDurationMs={syncMeta.adMaxDurationMs}
                    paused={Boolean(revealEvent)}
                  />
                ) : activeHeroSlide ? (
                  <div className="absolute inset-0 flex items-center justify-center" style={{ backgroundImage: heroBackground }}>
                    {activeHeroSlide.type === 'ad' ? (
                      <img
                        src={activeHeroSlide.image}
                        alt={activeHeroSlide.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : activeHeroSlide.type === 'ruleta' ? (
                      <div className="relative h-[92%] w-[96%] overflow-hidden rounded-[28px] border border-[#d7dce4] bg-white shadow-[0_20px_60px_rgba(3,8,20,0.24)]">
                        <div
                          className="absolute inset-0 bg-white"
                          style={{ backgroundImage: 'none' }}
                        />
                        <div className="relative z-10 flex h-full w-full items-center justify-center p-4">
                          <img
                            src={activeHeroSlide.image}
                            alt={activeHeroSlide.title}
                            className="h-full w-full object-contain"
                            loading="lazy"
                          />
                        </div>
                      </div>
                    ) : (
                      <div
                        className="relative h-[92%] w-[96%] overflow-hidden rounded-[28px] border border-white/20 bg-black shadow-[0_28px_80px_rgba(3,8,20,0.62)]"
                        style={{
                          boxShadow: `0 28px 80px ${heroPalette.primary}33`,
                        }}
                      >
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${heroPalette.primary}22 0%, ${heroPalette.secondary}12 100%), url("${activeHeroSlide.image}")`,
                            backgroundPosition: 'center',
                            backgroundRepeat: 'no-repeat',
                            backgroundSize: 'cover, contain',
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/35" />
                        <div className="relative z-10 flex h-full flex-col">
                          <div className="flex items-center justify-between gap-3 px-4 py-3 text-white/90">
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/70">
                                {activeHeroSlide.title}
                              </p>
                              <p className="font-heading text-lg uppercase text-white">{selectedGame?.name}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: heroPalette.primary }} />
                              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: heroPalette.secondary }} />
                              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: heroPalette.accent }} />
                            </div>
                          </div>

                          <div className="flex flex-1 items-center justify-center px-4 pb-4">
                            <img
                              src={activeHeroSlide.image}
                              alt={activeHeroSlide.title}
                              className="max-h-full max-w-full rounded-2xl border border-white/10 bg-black/10 object-contain shadow-2xl h-[88%]"
                              loading="lazy"
                            />
                          </div>

                          {activeHeroSlide.type === 'tabloide' ? (
                            <div className="border-t border-white/10 bg-black/35 px-4 py-3 text-white/90 backdrop-blur-sm">
                              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">
                                Tabloide activo
                              </p>
                              <p className="mt-1 text-sm text-white/85">
                                Se muestra dentro de la sección de publicidad intercalada.
                              </p>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="absolute inset-0" style={{ backgroundImage: heroBackground }} />
                )}

                {revealEvent ? (
                  <ResultRevealOverlay
                    key={revealEvent.key}
                    winner={revealEvent.winner}
                    game={visualGames.find((item) => item.id === revealEvent.gameId) || selectedGame}
                    theme={GAME_THEMES[revealEvent.gameId] || theme}
                    digits={(visualGames.find((item) => item.id === revealEvent.gameId) || selectedGame)?.assets?.animalitoDigits || 2}
                    getImageSources={getRevealImageSources}
                    onDone={handleRevealDone}
                  />
                ) : null}

                {winnerVideoPlayback ? (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0b1220]/45 backdrop-blur-[2px]">
                    <div
                      className={`relative h-[94%] w-[30%] overflow-hidden rounded-[28px] border border-white/20 bg-black shadow-[0_28px_80px_rgba(3,8,20,0.62)] transition-all duration-300 ease-out ${winnerModalClassName}`}
                    >
                      <video
                        key={winnerVideoPlayback.key}
                        src={winnerVideoPlayback.src}
                        className="winner-video-el pointer-events-none h-full w-full object-contain"
                        autoPlay
                        muted
                        playsInline
                        controls={false}
                        tabIndex={-1}
                        disablePictureInPicture
                        controlsList="nodownload noplaybackrate noremoteplayback"
                        onEnded={handleWinnerVideoEnded}
                        onError={handleWinnerVideoError}
                      />
                    </div>
                  </div>
                ) : null}
              </section>
            </main>

            {!isTrioActivo ? (
              <aside
                className="flex min-h-0 min-w-0 flex-col overflow-hidden border-l"
                style={{ background: theme.sidebar, borderColor: theme.border }}
              >
                <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-0.5">
                  <img
                    src={gamePanoImage}
                    alt={`Paño de jugadas ${selectedGame?.name || 'Lotto Activo'}`}
                    className="block h-full w-full object-fill"
                    loading="lazy"
                  />
                </div>
              </aside>
            ) : null}
          </div>
        )}
      </div>
    </Panel>
  )
}