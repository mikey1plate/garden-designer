import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AccountButton } from './components/AccountButton'
import { BottomSheet } from './components/BottomSheet'
import { DetailsPanel } from './components/Panels'
import { ProjectList } from './components/ProjectList'
import { useSession } from './lib/supabase'
import {
  deleteRemote, listRemote, loadLocal, merge, nextGardenName, saveRemote, upsert, writeLocal, type SavedPlan,
} from './storage/plans'
import { SAMPLE_NAME, SAMPLE_PLAN } from './storage/sample'
import { CataloguePanel } from './catalogue/CataloguePanel'
import { GardenCanvas, type Method, type Placing } from './drawing/GardenCanvas'
import { commit, undo, type History } from './drawing/outline'
import {
  EMPTY_PLAN, addBed, bedAt, findBed, findPlanting, newBedId, newGardenId, removeBed, removePlanting, updateBed, updatePlanting,
  type Bed, type Plan, type Target,
} from './drawing/plan'
import { PLANTS } from './catalogue/plants'
import type { Concern } from './checks/concerns'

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
type SaveState = 'saving' | 'device' | 'account' | 'account-failed' | 'failed' | null

const SAVE_TEXT: Record<Exclude<SaveState, null>, string> = {
  saving: 'Saving…',
  device: 'Saved on this device',
  account: 'Saved to your account',
  'account-failed': 'Saved on this device. Couldn’t reach your account; it will try again on your next change.',
  failed: 'Couldn’t save. Your browser may be blocking storage for this site.',
}

