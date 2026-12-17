import { useMemo } from 'react'

const PanoAnimalImage = ({ sources = [], alt, className = '' }) => {
  const primarySrc = sources[0] || ''
  if (!primarySrc) return null

  return (
    <img
      key={primarySrc}
      src={primarySrc}
      alt={alt}
      data-fallback-index="0"
      className={className}
      loading="lazy"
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

const formatDisplayName = (rawName = '') => {
  const upper = String(rawName).trim().toUpperCase()
  if (upper === 'PATRONUS') return 'EL MONJE'
  if (upper === 'OSOHORMIGUERO') return 'OSO H.'
  if (upper === 'PUERCOESPIN') return 'PUERCO E.'
  return upper
}

/**
 * Paño vertical renderizado en vivo con los animalitos propios de cada juego,
 * siguiendo el esquema de colores tradicional pero con competidores más grandes y legibles.
 */
export const GamePanoBoard = ({ selectedGame, resolveAnimalImageSources }) => {
  const gameId = selectedGame?.id
  const isPatronus = gameId === 'PATRONUS'
  const isLottoInter = gameId === 'LOTTO_INTER'

  const { zeroAnimal, doubleZeroAnimal, monjeAnimal, gridAnimals } = useMemo(() => {
    const list = Array.isArray(selectedGame?.animalitos) ? selectedGame.animalitos : []
    let zero = null
    let doubleZero = null
    let monje = null
    const numbered = []

    list.forEach((item) => {
      const strNum = String(item?.number ?? '').trim()
      if (strNum === '00') {
        doubleZero = item
      } else if (strNum === '0') {
        zero = item
      } else if (isPatronus && Number(strNum) === 75) {
        monje = item
      } else {
        const numVal = Number(strNum)
        if (!Number.isNaN(numVal) && numVal >= 1) {
          numbered.push({ ...item, _numVal: numVal })
        }
      }
    })

    numbered.sort((a, b) => a._numVal - b._numVal)
    return {
      zeroAnimal: zero,
      doubleZeroAnimal: doubleZero,
      monjeAnimal: monje,
      gridAnimals: numbered,
    }
  }, [selectedGame?.animalitos, isPatronus])

  if (isPatronus) {
    const featured = [
      { animal: doubleZeroAnimal, label: '00' },
      { animal: monjeAnimal, label: '75', isCenter: true },
      { animal: zeroAnimal, label: '0' },
    ]

    return (
      <div
        className="flex h-full w-full flex-col overflow-hidden select-none"
        style={{
          background: 'linear-gradient(180deg, #4c1d95 0%, #701a75 52%, #3b0764 100%)',
        }}
      >
        {/* Cabecera Patronus con los 3 especiales: 00, 75 (El Monje) y 0 */}
        <div className="shrink-0 border-b border-fuchsia-300/25 px-1 pt-1 pb-1">
          <p className="text-center font-heading text-[10px] font-bold uppercase tracking-[0.12em] text-amber-200 drop-shadow">
            Conoce nuestros competidores
          </p>
          <div className="mt-0.5 grid grid-cols-3 items-end gap-1">
            {featured.map(({ animal, label, isCenter }) => {
              const sources = animal
                ? resolveAnimalImageSources(selectedGame, animal.number, animal.name)
                : []
              return (
                <div
                  key={`patronus-top-${label}`}
                  className={`relative flex flex-col items-center justify-center rounded border px-0.5 py-0.5 ${
                    isCenter
                      ? 'border-amber-300/70 bg-purple-950/70 shadow-[0_0_10px_rgba(250,204,21,0.3)]'
                      : 'border-fuchsia-300/30 bg-purple-950/45'
                  }`}
                >
                  <div className="relative flex h-10 w-full items-center justify-center">
                    <PanoAnimalImage
                      sources={sources}
                      alt={animal?.name || label}
                      className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
                    />
                    <span className="absolute left-0.5 top-0 rounded bg-black/75 px-1 font-heading text-[10px] font-bold leading-tight text-white">
                      {label}
                    </span>
                  </div>
                  <span className="w-full truncate text-center font-heading text-[8px] font-bold uppercase leading-none tracking-tight text-white">
                    {formatDisplayName(animal?.name || '')}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Grilla 5x15 (01..74 + placa 1X75) para que cada animalito sea mas grande y legible */}
        <div className="grid min-h-0 flex-1 grid-cols-5 grid-rows-[repeat(15,minmax(0,1fr))] gap-[1px] bg-fuchsia-300/15 p-[1px]">
          {gridAnimals.map((animal, idx) => {
            const numLabel = String(animal.number).padStart(2, '0')
            const sources = resolveAnimalImageSources(selectedGame, animal.number, animal.name)
            const isAlt = idx % 2 === 0

            return (
              <div
                key={`patronus-cell-${numLabel}`}
                className="relative flex flex-col items-center justify-between overflow-hidden px-0.5 pt-0.5 pb-[1px]"
                style={{
                  backgroundColor: isAlt ? 'rgba(88, 28, 135, 0.85)' : 'rgba(134, 25, 143, 0.78)',
                }}
              >
                <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
                  <PanoAnimalImage
                    sources={sources}
                    alt={animal.name}
                    className="h-[92%] w-[92%] object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]"
                  />
                  <span className="absolute left-0 top-0 rounded-br bg-black/75 px-[3px] font-heading text-[10px] font-bold leading-[1.05] text-white">
                    {numLabel}
                  </span>
                </div>
                <span className="w-full truncate text-center font-heading text-[7.5px] font-bold uppercase leading-none tracking-tight text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                  {formatDisplayName(animal.name)}
                </span>
              </div>
            )
          })}

          <div className="flex flex-col items-center justify-center bg-purple-950/90 px-0.5 text-center">
            <span className="font-heading text-[7px] font-bold uppercase leading-tight text-amber-200">
              Juega
            </span>
            <span className="font-heading text-[11px] font-extrabold leading-none text-amber-300">
              1X75
            </span>
          </div>
        </div>
      </div>
    )
  }

  // Esquema tradicional Lotto Activo / Lotto Internacional:
  // Fila superior verde (0 Delfin | 00 Ballena) + grilla 3x12 rojo/negro (1..36)
  const topGreenAnimals = [
    { animal: zeroAnimal, label: '0' },
    { animal: doubleZeroAnimal, label: '00' },
  ]

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#08090b] select-none">
      {/* Fila superior verde: 0 Delfin y 00 Ballena + logo del juego al centro */}
      <div className="relative grid h-[74px] shrink-0 grid-cols-2 gap-[1px] border-b border-amber-300/35 bg-amber-300/20">
        {topGreenAnimals.map(({ animal, label }) => {
          const sources = animal
            ? resolveAnimalImageSources(selectedGame, animal.number, animal.name)
            : []
          return (
            <div
              key={`top-green-${label}`}
              className="relative flex flex-col items-center justify-between overflow-hidden px-1 py-1"
              style={{
                background: isLottoInter
                  ? 'linear-gradient(180deg, #0b6e39 0%, #054d26 100%)'
                  : 'linear-gradient(180deg, #0d7a40 0%, #06572b 100%)',
              }}
            >
              <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
                <PanoAnimalImage
                  sources={sources}
                  alt={animal?.name || label}
                  className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                />
                <span className="absolute bottom-0 left-0.5 rounded bg-black/75 px-1.5 py-[1px] font-heading text-xs font-extrabold leading-none text-white">
                  {label}
                </span>
              </div>
              <span className="w-full truncate text-center font-heading text-[10px] font-bold uppercase leading-none tracking-wide text-white drop-shadow">
                {formatDisplayName(animal?.name || '')}
              </span>
            </div>
          )
        })}

        {selectedGame?.assets?.logo ? (
          <div className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2">
            <img
              src={selectedGame.assets.logo}
              alt={selectedGame.name}
              className="h-8 w-8 rounded-full border border-amber-300/70 bg-black/60 object-contain p-0.5 shadow-md"
            />
          </div>
        ) : null}
      </div>

      {/* Grilla 3x12 tablero rojo y negro para 1..36 */}
      <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-[repeat(12,minmax(0,1fr))] gap-[1px] bg-white/15 p-[1px]">
        {gridAnimals.map((animal, idx) => {
          const numLabel = String(animal.number)
          const sources = resolveAnimalImageSources(selectedGame, animal.number, animal.name)
          const isRed = idx % 2 === 0

          return (
            <div
              key={`pano-cell-${numLabel}`}
              className="relative flex flex-col items-center justify-between overflow-hidden px-0.5 pt-0.5 pb-[2px]"
              style={{
                backgroundColor: isRed ? '#991b1b' : '#09090b',
              }}
            >
              <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
                <PanoAnimalImage
                  sources={sources}
                  alt={animal.name}
                  className="h-[92%] w-[92%] object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
                />
                <span className="absolute left-0 top-0 rounded-br bg-black/80 px-1 py-[1px] font-heading text-[11px] font-extrabold leading-none text-white shadow">
                  {numLabel}
                </span>
              </div>
              <span className="w-full truncate text-center font-heading text-[8.5px] font-bold uppercase leading-none tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {formatDisplayName(animal.name)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
