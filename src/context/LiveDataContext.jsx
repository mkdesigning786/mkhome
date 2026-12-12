import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getDeviceState } from '../api/deviceControl';
import { useHomeAccess } from './HomeAccessContext';
import { OPEN_STATUSES, commandSummary } from '../utils/format';

const LiveDataContext = createContext(null);

const POLL_IDLE_MS = 8000;
const POLL_PENDING_MS = 2000;

/**
 * Live device state for every home the user can access, loaded with the EXISTING
 * devices/state.php endpoint (one request per home) and refreshed while the tab is visible.
 * Failed requests keep the last known data so the UI never blanks out.
 */
export function LiveDataProvider({ children }) {
  const { homes, selectedHome } = useHomeAccess();
  const [snapshots, setSnapshots] = useState({}); // public_id -> { data, error, at }
  const [loading, setLoading] = useState(true);
  const [fetchedAt, setFetchedAt] = useState(null);
  const inflight = useRef(null);
  const homesRef = useRef(homes);
  homesRef.current = homes;
  const homeKey = homes.map((h) => h.public_id).join(',');

  const fetchHomes = useCallback(async (ids) => {
    const results = await Promise.allSettled(ids.map((id) => getDeviceState(id)));
    setSnapshots((prev) => {
      const next = {};
      // Drop snapshots of homes that no longer exist.
      homesRef.current.forEach((h) => {
        if (prev[h.public_id]) next[h.public_id] = prev[h.public_id];
      });
      results.forEach((r, i) => {
        const id = ids[i];
        if (r.status === 'fulfilled') next[id] = { data: r.value, error: '', at: Date.now() };
        else next[id] = { data: prev[id]?.data || null, error: r.reason?.message || 'Unable to load.', at: prev[id]?.at || null };
      });
      return next;
    });
    setFetchedAt(Date.now());
  }, []);

  /** Refresh all homes, or just one. De-duplicates overlapping refreshes. */
  const refresh = useCallback(
    async (onlyHomeId) => {
      if (inflight.current) await inflight.current;
      const ids = onlyHomeId ? [onlyHomeId] : homesRef.current.map((h) => h.public_id);
      if (!ids.length) {
        setLoading(false);
        return;
      }
      const run = fetchHomes(ids).finally(() => {
        inflight.current = null;
        setLoading(false);
      });
      inflight.current = run;
      return run;
    },
    [fetchHomes]
  );

  // Initial load whenever the set of homes changes.
  useEffect(() => {
    if (!homeKey) {
      setSnapshots({});
      setLoading(false);
      return;
    }
    setLoading(true);
    refresh();
  }, [homeKey, refresh]);

  const selectedId = selectedHome?.public_id;
  const selectedData = selectedId ? snapshots[selectedId]?.data : null;
  const hasPending =
    !!selectedData &&
    (selectedData.devices.some((d) => d.pending_commands > 0) ||
      selectedData.recentCommands.some((c) => OPEN_STATUSES.includes(c.status)));

  // Poll: fast while a command waits for its device, slower otherwise, paused in background tabs.
  useEffect(() => {
    if (!homeKey) return undefined;
    let timer;
    let stopped = false;
    const schedule = () => {
      timer = setTimeout(async () => {
        if (!document.hidden) await refresh();
        if (!stopped) schedule();
      }, hasPending ? POLL_PENDING_MS : POLL_IDLE_MS);
    };
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [homeKey, hasPending, refresh]);

  // Alerts are derived only from real device / command fields (no invented history).
  const alerts = useMemo(() => {
    const list = [];
    homes.forEach((h) => {
      const data = snapshots[h.public_id]?.data;
      if (!data) return;
      data.devices.forEach((d) => {
        if (!d.is_online && d.last_seen_at) {
          list.push({ id: `off-${d.public_id}`, tone: 'danger', icon: 'bi-wifi-off', title: `${d.name} is offline`, text: `${d.room_name || 'Unassigned'} · ${h.name}`, to: `/homes/${h.public_id}/control`, homeId: h.public_id });
        } else if (!d.is_online) {
          list.push({ id: `new-${d.public_id}`, tone: 'info', icon: 'bi-plug', title: `${d.name} has never connected`, text: `${d.room_name || 'Unassigned'} · ${h.name}`, to: `/homes/${h.public_id}`, homeId: h.public_id });
        }
      });
      data.recentCommands.forEach((c) => {
        if (['failed', 'expired', 'timeout'].includes(c.status)) {
          list.push({ id: `cmd-${c.command_uuid}`, tone: c.status === 'failed' ? 'danger' : 'warning', icon: c.status === 'failed' ? 'bi-x-octagon' : 'bi-hourglass-bottom', title: commandSummary(c), text: `${c.response_message || (c.status === 'failed' ? 'Command failed' : 'No response from device')} · ${h.name}`, to: `/homes/${h.public_id}/control`, homeId: h.public_id, ageSeconds: c.age_seconds });
        }
      });
    });
    const rank = { danger: 0, warning: 1, info: 2 };
    return list.sort((a, b) => rank[a.tone] - rank[b.tone]);
  }, [homes, snapshots]);

  const value = useMemo(
    () => ({ snapshots, loading, fetchedAt, refresh, alerts }),
    [snapshots, loading, fetchedAt, refresh, alerts]
  );

  return <LiveDataContext.Provider value={value}>{children}</LiveDataContext.Provider>;
}

export function useLiveData() {
  const ctx = useContext(LiveDataContext);
  if (!ctx) throw new Error('useLiveData must be used inside LiveDataProvider');
  return ctx;
}
