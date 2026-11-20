export default function Loading({ label = 'Loading…', fullscreen = false }) {
  return (
    <div className={`mk-loading ${fullscreen ? 'fullscreen' : ''}`} role="status">
      <div className="mk-spinner" />
      <span>{label}</span>
    </div>
  );
}
