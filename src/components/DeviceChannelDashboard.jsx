import { useState, useEffect } from 'react';
import { listChannels } from '../api/deviceChannels';
import { useAuth } from '../context/AuthContext';
import Loading from './Loading';
import ErrorMessage from './ErrorMessage';

/**
 * Device Channel Dashboard
 * Shows a detailed overview of all channels with their status, state, and controls
 */
export default function DeviceChannelDashboard({ deviceId, deviceName, onRefresh }) {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterType, setFilterType] = useState('all');
  const [sortBy, setSortBy] = useState('number');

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
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const getFilteredChannels = () => {
    let filtered = channels;

    if (filterType !== 'all') {
      filtered = filtered.filter((ch) => ch.channel_type === filterType);
    }

    if (sortBy === 'number') {
      filtered.sort((a, b) => a.channel_number - b.channel_number);
    } else if (sortBy === 'name') {
      filtered.sort((a, b) => a.channel_name.localeCompare(b.channel_name));
    } else if (sortBy === 'state') {
      const stateOrder = { on: 0, off: 1, unknown: 2 };
      filtered.sort((a, b) => stateOrder[a.state] - stateOrder[b.state]);
    }

    return filtered;
  };

  const getStats = () => {
    const total = channels.length;
    const on = channels.filter((ch) => ch.state === 'on').length;
    const off = channels.filter((ch) => ch.state === 'off').length;
    const unknown = channels.filter((ch) => ch.state === 'unknown').length;
    const withGpio = channels.filter((ch) => ch.gpio_pin).length;

    return { total, on, off, unknown, withGpio };
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'relay':
        return '⚡';
      case 'dimmer':
        return '💡';
      case 'sensor':
        return '📊';
      default:
        return '🔧';
    }
  };

  const getStateColor = (state) => {
    switch (state) {
      case 'on':
        return '#27ae60';
      case 'off':
        return '#e74c3c';
      case 'unknown':
        return '#95a5a6';
      default:
        return '#3498db';
    }
  };

  if (loading) return <Loading label="Loading dashboard…" />;

  const stats = getStats();
  const filteredChannels = getFilteredChannels();

  return (
    <div className="device-channel-dashboard">
      <style>{`
        .dashboard-header {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          padding: 25px;
          border-radius: 10px;
          margin-bottom: 25px;
        }

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
          gap: 15px;
          margin-top: 15px;
        }

        .stat-card {
          background: rgba(255, 255, 255, 0.1);
          padding: 15px;
          border-radius: 8px;
          text-align: center;
          border: 1px solid rgba(255, 255, 255, 0.2);
          backdrop-filter: blur(10px);
        }

        .stat-number {
          font-size: 28px;
          font-weight: 700;
          display: block;
        }

        .stat-label {
          font-size: 12px;
          text-transform: uppercase;
          margin-top: 5px;
          opacity: 0.9;
          letter-spacing: 0.5px;
        }

        .controls-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          margin-bottom: 20px;
          flex-wrap: wrap;
        }

        .filter-group {
          display: flex;
          gap: 10px;
          align-items: center;
        }

        .filter-group select,
        .filter-group button {
          padding: 8px 12px;
          border-radius: 6px;
          border: 1px solid #ddd;
          background: white;
          cursor: pointer;
          font-size: 14px;
        }

        .filter-group select:hover,
        .filter-group button:hover {
          background: #f8f9fa;
        }

        .channels-table {
          border-collapse: collapse;
          width: 100%;
          background: white;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        }

        .channels-table thead {
          background: #f8f9fa;
          border-bottom: 2px solid #dee2e6;
        }

        .channels-table th {
          padding: 15px;
          text-align: left;
          font-weight: 600;
          color: #333;
          text-transform: uppercase;
          font-size: 12px;
          letter-spacing: 0.5px;
        }

        .channels-table td {
          padding: 15px;
          border-bottom: 1px solid #dee2e6;
        }

        .channels-table tbody tr {
          transition: background-color 0.3s ease;
        }

        .channels-table tbody tr:hover {
          background-color: #f8f9fa;
        }

        .channel-row-number {
          font-weight: 600;
          color: #667eea;
          font-size: 16px;
        }

        .channel-row-name {
          font-weight: 500;
          color: #333;
        }

        .channel-type-label {
          display: inline-block;
          padding: 4px 10px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: 600;
          background: #e3f2fd;
          color: #1976d2;
        }

        .channel-state-badge {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .channel-state-badge.on {
          background: #d4edda;
          color: #155724;
        }

        .channel-state-badge.off {
          background: #f8d7da;
          color: #721c24;
        }

        .channel-state-badge.unknown {
          background: #e2e3e5;
          color: #383d41;
        }

        .gpio-pin-code {
          font-family: 'Courier New', monospace;
          background: #f5f5f5;
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 12px;
          color: #333;
          display: inline-block;
        }

        .empty-state {
          text-align: center;
          padding: 40px 20px;
          color: #999;
        }

        .empty-state-icon {
          font-size: 48px;
          margin-bottom: 15px;
        }

        .empty-state-text {
          font-size: 16px;
          margin-bottom: 10px;
        }

        .empty-state-hint {
          font-size: 14px;
          color: #bbb;
        }

        .channel-row-highlight {
          background: linear-gradient(90deg, rgba(102, 126, 234, 0.05) 0%, transparent 100%);
        }

        @media (max-width: 768px) {
          .controls-bar {
            flex-direction: column;
            align-items: stretch;
          }

          .filter-group {
            flex-direction: column;
          }

          .filter-group select,
          .filter-group button {
            width: 100%;
          }

          .stats-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }

        .table-scroll {
          overflow-x: auto;
          border-radius: 8px;
        }

        .state-indicator {
          display: inline-block;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          margin-right: 8px;
        }
      `}</style>

      {error && <ErrorMessage message={error} />}

      {/* Header with Stats */}
      <div className="dashboard-header">
        <div>
          <h4 className="mb-0">📊 Channel Status Dashboard</h4>
          <small>Device: {deviceName}</small>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-number">{stats.total}</span>
            <span className="stat-label">Total</span>
          </div>
          <div className="stat-card">
            <span className="stat-number" style={{ color: '#27ae60' }}>
              {stats.on}
            </span>
            <span className="stat-label">On</span>
          </div>
          <div className="stat-card">
            <span className="stat-number" style={{ color: '#e74c3c' }}>
              {stats.off}
            </span>
            <span className="stat-label">Off</span>
          </div>
          <div className="stat-card">
            <span className="stat-number" style={{ color: '#95a5a6' }}>
              {stats.unknown}
            </span>
            <span className="stat-label">Unknown</span>
          </div>
          <div className="stat-card">
            <span className="stat-number" style={{ color: '#3498db' }}>
              {stats.withGpio}
            </span>
            <span className="stat-label">GPIO Set</span>
          </div>
        </div>
      </div>

      {/* Controls */}
      {channels.length > 0 && (
        <div className="controls-bar">
          <div className="filter-group">
            <label style={{ fontWeight: 600, margin: 0 }}>Filter:</label>
            <select value={filterType} onChange={(e) => setFilterType(e.target.value)}>
              <option value="all">All Types</option>
              <option value="relay">⚡ Relay</option>
              <option value="dimmer">💡 Dimmer</option>
              <option value="sensor">📊 Sensor</option>
              <option value="other">🔧 Other</option>
            </select>
          </div>

          <div className="filter-group">
            <label style={{ fontWeight: 600, margin: 0 }}>Sort:</label>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="number">Channel Number</option>
              <option value="name">Name</option>
              <option value="state">State</option>
            </select>
          </div>

          <button
            className="btn btn-sm btn-primary"
            onClick={() => loadChannels(new AbortController().signal)}
          >
            🔄 Refresh
          </button>
        </div>
      )}

      {/* Channels Table */}
      {filteredChannels.length > 0 ? (
        <div className="table-scroll">
          <table className="channels-table">
            <thead>
              <tr>
                <th style={{ width: '80px' }}>Channel</th>
                <th style={{ width: '150px' }}>Name</th>
                <th style={{ width: '100px' }}>Type</th>
                <th style={{ width: '100px' }}>State</th>
                <th style={{ width: '120px' }}>GPIO Pin</th>
                <th style={{ width: '150px' }}>Created</th>
                <th style={{ width: '150px' }}>Updated</th>
              </tr>
            </thead>
            <tbody>
              {filteredChannels.map((channel) => (
                <tr key={channel.id} className="channel-row-highlight">
                  <td>
                    <span className="channel-row-number">
                      {getTypeIcon(channel.channel_type)} CH{channel.channel_number}
                    </span>
                  </td>
                  <td className="channel-row-name">{channel.channel_name}</td>
                  <td>
                    <span className="channel-type-label">
                      {channel.channel_type}
                    </span>
                  </td>
                  <td>
                    <span className={`channel-state-badge ${channel.state}`}>
                      <span
                        className="state-indicator"
                        style={{ backgroundColor: getStateColor(channel.state) }}
                      ></span>
                      {channel.state}
                    </span>
                  </td>
                  <td>
                    {channel.gpio_pin ? (
                      <code className="gpio-pin-code">{channel.gpio_pin}</code>
                    ) : (
                      <span style={{ color: '#ccc' }}>Not Set</span>
                    )}
                  </td>
                  <td style={{ fontSize: '12px', color: '#999' }}>
                    {new Date(channel.created_at).toLocaleString()}
                  </td>
                  <td style={{ fontSize: '12px', color: '#999' }}>
                    {new Date(channel.updated_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <div className="empty-state-text">No Channels Found</div>
          <div className="empty-state-hint">
            {channels.length === 0
              ? 'No channels configured for this device yet. Add channels using the channel mapper.'
              : 'No channels match your filter criteria.'}
          </div>
        </div>
      )}

      {/* Summary */}
      {channels.length > 0 && (
        <div className="mt-4 p-3 bg-light rounded" style={{ fontSize: '12px', color: '#666' }}>
          <strong>Summary:</strong> Showing {filteredChannels.length} of {channels.length} channels.
          Last updated: {new Date().toLocaleTimeString()}
        </div>
      )}
    </div>
  );
}
