import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { APP_NAME } from '../lib/config';
import { useAuth } from './AuthContext';

export default function AdminLayout() {
  const { loading, session, profile, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <div className="center muted">Loading…</div>;
  if (!session) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (!profile) {
    return (
      <div className="page narrow">
        <h1>No admin access</h1>
        <p className="muted">
          {session.user.email} is signed in but is not on the team list. Ask the Owner to add you.
        </p>
        <button className="btn" onClick={signOut}>Sign out</button>
      </div>
    );
  }

  return (
    <div className="admin">
      <header className="topbar">
        <Link to="/admin" className="brand">{APP_NAME} <span className="tag">Admin</span></Link>
        <Link to="/admin/settings" className="topbar-link" aria-label="Settings">⚙︎ Settings</Link>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
