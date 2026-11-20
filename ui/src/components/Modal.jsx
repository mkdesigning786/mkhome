import { useEffect } from 'react';

// Generic custom React modal (backdrop, ESC to close, scroll lock).
export default function Modal({ title, onClose, children, footer, size = 'md', busy = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, busy]);

  return (
    <div className="mk-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className={`mk-modal mk-modal-${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="mk-modal-head">
          <h5>{title}</h5>
          <button type="button" className="mk-icon-btn" onClick={onClose} disabled={busy} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>
        <div className="mk-modal-body">{children}</div>
        {footer && <div className="mk-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
