import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { DashboardLayout } from './components/DashboardLayout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Students } from './pages/Students';
import { Companies } from './pages/Companies';
import { EligibilityRuleBuilder } from './pages/EligibilityRuleBuilder';
import { RegistrationTracker } from './pages/RegistrationTracker';
import { Reports } from './pages/Reports';
import { Analytics } from './pages/Analytics';
import { Notifications } from './pages/Notifications';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { StudentPortal } from './pages/StudentPortal';
import { AdminPanel } from './pages/AdminPanel';
import { AcademicProfile } from './pages/AcademicProfile';
import { DrivePipeline } from './pages/DrivePipeline';
import { PlacementCalendar } from './pages/PlacementCalendar';
import { PlacementPassport } from './pages/PlacementPassport';
import { StudentControl } from './pages/StudentControl';
import { DepartmentConfigPage } from './pages/DepartmentConfig';
import { NotFound } from './pages/NotFound';

// Guard for authenticated access
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-400">
        Authenticating...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

// Route wrapper to handle dynamic home page routing based on user role
const HomeRoute: React.FC = () => {
  const { user } = useAuth();

  if (!user) return <Navigate to="/login" replace />;

  switch (user.role) {
    case 'Coordinator':
      return <Dashboard />;
    case 'Student':
      return <StudentPortal />;
    case 'Admin':
      return <AdminPanel />;
    default:
      return <Navigate to="/login" replace />;
  }
};

export const App: React.FC = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      
      {/* Protected Layout Routes */}
      <Route 
        path="/" 
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        {/* Dynamic Index Route based on authenticated role */}
        <Route index element={<HomeRoute />} />

        {/* Coordinator Specific Routes */}
        <Route path="students" element={<Students />} />
        <Route path="companies" element={<Companies />} />
        <Route path="eligibility" element={<EligibilityRuleBuilder />} />
        <Route path="registrations" element={<DrivePipeline />} />
        <Route path="calendar" element={<PlacementCalendar />} />
        <Route path="passport" element={<PlacementPassport />} />
        <Route path="students/:studentId/control" element={<StudentControl />} />
        <Route path="registrations/list" element={<RegistrationTracker />} />
        <Route path="reports" element={<Reports />} />
        <Route path="analytics" element={<Analytics />} />

        {/* Student Specific Routes */}
        <Route path="student/drives" element={<StudentPortal />} />
        <Route path="student/profile" element={<AcademicProfile />} />

        {/* Admin Specific Routes */}
        <Route path="admin/users" element={<AdminPanel />} />
        <Route path="admin/roles" element={<AdminPanel />} />
        <Route path="admin/departments" element={<DepartmentConfigPage />} />
        <Route path="admin/logs" element={<AdminPanel />} />

        {/* Shared Common User Routes */}
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      {/* Fallback route */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default App;
