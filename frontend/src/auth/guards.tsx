import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '../api/types';
import { Loading, Notice } from '../components/ui';
import { useAuth } from './AuthContext';

/** Sends signed-out visitors to the login page and remembers where they were going. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading />;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

/** Shows a page only to the listed roles. This only hides the page; the API enforces the same rules. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();

  if (!user || !roles.includes(user.role)) {
    return <Notice kind="error">You do not have access to this page.</Notice>;
  }
  return <>{children}</>;
}
