import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { listHomes } from '../api/homes';
import { useAuth } from './AuthContext';

const HomeAccessContext = createContext(null);

export function HomeAccessProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const [homes, setHomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  const value = useMemo(
    () => ({ homes, loading: authLoading || loading, error, reloadHomes }),
    [homes, authLoading, loading, error, reloadHomes]
  );

  return <HomeAccessContext.Provider value={value}>{children}</HomeAccessContext.Provider>;
}

export function useHomeAccess() {
  const context = useContext(HomeAccessContext);
  if (!context) throw new Error('useHomeAccess must be used inside HomeAccessProvider');
  return context;
}