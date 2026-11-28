import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { AccountButton } from './components/AccountButton'
import { BottomSheet } from './components/BottomSheet'
import { CataloguePanel, DetailsPanel } from './components/Panels'
import { GardenCanvas, type Method } from './drawing/GardenCanvas'
import { EMPTY, commit, undo, type History } from './drawing/outline'

const DESKTOP = '(min-width: 900px)'

function useIsDesktop() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DESKTOP)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(DESKTOP).matches,
  )
}

type Sheet = 'catalogue' | 'details' | null

export default function App() {
  const isDesktop = useIsDesktop()
  const [sheet, setSheet] = useState<Sheet>(null)
  const closeSheet = useCallback(() => setSheet(null), [])
  const [history, setHistory] = useState<History>({ past: [], present: EMPTY })
  const [method, setMethod] = useState<Method>(null)
  const [measuring, setMeasuring] = useState(false)

  const hasOutline = history.present.points.length > 0
  const canUndo = history.past.length > 0
  const doUndo = useCallback(() => {
    setHistory(undo)
    setMeasuring(false)
  }, [])

  function redraw() {
    setMeasuring(false)
    if (hasOutline) setHistory((h) => commit(h, EMPTY))
    setMethod(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        doUndo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doUndo])

  const tools = (
    <>
      <button type="button" onClick={redraw} disabled={!hasOutline}>Start over</button>
      <button type="button" onClick={() => setMeasuring(!measuring)} disabled={!history.present.closed} aria-pressed={measuring}>Scale</button>
      <button type="button" onClick={doUndo} disabled={!canUndo} aria-keyshortcuts="Control+Z Meta+Z">Undo</button>
    </>
  )

  return (
    <div className="app">
      <header className="topbar">
        <h1>Garden Designer</h1>
        <AccountButton />
      </header>

      <div className="workspace">
        {isDesktop && (
          <aside className="sidebar" aria-label="Plant catalogue">
            <h2>Plants</h2>
            <CataloguePanel />
          </aside>
        )}

        <GardenCanvas
          history={history}
          setHistory={setHistory}
          method={method}
          setMethod={setMethod}
          measuring={measuring}
          setMeasuring={setMeasuring}
          tools={isDesktop && <div className="canvas-tools" role="toolbar" aria-label="Drawing tools">{tools}</div>}
        />

        {isDesktop && (
          <aside className="sidebar" aria-label="Details">
            <h2>Details</h2>
            <DetailsPanel />
          </aside>
        )}
      </div>

      {!isDesktop && (
        <>
          {sheet && (
            <BottomSheet title={sheet === 'catalogue' ? 'Plants' : 'Details'} onClose={closeSheet}>
              {sheet === 'catalogue' ? <CataloguePanel /> : <DetailsPanel />}
            </BottomSheet>
          )}
          <nav className="toolbar" aria-label="Tools">
            {tools}
            <button type="button" onClick={() => setSheet('details')} aria-pressed={sheet === 'details'}>Details</button>
            <button type="button" className="add" onClick={() => setSheet('catalogue')} aria-pressed={sheet === 'catalogue'} aria-label="Add a plant">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            </button>
          </nav>
        </>
      )}
    </div>
  )
}
