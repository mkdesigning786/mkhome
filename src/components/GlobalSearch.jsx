import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHomeAccess } from '../context/HomeAccessContext';
import { useLiveData } from '../context/LiveDataContext';

// Searches the user's real homes, rooms and devices (from the live state data) and jumps to them.
export default function GlobalSearch() {
  const { homes, selectHome } = useHomeAccess();
  const { snapshots } = useLiveData();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);

  const index = useMemo(() => {
    const items = [];
    homes.forEach((h) => {
      items.push({ key: `h-${h.public_id}`, group: 'Homes', icon: 'bi-house-heart', title: h.name, sub: h.public_id, homeId: h.public_id, to: `/homes/${h.public_id}`, hay: `${h.name} ${h.public_id} ${h.address || ''}` });
      const devices = snapshots[h.public_id]?.data?.devices || [];
      const seenRooms = new Set();
      devices.forEach((d) => {
        if (d.room_public_id && !seenRooms.has(d.room_public_id)) {
          seenRooms.add(d.room_public_id);
          items.push({ key: `r-${d.room_public_id}`, group: 'Rooms', icon: 'bi-door-open', title: d.room_name, sub: h.name, homeId: h.public_id, to: `/homes/${h.public_id}/control?room=${encodeURIComponent(d.room_public_id)}`, hay: `${d.room_name} ${h.name}` });
        }
        items.push({ key: `d-${d.public_id}`, group: 'Devices', icon: 'bi-motherboard', title: d.name, sub: `${d.room_name || 'Unassigned'} · ${h.name}`, homeId: h.public_id, to: `/homes/${h.public_id}/control`, hay: `${d.name} ${d.public_id} ${d.room_name} ${d.device_type} ${h.name}` });
      });
    });
    return items;
  }, [homes, snapshots]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    return index.filter((i) => i.hay.toLowerCase().includes(term)).slice(0, 12);
  }, [index, q]);

  useEffect(() => {
    const onDown = (e) => wrap.current && !wrap.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const go = (item) => {
    selectHome(item.homeId);
    setOpen(false);
    setQ('');
    navigate(item.to);
  };

  const groups = ['Homes', 'Rooms', 'Devices'].map((g) => [g, results.filter((r) => r.group === g)]).filter(([, list]) => list.length);

  return (
    <div className="mk-search" ref={wrap} role="search">
      <i className="bi bi-search" />
      <input
        type="search"
        value={q}
        placeholder="Search homes, rooms, devices…"
        aria-label="Search homes, rooms and devices"
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0])}
      />
      {open && q.trim() && (
        <div className="mk-search-results">
          {groups.length === 0 ? (
            <div className="mk-search-empty">No matches for “{q.trim()}”</div>
          ) : (
            groups.map(([g, list]) => (
              <div key={g}>
                <div className="mk-search-group">{g}</div>
                {list.map((r) => (
                  <button type="button" key={r.key} className="mk-search-item" onClick={() => go(r)}>
                    <i className={`bi ${r.icon}`} />
                    <span className="min-w-0">
                      <span className="d-block text-truncate">{r.title}</span>
                      <small className="text-truncate d-block">{r.sub}</small>
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
