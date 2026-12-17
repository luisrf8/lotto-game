import { REALTIME_CONFIG_ENDPOINT } from '@/config/apiConfig'

export const DEFAULT_PROMO_ADS = [
  {
    id: 'ad-video-01',
    title: 'Apuesta y Gana Ya',
    gameId: 'LOTTO_ACTIVO',
    image: 'https://lh3.googleusercontent.com/d/1LqIzBBoV5m8f-YyiCILrxCkaYES0LQwH=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1tnshwSEIG9JpHtbnVXPhUJlO0VntMjV7',
  },
  {
    id: 'ad-drive-01',
    title: 'Publicidad 01',
    image: 'https://drive.google.com/thumbnail?id=1LqIzBBoV5m8f-YyiCILrxCkaYES0LQwH&sz=w1920',
  },
  {
    id: 'ad-video-04',
    title: 'Lotto Internacional Juega y Gana',
    gameId: 'LOTTO_INTER',
    image: 'https://lh3.googleusercontent.com/d/1Jw69XkkTN-AyYFjbMLBeSibLobTK2Osc=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1_bsY0wN44otDRLaBV8LAObHF6ENnQ4Ev',
  },
  {
    id: 'ad-drive-02',
    title: 'Publicidad 02',
    image: 'https://drive.google.com/thumbnail?id=1Jw69XkkTN-AyYFjbMLBeSibLobTK2Osc&sz=w1920',
  },
  {
    id: 'ad-video-07',
    title: 'Pote Millonario',
    gameId: 'PATRONUS',
    image: 'https://lh3.googleusercontent.com/d/1hxUoxuilTLuoArSlDVwAEDixA9ue9OMF=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1QXJnACW2xfF26jvb72PQF5RrxTAFJVub',
  },
  {
    id: 'ad-drive-03',
    title: 'Publicidad 03',
    image: 'https://drive.google.com/thumbnail?id=1hxUoxuilTLuoArSlDVwAEDixA9ue9OMF&sz=w1920',
  },
  {
    id: 'ad-video-09',
    title: 'Trío Activo Tragamonedas',
    gameId: 'TRIO_ACTIVO',
    image: 'https://lh3.googleusercontent.com/d/1GawPD2x1nhS-ka_Q39IYrSkRv2gEIRBn=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1yMDSpeRJOqOdU0CJQ2fbIAImjY0o9oss',
  },
  {
    id: 'ad-drive-04',
    title: 'Publicidad 04',
    image: 'https://drive.google.com/thumbnail?id=1GawPD2x1nhS-ka_Q39IYrSkRv2gEIRBn&sz=w1920',
  },
  {
    id: 'ad-video-02',
    title: 'Resuelve Fácil',
    gameId: 'LOTTO_ACTIVO',
    image: 'https://lh3.googleusercontent.com/d/1LqSzbVeZQIpsc1p836lnGIVvi3yMwGqL=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1OAKE2Tr1-9qw6Pw1HKMOmrRUenITIxac',
  },
  {
    id: 'ad-drive-05',
    title: 'Publicidad 05',
    image: 'https://drive.google.com/thumbnail?id=1LqSzbVeZQIpsc1p836lnGIVvi3yMwGqL&sz=w1920',
  },
  {
    id: 'ad-video-05',
    title: 'Lotto Internacional 12 Sorteos',
    gameId: 'LOTTO_INTER',
    image: 'https://lh3.googleusercontent.com/d/1A45w6mJuTXTrKW_VkhykiXpwKQjSr20H=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1U-HGMQVwRwiob1CeQYiJS0CcugRiNpiN',
  },
  {
    id: 'ad-drive-06',
    title: 'Publicidad 06',
    image: 'https://drive.google.com/thumbnail?id=1A45w6mJuTXTrKW_VkhykiXpwKQjSr20H&sz=w1920',
  },
  {
    id: 'ad-video-08',
    title: 'El Patronus Tu Corazonada',
    gameId: 'PATRONUS',
    image: 'https://lh3.googleusercontent.com/d/1_IWkbF9nkWYGRukGwBTgNJrtwweqnw9w=w1920',
    video: 'https://drive.google.com/uc?export=download&id=11x2GfJ5ASy5kGBqQudDsutjFDeJweD3v',
  },
  {
    id: 'ad-drive-07',
    title: 'Publicidad 07',
    image: 'https://drive.google.com/thumbnail?id=1_IWkbF9nkWYGRukGwBTgNJrtwweqnw9w&sz=w1920',
  },
  {
    id: 'ad-video-10',
    title: 'Trío Activo Elefante Luces',
    gameId: 'TRIO_ACTIVO',
    image: 'https://lh3.googleusercontent.com/d/1wDenbl-pruNDN1kbzoYSwC-aDfUuIZhv=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1aCZJxZM8LjDPIm-NZs5P5yNswR-Im8jO',
  },
  {
    id: 'ad-drive-08',
    title: 'Publicidad 08',
    image: 'https://drive.google.com/thumbnail?id=1wDenbl-pruNDN1kbzoYSwC-aDfUuIZhv&sz=w1920',
  },
  {
    id: 'ad-video-03',
    title: 'Cuadra Tu Día',
    gameId: 'LOTTO_ACTIVO',
    image: 'https://lh3.googleusercontent.com/d/1cyxANtt7jw_kNMR3nlrIICViTs4SuJRX=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1vBqUZ-uwvq5RBzEseneXaC3Lrryg2Ebr',
  },
  {
    id: 'ad-drive-09',
    title: 'Publicidad 09',
    image: 'https://drive.google.com/thumbnail?id=1cyxANtt7jw_kNMR3nlrIICViTs4SuJRX&sz=w1920',
  },
  {
    id: 'ad-video-06',
    title: 'Lotto Internacional Ganador Ya',
    gameId: 'LOTTO_INTER',
    image: 'https://lh3.googleusercontent.com/d/1Jw4KKsuTOzlR_vxiA85s8rlvpBy3GbG8=w1920',
    video: 'https://drive.google.com/uc?export=download&id=1VOD3BCngM3Tdqt1GamMrKq7vyyT154wZ',
  },
  {
    id: 'ad-drive-10',
    title: 'Publicidad 10',
    image: 'https://drive.google.com/thumbnail?id=1Jw4KKsuTOzlR_vxiA85s8rlvpBy3GbG8&sz=w1920',
  },
  {
    id: 'ad-drive-11',
    title: 'Publicidad 11',
    image: 'https://drive.google.com/thumbnail?id=1v1Nldq_PnuPwae8EV6YO6RvTnQHE0R9M&sz=w1920',
  },
  {
    id: 'ad-drive-12',
    title: 'Publicidad 12',
    image: 'https://drive.google.com/thumbnail?id=1UNSfXLULgnKZ1IkW3MD4p8czX-jtLKZv&sz=w1920',
  },
  {
    id: 'ad-drive-16',
    title: 'Publicidad 16',
    image: 'https://drive.google.com/thumbnail?id=1BCQ4kTRb5zPP6tAEvWOBzJE_hRK82za1&sz=w1920',
  },
  {
    id: 'ad-drive-17',
    title: 'Publicidad 17',
    image: 'https://drive.google.com/thumbnail?id=1qyy1G7inOFxXnxda54x9gglHroVVw1eG&sz=w1920',
  },
  {
    id: 'ad-drive-19',
    title: 'Publicidad 19',
    image: 'https://drive.google.com/thumbnail?id=1PHi0g6itDq6ycdsfwaDeuJhnmyt8d87p&sz=w1920',
  },
  {
    id: 'ad-drive-20',
    title: 'Publicidad 20',
    image: 'https://drive.google.com/thumbnail?id=1GwEXTONF1ZtR03bBhLnEOfbqCSb8Rhux&sz=w1920',
  },
  {
    id: 'ad-drive-extra-00',
    title: 'Publicidad Extra 0',
    image: 'https://drive.google.com/thumbnail?id=1h-82EAXWMWAPVUfFIhmQJqruz495IrG-&sz=w1920',
  },
  {
    id: 'ad-drive-extra-01',
    title: 'Publicidad Extra 1',
    image: 'https://drive.google.com/thumbnail?id=1U9UacLd7Q_3XC6qO2SvClr-lp101VSgF&sz=w1920',
  },
  {
    id: 'ad-drive-extra-02',
    title: 'Publicidad Extra 2',
    image: 'https://drive.google.com/thumbnail?id=1jrmJp9x7LXZZMN1y5qMJ0A6MTaN3QNw0&sz=w1920',
  },
  {
    id: 'ad-drive-extra-03',
    title: 'Publicidad Extra 3',
    image: 'https://drive.google.com/thumbnail?id=11Z4-j_foiMUbieueFAU-nK43Ik6DgNsf&sz=w1920',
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
