import { Route, Routes } from 'react-router-dom';
import AdminLayout from './AdminLayout';
import { AuthProvider } from './AuthContext';
import LoginPage from './LoginPage';
import ProductEditorPage from './ProductEditorPage';
import ProductListPage from './ProductListPage';
import SettingsPage from './SettingsPage';

export default function AdminApp() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<AdminLayout />}>
          <Route index element={<ProductListPage />} />
          <Route path="products/new" element={<ProductEditorPage key="new" />} />
          <Route path="products/:id" element={<ProductEditorPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
