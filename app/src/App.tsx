import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { AccountButton } from './components/AccountButton'
import { BottomSheet } from './components/BottomSheet'
import { DetailsPanel } from './components/Panels'
import { CataloguePanel } from './catalogue/CataloguePanel'
import { GardenCanvas, type Method } from './drawing/GardenCanvas'
import { commit, undo, type History } from './drawing/outline'
import { EMPTY_PLAN, addBed, findBed, newBedId, removeBed, updateBed, type Bed, type Plan, type Target } from './drawing/plan'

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
  const [history, setHistory] = useState<History<Plan>>({ past: [], present: EMPTY_PLAN })
  const [method, setMethod] = useState<Method>(null)
  const [measuring, setMeasuring] = useState(false)
  const [target, setTarget] = useState<Target | null>(null)

  const plan = history.present
  const canUndo = history.past.length > 0
  const drawingBed = !!target && target !== 'outline' && findBed(plan, target)?.closed === false
  const doUndo = useCallback(() => {
    setHistory(undo)
    setMeasuring(false)
  }, [])

  function startOver() {
    setMeasuring(false)
    setHistory((h) => commit(h, EMPTY_PLAN))
    setTarget(null)
    setMethod(null)
    setSheet(null)
  }

  function startBed() {
    const id = newBedId()
    setMeasuring(false)
    setMethod(null)
    setHistory((h) => commit(h, addBed(h.present, id)))
    setTarget(id)
  }

  const onBedFinished = useCallback((id: string) => {
    setTarget(id)
    setMethod(null)
    if (!window.matchMedia(DESKTOP).matches) setSheet('details') // name the new bed straight away on phones
  }, [])

  const details = (
    <DetailsPanel
      plan={plan}
      target={target}
      onUpdateBed={(id, patch: Partial<Omit<Bed, 'id'>>) => setHistory((h) => commit(h, updateBed(h.present, id, patch)))}
      onDeleteBed={(id) => { setHistory((h) => commit(h, removeBed(h.present, id))); setTarget(null) }}
      onStartOver={startOver}
    />
  )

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
      <button type="button" onClick={startBed} disabled={!plan.outline.closed || drawingBed}>Add bed</button>
      <button type="button" onClick={() => setMeasuring(!measuring)} disabled={!plan.outline.closed || drawingBed} aria-pressed={measuring}>Scale</button>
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
            <CataloguePanel unit={plan.outline.scale?.unit} />
          </aside>
        )}

        <GardenCanvas
          history={history}
          setHistory={setHistory}
          method={method}
          setMethod={setMethod}
          measuring={measuring}
          setMeasuring={setMeasuring}
          target={target}
          setTarget={setTarget}
          onBedFinished={onBedFinished}
          tools={isDesktop && <div className="canvas-tools" role="toolbar" aria-label="Drawing tools">{tools}</div>}
        />

        {isDesktop && (
          <aside className="sidebar" aria-label="Details">
            <h2>Details</h2>
            {details}
          </aside>
        )}
      </div>

      {!isDesktop && (
        <>
          {sheet && (
            <BottomSheet title={sheet === 'catalogue' ? 'Plants' : 'Details'} onClose={closeSheet}>
              {sheet === 'catalogue' ? <CataloguePanel unit={plan.outline.scale?.unit} /> : details}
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
