import { useEffect, useMemo, useState } from 'react'
import { SingleGameView } from '@/features/games/components/SingleGameView'
import { LandingPage } from '@/features/landing/components/LandingPage'
import { useGameData } from '@/features/games/hooks/useGameData'
import { useGameSync } from '@/features/games/hooks/useGameSync'
import { SIMULTANEOUS, useGameStore } from '@/store/useGameStore'

const TV_STAGE_TARGET_WIDTH = 1920
const TV_STAGE_MIN_NATIVE_WIDTH = 1600

function App() {
  const { games, currentGame, currentGameData, gameDataById, loadingByGame, pollingMeta } = useGameData()
  const { resultsByGame, syncMeta, winnerEvent } = useGameSync(games, gameDataById, pollingMeta)
  const setCurrentGame = useGameStore((state) => state.setCurrentGame)
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  )

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname || '/')
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigateTo = (targetPath) => {
    if (typeof window === 'undefined') return
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
      setPathname(targetPath)
    }
  }

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : TV_STAGE_TARGET_WIDTH,
    height: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }))

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        width: window.innerWidth || TV_STAGE_TARGET_WIDTH,
        height: window.innerHeight || 1080,
      })
    }

    window.addEventListener('resize', handleResize)
    window.addEventListener('orientationchange', handleResize)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('orientationchange', handleResize)
    }
  }, [])

  const activeGame = useMemo(() => {
    if (currentGame === SIMULTANEOUS) {
      return games[0]
    }
    return currentGameData
  }, [currentGame, currentGameData, games])

  const shouldScaleStage = viewport.width > 0 && viewport.width < TV_STAGE_MIN_NATIVE_WIDTH
  const stageScale = shouldScaleStage ? viewport.width / TV_STAGE_TARGET_WIDTH : 1
  const stageHeight = shouldScaleStage ? Math.ceil(viewport.height / stageScale) : viewport.height

  const stageStyle = shouldScaleStage
    ? {
        width: `${TV_STAGE_TARGET_WIDTH}px`,
        height: `${stageHeight}px`,
        transform: `scale(${stageScale})`,
        transformOrigin: 'top left',
      }
    : undefined

  if (pathname.startsWith('/landing')) {
    return (
      <LandingPage
        games={games}
        resultsByGame={resultsByGame}
        loadingByGame={loadingByGame}
        syncMeta={syncMeta}
        onNavigateTv={() => navigateTo('/')}
      />
    )
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      <div className={shouldScaleStage ? '' : 'h-full w-full'} style={stageStyle}>
        <SingleGameView
          game={activeGame}
          latestResult={resultsByGame[activeGame.id]?.[0]}
          resultsByGame={resultsByGame}
          loadingByGame={loadingByGame}
          syncMeta={syncMeta}
          winnerEvent={winnerEvent}
          games={games}
          currentGame={currentGame}
          onSelectGame={setCurrentGame}
        />
      </div>
    </div>
  )
}

export default App
