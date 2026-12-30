import { useState } from 'react';
import type { Account } from '../session';
import { api, ApiError } from '../services/api';
import { formatApiError } from '../utils/errors';

export function SignIn({ onSuccess }: { onSuccess: (account: Account) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      onSuccess(await api.signIn(String(form.get('username')).trim(), String(form.get('token'))));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401
        ? 'Check your username and access token.' : formatApiError(err, 'Unable to sign in.'));
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="rfp-form">
        <div className="overview-banner">
          <strong>RFP Manager</strong>
          <h1>Sign in</h1>
        </div>
        <form onSubmit={signIn}>
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input id="username" name="username" autoComplete="username" required pattern="[^: ]+" />
          </div>
          <div className="form-group">
            <label htmlFor="token">Access token</label>
            <input id="token" name="token" type="password" autoComplete="current-password" required />
          </div>
          {error && <p role="alert" className="error-message">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="form-hint">Use the token issued by your administrator. Refreshing the page ends your session.</p>
        </form>
      </section>
    </main>
  );
}
