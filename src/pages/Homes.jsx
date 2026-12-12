import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createHome, deleteHome, updateHome } from '../api/homes';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import { SkeletonGrid } from '../components/Skeleton';
import { useLiveData } from '../context/LiveDataContext';
import ErrorMessage from '../components/ErrorMessage';
import FormModal from '../components/FormModal';
import ConfirmModal from '../components/ConfirmModal';

const HOME_FIELDS = [
  { name: 'name', label: 'Home name', required: true, placeholder: 'e.g. Chennai Villa' },
  { name: 'address', label: 'Address / location', placeholder: 'Optional' },
];

export default function Homes() {
  const toast = useToast();
  const { homes, loading, error, reloadHomes: load, selectedHome, selectHome } = useHomeAccess();
  const { snapshots } = useLiveData();
  const [modal, setModal] = useState(null); // { type: 'create' | 'edit' | 'delete', home? }

  // Home-level updates and deletion are owner-only in the API.
  const canUpdate = (h) => h.permissions?.can_update ?? h.role === 'owner';
  const canDelete = (h) => h.permissions?.can_delete ?? h.role === 'owner';

  const finish = async (message) => {
    setModal(null);
    toast.success(message);
    await load();
  };

  if (loading) return <SkeletonGrid count={3} h={180} cols="col-md-6 col-xl-4" />;

  return (
    <div>
      <PageHeader title="My Homes" subtitle="All homes you have access to.">
        <button className="btn btn-info" onClick={() => setModal({ type: 'create' })}>
          <i className="bi bi-plus-lg me-2" />
          Add home
        </button>
      </PageHeader>

      <ErrorMessage message={error} onRetry={load} className="mb-3" />

      {homes.length === 0 && !error ? (
        <EmptyState icon="bi-house-add" title="No homes found" text="Create one to get started.">
          <button className="btn btn-info" onClick={() => setModal({ type: 'create' })}>
            <i className="bi bi-plus-lg me-2" />
            Add home
          </button>
        </EmptyState>
      ) : (
        <div className="row g-3">
          {homes.map((h) => {
            const sum = snapshots[h.public_id]?.data?.summary;
            const isSelected = selectedHome?.public_id === h.public_id;
            return (
            <div className="col-md-6 col-xl-4" key={h.public_id}>
              <div className={`mk-home-card flex-column align-items-stretch ${isSelected ? 'selected' : ''}`}>
                <div className="d-flex align-items-center gap-3">
                  <div className="mk-home-icon"><i className="bi bi-house-heart" /></div>
                  <div className="min-w-0">
                    <h6 className="mb-1 text-truncate">{h.name}</h6>
                    <code>{h.public_id}</code>
                  </div>
                  {isSelected ? <span className="mk-status info ms-auto">Active</span> : h.role ? <span className="mk-role ms-auto">{h.role}</span> : null}
                </div>
                {h.address && (
                  <p className="text-secondary small mb-0">
                    <i className="bi bi-geo-alt me-1" />
                    {h.address}
                  </p>
                )}
                {sum && (
                  <div className="mk-home-stats">
                    <span><strong>{sum.totalDevices}</strong> devices</span>
                    <span className="on"><strong>{sum.onlineDevices}</strong> online</span>
                    <span className={sum.offlineDevices ? 'off' : ''}><strong>{sum.offlineDevices}</strong> offline</span>
                  </div>
                )}
                <div className="d-flex flex-wrap gap-2 mt-auto pt-2">
                  <Link to={`/homes/${h.public_id}/control`} className="btn btn-sm btn-info flex-grow-1">
                    <i className="bi bi-lightning-charge me-1" />
                    Control
                  </Link>
                  <Link to={`/homes/${h.public_id}`} className="btn btn-sm btn-outline-info">
                    <i className="bi bi-sliders me-1" />
                    Manage
                  </Link>
                  {!isSelected && (
                    <button className="btn btn-sm btn-outline-secondary" onClick={() => selectHome(h.public_id)} title="Use on the dashboard" aria-label="Set as active home">
                      <i className="bi bi-pin-angle" />
                    </button>
                  )}
                  {canUpdate(h) && (
                    <button className="btn btn-sm btn-outline-secondary" onClick={() => setModal({ type: 'edit', home: h })} aria-label="Edit home">
                      <i className="bi bi-pencil" />
                    </button>
                  )}
                  {canDelete(h) && (
                    <button className="btn btn-sm btn-outline-danger" onClick={() => setModal({ type: 'delete', home: h })} aria-label="Delete home">
                      <i className="bi bi-trash" />
                    </button>
                  )}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {modal?.type === 'create' && (
        <FormModal
          title="Add home"
          fields={HOME_FIELDS}
          submitLabel="Create home"
          onClose={() => setModal(null)}
          onSubmit={async (v) => {
            await createHome(v);
            await finish('Home created.');
          }}
        />
      )}
      {modal?.type === 'edit' && (
        <FormModal
          title="Edit home"
          fields={HOME_FIELDS}
          initial={modal.home}
          onClose={() => setModal(null)}
          onSubmit={async (v) => {
            await updateHome(modal.home.public_id, v);
            await finish('Home updated.');
          }}
        />
      )}
      {modal?.type === 'delete' && (
        <ConfirmModal
          title="Delete home"
          message={`Delete "${modal.home.name}" (${modal.home.public_id})? All its rooms and devices will be removed. This cannot be undone.`}
          onClose={() => setModal(null)}
          onConfirm={async () => {
            await deleteHome(modal.home.public_id);
            await finish('Home deleted.');
          }}
        />
      )}
    </div>
  );
}
