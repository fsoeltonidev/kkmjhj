import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore, type UserRole } from '../store/useAuthStore';

interface RoleGuardProps {
  allowedRoles: UserRole[];
}

export default function RoleGuard({ allowedRoles }: RoleGuardProps) {
  const { role, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-500 border-t-transparent"></div>
      </div>
    );
  }

  // If role is null or not in allowedRoles, redirect to a safe default page
  if (!role || !allowedRoles.includes(role)) {
    // Determine fallback based on their actual role, if they have one
    if (role === 'ADMIN') return <Navigate to="/" replace />;
    if (role === 'KASIR') return <Navigate to="/kasir/pos" replace />;
    if (role === 'MEMBER') return <Navigate to="/" replace />;
    if (role === 'CALON') return <Navigate to="/" replace />;
    
    // Default fallback
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
