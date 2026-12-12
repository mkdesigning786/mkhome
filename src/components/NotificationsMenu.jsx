import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveData } from '../context/LiveDataContext';

// Bell with a dropdown of alerts derived from real device and command state.
export default function NotificationsMenu() {
  const { alerts } = useLiveData();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const urgent = alerts.filter((a) => a.tone !== 'info').length;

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

  return (
    <div className="mk-popover-wrap" ref={wrap}>
      <button type="button" className="mk-icon-btn" aria-label={`Notifications${urgent ? `, ${urgent} need attention` : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <i className="bi bi-bell" />
        {urgent > 0 && <span className="mk-dot">{urgent > 9 ? '9+' : urgent}</span>}
      </button>
      {open && (
        <div className="mk-popover" role="dialog" aria-label="Notifications">
          <div className="mk-popover-head">
            <span>Notifications</span>
            {alerts.length > 0 && <span className="mk-status info">{alerts.length}</span>}
          </div>
          <div className="mk-popover-list">
            {alerts.length === 0 ? (
              <div className="mk-search-empty"><i className="bi bi-check2-circle d-block fs-3 text-success mb-1" />All clear, nothing needs attention.</div>
            ) : (
              alerts.slice(0, 6).map((a) => (
                <Link key={a.id} to={a.to} className={`mk-alert ${a.tone}`} onClick={() => setOpen(false)}>
                  <i className={`bi ${a.icon}`} />
                  <div className="min-w-0"><strong className="text-truncate d-block">{a.title}</strong><small>{a.text}</small></div>
                </Link>
              ))
            )}
          </div>
          <Link to="/notifications" className="mk-popover-foot" onClick={() => setOpen(false)}>View all notifications</Link>
        </div>
      )}
    </div>
  );
}
