import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { listHomes } from '../api/homes';
import { useAuth } from './AuthContext';

const HomeAccessContext = createContext(null);
const SELECTED_KEY = 'mk:selectedHome';

// Browser storage can be unavailable (private mode); the selection then lives in memory only.
const readSelected = () => {
  try {
    return window.localStorage.getItem(SELECTED_KEY) || '';
  } catch {
    return '';
  }
};

export function HomeAccessProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [homes, setHomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(readSelected);

  const reloadHomes = useCallback(async () => {
    if (!user) {
      setHomes([]);
      setError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      setHomes(await listHomes());
    } catch (err) {
      setError(err.message || 'Unable to load homes.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) {
      setLoading(true);
      return;
    }
    reloadHomes();
  }, [authLoading, reloadHomes]);

  // The selected home is always one the user can access: fall back to the first home.
  const selectedHome = useMemo(
    () => homes.find((h) => h.public_id === selectedId) || homes[0] || null,
    [homes, selectedId]
  );

  const selectHome = useCallback((publicId) => {
    setSelectedId(publicId);
    try {
      window.localStorage.setItem(SELECTED_KEY, publicId);
    } catch {
      // ignore: selection still works for this session
    }
  }, []);

  const value = useMemo(
    () => ({ homes, loading: authLoading || loading, error, reloadHomes, selectedHome, selectHome }),
    [homes, authLoading, loading, error, reloadHomes, selectedHome, selectHome]
  );

  return <HomeAccessContext.Provider value={value}>{children}</HomeAccessContext.Provider>;
}

export function useHomeAccess() {
  const context = useContext(HomeAccessContext);
  if (!context) throw new Error('useHomeAccess must be used inside HomeAccessProvider');
  return context;
}