import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { fetchGameResultsByDate } from '@/features/games/services/gameCatalog'
import { resolveWinnerAnimalImageSources } from '@/features/games/utils/animalImages'
import { AdBannerCarousel } from '@/features/streaming/components/AdBannerCarousel'

const GAME_BRAND = {
  LOTTO_ACTIVO: {
    label: 'Lotto Activo',
    accent: '#0b7a40',
    softBg: '#ecfdf3',
    border: '#a7f3d0',
    text: '#065f46',
  },
  LOTTO_INTER: {
    label: 'Lotto Internacional',
    accent: '#dc2626',
    softBg: '#fef2f2',
    border: '#fecaca',
    text: '#991b1b',
  },
  PATRONUS: {
    label: 'El Patronus',
    accent: '#7e22ce',
    softBg: '#faf5ff',
    border: '#e9d5ff',
    text: '#6b21a8',
  },
  TRIO_ACTIVO: {
    label: 'Trío Activo',
    accent: '#d97706',
    softBg: '#fffbeb',
    border: '#fde68a',
    text: '#92400e',
  },
}

const drawTimeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
})

const getLocalDateInputValue = (offsetDays = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const formatCountdown = (ms) => {
  const totalSeconds = Math.max(Math.floor(ms / 1000), 0)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

const formatDrawTime = (entry) => {
  if (entry?.animal?.horario) {
    return String(entry.animal.horario).trim()
  }
  if (!entry?.drawnAt) return '--:--'
  const date = new Date(entry.drawnAt)
  if (Number.isNaN(date.getTime())) return '--:--'
  return drawTimeFormatter.format(date)
}

const getPeriodFromTime = (timeLabel = '') => {
  const upper = String(timeLabel).toUpperCase()
  if (upper.includes('AM')) return 'AM'
  if (upper.includes('PM')) return 'PM'
  return 'OTHER'
}

const formatResultNumber = (game, rawNumber) => {
  const digits = game?.assets?.animalitoDigits || 2
  const str = String(rawNumber ?? '')
  if (str === '00') return '00'
  return str.padStart(digits, '0')
}

const AnimalImageWithFallback = ({ sources = [], alt, className = '' }) => {
  const primary = sources[0] || ''
  if (!primary) return null

  return (
    <img
      key={primary}
      src={primary}
      alt={alt}
      data-fallback-index="0"
      loading="lazy"
      className={className}
      onError={(event) => {
        const currentIdx = Number(event.currentTarget.dataset.fallbackIndex || '0')
        const nextIdx = currentIdx + 1
        const nextSrc = sources[nextIdx]
        if (nextSrc) {
          event.currentTarget.dataset.fallbackIndex = String(nextIdx)
          event.currentTarget.src = nextSrc
          return
        }
        event.currentTarget.style.display = 'none'
      }}
    />
  )
}

export const LandingPage = ({
  games = [],
  resultsByGame = {},
  loadingByGame = {},
  syncMeta,
  onNavigateTv,
}) => {
  const todayDate = useMemo(() => getLocalDateInputValue(0), [])
  const yesterdayDate = useMemo(() => getLocalDateInputValue(-1), [])

  const [selectedGameFilter, setSelectedGameFilter] = useState('ALL')
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateInputValue(0))
  const [historicalResultsByGame, setHistoricalResultsByGame] = useState({})
  const [loadingHistorical, setLoadingHistorical] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [periodFilter, setPeriodFilter] = useState('ALL')
  const [sortOrder, setSortOrder] = useState('RECENT')
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!selectedDate || selectedDate === todayDate || games.length === 0) {
      setLoadingHistorical(false)
      return
    }

    let cancelled = false
    setLoadingHistorical(true)

    Promise.all(
      games.map(async (game) => {
        const list = await fetchGameResultsByDate(game.id, selectedDate)
        return [
          game.id,
          list.map((animal) => ({
            animal,
            drawnAt:
              animal?.drawnAt ||
              (animal?.horario && animal?.fecha ? `${animal.fecha}T${animal.horario}` : null) ||
              animal?.horario ||
              selectedDate,
          })),
        ]
      }),
    )
      .then((entries) => {
        if (cancelled) return
        setHistoricalResultsByGame(Object.fromEntries(entries))
      })
      .finally(() => {
        if (!cancelled) setLoadingHistorical(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedDate, todayDate, games])

  const gamesById = useMemo(
    () =>
      games.reduce((acc, g) => {
        acc[g.id] = g
        return acc
      }, {}),
    [games],
  )

  const spotlightGame = useMemo(() => {
    if (selectedGameFilter !== 'ALL' && gamesById[selectedGameFilter]) {
      return gamesById[selectedGameFilter]
    }
    return games[0] || null
  }, [selectedGameFilter, gamesById, games])

  const spotlightLatest = useMemo(() => {
    if (!spotlightGame) return null
    return resultsByGame[spotlightGame.id]?.[0] || null
  }, [spotlightGame, resultsByGame])

  const adSlides = useMemo(
    () =>
      (Array.isArray(syncMeta?.ads) ? syncMeta.ads : [])
        .filter((ad) => ad?.image || ad?.video)
        .map((ad) => ({
          id: ad.id || ad.title || ad.video || ad.image,
          title: ad.title || 'Publicidad',
          gameId: ad.gameId || null,
          image: ad.image || null,
          video: ad.video || null,
        })),
    [syncMeta?.ads],
  )

  const activeResultsSource = selectedDate === todayDate ? resultsByGame : historicalResultsByGame

  const normalizedResults = useMemo(() => {
    const targetGames =
      selectedGameFilter === 'ALL'
        ? games
        : games.filter((g) => g.id === selectedGameFilter)

    const items = []
    targetGames.forEach((game) => {
      const list = Array.isArray(activeResultsSource[game.id]) ? activeResultsSource[game.id] : []
      list.forEach((entry, index) => {
        const animal = entry?.animal
        if (!animal) return
        const formattedTime = formatDrawTime(entry)
        const formattedNum = formatResultNumber(game, animal.number)
        const period = getPeriodFromTime(formattedTime)
        const drawnTimestamp = entry?.drawnAt ? new Date(entry.drawnAt).getTime() : 0

        items.push({
          key: `${selectedDate}-${game.id}-${formattedNum}-${formattedTime}-${index}`,
          game,
          brand: GAME_BRAND[game.id] || GAME_BRAND.LOTTO_ACTIVO,
          animal,
          numberLabel: formattedNum,
          timeLabel: formattedTime,
          period,
          isLatest: index === 0 && selectedDate === todayDate,
          drawnTimestamp: Number.isNaN(drawnTimestamp) ? 0 : drawnTimestamp,
          imageSources:
            game.id === 'TRIO_ACTIVO'
              ? []
              : resolveWinnerAnimalImageSources(game, animal.number, animal.name),
        })
      })
    })

    const query = searchQuery.trim().toLowerCase()
    const filtered = items.filter((item) => {
      if (periodFilter !== 'ALL' && item.period !== periodFilter) {
        return false
      }
      if (!query) return true
      const nameMatch = String(item.animal?.name || '')
        .toLowerCase()
        .includes(query)
      const numMatch = item.numberLabel.toLowerCase().includes(query)
      const gameMatch = item.brand.label.toLowerCase().includes(query)
      return nameMatch || numMatch || gameMatch
    })

    if (sortOrder === 'OLDEST') {
      return [...filtered].sort((a, b) => a.drawnTimestamp - b.drawnTimestamp)
    }
    if (sortOrder === 'NUMBER') {
      return [...filtered].sort((a, b) => Number(a.numberLabel) - Number(b.numberLabel))
    }
    return [...filtered].sort((a, b) => b.drawnTimestamp - a.drawnTimestamp)
  }, [games, activeResultsSource, selectedDate, todayDate, selectedGameFilter, searchQuery, periodFilter, sortOrder])

  const isAnyLoading = useMemo(
    () => loadingHistorical || games.some((g) => loadingByGame[g.id]),
    [loadingHistorical, games, loadingByGame],
  )

  const countdownMs = useMemo(() => {
    if (!syncMeta?.nextDrawAt) return syncMeta?.remainingMs || 0
    return Math.max(syncMeta.nextDrawAt - nowMs, 0)
  }, [syncMeta?.nextDrawAt, syncMeta?.remainingMs, nowMs])

  const hasActiveFilters =
    selectedGameFilter !== 'ALL' ||
    selectedDate !== todayDate ||
    searchQuery.trim() !== '' ||
    periodFilter !== 'ALL' ||
    sortOrder !== 'RECENT'

  const spotlightBrand = GAME_BRAND[spotlightGame?.id] || GAME_BRAND.LOTTO_ACTIVO

  return (
    <div className="h-screen w-full overflow-y-auto overflow-x-hidden bg-white text-slate-900">
      {/* Barra de navegacion superior */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            {spotlightGame?.assets?.logo ? (
              <img
                src={spotlightGame.assets.logo}
                alt={spotlightGame.name}
                className="h-10 w-10 rounded-full border border-slate-200 bg-white object-contain p-0.5 shadow-sm"
              />
            ) : null}
            <div>
              <span className="font-heading text-lg font-extrabold tracking-tight text-slate-900">
                Lotto Activo
              </span>
              <p className="text-xs text-slate-500">
                Resultados oficiales, horarios y sorteos por fecha
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Próximo sorteo
              </span>
              <span className="font-heading text-sm font-bold tabular-nums text-slate-900">
                {formatCountdown(countdownMs)}
              </span>
            </div>

            <button
              type="button"
              onClick={onNavigateTv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              Pantalla TV
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 lg:py-8">
        {/* Hero Section: Banner publicitario + Ultimo Resultado destacado */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-8"
          >
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-lg">
              <AdBannerCarousel
                slides={adSlides}
                selectedGameId={spotlightGame?.id}
                accentColor={spotlightBrand.accent}
                minDurationMs={syncMeta?.adMinDurationMs || 8000}
                maxDurationMs={syncMeta?.adMaxDurationMs || 15000}
              />
              <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Publicidad Oficial
              </div>
            </div>
          </motion.div>

          {/* Tarjeta destacada del ultimo ganador */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  <span
                    className="h-2 w-2 rounded-sm"
                    style={{ backgroundColor: spotlightBrand.accent }}
                  />
                  {spotlightBrand.label}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Último resultado
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${spotlightGame?.id}-${spotlightLatest?.animal?.number ?? 'empty'}`}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.25 }}
                  className="mt-5 flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-6 text-center"
                >
                  {spotlightLatest?.animal ? (
                    <>
                      {spotlightGame?.id === 'TRIO_ACTIVO' ? (
                        <div
                          className="flex h-28 w-44 items-center justify-center rounded-2xl font-heading text-5xl font-extrabold tracking-[0.2em] text-white shadow-md"
                          style={{ backgroundColor: spotlightBrand.accent }}
                        >
                          {formatResultNumber(spotlightGame, spotlightLatest.animal.number)}
                        </div>
                      ) : (
                        <div className="relative flex h-32 w-32 items-center justify-center">
                          <AnimalImageWithFallback
                            sources={resolveWinnerAnimalImageSources(
                              spotlightGame,
                              spotlightLatest.animal.number,
                              spotlightLatest.animal.name,
                            )}
                            alt={spotlightLatest.animal.name}
                            className="h-full w-full object-contain drop-shadow-md"
                          />
                        </div>
                      )}

                      <div className="mt-4 flex items-center gap-2.5">
                        <span
                          className="inline-flex h-10 min-w-[2.75rem] items-center justify-center rounded-xl px-3 font-heading text-xl font-extrabold text-white shadow-sm"
                          style={{ backgroundColor: spotlightBrand.accent }}
                        >
                          {formatResultNumber(spotlightGame, spotlightLatest.animal.number)}
                        </span>
                        <span className="font-heading text-2xl font-extrabold uppercase tracking-tight text-slate-900">
                          {spotlightGame?.id === 'TRIO_ACTIVO'
                            ? 'TRIPLE'
                            : spotlightLatest.animal.name}
                        </span>
                      </div>

                      <p className="mt-2 text-sm font-medium text-slate-500">
                        Sorteo de las <span className="font-semibold text-slate-800">{formatDrawTime(spotlightLatest)}</span>
                      </p>
                    </>
                  ) : (
                    <div className="py-8 text-sm text-slate-500">
                      {isAnyLoading ? 'Cargando resultados...' : 'Esperando sorteo de hoy...'}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Selector rapido de juego en la card hero */}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Cambiar juego destacado
              </p>
              <div className="grid grid-cols-4 gap-2">
                {games.map((g) => {
                  const brand = GAME_BRAND[g.id] || GAME_BRAND.LOTTO_ACTIVO
                  const isActive = spotlightGame?.id === g.id
                  return (
                    <button
                      key={`hero-pick-${g.id}`}
                      type="button"
                      onClick={() => setSelectedGameFilter(g.id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition ${
                        isActive
                          ? 'border-slate-900 bg-slate-50 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                      title={brand.label}
                    >
                      {g.assets?.logo ? (
                        <img
                          src={g.assets.logo}
                          alt={brand.label}
                          className="h-8 w-8 object-contain"
                        />
                      ) : null}
                      <span className="w-full truncate text-center text-[10px] font-semibold text-slate-700">
                        {brand.label.split(' ')[0]}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </motion.div>
        </section>

        {/* Resumen rapido de los 4 juegos */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-xl font-bold text-slate-900">
              Últimos ganadores por juego
            </h2>
            <span className="text-xs text-slate-500">
              Haz clic en un juego para filtrar sus resultados
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {games.map((game, idx) => {
              const brand = GAME_BRAND[game.id] || GAME_BRAND.LOTTO_ACTIVO
              const latest = resultsByGame[game.id]?.[0]
              const isSelected = selectedGameFilter === game.id
              const numLabel = latest?.animal
                ? formatResultNumber(game, latest.animal.number)
                : '--'

              return (
                <motion.button
                  key={`summary-${game.id}`}
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: idx * 0.05 }}
                  whileHover={{ y: -3 }}
                  onClick={() =>
                    setSelectedGameFilter((prev) => (prev === game.id ? 'ALL' : game.id))
                  }
                  className={`group flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50 shadow-md'
                      : 'border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {game.assets?.logo ? (
                        <img
                          src={game.assets.logo}
                          alt={brand.label}
                          className="h-6 w-6 shrink-0 object-contain"
                        />
                      ) : null}
                      <span className="truncate text-xs font-bold uppercase tracking-wide text-slate-500">
                        {brand.label}
                      </span>
                    </div>

                    <p className="mt-2 truncate font-heading text-lg font-extrabold uppercase text-slate-900">
                      {latest?.animal
                        ? game.id === 'TRIO_ACTIVO'
                          ? `Triple ${numLabel}`
                          : latest.animal.name
                        : 'Sin sorteos aún'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {latest ? formatDrawTime(latest) : 'Esperando resultado'}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className="inline-flex h-11 min-w-[2.75rem] items-center justify-center rounded-xl px-2.5 font-heading text-lg font-extrabold text-white shadow-sm"
                      style={{ backgroundColor: brand.accent }}
                    >
                      {numLabel}
                    </span>
                  </div>
                </motion.button>
              )
            })}
          </div>
        </section>

        {/* Seccion de Resultados con cambio de juegos y filtros */}
        <section className="rounded-3xl border border-slate-200 bg-slate-50/60 p-5 sm:p-7">
          <div className="flex flex-col gap-5 border-b border-slate-200 pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-2xl font-extrabold text-slate-900">
                  Historial de Resultados
                </h2>
                <p className="text-sm text-slate-500">
                  Filtra por fecha, juego, turno o busca un animalito o número específico
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayDate)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    selectedDate === todayDate
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(yesterdayDate)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    selectedDate === yesterdayDate
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Ayer
                </button>
                <input
                  type="date"
                  value={selectedDate}
                  max={todayDate}
                  onChange={(e) => setSelectedDate(e.target.value || todayDate)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-slate-900 focus:outline-none"
                />
                <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {normalizedResults.length} resultado{normalizedResults.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {/* Tabs animados de cambio de juego */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'ALL', label: 'Todos los juegos' },
                ...games.map((g) => ({
                  id: g.id,
                  label: GAME_BRAND[g.id]?.label || g.name,
                })),
              ].map((tab) => {
                const active = selectedGameFilter === tab.id
                return (
                  <button
                    key={`tab-${tab.id}`}
                    type="button"
                    onClick={() => setSelectedGameFilter(tab.id)}
                    className={`relative rounded-xl px-4 py-2 text-xs font-bold transition ${
                      active
                        ? 'text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId="landing-game-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-slate-900"
                      />
                    ) : null}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Barra de filtros */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por número o animalito (ej. 29, Elefante)..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 md:col-span-4">
                {[
                  { id: 'ALL', label: 'Todo el día' },
                  { id: 'AM', label: 'Mañana (AM)' },
                  { id: 'PM', label: 'Tarde (PM)' },
                ].map((period) => (
                  <button
                    key={`period-${period.id}`}
                    type="button"
                    onClick={() => setPeriodFilter(period.id)}
                    className={`flex-1 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                      periodFilter === period.id
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {period.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 md:col-span-3">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-slate-900 focus:outline-none"
                >
                  <option value="RECENT">Más recientes</option>
                  <option value="OLDEST">Más antiguos</option>
                  <option value="NUMBER">Ordenar por número</option>
                </select>

                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGameFilter('ALL')
                      setSelectedDate(todayDate)
                      setSearchQuery('')
                      setPeriodFilter('ALL')
                      setSortOrder('RECENT')
                    }}
                    className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Limpiar
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Grid de Cards de Resultados */}
          {normalizedResults.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-heading text-base font-bold text-slate-700">
                {isAnyLoading
                  ? 'Consultando resultados oficiales...'
                  : 'No hay resultados que coincidan con los filtros'}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Prueba cambiando el juego o limpiando la búsqueda.
              </p>
            </div>
          ) : (
            <motion.div
              layout
              className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            >
              <AnimatePresence mode="popLayout">
                {normalizedResults.map((item, idx) => (
                  <motion.article
                    key={item.key}
                    layout
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.02, 0.24) }}
                    whileHover={{ y: -4 }}
                    className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-1"
                      style={{ backgroundColor: item.brand.accent }}
                    />

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        <span
                          className="h-2 w-2 rounded-sm"
                          style={{ backgroundColor: item.brand.accent }}
                        />
                        {item.brand.label}
                      </span>

                      <span className="text-xs font-semibold text-slate-500">
                        {item.timeLabel}
                      </span>
                    </div>

                    <div className="mt-4 flex items-center gap-3.5">
                      {item.game.id === 'TRIO_ACTIVO' ? (
                        <div
                          className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl font-heading text-2xl font-extrabold tracking-widest text-white shadow-sm"
                          style={{ backgroundColor: item.brand.accent }}
                        >
                          {item.numberLabel}
                        </div>
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-50 p-1.5">
                          <AnimalImageWithFallback
                            sources={item.imageSources}
                            alt={item.animal.name}
                            className="h-full w-full object-contain drop-shadow-sm"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex h-8 min-w-[2.25rem] items-center justify-center rounded-lg px-2 font-heading text-base font-extrabold text-white"
                            style={{ backgroundColor: item.brand.accent }}
                          >
                            {item.numberLabel}
                          </span>
                          {item.isLatest ? (
                            <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              Reciente
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-1.5 truncate font-heading text-lg font-extrabold uppercase text-slate-900">
                          {item.game.id === 'TRIO_ACTIVO' ? 'TRIPLE' : item.animal.name}
                        </p>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </section>
      </main>

      {/* Footer informativo */}
      <footer className="mt-8 border-t border-slate-200 bg-slate-50 py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p className="font-semibold text-slate-700">
            +18 Juega de forma responsable · RIF J-504872490
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onNavigateTv}
              className="font-semibold hover:text-slate-900"
            >
              Ir a Pantalla TV
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
