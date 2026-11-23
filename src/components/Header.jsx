export default function Header({ onMenuClick }) {
  return (
    <header className="mk-header">
      <button type="button" className="mk-icon-btn d-lg-none" onClick={onMenuClick} aria-label="Open menu">
        <i className="bi bi-list" />
      </button>
      <div className="mk-header-title">
        <i className="bi bi-cpu" />
        <span>MK Designing Smart Home</span>
      </div>
      <span className="mk-badge-live d-none d-sm-inline-flex">
        <i className="bi bi-circle-fill" /> Online
      </span>
    </header>
  );
}
