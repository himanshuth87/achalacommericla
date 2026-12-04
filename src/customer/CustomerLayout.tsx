import { Link, Outlet } from 'react-router-dom';
import { APP_NAME, BRAND_NAME } from '../lib/config';
import InstallPrompt from './InstallPrompt';
import NotifyBar from './NotifyBar';

export default function CustomerLayout() {
  return (
    <div className="shop">
      <header className="shop-header">
        <div className="shop-header-inner">
        <Link to="/" className="shop-brand">
          <img src="/icons/icon-192.png" alt="" />
          <span>
            <strong>{BRAND_NAME}</strong>
            <small>{APP_NAME}</small>
          </span>
        </Link>
        </div>
      </header>
      <NotifyBar />
      <Outlet />
      <InstallPrompt />
    </div>
  );
}
