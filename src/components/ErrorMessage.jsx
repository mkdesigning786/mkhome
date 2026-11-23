export default function ErrorMessage({ message, onRetry, className = '' }) {
  if (!message) return null;
  return (
    <div className={`mk-error ${className}`} role="alert">
      <i className="bi bi-exclamation-triangle-fill" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-info ms-auto" onClick={onRetry}>
          <i className="bi bi-arrow-clockwise me-1" />
          Retry
        </button>
      )}
    </div>
  );
}
