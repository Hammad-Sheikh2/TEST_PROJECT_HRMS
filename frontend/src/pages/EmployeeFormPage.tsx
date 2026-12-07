import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, errorMessage } from '../api/client';
import type { Department, Designation, EmployeeView, Page } from '../api/types';
import { Field, Loading, Notice, Panel } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDate } from '../lib/format';

interface EmployeeForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  hireDate: string;
  departmentId: string;
  designationId: string;
  managerId: string;
  nationalId: string;
  bankAccount: string;
  salary: string;
}

const EMPTY_FORM: EmployeeForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  hireDate: '',
  departmentId: '',
  designationId: '',
  managerId: '',
  nationalId: '',
  bankAccount: '',
  salary: '',
};

function formFrom(employee: EmployeeView): EmployeeForm {
  return {
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    phone: employee.phone ?? '',
    hireDate: formatDate(employee.hireDate),
    departmentId: employee.department?.id ?? '',
    designationId: employee.designation?.id ?? '',
    managerId: employee.manager?.id ?? '',
    nationalId: employee.sensitive?.nationalId ?? '',
    bankAccount: employee.sensitive?.bankAccount ?? '',
    salary: employee.sensitive?.salary ?? '',
  };
}

/** Empty optional fields are sent as null, which clears them on update. */
function bodyFrom(form: EmployeeForm) {
  const optional = (value: string) => value.trim() || null;
  return {
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    email: form.email.trim(),
    hireDate: form.hireDate,
    phone: optional(form.phone),
    departmentId: form.departmentId || null,
    designationId: form.designationId || null,
    managerId: form.managerId || null,
    nationalId: optional(form.nationalId),
    bankAccount: optional(form.bankAccount),
    salary: optional(form.salary),
  };
}

export function EmployeeFormPage() {
  const { id } = useParams();
  const editing = id !== undefined;
  const navigate = useNavigate();

  const existing = useLoad(() => (id ? api<EmployeeView>(`/employees/${id}`) : Promise.resolve(null)), [id]);
  const departments = useLoad(() => api<Department[]>('/organization/departments'), []);
  const designations = useLoad(() => api<Designation[]>('/organization/designations'), []);
  const people = useLoad(() => api<Page<EmployeeView>>('/employees', { query: { pageSize: 100 } }), []);

  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Fill the form once the employee being edited has loaded
  useEffect(() => {
    if (existing.data) {
      setForm(formFrom(existing.data));
    }
  }, [existing.data]);

  if (editing && existing.loading) {
    return <Loading />;
  }
  if (editing && (existing.error || !existing.data)) {
    return <Notice kind="error">{existing.error ?? 'Employee not found.'}</Notice>;
  }

  function set<K extends keyof EmployeeForm>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const saved = editing
        ? await api<EmployeeView>(`/employees/${id}`, { method: 'PATCH', body: bodyFrom(form) })
        : await api<EmployeeView>('/employees', { method: 'POST', body: bodyFrom(form) });
      void navigate(`/employees/${saved.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const managerChoices = (people.data?.data ?? []).filter((person) => person.id !== id);

  return (
    <>
      <div className="panel-header">
        <h1>{editing ? 'Edit employee' : 'Add employee'}</h1>
        <Link className="button secondary" to={editing ? `/employees/${id}` : '/employees'}>
          Cancel
        </Link>
      </div>

      <form onSubmit={(event) => void handleSubmit(event)}>
        <Panel title="Person">
          <div className="form-grid">
            <Field label="First name">
              <input
                className="input"
                required
                value={form.firstName}
                onChange={(e) => set('firstName', e.target.value)}
              />
            </Field>
            <Field label="Last name">
              <input
                className="input"
                required
                value={form.lastName}
                onChange={(e) => set('lastName', e.target.value)}
              />
            </Field>
            <Field label="Work email">
              <input
                className="input"
                type="email"
                required
                value={form.email}
                onChange={(e) => set('email', e.target.value)}
              />
            </Field>
            <Field label="Phone">
              <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
            <Field label="Hire date">
              <input
                className="input"
                type="date"
                required
                value={form.hireDate}
                onChange={(e) => set('hireDate', e.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Role in the company">
          <div className="form-grid">
            <Field label="Department">
              <select
                className="select"
                value={form.departmentId}
                onChange={(e) => set('departmentId', e.target.value)}
              >
                <option value="">None</option>
                {(departments.data ?? []).map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Designation">
              <select
                className="select"
                value={form.designationId}
                onChange={(e) => set('designationId', e.target.value)}
              >
                <option value="">None</option>
                {(designations.data ?? []).map((designation) => (
                  <option key={designation.id} value={designation.id}>
                    {designation.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Manager">
              <select className="select" value={form.managerId} onChange={(e) => set('managerId', e.target.value)}>
                <option value="">None</option>
                {managerChoices.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.firstName} {person.lastName} ({person.employeeCode})
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </Panel>

        <Panel title="Sensitive (HR and Admin only)">
          <div className="form-grid">
            <Field label="National ID">
              <input className="input" value={form.nationalId} onChange={(e) => set('nationalId', e.target.value)} />
            </Field>
            <Field label="Bank account">
              <input className="input" value={form.bankAccount} onChange={(e) => set('bankAccount', e.target.value)} />
            </Field>
            <Field label="Salary (annual)">
              <input
                className="input"
                inputMode="decimal"
                placeholder="e.g. 85000.00"
                value={form.salary}
                onChange={(e) => set('salary', e.target.value)}
              />
            </Field>
          </div>
        </Panel>

        {error ? <Notice kind="error">{error}</Notice> : null}
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Saving...' : editing ? 'Save changes' : 'Create employee'}
        </button>
      </form>
    </>
  );
}
