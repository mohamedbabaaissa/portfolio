import { useState } from 'react';
import { useAuth } from '../auth.jsx';

// Shown on top of the page when the session ends, so nothing typed is lost.
export default function ReLogin() {
  const { login, logout } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="adm relogin" role="dialog" aria-modal="true" aria-labelledby="relogin-title">
      <form className="card" onSubmit={submit}>
        <h2 id="relogin-title">Your session ended</h2>
        <p className="help">Log in to continue. What you typed is still on the page; press Save again afterwards.</p>
        <div className="field">
          <label htmlFor="re-username">Username</label>
          <input
            id="re-username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="re-password">Password</label>
          <input
            id="re-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="buttons">
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
          <button className="btn" type="button" onClick={logout}>
            Discard and log out
          </button>
        </div>
        {error && (
          <p className="note err" role="alert">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
