import { REALTIME_CONFIG_ENDPOINT } from '@/config/apiConfig'

export const DEFAULT_PROMO_ADS = [
  {
    id: 'ad-02-apuesta-gana',
    title: 'Apuesta y Gana Ya',
    gameId: 'LOTTO_ACTIVO',
    image: '/mock-api/ads/ad-02-apuesta-gana.jpg',
    video: '/mock-api/ads/videos/01-lotto-activo-apuesta-y-gana.mp4',
  },
  {
    id: 'ad-10-inter-01',
    title: 'Lotto Internacional 1',
    gameId: 'LOTTO_INTER',
    image: '/mock-api/ads/ad-10-inter-01-hd.jpg',
    video: '/mock-api/ads/videos/04-lotto-internacional-juega-y-gana.mp4',
  },
  {
    id: 'ad-04-pote-ganador',
    title: 'Pote Millonario ¡Conviértete en ganador ya!',
    gameId: 'PATRONUS',
    image: '/mock-api/ads/ad-04-pote-ganador.jpg',
    video: '/mock-api/ads/videos/07-patronus-pote-millonario.mp4',
  },
  {
    id: 'ad-06-trio-sorteos',
    title: 'Trío Activo 11 Sorteos Diarios',
    gameId: 'TRIO_ACTIVO',
    image: '/mock-api/ads/ad-06-trio-sorteos.jpg',
    video: '/mock-api/ads/videos/09-trio-activo-tragamonedas.mp4',
  },
  {
    id: 'ad-03-resuelve-facil',
    title: 'Juega y Gana Ya - Resuelve Fácil',
    gameId: 'LOTTO_ACTIVO',
    image: '/mock-api/ads/ad-03-resuelve-facil.jpg',
    video: '/mock-api/ads/videos/02-lotto-activo-resuelve-facil.mp4',
  },
  {
    id: 'ad-11-inter-02',
    title: 'Lotto Internacional 2',
    gameId: 'LOTTO_INTER',
    image: '/mock-api/ads/ad-11-inter-02-hd.jpg',
    video: '/mock-api/ads/videos/05-lotto-internacional-12-sorteos.mp4',
  },
  {
    id: 'ad-07-patronus-corazonada',
    title: 'El Patronus ¡Tu corazonada tiene premio!',
    gameId: 'PATRONUS',
    image: '/mock-api/ads/ad-07-patronus-corazonada.jpg',
    video: '/mock-api/ads/videos/08-patronus-tu-corazonada.mp4',
  },
  {
    id: 'ad-09-trio-elefante',
    title: 'Trío Activo Gana Con Nosotros',
    gameId: 'TRIO_ACTIVO',
    image: '/mock-api/ads/ad-09-trio-elefante.jpg',
    video: '/mock-api/ads/videos/10-trio-activo-elefante-luces.mp4',
  },
  {
    id: 'ad-05-juega-animalitos',
    title: 'Juega tus Animalitos ¡Cuadra tu día!',
    gameId: 'LOTTO_ACTIVO',
    image: '/mock-api/ads/ad-05-juega-animalitos.jpg',
    video: '/mock-api/ads/videos/03-lotto-activo-cuadra-tu-dia.mp4',
  },
  {
    id: 'ad-11-inter-03',
    title: 'Lotto Internacional 3',
    gameId: 'LOTTO_INTER',
    image: '/mock-api/ads/ad-11-inter-03-hd.jpg',
    video: '/mock-api/ads/videos/06-lotto-internacional-ganador-ya.mp4',
  },
  {
    id: 'ad-01-pote-resuelve',
    title: 'Pote Millonario ¡Resuelve tu día!',
    gameId: 'PATRONUS',
    image: '/mock-api/ads/ad-01-pote-resuelve.jpg',
  },
  {
    id: 'ad-08-trio-negro',
    title: 'Trío Activo de Lunes a Domingo',
    gameId: 'TRIO_ACTIVO',
    image: '/mock-api/ads/ad-08-trio-negro.jpg',
  },
]

export const DEFAULT_REALTIME_CONFIG = {
  winnerIntervalMs: 90000,
  adThresholdMs: 60000,
  adMinDurationMs: 8000,
  adMaxDurationMs: 15000,
  ads: DEFAULT_PROMO_ADS,
  winnerVideosByGame: {},
}

export const fetchRealtimeConfig = async () => {
  try {
    const separator = REALTIME_CONFIG_ENDPOINT.includes('?') ? '&' : '?'
    const cacheBustedUrl = `${REALTIME_CONFIG_ENDPOINT}${separator}_t=${Date.now()}`
    const response = await fetch(cacheBustedUrl, {
      method: 'GET',
      cache: 'no-store',
    })

    if (!response.ok) {
      return DEFAULT_REALTIME_CONFIG
    }

    const payload = await response.json()
    const loadedAds = Array.isArray(payload.ads) && payload.ads.length > 0 ? payload.ads : DEFAULT_PROMO_ADS

    return {
      winnerIntervalMs:
        typeof payload.winnerIntervalMs === 'number'
          ? payload.winnerIntervalMs
          : DEFAULT_REALTIME_CONFIG.winnerIntervalMs,
      adThresholdMs:
        typeof payload.adThresholdMs === 'number'
          ? payload.adThresholdMs
          : DEFAULT_REALTIME_CONFIG.adThresholdMs,
      adMinDurationMs:
        typeof payload.adMinDurationMs === 'number'
          ? payload.adMinDurationMs
          : DEFAULT_REALTIME_CONFIG.adMinDurationMs,
      adMaxDurationMs:
        typeof payload.adMaxDurationMs === 'number'
          ? payload.adMaxDurationMs
          : DEFAULT_REALTIME_CONFIG.adMaxDurationMs,
      ads: loadedAds,
      winnerVideosByGame:
        payload.winnerVideosByGame && typeof payload.winnerVideosByGame === 'object'
          ? payload.winnerVideosByGame
          : DEFAULT_REALTIME_CONFIG.winnerVideosByGame,
    }
  } catch {
    return DEFAULT_REALTIME_CONFIG
  }
}
