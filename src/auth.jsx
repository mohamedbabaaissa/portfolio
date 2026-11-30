import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { api } from './api';
import { useOnline } from './components.jsx';

const AuthContext = createContext(null);

// Wraps only the admin routes, so the public site never calls the login API.
export function AuthShell() {
  // loading | in | out | expired (session ran out while working) | error (could not check)
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    setStatus('loading');
    try {
      await api.me();
      setStatus('in');
    } catch (e) {
      // Only the server saying "no" means logged out. A bad connection does not.
      if (e.status === 401 && e.kind === 'http') setStatus('out');
      else {
        setError(e.message);
        setStatus('error');
      }
    }
  }, []);

  useEffect(() => {
    check();
    const expire = () => setStatus((s) => (s === 'in' ? 'expired' : s));
    window.addEventListener('session-expired', expire);

    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      window.removeEventListener('session-expired', expire);
      meta.remove();
    };
  }, [check]);

  useOnline(
    useCallback(() => {
      if (status === 'error') check();
    }, [status, check])
  );

  const login = async (username, password) => {
    await api.login(username, password);
    setStatus('in');
    window.dispatchEvent(new Event('session-restored'));
  };
  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // the cookie is gone or the server is down; either way show the login
    }
    setStatus('out');
  };

  return (
    <AuthContext.Provider value={{ status, error, check, login, logout }}>
      <Outlet />
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
