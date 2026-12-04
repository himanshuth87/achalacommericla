import { Link } from 'react-router-dom';
import { APP_NAME, BRAND_NAME } from '../lib/config';

// Stage 1 placeholder. The customer catalogue arrives in Stage 2.
export default function HomePage() {
  return (
    <div className="page narrow center-text">
      <h1>{APP_NAME}</h1>
      <p className="muted">{BRAND_NAME} product catalogue — coming soon.</p>
      <Link to="/admin" className="btn">Team sign in</Link>
    </div>
  );
}
