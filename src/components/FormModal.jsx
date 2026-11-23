import { useState } from 'react';
import Modal from './Modal';
import ErrorMessage from './ErrorMessage';

/**
 * Reusable form modal driven by a field config.
 * fields: [{ name, label, type: 'text'|'email'|'password'|'number'|'select'|'textarea',
 *            required, options: [{ value, label }], placeholder, help }]
 * onSubmit(values) must return a promise; throw to show the error inside the modal.
 */
export default function FormModal({ title, fields, initial = {}, submitLabel = 'Save', onSubmit, onClose }) {
  const [values, setValues] = useState(() => {
    const v = {};
    fields.forEach((f) => {
      v[f.name] = initial[f.name] ?? '';
    });
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const set = (name, val) => setValues((prev) => ({ ...prev, [name]: val }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      if (err.errors && typeof err.errors === 'object') setFieldErrors(err.errors);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose} busy={busy}>
      <form onSubmit={handleSubmit} noValidate={false}>
        <ErrorMessage message={error} className="mb-3" />
        {fields.map((f) => {
          const id = `f-${f.name}`;
          const common = {
            id,
            className: f.type === 'select' ? 'form-select' : 'form-control',
            value: values[f.name],
            required: f.required,
            disabled: busy || f.disabled,
            onChange: (e) => set(f.name, e.target.value),
          };
          return (
            <div className="mb-3" key={f.name}>
              <label htmlFor={id} className="form-label">
                {f.label}
                {f.required && <span className="text-info"> *</span>}
              </label>
              {f.type === 'select' ? (
                <select {...common}>
                  {f.options.map((o) => (
                    <option key={String(o.value)} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea {...common} rows={3} placeholder={f.placeholder} />
              ) : (
                <input {...common} type={f.type || 'text'} placeholder={f.placeholder} min={f.min} />
              )}
              {f.help && <div className="form-text">{f.help}</div>}
              {fieldErrors[f.name] && (
                <div className="text-danger small mt-1">
                  {Array.isArray(fieldErrors[f.name]) ? fieldErrors[f.name][0] : String(fieldErrors[f.name])}
                </div>
              )}
            </div>
          );
        })}
        <div className="mk-modal-actions">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-info" disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
