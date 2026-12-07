import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth, RequireRole } from './auth/guards';
import { HR_ROLES } from './auth/roles';
import { Layout } from './components/Layout';
import { AccountPage } from './pages/AccountPage';
import { AttendancePage } from './pages/AttendancePage';
import { AuditPage } from './pages/AuditPage';
import { CompanyPage } from './pages/CompanyPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeeDetailPage } from './pages/EmployeeDetailPage';
import { EmployeeFormPage } from './pages/EmployeeFormPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { LeavePage } from './pages/LeavePage';
import { LoginPage } from './pages/LoginPage';
import { UsersPage } from './pages/UsersPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<Layout />}>
              <Route index element={<DashboardPage />} />
              <Route path="employees" element={<EmployeesPage />} />
              <Route
                path="employees/new"
                element={
                  <RequireRole roles={HR_ROLES}>
                    <EmployeeFormPage />
                  </RequireRole>
                }
              />
              <Route path="employees/:id" element={<EmployeeDetailPage />} />
              <Route
                path="employees/:id/edit"
                element={
                  <RequireRole roles={HR_ROLES}>
                    <EmployeeFormPage />
                  </RequireRole>
                }
              />
              <Route path="company" element={<CompanyPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="leave" element={<LeavePage />} />
              <Route
                path="users"
                element={
                  <RequireRole roles={HR_ROLES}>
                    <UsersPage />
                  </RequireRole>
                }
              />
              <Route
                path="audit"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AuditPage />
                  </RequireRole>
                }
              />
              <Route path="account" element={<AccountPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
