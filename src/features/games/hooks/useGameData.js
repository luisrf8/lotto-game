import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchGamePayload, mockGames } from '../services/mockData'
import { SIMULTANEOUS, useGameStore } from '@/store/useGameStore'

const DRAW_START_HOUR = 8
const DRAW_END_HOUR = 19
const DRAW_WINDOW_MINUTES = 5
const POLL_NEAR_DRAW_MS = 30000
const POLL_IDLE_MS = 180000
const POLL_RESULT_WINDOW_MS = 6000
const RESULT_WINDOW_BEFORE_MS = 5 * 60 * 1000
const RESULT_WINDOW_AFTER_MS = 25 * 60 * 1000
const DRAW_MINUTE_BY_GAME = {
  LOTTO_ACTIVO: 0,
  PATRONUS: 0,
  TRIO_ACTIVO: 0,
  LOTTO_INTER: 30,
}

// Si algun juego esta en su ventana de resultado (5 min antes a 25 min despues del sorteo)
// consulta rapido; si no, duerme solo hasta que empiece la proxima ventana.
const getAdaptivePollDelay = (gameIds, baseIntervalMs, nowDate = new Date()) => {
  const nowMs = nowDate.getTime()
  let untilNextWindow = Infinity

  for (const gameId of gameIds) {
    const minute = DRAW_MINUTE_BY_GAME[gameId]
    if (minute === undefined) continue

    for (let hour = DRAW_START_HOUR; hour <= DRAW_END_HOUR; hour += 1) {
      const drawAt = new Date(
        nowDate.getFullYear(),
        nowDate.getMonth(),
        nowDate.getDate(),
        hour,
        minute,
        0,
        0,
      ).getTime()
      const offset = nowMs - drawAt

      if (offset >= -RESULT_WINDOW_BEFORE_MS && offset <= RESULT_WINDOW_AFTER_MS) {
        return POLL_RESULT_WINDOW_MS
      }

      const startsIn = drawAt - RESULT_WINDOW_BEFORE_MS - nowMs
      if (startsIn > 0) untilNextWindow = Math.min(untilNextWindow, startsIn)
    }
  }

  return Math.max(Math.min(baseIntervalMs, untilNextWindow), POLL_RESULT_WINDOW_MS)
}

const toDrawTimestamps = (baseDate, drawMinute = 0) => {
  const draws = []

  for (let hour = DRAW_START_HOUR; hour <= DRAW_END_HOUR; hour += 1) {
    draws.push(new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      hour,
      drawMinute,
      0,
      0,
    ).getTime())
  }

  return draws
}

const buildPollingMeta = (nowDate = new Date(), gameId = null) => {
  const nowMs = nowDate.getTime()
  const windowMs = DRAW_WINDOW_MINUTES * 60 * 1000
  const drawMinute = DRAW_MINUTE_BY_GAME[gameId] ?? 0
  const todayDraws = toDrawTimestamps(nowDate, drawMinute)
  const nearestDraw = todayDraws.reduce(
    (closest, drawAt) => {
      const distance = Math.abs(drawAt - nowMs)

      if (!closest || distance < closest.distance) {
        return { drawAt, distance }
      }

      return closest
    },
    null,
  )

  const withinWindow = Boolean(nearestDraw && nearestDraw.distance <= windowMs)
  const nextToday = todayDraws.find((drawAt) => drawAt >= nowMs)

  if (nextToday) {
    return {
      nextDrawAt: nextToday,
      pollIntervalMs: withinWindow ? POLL_NEAR_DRAW_MS : POLL_IDLE_MS,
      withinWindow,
    }
  }

  const tomorrow = new Date(nowDate)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowFirstDraw = toDrawTimestamps(tomorrow, drawMinute)[0]

  return {
    nextDrawAt: tomorrowFirstDraw,
    pollIntervalMs: POLL_IDLE_MS,
    withinWindow: false,
  }
}

export const useGameData = () => {
  const currentGame = useGameStore((state) => state.currentGame)
  const [gameDataById, setGameDataById] = useState({})
  const [loadingByGame, setLoadingByGame] = useState({})
  const [errorByGame, setErrorByGame] = useState({})
  const [pollingMeta, setPollingMeta] = useState(() => buildPollingMeta(new Date(), currentGame))

  useEffect(() => {
    setPollingMeta(buildPollingMeta(new Date(), currentGame))
  }, [currentGame])

  const loadGameData = useCallback(async (gameId) => {
    setLoadingByGame((prev) => ({ ...prev, [gameId]: true }))
    setErrorByGame((prev) => ({ ...prev, [gameId]: null }))

    try {
      const payload = await fetchGamePayload(gameId)
      setGameDataById((prev) => ({ ...prev, [gameId]: payload }))
    } catch (error) {
      setErrorByGame((prev) => ({
        ...prev,
        [gameId]: error instanceof Error ? error.message : 'Error cargando juego',
      }))
    } finally {
      setLoadingByGame((prev) => ({ ...prev, [gameId]: false }))
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    let timer = null
    let lastLocalDateKey = new Date().toLocaleDateString('en-CA')

    const allGameIds = mockGames.map((item) => item.id)

    const runRefreshCycle = async (onlyPending = false) => {
      const nowDate = new Date()
      const currentLocalDateKey = nowDate.toLocaleDateString('en-CA')
      const dayChanged = currentLocalDateKey !== lastLocalDateKey
      if (dayChanged) {
        lastLocalDateKey = currentLocalDateKey
      }

      const nowMs = nowDate.getTime()
      const idsToLoad =
        onlyPending && !dayChanged
          ? allGameIds.filter((gameId) => {
            if (gameId === currentGame) return true
            const minute = DRAW_MINUTE_BY_GAME[gameId]
            if (minute === undefined) return false
            for (let hour = DRAW_START_HOUR; hour <= DRAW_END_HOUR; hour += 1) {
              const drawAt = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), hour, minute, 0, 0).getTime()
              const offset = nowMs - drawAt
              if (offset >= -RESULT_WINDOW_BEFORE_MS && offset <= RESULT_WINDOW_AFTER_MS) return true
            }
            return false
          })
          : allGameIds

      for (const gameId of idsToLoad) {
        if (cancelled) return
        await loadGameData(gameId)
      }
    }

    const scheduleNext = () => {
      const nextMeta = buildPollingMeta(new Date(), currentGame)
      setPollingMeta(nextMeta)

      const delayMs = getAdaptivePollDelay(allGameIds, nextMeta.pollIntervalMs)

      timer = setTimeout(async () => {
        await runRefreshCycle(true)

        if (cancelled) return
        scheduleNext()
      }, delayMs)
    }

    runRefreshCycle().then(() => {
      if (cancelled) return
      scheduleNext()
    })

    return () => {
      cancelled = true
      if (timer) {
        clearTimeout(timer)
      }
    }
  }, [currentGame, loadGameData])

  const games = useMemo(
    () =>
      mockGames.map((game) => ({
        ...game,
        ...(gameDataById[game.id] || {}),
      })),
    [gameDataById],
  )

  const currentGameData = useMemo(() => {
    const baseGame = games[0]

    if (currentGame === SIMULTANEOUS) {
      return baseGame
    }

    return games.find((game) => game.id === currentGame) || baseGame
  }, [currentGame, games])

  return {
    games,
    currentGame,
    currentGameData,
    gameDataById,
    loadingByGame,
    errorByGame,
    pollingMeta,
    refetchGame: loadGameData,
  }
}
