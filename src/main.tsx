import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import HomePage from './customer/HomePage';
import { APP_NAME } from './lib/config';
import './styles.css';

// The admin panel is loaded only when someone opens /admin, so customers download less.
const AdminApp = lazy(() => import('./admin/AdminApp'));

document.title = APP_NAME;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={<div className="center muted">Loading…</div>}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>,
);
