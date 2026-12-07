import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import type { EmployeeView, Page, Role, UserAccount } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Empty, Field, Loading, Notice, Pager, Panel, StatusBadge } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDateTime } from '../lib/format';

const PAGE_SIZE = 20;

/** HR may assign HR, Manager and Employee roles. Only Admin may create or change Admin accounts. */
function roleOptions(isAdmin: boolean): Role[] {
  return isAdmin ? ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'] : ['HR', 'MANAGER', 'EMPLOYEE'];
}

type Message = { kind: 'success' | 'error'; text: string } | null;

export function UsersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState<Message>(null);

  const accounts = useLoad(
    () => api<Page<UserAccount>>('/users', { query: { search, page, pageSize: PAGE_SIZE } }),
    [search, page, revision],
  );
  const people = useLoad(() => api<Page<EmployeeView>>('/employees', { query: { pageSize: 100 } }), []);

  return (
    <>
      <h1>Users</h1>
      <p className="muted">
        Sign-in accounts. Each account can be linked to one employee record. Deactivating an account blocks sign-in at
        once.
      </p>
      {message ? <Notice kind={message.kind}>{message.text}</Notice> : null}

      <CreateUserPanel
        isAdmin={isAdmin}
        employees={people.data?.data ?? []}
        onCreated={() => {
          setMessage({ kind: 'success', text: 'Account created.' });
          setRevision((value) => value + 1);
        }}
        onError={(text) => setMessage({ kind: 'error', text })}
      />

      <Panel title="All accounts">
        <Field label="Search username or email">
          <input
            className="input"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </Field>

        {accounts.loading ? <Loading /> : null}
        {accounts.error ? <Notice kind="error">{accounts.error}</Notice> : null}
        {accounts.data && accounts.data.data.length === 0 ? <Empty>No accounts match.</Empty> : null}
        {accounts.data && accounts.data.data.length > 0 ? (
          <div className="table-wrap" style={{ marginTop: '0.75rem' }}>
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Active</th>
                  <th>Linked employee</th>
                  <th>Last sign-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {accounts.data.data.map((account) => (
                  <AccountRow
                    key={account.id}
                    account={account}
                    isAdmin={isAdmin}
                    employees={people.data?.data ?? []}
                    onSaved={(text) => {
                      setMessage({ kind: 'success', text });
                      setRevision((value) => value + 1);
                    }}
                    onError={(text) => setMessage({ kind: 'error', text })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {accounts.data ? (
          <Pager
            page={accounts.data.meta.page}
            totalPages={accounts.data.meta.totalPages}
            total={accounts.data.meta.total}
            onPage={setPage}
          />
        ) : null}
      </Panel>
    </>
  );
}

function CreateUserPanel({
  isAdmin,
  employees,
  onCreated,
  onError,
}: {
  isAdmin: boolean;
  employees: EmployeeView[];
  onCreated: () => void;
  onError: (text: string) => void;
}) {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('EMPLOYEE');
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await api('/users', {
        method: 'POST',
        body: { username: username.trim(), email: email.trim(), password, role, employeeId: employeeId || undefined },
      });
      setUsername('');
      setEmail('');
      setPassword('');
      setEmployeeId('');
      onCreated();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Create account">
      <p className="muted">
        The password must be at least 12 characters. Share it with the person through a secure channel.
      </p>
      <form className="form-grid" onSubmit={(event) => void handleSubmit(event)}>
        <Field label="Username">
          <input className="input" required value={username} onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label="Email">
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Temporary password">
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Field label="Role">
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {roleOptions(isAdmin).map((option) => (
              <option key={option} value={option}>
                {option.toLowerCase()}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Linked employee (optional)">
          <select className="select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">None</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.firstName} {employee.lastName} ({employee.employeeCode})
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="button" disabled={busy}>
          Create account
        </button>
      </form>
    </Panel>
  );
}

function AccountRow({
  account,
  isAdmin,
  employees,
  onSaved,
  onError,
}: {
  account: UserAccount;
  isAdmin: boolean;
  employees: EmployeeView[];
  onSaved: (text: string) => void;
  onError: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [role, setRole] = useState<Role>(account.role);
  const [isActive, setIsActive] = useState(account.isActive);
  const [employeeId, setEmployeeId] = useState(account.employeeId ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Only Admin can see or change Admin accounts; the API enforces this too
  const locked = account.role === 'ADMIN' && !isAdmin;

  function startEditing() {
    setRole(account.role);
    setIsActive(account.isActive);
    setEmployeeId(account.employeeId ?? '');
    setNewPassword('');
    setEditing(true);
  }

  async function save() {
    setBusy(true);
    try {
      await api(`/users/${account.id}`, {
        method: 'PATCH',
        body: { role, isActive, employeeId: employeeId || null },
      });
      setEditing(false);
      onSaved(`Saved changes to ${account.username}.`);
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!window.confirm(`Set a new password for ${account.username}? They will have to sign in again.`)) {
      return;
    }
    setBusy(true);
    try {
      await api(`/users/${account.id}/reset-password`, { method: 'POST', body: { newPassword } });
      setNewPassword('');
      onSaved(`Password reset for ${account.username}. Their existing sessions have ended.`);
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <tr>
        <td>{account.username}</td>
        <td>{account.email}</td>
        <td>{account.role.toLowerCase()}</td>
        <td>
          <StatusBadge value={account.isActive ? 'ACTIVE' : 'INACTIVE'} />
        </td>
        <td>{account.employee ? `${account.employee.firstName} ${account.employee.lastName}` : '—'}</td>
        <td>{formatDateTime(account.lastLoginAt)}</td>
        <td>
          {locked ? (
            <span className="muted">Admin account</span>
          ) : (
            <button type="button" className="button secondary small" onClick={startEditing} disabled={editing}>
              Edit
            </button>
          )}
        </td>
      </tr>
      {editing ? (
        <tr>
          <td colSpan={7}>
            <div className="row-form">
              <div className="form-grid">
                <Field label="Role">
                  <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                    {roleOptions(isAdmin).map((option) => (
                      <option key={option} value={option}>
                        {option.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Linked employee">
                  <select className="select" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                    <option value="">None</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.firstName} {employee.lastName} ({employee.employeeCode})
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="field checkbox">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
                  <span>Account can sign in</span>
                </label>
              </div>
              <div className="actions" style={{ marginTop: '0.6rem' }}>
                <button type="button" className="button small" disabled={busy} onClick={() => void save()}>
                  Save changes
                </button>
                <button type="button" className="button secondary small" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>

              <div className="form-grid" style={{ marginTop: '0.75rem' }}>
                <Field label="New password (at least 12 characters)">
                  <input
                    className="input"
                    type="password"
                    autoComplete="new-password"
                    minLength={12}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </Field>
                <button
                  type="button"
                  className="button danger small"
                  disabled={busy || newPassword.length < 12}
                  onClick={() => void resetPassword()}
                >
                  Reset password
                </button>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
