export default function Loading() {
  return (
    <div className="stack" aria-live="polite" aria-busy="true">
      <div className="nav-progress" role="progressbar" aria-label="Loading">
        <span className="sr-only">Loading</span>
      </div>
      <p className="muted">Loading…</p>
      <div className="card skeleton" />
      <div className="card skeleton" />
    </div>
  );
}
