import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import AdminLayout from './admin/AdminLayout';
import AdminIndexPage from './admin/AdminIndexPage';
import BackToTop from './components/BackToTop';
import TenantsListPage from './admin/tenants/TenantsListPage';

export default function Admin() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminIndexPage />} />
          <Route path="tenants" element={<TenantsListPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
      <BackToTop />
    </AuthProvider>
  );
}
