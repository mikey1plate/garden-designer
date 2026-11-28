// Shared panel contents: shown in sidebars on desktop and in the bottom sheet on phones.

export function CataloguePanel() {
  return (
    <div className="panel">
      <label htmlFor="plant-search" className="visually-hidden">Search plants</label>
      <input id="plant-search" type="search" placeholder="Search plants" disabled />
      <p className="empty">The plant catalogue will appear here.</p>
    </div>
  )
}

export function DetailsPanel() {
  return (
    <div className="panel">
      <p className="empty">Select a bed or plant to see its details.</p>
    </div>
  )
}
