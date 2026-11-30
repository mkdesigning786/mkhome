import { useEffect, useState } from 'react';
import { listChannels, createChannel, updateChannel, deleteChannel } from '../api/deviceChannels';
import { useAuth } from '../context/AuthContext';
import ErrorMessage from './ErrorMessage';
import Loading from './Loading';
import ConfirmModal from './ConfirmModal';

export default function DeviceChannelsManager({ deviceId, deviceName, onChannelsChange }) {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    channel_number: '',
    channel_name: '',
    channel_type: 'relay',
    gpio_pin: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Fetch channels
  useEffect(() => {
    const controller = new AbortController();
    loadChannels(controller.signal);
    return () => controller.abort();
  }, [deviceId]);

  const loadChannels = async (signal) => {
    try {
      setLoading(true);
      setError(null);
      const data = await listChannels(deviceId, signal);
      setChannels(data.channels || []);
      onChannelsChange?.(data.channels || []);
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  };

  const resetForm = () => {
    setFormData({
      channel_number: '',
      channel_name: '',
      channel_type: 'relay',
      gpio_pin: '',
    });
    setFormErrors({});
    setEditingId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormErrors({});

    try {
      const payload = {
        ...formData,
        channel_number: parseInt(formData.channel_number),
        device_id: deviceId,
      };

      let result;
      if (editingId) {
        result = await updateChannel({ ...payload, channel_id: editingId });
      } else {
        result = await createChannel(payload);
      }

      if (result?.channel) {
        setChannels((prev) => {
          const updated = editingId
            ? prev.map((c) => (c.id === editingId ? result.channel : c))
            : [...prev, result.channel];
          onChannelsChange?.(updated);
          return updated;
        });

        resetForm();
        setShowForm(false);
      }
    } catch (err) {
      if (err.errors) {
        setFormErrors(err.errors);
      } else {
        setError(err.message);
      }
    }
  };

  const handleEdit = (channel) => {
    setFormData({
      channel_number: channel.channel_number.toString(),
      channel_name: channel.channel_name,
      channel_type: channel.channel_type,
      gpio_pin: channel.gpio_pin || '',
    });
    setEditingId(channel.id);
    setShowForm(true);
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    try {
      await deleteChannel(deleteConfirm);
      setChannels((prev) => {
        const updated = prev.filter((c) => c.id !== deleteConfirm);
        onChannelsChange?.(updated);
        return updated;
      });
      setDeleteConfirm(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const isOwnerOrAdmin = user?.role === 'owner' || user?.role === 'admin';

  if (loading) return <Loading label="Loading channels…" />;

  return (
    <div className="card">
      <div className="card-header d-flex justify-content-between align-items-center">
        <h5 className="mb-0">Channels - {deviceName}</h5>
        {isOwnerOrAdmin && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => {
              resetForm();
              setShowForm(!showForm);
            }}
          >
            <i className="bi bi-plus-circle"></i> Add Channel
          </button>
        )}
      </div>

      <div className="card-body">
        {error && <ErrorMessage message={error} />}

        {showForm && (
          <div className="mb-4 p-3 bg-dark border rounded">
            <h6 className="mb-3">{editingId ? 'Edit Channel' : 'New Channel'}</h6>
            <form onSubmit={handleSubmit}>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label">Channel Number *</label>
                  <input
                    type="number"
                    name="channel_number"
                    className={`form-control ${formErrors.channel_number ? 'is-invalid' : ''}`}
                    value={formData.channel_number}
                    onChange={handleInputChange}
                    min="1"
                    max="999"
                    disabled={!!editingId}
                    required
                  />
                  {formErrors.channel_number && (
                    <div className="invalid-feedback d-block">{formErrors.channel_number}</div>
                  )}
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">Channel Type *</label>
                  <select
                    name="channel_type"
                    className={`form-control ${formErrors.channel_type ? 'is-invalid' : ''}`}
                    value={formData.channel_type}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="relay">Relay</option>
                    <option value="dimmer">Dimmer</option>
                    <option value="sensor">Sensor</option>
                    <option value="other">Other</option>
                  </select>
                  {formErrors.channel_type && (
                    <div className="invalid-feedback d-block">{formErrors.channel_type}</div>
                  )}
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">Channel Name *</label>
                  <input
                    type="text"
                    name="channel_name"
                    className={`form-control ${formErrors.channel_name ? 'is-invalid' : ''}`}
                    value={formData.channel_name}
                    onChange={handleInputChange}
                    maxLength="100"
                    placeholder="e.g., Front Light"
                    required
                  />
                  {formErrors.channel_name && (
                    <div className="invalid-feedback d-block">{formErrors.channel_name}</div>
                  )}
                </div>

                <div className="col-md-6 mb-3">
                  <label className="form-label">GPIO Pin</label>
                  <input
                    type="text"
                    name="gpio_pin"
                    className={`form-control ${formErrors.gpio_pin ? 'is-invalid' : ''}`}
                    value={formData.gpio_pin}
                    onChange={handleInputChange}
                    maxLength="20"
                    placeholder="e.g., GPIO17"
                  />
                  {formErrors.gpio_pin && (
                    <div className="invalid-feedback d-block">{formErrors.gpio_pin}</div>
                  )}
                </div>
              </div>

              <div className="d-flex gap-2">
                <button type="submit" className="btn btn-success">
                  {editingId ? 'Update Channel' : 'Create Channel'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {channels.length === 0 ? (
          <p className="text-muted text-center py-4">No channels configured yet</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm table-hover">
              <thead>
                <tr>
                  <th>Channel #</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>GPIO Pin</th>
                  <th>State</th>
                  {isOwnerOrAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {channels.map((channel) => (
                  <tr key={channel.id}>
                    <td>
                      <span className="badge bg-info">{channel.channel_number}</span>
                    </td>
                    <td>{channel.channel_name}</td>
                    <td>
                      <span className="badge bg-secondary">{channel.channel_type}</span>
                    </td>
                    <td>{channel.gpio_pin || '-'}</td>
                    <td>
                      <span
                        className={`badge ${
                          channel.state === 'on'
                            ? 'bg-success'
                            : channel.state === 'off'
                              ? 'bg-danger'
                              : 'bg-secondary'
                        }`}
                      >
                        {channel.state}
                      </span>
                    </td>
                    {isOwnerOrAdmin && (
                      <td>
                        <button
                          className="btn btn-sm btn-warning me-2"
                          onClick={() => handleEdit(channel)}
                          title="Edit channel"
                        >
                          <i className="bi bi-pencil"></i>
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => setDeleteConfirm(channel.id)}
                          title="Delete channel"
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        show={!!deleteConfirm}
        title="Delete Channel"
        message="Are you sure you want to delete this channel? This action cannot be undone."
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
