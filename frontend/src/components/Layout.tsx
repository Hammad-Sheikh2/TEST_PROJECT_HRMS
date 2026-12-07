import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { isHrOrAdmin } from '../auth/roles';

/** Header with navigation, shown on every signed-in page. Links are hidden for roles that cannot use them. */
export function Layout() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  function handleSignOut() {
    signOut();
    void navigate('/login', { replace: true });
  }

  const displayName = profile?.employee
    ? `${profile.employee.firstName} ${profile.employee.lastName}`
    : (user?.username ?? '');

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">HRMS</strong>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/employees">Employees</NavLink>
          <NavLink to="/company">Company setup</NavLink>
          <NavLink to="/attendance">Attendance</NavLink>
          <NavLink to="/leave">Leave</NavLink>
          {isHrOrAdmin(user?.role) ? <NavLink to="/users">Users</NavLink> : null}
          {user?.role === 'ADMIN' ? <NavLink to="/audit">Audit log</NavLink> : null}
        </nav>
        <div className="who">
          <NavLink to="/account">{displayName}</NavLink>
          <span className="muted">{user?.role}</span>
          <button type="button" className="button secondary small" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
