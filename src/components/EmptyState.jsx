export default function EmptyState({ icon = 'bi-inbox', title, text, compact = false, children }) {
  return (
    <div className={`mk-empty ${compact ? 'compact' : ''}`}>
      <i className={`bi ${icon}`} />
      {title && <h6>{title}</h6>}
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}
