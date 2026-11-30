import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

export function useAdminData() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const loaded = useRef(false);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    setError('');
    try {
      const next = await api.data();
      if (id !== latest.current) return; // a newer request is on its way
      loaded.current = true;
      setData(next);
    } catch (e) {
      if (id === latest.current) setError(e.message); // data already on screen stays
    }
  }, []);

  useEffect(() => {
    reload();
    const recover = () => {
      if (!loaded.current) reload();
    };
    window.addEventListener('online', recover);
    window.addEventListener('session-restored', recover);
    return () => {
      window.removeEventListener('online', recover);
      window.removeEventListener('session-restored', recover);
    };
  }, [reload]);

  return { data, error, reload };
}

// Preview URL for a file the person just picked.
export function useObjectUrl(file) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return undefined;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function formatAdded(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
