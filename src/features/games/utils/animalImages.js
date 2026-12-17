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

/**
 * Resuelve la lista ordenada de URLs candidatas para la imagen de un animalito según el juego.
 */
export const resolveWinnerAnimalImageSources = (selectedGame, winnerNumber, winnerName) => {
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