export default function App() {
  const isDesktop = useIsDesktop()
  const [sheet, setSheet] = useState<Sheet>(null)
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [dragPlantId, setDragPlantId] = useState<string | null>(null)
  // Closing the sheet while choosing a plant abandons the choice.
  const closeSheet = useCallback(() => {
    setSheet(null)
    setPlacing((p) => (p && !p.plantId ? null : p))
  }, [])
  const [history, setHistory] = useState<History<Plan>>({ past: [], present: EMPTY_PLAN })
  const [method, setMethod] = useState<Method>(null)
  const [measuring, setMeasuring] = useState(false)
  const [target, setTarget] = useState<Target | null>(null)
  const session = useSession()
  const [saved, setSaved] = useState<SavedPlan[]>(loadLocal)
  const [showProjects, setShowProjects] = useState(() => loadLocal().length > 0) // returning gardeners start at their list
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [gardenName, setGardenName] = useState('')
  const [saveState, setSaveState] = useState<SaveState>(null)
  const [canvasKey, setCanvasKey] = useState(0) // a new key gives the canvas a fresh view (Fit) for each garden
  const lastSaved = useRef<Plan>(EMPTY_PLAN)

  const plan = history.present
  const canUndo = history.past.length > 0
  const drawingBed = !!target && target !== 'outline' && findBed(plan, target)?.closed === false
  const doUndo = useCallback(() => {
    setHistory(undo)
    setMeasuring(false)
    setPlacing(null)
  }, [])
  const canPlace = plan.beds.some((b) => b.closed)

  /** Opens the catalogue to choose a plant: the bottom sheet on phones, the sidebar search on desktop. */
  function openChooser(p: Placing) {
    setMeasuring(false)
    setPlacing(p)
    if (window.matchMedia(DESKTOP).matches) setTimeout(() => document.getElementById('plant-search')?.focus())
    else setSheet('catalogue')
  }

  function choose(plantId: string) {
    if (placing?.replaceId) {
      const id = placing.replaceId
      setHistory((h) => commit(h, updatePlanting(h.present, id, { plantId })))
      setTarget(id)
      setPlacing(null)
    } else setPlacing({ ...placing, plantId })
    setSheet(null)
  }

  function onConcernAction(plantingId: string, c: Concern) {
    const pl = findPlanting(plan, plantingId)
    const bed = pl && bedAt(plan, pl)
    if (c.action?.kind === 'suited-plants' && bed) openChooser({ replaceId: plantingId, suitedTo: bed.id })
    else if (c.action?.kind === 'add-measurement') {
      setTarget(null)
      setSheet(null)
      setMeasuring(true)
    } else if (c.action?.kind === 'describe-bed' && bed) {
      setTarget(bed.id)
      if (!window.matchMedia(DESKTOP).matches) setSheet('details')
    }
  }

  function placeFromSpecimen(plantId: string) {
    setPlacing({ plantId })
    setSheet(null)
  }

  const choosingFor = placing && !placing.plantId
    ? placing.replaceId
      ? `Choose a plant to replace the ${PLANTS.find((p) => p.id === findPlanting(plan, placing.replaceId!)?.plantId)?.commonName.toLowerCase() ?? 'plant'}`
      : `Choose a plant for ${findBed(plan, placing.bedId ?? '')?.name ?? 'this bed'}`
    : undefined

  const catalogue = (
    <CataloguePanel
      key={placing?.suitedTo ? `suited:${placing.replaceId}` : 'catalogue'}
      unit={plan.outline.scale?.unit}
      choosingFor={choosingFor}
      suitedTo={placing?.suitedTo ? findBed(plan, placing.suitedTo) : undefined}
      onChoose={choose}
      onCancelChoose={() => { setPlacing(null); setSheet(null) }}
      onPlace={canPlace ? placeFromSpecimen : undefined}
      onDragPlant={isDesktop && canPlace ? setDragPlantId : undefined}
    />
  )

  // Autosave shortly after each change; account copies follow when signed in.
  useEffect(() => {
    if (plan === lastSaved.current) return
    const t = setTimeout(() => {
      const id = currentId ?? newGardenId()
      const record: SavedPlan = { id, name: gardenName || nextGardenName(loadLocal()), updatedAt: new Date().toISOString(), plan }
      const list = upsert(loadLocal(), record)
      lastSaved.current = plan
      setCurrentId(id)
      setGardenName(record.name)
      if (!writeLocal(list)) return setSaveState('failed')
      setSaved(list)
      if (!session) return setSaveState('device')
      setSaveState('saving')
      saveRemote(record).then(() => setSaveState('account'), () => setSaveState('account-failed'))
    }, 500)
    return () => clearTimeout(t)
  }, [plan, currentId, gardenName, session])

  // On sign-in: bring account gardens onto this device and send up any that are newer here.
  useEffect(() => {
    if (!session) return
    let cancelled = false
    listRemote().then((remote) => {
      if (cancelled) return
      const list = merge(loadLocal(), remote)
      writeLocal(list)
      setSaved(list)
      const remoteAt = new Map(remote.map((r) => [r.id, Date.parse(r.updatedAt)]))
      list.filter((p) => !(remoteAt.get(p.id)! >= Date.parse(p.updatedAt))).forEach((p) => saveRemote(p).catch(() => setSaveState('account-failed')))
    }, () => setSaveState('account-failed'))
    return () => { cancelled = true }
  }, [session])

  function load(plan: Plan, id: string | null, name: string) {
    setCanvasKey((k) => k + 1)
    setHistory({ past: [], present: plan })
    lastSaved.current = id ? plan : EMPTY_PLAN
    setCurrentId(id)
    setGardenName(name)
    setTarget(null)
    setMethod(null)
    setMeasuring(false)
    setPlacing(null)
    setSheet(null)
    setSaveState(null)
    setShowProjects(false)
  }

  const openGarden = (id: string) => {
    const g = saved.find((p) => p.id === id)
    if (g) load(g.plan, g.id, g.name)
  }
  const newGarden = () => load(EMPTY_PLAN, null, nextGardenName(saved))
  function openSample() {
    let name = SAMPLE_NAME, n = 2
    while (saved.some((p) => p.name === name)) name = `${SAMPLE_NAME} ${n++}`
    load(SAMPLE_PLAN, null, name) // saved as a new garden on first autosave
  }

  function renameGarden(id: string, name: string) {
    const g = saved.find((p) => p.id === id)
    if (!g) return
    const record = { ...g, name, updatedAt: new Date().toISOString() }
    const list = upsert(loadLocal(), record)
    writeLocal(list)
    setSaved(list)
    if (id === currentId) setGardenName(name)
    if (session) saveRemote(record).catch(() => setSaveState('account-failed'))
  }

  function deleteGarden(id: string) {
    const list = loadLocal().filter((p) => p.id !== id)
    writeLocal(list)
    setSaved(list)
    if (session) deleteRemote(id).catch(() => setSaveState('account-failed'))
    if (id === currentId) {
      setHistory({ past: [], present: EMPTY_PLAN })
      lastSaved.current = EMPTY_PLAN
      setCurrentId(null)
      setGardenName('')
      setSaveState(null)
    }
  }

  function startOver() {
    setCanvasKey((k) => k + 1)
    setMeasuring(false)
    setHistory((h) => commit(h, EMPTY_PLAN))
    setTarget(null)
    setMethod(null)
    setPlacing(null)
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
      onChooseAnother={(id) => openChooser({ replaceId: id })}
      onRemovePlanting={(id) => { setHistory((h) => commit(h, removePlanting(h.present, id))); setTarget(null) }}
      onConcernAction={onConcernAction}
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
        {!showProjects && currentId && (
          <p className="garden-status">
            <span className="garden-name">{gardenName}</span>
            {saveState && <span className={`save-state save-${saveState}`} role={saveState === 'failed' ? 'alert' : 'status'}>{SAVE_TEXT[saveState]}</span>}
          </p>
        )}
        <div className="topbar-actions">
          {!showProjects && <button type="button" onClick={() => setShowProjects(true)}>My gardens</button>}
          <AccountButton session={session} />
        </div>
      </header>

      {showProjects ? (
        <ProjectList
          plans={saved}
          currentId={currentId}
          signedIn={!!session}
          onOpen={openGarden}
          onNew={newGarden}
          onSample={openSample}
          onRename={renameGarden}
          onDelete={deleteGarden}
          onBack={currentId || plan.outline.points.length ? () => setShowProjects(false) : undefined}
        />
      ) : (<>

      <div className="workspace">
        {isDesktop && (
          <aside className="sidebar" aria-label="Plant catalogue">
            <h2>Plants</h2>
            {catalogue}
          </aside>
        )}

        <GardenCanvas
          key={canvasKey}
          history={history}
          setHistory={setHistory}
          method={method}
          setMethod={setMethod}
          measuring={measuring}
          setMeasuring={setMeasuring}
          target={target}
          setTarget={setTarget}
          onBedFinished={onBedFinished}
          placing={placing}
          setPlacing={setPlacing}
          onAddPlant={(bedId) => openChooser({ bedId })}
          onChooseAnother={(id) => openChooser({ replaceId: id })}
          onConcernAction={onConcernAction}
          dragPlantId={dragPlantId}
          onSample={openSample}
          onProjects={saved.length ? () => setShowProjects(true) : undefined}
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
              {sheet === 'catalogue' ? catalogue : details}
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
      </>)}
    </div>
  )
}
