import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api/client';
import type { Department, Designation, Holiday } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { isHrOrAdmin } from '../auth/roles';
import { Empty, Field, Loading, Notice, Panel } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDate } from '../lib/format';

/** Shows a name with an Edit button that turns it into a small form. Used for departments and designations. */
function RenameButton({
  initial,
  onSave,
  canEdit,
}: {
  initial: string;
  onSave: (value: string) => Promise<void>;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  if (!canEdit) {
    return null;
  }
  if (!editing) {
    return (
      <button
        type="button"
        className="button secondary small"
        onClick={() => {
          setValue(initial);
          setError(null);
          setEditing(true);
        }}
      >
        Rename
      </button>
    );
  }

  async function save() {
    setError(null);
    try {
      await onSave(value.trim());
      setEditing(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="row-form">
      <input className="input" value={value} onChange={(event) => setValue(event.target.value)} aria-label="New name" />
      <div className="actions" style={{ marginTop: '0.4rem' }}>
        <button type="button" className="button small" onClick={() => void save()}>
          Save
        </button>
        <button type="button" className="button secondary small" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
    </div>
  );
}

function DepartmentsPanel({ canEdit }: { canEdit: boolean }) {
  const list = useLoad(() => api<Department[]>('/organization/departments'), []);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await api('/organization/departments', {
        method: 'POST',
        body: { name: name.trim(), description: description.trim() || undefined },
      });
      setName('');
      setDescription('');
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Panel title="Departments">
      {list.loading ? <Loading /> : null}
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      {list.data && list.data.length === 0 ? <Empty>No departments yet.</Empty> : null}
      {list.data && list.data.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.data.map((department) => (
                <tr key={department.id}>
                  <td>{department.name}</td>
                  <td>{department.description ?? '—'}</td>
                  <td>
                    <RenameButton
                      canEdit={canEdit}
                      initial={department.name}
                      onSave={async (value) => {
                        await api(`/organization/departments/${department.id}`, {
                          method: 'PATCH',
                          body: { name: value },
                        });
                        list.reload();
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {canEdit ? (
        <form className="form-grid" style={{ marginTop: '1rem' }} onSubmit={(event) => void handleCreate(event)}>
          <Field label="New department name">
            <input className="input" required value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Description (optional)">
            <input className="input" value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <button type="submit" className="button">
            Add department
          </button>
        </form>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Panel>
  );
}

function DesignationsPanel({ canEdit }: { canEdit: boolean }) {
  const list = useLoad(() => api<Designation[]>('/organization/designations'), []);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await api('/organization/designations', { method: 'POST', body: { title: title.trim() } });
      setTitle('');
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Panel title="Designations">
      {list.loading ? <Loading /> : null}
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      {list.data && list.data.length === 0 ? <Empty>No designations yet.</Empty> : null}
      {list.data && list.data.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.data.map((designation) => (
                <tr key={designation.id}>
                  <td>{designation.title}</td>
                  <td>
                    <RenameButton
                      canEdit={canEdit}
                      initial={designation.title}
                      onSave={async (value) => {
                        await api(`/organization/designations/${designation.id}`, {
                          method: 'PATCH',
                          body: { title: value },
                        });
                        list.reload();
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {canEdit ? (
        <form className="form-grid" style={{ marginTop: '1rem' }} onSubmit={(event) => void handleCreate(event)}>
          <Field label="New designation title">
            <input className="input" required value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <button type="submit" className="button">
            Add designation
          </button>
        </form>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Panel>
  );
}

function HolidaysPanel({ canEdit }: { canEdit: boolean }) {
  const [year, setYear] = useState(new Date().getFullYear());
  const list = useLoad(() => api<Holiday[]>('/organization/holidays', { query: { year } }), [year]);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await api('/organization/holidays', { method: 'POST', body: { date, name: name.trim() } });
      setDate('');
      setName('');
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function handleDelete(holiday: Holiday) {
    if (!window.confirm(`Delete the holiday "${holiday.name}" on ${formatDate(holiday.date)}?`)) {
      return;
    }
    setError(null);
    try {
      await api(`/organization/holidays/${holiday.id}`, { method: 'DELETE' });
      list.reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Panel
      title="Holidays"
      actions={
        <Field label="Year">
          <input
            className="input"
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
          />
        </Field>
      }
    >
      <p className="muted">Holidays are not counted as working days when leave is calculated.</p>
      {list.loading ? <Loading /> : null}
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      {list.data && list.data.length === 0 ? <Empty>No holidays set for {year}.</Empty> : null}
      {list.data && list.data.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Name</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.data.map((holiday) => (
                <tr key={holiday.id}>
                  <td>{formatDate(holiday.date)}</td>
                  <td>{holiday.name}</td>
                  <td>
                    {canEdit ? (
                      <button type="button" className="button danger small" onClick={() => void handleDelete(holiday)}>
                        Delete
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {canEdit ? (
        <form className="form-grid" style={{ marginTop: '1rem' }} onSubmit={(event) => void handleCreate(event)}>
          <Field label="Date">
            <input
              className="input"
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field label="Name">
            <input className="input" required value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <button type="submit" className="button">
            Add holiday
          </button>
        </form>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Panel>
  );
}

export function CompanyPage() {
  const { user } = useAuth();
  const canEdit = isHrOrAdmin(user?.role);

  return (
    <>
      <h1>Company setup</h1>
      <p className="muted">
        {canEdit
          ? 'Departments, designations and holidays are used across the system. You can change them here.'
          : 'You can view these lists. Only HR and Admin can change them.'}
      </p>
      <DepartmentsPanel canEdit={canEdit} />
      <DesignationsPanel canEdit={canEdit} />
      <HolidaysPanel canEdit={canEdit} />
    </>
  );
}
