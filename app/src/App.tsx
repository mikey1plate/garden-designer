import { useCallback, useState, useSyncExternalStore } from 'react'
import { AccountButton } from './components/AccountButton'
import { BottomSheet } from './components/BottomSheet'
import { CataloguePanel, DetailsPanel } from './components/Panels'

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

        <main className="canvas">
          <div className="first-run">
            <h2>Draw your garden</h2>
            <p>Sketch the outline with a finger or mouse, or tap each corner and close the shape.</p>
            <div className="first-run-actions">
              <button type="button" disabled>Open the sample garden</button>
              <button type="button" disabled>My projects</button>
            </div>
          </div>
        </main>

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
            <button type="button" disabled>Draw</button>
            <button type="button" disabled>Scale</button>
            <button type="button" disabled>Undo</button>
            <button type="button" onClick={() => setSheet('details')} aria-pressed={sheet === 'details'}>Details</button>
            <button type="button" className="add" onClick={() => setSheet('catalogue')} aria-pressed={sheet === 'catalogue'} aria-label="Add a plant">+</button>
          </nav>
        </>
      )}
    </div>
  )
}
