import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ permission = null, children = null }) {
  const { user, isLoading, hasPermission } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4 rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
          <div className="h-5 w-40 animate-pulse rounded bg-surface-container" />
          <div className="h-4 w-full animate-pulse rounded bg-surface-container" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-surface-container" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="rounded-2xl bg-surface-container-lowest p-8 text-center shadow-sm">
        <span className="material-symbols-outlined text-[36px] text-error">lock</span>
        <h2 className="mt-2 text-headline-md text-on-surface">Access Restricted</h2>
        <p className="mt-1 text-body-md text-on-surface-variant">
          You do not have permission to view this section.
        </p>
      </div>
    );
  }

  return children || <Outlet />;
}
