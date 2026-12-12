import EmptyState from './EmptyState';

const Bar = ({ label, value, max, tone }) => (
  <div className="mk-bar-row">
    <span className="mk-bar-label">{label}</span>
    <div className="mk-bar-track"><i className={tone} style={{ width: max ? `${(value / max) * 100}%` : 0 }} /></div>
    <b>{value}</b>
  </div>
);

/**
 * Charts built ONLY from data the backend returns: current channel states and the recent command log.
 * The API stores no online/offline history or usage data, so those are shown as an honest empty state.
 */
export default function LiveInsights({ devices, commands }) {
  const channels = devices.flatMap((d) => d.channels);
  const on = channels.filter((c) => c.state === 'on').length;
  const off = channels.filter((c) => c.state === 'off').length;
  const unknown = channels.length - on - off;

  const acts = commands.reduce(
    (a, c) => {
      const act = String(c.action || '').toLowerCase();
      if (act === 'on') a.on += 1;
      if (act === 'off') a.off += 1;
      if (['executed', 'success'].includes(c.status)) a.ok += 1;
      else if (c.status === 'failed') a.failed += 1;
      else if (['expired', 'timeout'].includes(c.status)) a.timeout += 1;
      else a.pending += 1;
      return a;
    },
    { on: 0, off: 0, ok: 0, failed: 0, timeout: 0, pending: 0 }
  );
  const maxAct = Math.max(acts.on, acts.off, 1);
  const maxOut = Math.max(acts.ok, acts.failed, acts.timeout, acts.pending, 1);

  // Ring: share of channels currently ON.
  const R = 44;
  const C = 2 * Math.PI * R;
  const share = channels.length ? on / channels.length : 0;

  if (channels.length === 0 && commands.length === 0) {
    return <EmptyState compact icon="bi-graph-up" title="No activity data yet" text="Charts appear here once this home has channels and commands." />;
  }

  return (
    <div className="mk-insights">
      <div className="mk-insight">
        <h6>Channels right now</h6>
        <div className="mk-ring">
          <svg viewBox="0 0 110 110" role="img" aria-label={`${on} of ${channels.length} channels on`}>
            <circle cx="55" cy="55" r={R} className="track" />
            <circle cx="55" cy="55" r={R} className="value" strokeDasharray={`${C * share} ${C}`} transform="rotate(-90 55 55)" />
          </svg>
          <div><strong>{on}</strong><span>of {channels.length} ON</span></div>
        </div>
        <div className="mk-legend"><span><i className="dot cyan" />On {on}</span><span><i className="dot dim" />Off {off}</span>{unknown > 0 && <span><i className="dot warn" />Unknown {unknown}</span>}</div>
      </div>

      <div className="mk-insight">
        <h6>ON / OFF activity <small>last {commands.length} commands</small></h6>
        {commands.length === 0 ? <p className="text-secondary small mb-0">No commands sent yet.</p> : (
          <>
            <Bar label="Switched ON" value={acts.on} max={maxAct} tone="cyan" />
            <Bar label="Switched OFF" value={acts.off} max={maxAct} tone="purple" />
            <div className="mk-bar-gap" />
            <Bar label="Executed" value={acts.ok} max={maxOut} tone="green" />
            <Bar label="Failed" value={acts.failed} max={maxOut} tone="red" />
            <Bar label="No response" value={acts.timeout} max={maxOut} tone="amber" />
            {acts.pending > 0 && <Bar label="Waiting" value={acts.pending} max={maxOut} tone="cyan" />}
          </>
        )}
      </div>

      <div className="mk-insight mk-insight-note">
        <i className="bi bi-clock-history" />
        <div>
          <h6>History &amp; usage trends</h6>
          <p>The backend does not record online/offline history or usage over time yet, so no trend charts are shown instead of made-up ones.</p>
        </div>
      </div>
    </div>
  );
}
