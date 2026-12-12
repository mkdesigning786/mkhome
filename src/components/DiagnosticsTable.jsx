import { deviceHealth, formatAge, NEVER } from '../utils/format';
import StatusBadge from './StatusBadge';

// Per-device diagnostics from the live state API. `age` adds client-side elapsed seconds.
export default function DiagnosticsTable({ devices, limit, age = (s) => s }) {
  const rows = limit ? devices.slice(0, limit) : devices;
  return (
    <div className="mk-table-wrap">
      <table className="table mk-table align-middle mb-0">
        <thead>
          <tr>
            <th>Device</th><th>Device ID</th><th>Status</th><th>Last seen</th><th>Connection</th><th>Last response</th><th>Health</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const health = deviceHealth(d);
            return (
              <tr key={d.public_id}>
                <td data-label="Device"><strong>{d.name}</strong><div className="mk-cell-sub">{d.room_name}</div></td>
                <td data-label="Device ID"><code>{d.public_id}</code></td>
                <td data-label="Status"><StatusBadge tone={d.is_online ? 'on' : NEVER(d) ? 'info' : 'off'} label={d.is_online ? 'Online' : NEVER(d) ? 'Never connected' : 'Offline'} /></td>
                <td data-label="Last seen">{d.last_seen_at || 'Never'}</td>
                <td data-label="Connection" className="text-capitalize">{d.connection_state || 'unknown'}</td>
                <td data-label="Last response">{d.last_response_at ? formatAge(age(d.last_response_age_seconds)) : '—'}</td>
                <td data-label="Health"><StatusBadge tone={health.tone} label={health.label} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
