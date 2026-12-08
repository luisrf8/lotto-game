import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_REALTIME_CONFIG,
  fetchRealtimeConfig,
} from '../services/realtimeConfig'

const toResultEntry = (animal, fallbackDrawnAt) => {
  const resolvedDrawnAt =
    animal?.drawnAt ||
    (animal?.horario && animal?.fecha ? `${animal.fecha}T${animal.horario}` : null) ||
    animal?.horario ||
    fallbackDrawnAt ||
    new Date().toISOString()

  return {
    animal,
    drawnAt: resolvedDrawnAt,
  }
}

export const useGameSync = (games, gameDataById, pollingMeta) => {
  const [resultsByGame, setResultsByGame] = useState({})
  const [lastUpdate, setLastUpdate] = useState(() => new Date())
  const [winnerEvent, setWinnerEvent] = useState(null)
  const [nextDrawAt, setNextDrawAt] = useState(() => pollingMeta?.nextDrawAt || Date.now())
  const [remainingMs, setRemainingMs] = useState(0)
  const [realtimeConfig, setRealtimeConfig] = useState(DEFAULT_REALTIME_CONFIG)
  const previousResultSignatureByGameRef = useRef({})
  const eventQueueRef = useRef([])
  const processingQueueRef = useRef(false)

  useEffect(() => {
    let mounted = true
    let lastSignature = ''

    const loadRealtimeConfig = () => {
      fetchRealtimeConfig().then((config) => {
        if (!mounted) return
        const nextSignature = JSON.stringify({
          winnerIntervalMs: config.winnerIntervalMs,
          adThresholdMs: config.adThresholdMs,
          adMinDurationMs: config.adMinDurationMs,
          adMaxDurationMs: config.adMaxDurationMs,
          ads: config.ads,
        })
        if (nextSignature === lastSignature) return
        lastSignature = nextSignature
        setRealtimeConfig(config)
      })
    }

    loadRealtimeConfig()
    const refreshTimer = setInterval(loadRealtimeConfig, 60000)

    return () => {
      mounted = false
      clearInterval(refreshTimer)
    }
  }, [])

  useEffect(() => {
    setResultsByGame((prev) => {
      const next = { ...prev }

      games.forEach((game) => {
        const initialResults = gameDataById[game.id]?.lastResults

        if (initialResults?.length) {
          next[game.id] = initialResults.map((animal) => toResultEntry(animal))
        } else if (gameDataById[game.id] && !next[game.id]?.length) {
          next[game.id] = []
        } else if (!next[game.id]) {
          next[game.id] = []
        }
      })

      return next
    })
  }, [games, gameDataById])

  useEffect(() => {
    const newEvents = []

    games.forEach((game) => {
      const results = gameDataById[game.id]?.lastResults
      if (!Array.isArray(results) || results.length === 0) return

      const topResult = results[0]
      if (!topResult) return

      const topResultKey = `${String(topResult.number)}-${topResult.name || ''}-${topResult.fecha || ''}-${topResult.horario || ''}`
      const previousState = previousResultSignatureByGameRef.current[game.id]

      previousResultSignatureByGameRef.current[game.id] = {
        topKey: topResultKey,
        count: results.length,
      }

      if (!previousState) return
      if (previousState.topKey === topResultKey && previousState.count === results.length) return

      newEvents.push({
        type: 'winner',
        gameId: game.id,
        gameName: game.name,
        winner: topResult,
        at: `${new Date().toISOString()}-${game.id}`,
      })
    })

    if (newEvents.length > 0) {
      setWinnerEvent(newEvents[0])
      setLastUpdate(new Date())
    }
  }, [games, gameDataById])

  useEffect(() => {
    if (!pollingMeta?.nextDrawAt) return
    setNextDrawAt(pollingMeta.nextDrawAt)
  }, [pollingMeta?.nextDrawAt])

  useEffect(() => {
    setRemainingMs(Math.max(nextDrawAt - Date.now(), 0))
    const timer = setInterval(() => {
      setRemainingMs((prev) => {
        if (prev <= 1000) return 0
        return prev - 1000
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [nextDrawAt])

  const syncMeta = useMemo(
    () => ({
      intervalMs: pollingMeta?.pollIntervalMs || realtimeConfig.winnerIntervalMs,
      adThresholdMs: realtimeConfig.adThresholdMs,
      adMinDurationMs: realtimeConfig.adMinDurationMs,
      adMaxDurationMs: realtimeConfig.adMaxDurationMs,
      ads: realtimeConfig.ads,
      winnerVideosByGame: realtimeConfig.winnerVideosByGame,
      lastUpdate,
      nextDrawAt,
      remainingMs,
      transport: 'official-api-polling',
    }),
    [lastUpdate, nextDrawAt, pollingMeta?.pollIntervalMs, realtimeConfig, remainingMs],
  )

  return { resultsByGame, syncMeta, winnerEvent }
}
