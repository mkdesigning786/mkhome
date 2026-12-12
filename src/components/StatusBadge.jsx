// Status chip. `tone`: on | off | warn | info. Without a tone it is derived from common status words.
export default function StatusBadge({ status, tone, label }) {
  const s = String(status ?? 'unknown').toLowerCase();
  const derived =
    tone ||
    (['online', 'active', 'on', '1', 'true', 'healthy', 'connected'].includes(s)
      ? 'on'
      : ['offline', 'inactive', 'off', '0', 'false', 'disabled', 'failed'].includes(s)
        ? 'off'
        : '');
  return <span className={`mk-status ${derived}`}>{label ?? status ?? 'unknown'}</span>;
}
