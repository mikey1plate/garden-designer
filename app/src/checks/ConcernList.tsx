import type { Concern, Level } from './concerns'

const LEVEL_LABEL: Record<Level, string> = { warning: 'Warning', caution: 'Caution', pending: 'Not checked' }

/** Icon for a concern level: triangle for a warning, circle for a caution, dashed circle for a pending check. */
export function ConcernIcon({ level }: { level: Level }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" className={`concern-icon icon-${level}`} aria-hidden="true">
      {level === 'warning' && <path d="M10 2.2 18.4 17H1.6z" className="shape" />}
      {level === 'caution' && <circle cx="10" cy="10" r="8" className="shape" />}
      {level === 'pending' && <circle cx="10" cy="10" r="7.5" className="shape" strokeDasharray="3 2.4" />}
      {level === 'pending'
        ? <path d="M6.5 10h7" className="mark" />
        : <><path d={level === 'warning' ? 'M10 7.2v4.6' : 'M10 5.8v5.2'} className="mark" /><circle cx="10" cy={level === 'warning' ? 14.3 : 14} r="1.1" className="dot" /></>}
    </svg>
  )
}

export function ConcernList({ concerns, onAction, okMessage }: { concerns: Concern[]; onAction: (c: Concern) => void; okMessage: string }) {
  if (!concerns.length) return <p className="concerns-ok">{okMessage}</p>
  return (
    <ul className="concerns" aria-label="Placement checks">
      {concerns.map((c, i) => (
        <li key={`${c.check}${i}`} className={`concern concern-${c.level}`}>
          <ConcernIcon level={c.level} />
          <div className="concern-body">
            <p className="concern-title"><span className="visually-hidden">{LEVEL_LABEL[c.level]}: </span>{c.title}</p>
            <p>{c.message}</p>
            {c.action && <button type="button" onClick={() => onAction(c)}>{c.action.label}</button>}
          </div>
        </li>
      ))}
    </ul>
  )
}
