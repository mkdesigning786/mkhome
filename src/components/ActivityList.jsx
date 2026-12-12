import { commandSummary, formatAge } from '../utils/format';

// tone maps to the .mk-act-* colour classes.
export const STATUS_META = {
  executed: { icon: 'bi-check-circle-fill', label: 'Executed', tone: 'success' },
  success: { icon: 'bi-check-circle-fill', label: 'Executed', tone: 'success' },
  failed: { icon: 'bi-x-circle-fill', label: 'Failed', tone: 'failed' },
  expired: { icon: 'bi-hourglass-bottom', label: 'Expired', tone: 'timeout' },
  timeout: { icon: 'bi-hourglass-bottom', label: 'No response', tone: 'timeout' },
  delivered: { icon: 'bi-arrow-repeat', label: 'Delivered', tone: 'pending' },
  pending: { icon: 'bi-arrow-repeat', label: 'Waiting', tone: 'pending' },
};

// Real command history from the API (device_commands). `age` adds client-side elapsed seconds.
export default function ActivityList({ commands, age = (s) => s, limit, emptyText = 'No commands sent yet.' }) {
  const items = limit ? commands.slice(0, limit) : commands;
  if (items.length === 0) return <p className="text-secondary mb-0">{emptyText}</p>;
  return (
    <ul className="mk-activity">
      {items.map((c) => {
        const meta = STATUS_META[c.status] || STATUS_META.pending;
        return (
          <li key={c.command_uuid}>
            <i className={`bi ${meta.icon} mk-act-${meta.tone}`} />
            <div className="min-w-0">
              <div className="mk-act-title">{commandSummary(c)}</div>
              <div className="mk-act-sub">
                {meta.label}{c.response_message ? ` · ${c.response_message}` : ''}
              </div>
              <div className="mk-act-sub">
                {c.requested_by_name ? `${c.requested_by_name} · ` : ''}{formatAge(age(c.age_seconds))}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
