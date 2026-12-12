// Dashboard metric card. tone: '' | success | danger | purple | blue. `live` adds a pulsing indicator.
export default function StatCard({ icon, value, label, note, tone = '', live = false }) {
  return (
    <div className={`mk-stat ${tone} ${live ? 'live' : ''}`}>
      <i className={`bi ${icon}`} />
      <div className="mk-stat-body">
        <strong>{value}</strong>
        <span>{label}</span>
        {note && <div className="mk-stat-note">{note}</div>}
      </div>
    </div>
  );
}
