import { useEffect, useState } from 'react';

// Re-renders on an interval so relative labels ("12s ago") keep counting between refreshes.
export default function useNow(ms = 5000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
