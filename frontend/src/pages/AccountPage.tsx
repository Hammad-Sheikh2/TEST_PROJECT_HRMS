import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Field, Notice, Panel } from '../components/ui';

const MIN_PASSWORD_LENGTH = 12;

export function AccountPage() {
  const { user, replaceToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setMessage({ kind: 'error', text: `The new password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ kind: 'error', text: 'The two new passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ accessToken: string }>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      // The old token is revoked by the password change, so keep this session on the new one
      await replaceToken(result.accessToken);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage({ kind: 'success', text: 'Password changed. Other sessions for this account have been signed out.' });
    } catch (err) {
      setMessage({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>My account</h1>
      <p className="muted">
        Signed in as {user?.username} ({user?.email}), role {user?.role.toLowerCase()}.
      </p>

      <Panel title="Change password">
        <form className="form-grid" onSubmit={(event) => void handleSubmit(event)}>
          <Field label="Current password">
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>
          <Field label={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`}>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
          <Field label="Confirm new password">
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </Field>
          <button type="submit" className="button" disabled={busy}>
            {busy ? 'Saving...' : 'Change password'}
          </button>
        </form>
        {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}
      </Panel>
    </>
  );
}
