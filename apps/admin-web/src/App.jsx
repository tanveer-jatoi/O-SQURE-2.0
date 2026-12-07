import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AdminLayout } from './layouts/AdminLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { SectionPlaceholderPage } from './pages/SectionPlaceholderPage.jsx';
import { StudentsPage } from './pages/StudentsPage.jsx';
import { StudentProfilePage } from './pages/StudentProfilePage.jsx';
import { TeachersPage } from './pages/TeachersPage.jsx';
import { BatchesPage } from './pages/BatchesPage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { AttendancePage } from './pages/AttendancePage.jsx';
import { GatePage } from './pages/GatePage.jsx';
import { FeesPage } from './pages/FeesPage.jsx';
import { SalaryPage } from './pages/SalaryPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { AnnouncementsPage } from './pages/AnnouncementsPage.jsx';
import { TicketsPage } from './pages/TicketsPage.jsx';
import { AuditLogsPage } from './pages/AuditLogsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

function PublicOnlyRoute({ children }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route element={<ProtectedRoute />}>
                <Route
                  path="/gate"
                  element={
                    <ProtectedRoute permission="attendance">
                      <GatePage />
                    </ProtectedRoute>
                  }
                />
                <Route element={<AdminLayout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route
                    path="/students"
                    element={
                      <ProtectedRoute permission="students">
                        <StudentsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/students/:id"
                    element={
                      <ProtectedRoute permission="students">
                        <StudentProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/teachers"
                    element={
                      <ProtectedRoute permission="teachers">
                        <TeachersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/batches"
                    element={
                      <ProtectedRoute permission="batches">
                        <BatchesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/attendance"
                    element={
                      <ProtectedRoute permission="attendance">
                        <AttendancePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/fees"
                    element={
                      <ProtectedRoute permission="fees">
                        <FeesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/salary"
                    element={
                      <ProtectedRoute permission="salary">
                        <SalaryPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/announcements"
                    element={
                      <ProtectedRoute permission="announcements">
                        <AnnouncementsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tickets"
                    element={
                      <ProtectedRoute permission="tickets">
                        <TicketsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/audit"
                    element={
                      <ProtectedRoute permission="audit">
                        <AuditLogsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/users"
                    element={
                      <ProtectedRoute permission="settings">
                        <UsersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <ProtectedRoute permission="settings">
                        <SettingsPage />
                      </ProtectedRoute>
                    }
                  />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
