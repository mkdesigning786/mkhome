import { useEffect, useState } from 'react';
import { listChannels, createChannel, updateChannel, deleteChannel } from '../api/deviceChannels';
import { useAuth } from '../context/AuthContext';
import ErrorMessage from './ErrorMessage';
import Loading from './Loading';
import ConfirmModal from './ConfirmModal';

export default function DeviceChannelMapper({ deviceId, deviceName, onChannelsChange }) {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [formData, setFormData] = useState({
    channel_number: '',
    channel_name: '',
    channel_type: 'relay',
    gpio_pin: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [maxChannels] = useState(8);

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

  const getChannelByNumber = (number) => channels.find((ch) => ch.channel_number === number);

  const handleChannelClick = (channelNumber) => {
    const existing = getChannelByNumber(channelNumber);
    if (existing) {
      setSelectedChannel(existing);
      setFormData({
        channel_number: existing.channel_number.toString(),
        channel_name: existing.channel_name,
        channel_type: existing.channel_type,
        gpio_pin: existing.gpio_pin || '',
      });
    } else {
      setSelectedChannel(null);
      setFormData({
        channel_number: channelNumber.toString(),
        channel_name: '',
        channel_type: 'relay',
        gpio_pin: '',
      });
    }
    setFormErrors({});
    setShowConfigModal(true);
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
      if (selectedChannel) {
        result = await updateChannel({ ...payload, channel_id: selectedChannel.id });
      } else {
        result = await createChannel(payload);
      }

      if (result?.channel) {
        setChannels((prev) => {
          const updated = selectedChannel
            ? prev.map((c) => (c.id === selectedChannel.id ? result.channel : c))
            : [...prev, result.channel];
          onChannelsChange?.(updated);
          return updated;
        });

        setShowConfigModal(false);
        setSelectedChannel(null);
      }
    } catch (err) {
      if (err.errors) {
        setFormErrors(err.errors);
      } else {
        setError(err.message);
      }
    }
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
      setShowConfigModal(false);
      setSelectedChannel(null);
    } catch (err) {
      setError(err.message);
    }
  };

  const isOwnerOrAdmin = user?.role === 'owner' || user?.role === 'admin';

  if (loading) return <Loading label="Loading channels…" />;

  return (
    <div className="device-channel-mapper">
      <style>{`
        .relay-board {
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
          border-radius: 12px;
          padding: 30px 20px;
          margin-bottom: 30px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
          border: 2px solid #0f3460;
        }

        .board-title {
          text-align: center;
          color: #fff;
          margin-bottom: 30px;
          font-size: 20px;
          font-weight: 600;
          letter-spacing: 2px;
        }

        .channels-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
          gap: 15px;
          margin-bottom: 20px;
        }

        @media (max-width: 768px) {
          .channels-grid {
            grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
            gap: 10px;
          }
        }

        .channel-slot {
          position: relative;
          cursor: pointer;
          transition: transform 0.3s ease, box-shadow 0.3s ease;
        }

        .channel-slot:hover {
          transform: translateY(-2px);
        }

        .channel-pin {
          background: linear-gradient(135deg, #2a2a4e 0%, #1f1f3d 100%);
          border: 2px solid #0f3460;
          border-radius: 8px;
          padding: 15px;
          text-align: center;
          position: relative;
          overflow: hidden;
          transition: all 0.3s ease;
          min-height: 100px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }

        .channel-pin.empty {
          border: 2px dashed #0f3460;
          color: #666;
          background: rgba(26, 26, 46, 0.5);
        }

        .channel-pin.empty:hover {
          border-color: #16a085;
          background: rgba(26, 26, 46, 0.8);
          box-shadow: 0 0 15px rgba(22, 160, 133, 0.3);
        }

        .channel-pin.configured {
          border-color: #16a085;
          background: linear-gradient(135deg, #0f3460 0%, #16213e 100%);
          box-shadow: 0 4px 15px rgba(22, 160, 133, 0.2);
        }

        .channel-pin.on {
          border-color: #27ae60;
          background: linear-gradient(135deg, #1e5631 0%, #0b2e1a 100%);
          box-shadow: 0 0 20px rgba(39, 174, 96, 0.4);
        }

        .channel-pin.off {
          border-color: #e74c3c;
          background: linear-gradient(135deg, #5a1a1a 0%, #3d0e0e 100%);
          box-shadow: 0 0 20px rgba(231, 76, 60, 0.3);
        }

        .channel-number {
          font-size: 12px;
          color: #888;
          margin-bottom: 5px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 1px;
        }

        .channel-label {
          font-size: 14px;
          font-weight: 600;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-bottom: 5px;
        }

        .channel-type-badge {
          display: inline-block;
          font-size: 10px;
          padding: 3px 8px;
          border-radius: 4px;
          background: rgba(22, 160, 133, 0.3);
          color: #16a085;
          text-transform: uppercase;
          margin-bottom: 5px;
        }

        .channel-state {
          font-size: 11px;
          padding: 4px 8px;
          border-radius: 3px;
          font-weight: 600;
        }

        .channel-state.on {
          background: #27ae60;
          color: white;
        }

        .channel-state.off {
          background: #e74c3c;
          color: white;
        }

        .channel-state.unknown {
          background: #95a5a6;
          color: white;
        }

        .channel-pin.empty .add-icon {
          font-size: 24px;
          color: #0f3460;
          transition: color 0.3s ease;
        }

        .channel-pin.empty:hover .add-icon {
          color: #16a085;
        }

        .gpio-indicator {
          position: absolute;
          top: 5px;
          right: 5px;
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #16a085;
          opacity: 0.6;
        }

        .board-legend {
          display: flex;
          flex-wrap: wrap;
          gap: 20px;
          justify-content: center;
          margin-top: 20px;
          padding-top: 20px;
          border-top: 1px solid #0f3460;
        }

        .legend-item {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #ccc;
          font-size: 12px;
        }

        .legend-box {
          width: 16px;
          height: 16px;
          border-radius: 3px;
          border: 1px solid currentColor;
        }

        .config-modal-header {
          background: linear-gradient(135deg, #0f3460 0%, #16213e 100%);
          color: white;
          padding: 20px;
          border-radius: 8px;
          margin-bottom: 20px;
        }

        .config-modal-header h5 {
          margin: 0;
          font-size: 18px;
          font-weight: 600;
        }

        .form-group-inline {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 15px;
        }

        @media (max-width: 768px) {
          .form-group-inline {
            grid-template-columns: 1fr;
          }
        }

        .channel-visual-state {
          margin: 15px 0;
          padding: 10px;
          border-radius: 6px;
          background: #0f3460;
          border-left: 4px solid #16a085;
        }

        .state-badge-large {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 4px;
          font-weight: 600;
          font-size: 14px;
        }

        .state-badge-large.on {
          background: #27ae60;
          color: white;
        }

        .state-badge-large.off {
          background: #e74c3c;
          color: white;
        }

        .state-badge-large.unknown {
          background: #95a5a6;
          color: white;
        }

        .button-group {
          display: flex;
          gap: 10px;
          margin-top: 20px;
        }

        .button-group button {
          flex: 1;
        }

        .info-text {
          font-size: 13px;
          color: #888;
          margin-top: 10px;
        }
      `}</style>

      {/* Header */}
      <div className="card-header d-flex justify-content-between align-items-center mb-3">
        <h5 className="mb-0">🔌 Channel Mapping - {deviceName}</h5>
        <span className="badge bg-info">{channels.length}/{maxChannels} Configured</span>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Relay Board */}
      <div className="relay-board">
        <div className="board-title">⚡ RELAY CONFIGURATION BOARD</div>

        <div className="channels-grid">
          {Array.from({ length: maxChannels }, (_, i) => i + 1).map((channelNum) => {
            const channel = getChannelByNumber(channelNum);
            const isConfigured = !!channel;

            return (
              <div
                key={channelNum}
                className="channel-slot"
                onClick={() => isOwnerOrAdmin && handleChannelClick(channelNum)}
              >
                <div
                  className={`channel-pin ${
                    isConfigured
                      ? `configured ${channel.state}`
                      : 'empty'
                  }`}
                  title={
                    isConfigured
                      ? `${channel.channel_name} - ${channel.state}`
                      : 'Click to configure'
                  }
                >
                  {isConfigured ? (
                    <>
                      {channel.gpio_pin && (
                        <div className="gpio-indicator"></div>
                      )}
                      <div className="channel-number">CH {channel.channel_number}</div>
                      <div className="channel-label">{channel.channel_name}</div>
                      <div className="channel-type-badge">{channel.channel_type}</div>
                      <div className={`channel-state ${channel.state}`}>
                        {channel.state.toUpperCase()}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="add-icon">➕</div>
                      <div className="channel-number">CH {channelNum}</div>
                      <div style={{ fontSize: '11px', color: '#666' }}>
                        {isOwnerOrAdmin ? 'Configure' : 'Not Set'}
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="board-legend">
          <div className="legend-item">
            <div className="legend-box" style={{ borderColor: '#16a085' }}></div>
            <span>Configured</span>
          </div>
          <div className="legend-item">
            <div className="legend-box" style={{ borderColor: '#27ae60' }}></div>
            <span>On</span>
          </div>
          <div className="legend-item">
            <div className="legend-box" style={{ borderColor: '#e74c3c' }}></div>
            <span>Off</span>
          </div>
          <div className="legend-item">
            <div className="legend-box" style={{ borderColor: '#95a5a6' }}></div>
            <span>Unknown</span>
          </div>
          <div className="legend-item">
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#16a085' }}></div>
            <span>GPIO Assigned</span>
          </div>
        </div>
      </div>

      {/* Configuration Modal */}
      {showConfigModal && (
        <div className="modal show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg">
            <div className="modal-content bg-dark text-white">
              <div className="config-modal-header">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h5>{selectedChannel ? 'Edit Channel' : 'Configure Channel'} {formData.channel_number}</h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setShowConfigModal(false)}
                    aria-label="Close"
                  ></button>
                </div>
              </div>

              <div className="modal-body">
                {selectedChannel && (
                  <div className="channel-visual-state">
                    <strong>Current State:</strong>
                    <div className="mt-2">
                      <span className={`state-badge-large ${selectedChannel.state}`}>
                        {selectedChannel.state.toUpperCase()}
                      </span>
                      {selectedChannel.gpio_pin && (
                        <div className="mt-2" style={{ fontSize: '12px', color: '#aaa' }}>
                          GPIO: <code>{selectedChannel.gpio_pin}</code>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit}>
                  <div className="form-group-inline">
                    <div>
                      <label className="form-label">Channel Number *</label>
                      <input
                        type="number"
                        name="channel_number"
                        className={`form-control bg-dark text-white ${
                          formErrors.channel_number ? 'is-invalid' : ''
                        }`}
                        value={formData.channel_number}
                        onChange={handleInputChange}
                        min="1"
                        max="999"
                        disabled={!!selectedChannel}
                        required
                      />
                      {formErrors.channel_number && (
                        <div className="invalid-feedback d-block">{formErrors.channel_number}</div>
                      )}
                    </div>

                    <div>
                      <label className="form-label">Channel Type *</label>
                      <select
                        name="channel_type"
                        className={`form-control bg-dark text-white ${
                          formErrors.channel_type ? 'is-invalid' : ''
                        }`}
                        value={formData.channel_type}
                        onChange={handleInputChange}
                        required
                      >
                        <option value="relay">⚡ Relay (On/Off)</option>
                        <option value="dimmer">💡 Dimmer (0-100%)</option>
                        <option value="sensor">📊 Sensor (Read-only)</option>
                        <option value="other">🔧 Other</option>
                      </select>
                      {formErrors.channel_type && (
                        <div className="invalid-feedback d-block">{formErrors.channel_type}</div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3">
                    <label className="form-label">Channel Name *</label>
                    <input
                      type="text"
                      name="channel_name"
                      className={`form-control bg-dark text-white ${
                        formErrors.channel_name ? 'is-invalid' : ''
                      }`}
                      value={formData.channel_name}
                      onChange={handleInputChange}
                      maxLength="100"
                      placeholder="e.g., Front Light, Garage Door, Temperature Sensor"
                      required
                    />
                    {formErrors.channel_name && (
                      <div className="invalid-feedback d-block">{formErrors.channel_name}</div>
                    )}
                    <div className="info-text">Give this channel a meaningful name</div>
                  </div>

                  <div className="mt-3">
                    <label className="form-label">GPIO Pin Assignment</label>
                    <input
                      type="text"
                      name="gpio_pin"
                      className={`form-control bg-dark text-white ${
                        formErrors.gpio_pin ? 'is-invalid' : ''
                      }`}
                      value={formData.gpio_pin}
                      onChange={handleInputChange}
                      maxLength="20"
                      placeholder="e.g., GPIO17, GPIO27, A0"
                    />
                    {formErrors.gpio_pin && (
                      <div className="invalid-feedback d-block">{formErrors.gpio_pin}</div>
                    )}
                    <div className="info-text">
                      Specify the hardware GPIO pin or port for this channel (optional)
                    </div>
                  </div>

                  <div className="button-group">
                    <button
                      type="submit"
                      className="btn btn-success"
                    >
                      {selectedChannel ? '✏️ Update Channel' : '➕ Create Channel'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setShowConfigModal(false)}
                    >
                      Cancel
                    </button>
                    {selectedChannel && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => setDeleteConfirm(selectedChannel.id)}
                      >
                        🗑️ Delete
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        show={!!deleteConfirm}
        title="Delete Channel"
        message={`Are you sure you want to delete this channel? This action cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirm(null)}
      />

      {/* Info Section */}
      {!isOwnerOrAdmin && channels.length > 0 && (
        <div className="alert alert-info mt-3">
          <small>
            💡 <strong>View Mode:</strong> You can see the channel configuration, but only device owners and admins can make changes.
          </small>
        </div>
      )}

      {isOwnerOrAdmin && channels.length < maxChannels && (
        <div className="alert alert-info mt-3">
          <small>
            💡 <strong>Tip:</strong> Click on any empty channel slot to configure it. You can configure up to {maxChannels} channels.
          </small>
        </div>
      )}
    </div>
  );
}
