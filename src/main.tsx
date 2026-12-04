import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import CataloguePage from './customer/CataloguePage';
import CustomerLayout from './customer/CustomerLayout';
import ProductPage from './customer/ProductPage';
import { APP_NAME } from './lib/config';
import { initPwa } from './lib/pwa';
import './styles.css';

// The admin panel is loaded only when someone opens /admin, so customers download less.
const AdminApp = lazy(() => import('./admin/AdminApp'));

initPwa();
document.title = APP_NAME;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="center muted">Loading…</div>}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route element={<CustomerLayout />}>
            <Route path="/p/:id" element={<ProductPage />} />
            <Route path="*" element={<CataloguePage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
