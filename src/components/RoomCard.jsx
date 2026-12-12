import { Link } from 'react-router-dom';
import { roomIcon } from '../utils/format';
import StatusBadge from './StatusBadge';

// Room summary card. Counts come from the live device list; the icon is derived from the room's name.
export default function RoomCard({ room, to }) {
  const { name, total, online } = room;
  const offline = total - online;
  const status = total === 0 ? { label: 'No devices', tone: 'info' } : offline === 0 ? { label: 'All online', tone: 'on' } : online === 0 ? { label: 'Offline', tone: 'off' } : { label: `${offline} offline`, tone: 'warn' };
  return (
    <div className="mk-room">
      <div className="mk-room-top">
        <div className="mk-room-icon"><i className={`bi ${roomIcon(name)}`} /></div>
        <StatusBadge tone={status.tone} label={status.label} />
      </div>
      <h6 className="mk-room-name text-truncate" title={name}>{name}</h6>
      <div className="mk-room-meta">
        <span><strong>{total}</strong> device{total === 1 ? '' : 's'}</span>
        <span><strong>{online}</strong> online</span>
      </div>
      <div className="mk-room-bar" aria-hidden="true"><i style={{ width: total ? `${(online / total) * 100}%` : '0%' }} /></div>
      <Link to={to} className="mk-room-go">
        Open room <i className="bi bi-arrow-right" />
      </Link>
    </div>
  );
}
