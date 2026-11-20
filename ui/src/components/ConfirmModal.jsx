import { useState } from 'react';
import Modal from './Modal';
import ErrorMessage from './ErrorMessage';

// Confirmation dialog for every destructive action.
export default function ConfirmModal({
  title = 'Confirm',
  message,
  confirmLabel = 'Delete',
  danger = true,
  onConfirm,
  onClose,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-info'}`}
            onClick={handleConfirm}
            disabled={busy}
          >
            {busy && <span className="spinner-border spinner-border-sm me-2" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <ErrorMessage message={error} className="mb-3" />
      <p className="mb-0">{message}</p>
    </Modal>
  );
}
