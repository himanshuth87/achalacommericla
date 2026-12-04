import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BRAND_NAME } from '../lib/config';
import { thumbUrl } from '../lib/photos';
import { CATEGORIES, type Category } from '../lib/types';
import WhatsAppButton from './WhatsAppButton';
import { cachedCatalogue, fetchCatalogue, type CatalogueItem } from './data';

const SCROLL_KEY = 'catalogue-scroll';

export default function CataloguePage() {
  const [items, setItems] = useState<CatalogueItem[] | null>(cachedCatalogue);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const cat = (params.get('c') as Category | null) ?? null;

  useEffect(() => {
    fetchCatalogue()
      .then(setItems)
      .catch(() => setError('Could not load products. Check your internet and pull down to refresh.'));
  }, []);

  // Come back to the same place in the list after viewing a product
  useLayoutEffect(() => {
    const y = Number(sessionStorage.getItem(SCROLL_KEY) || 0);
    if (items && y) {
      window.scrollTo(0, y);
      sessionStorage.removeItem(SCROLL_KEY);
    }
  }, [items]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (items ?? []).filter(
      (p) => (!cat || p.category === cat) && (!s || p.name.toLowerCase().includes(s) || p.code.toLowerCase().includes(s)),
    );
  }, [items, q, cat]);

  return (
    <>
    <div className="hero">
        <img
          src="/banner-800.webp"
          srcSet="/banner-800.webp 800w, /banner-1600.webp 1600w"
          sizes="100vw"
          width={2000}
          height={667}
          alt={`${BRAND_NAME} – bags`}
          fetchPriority="high"
        />
      </div>
    <main className="shop-main">
      <div className="filters">
        <div className="search-box">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            placeholder="Search bags by name or code"
            value={q}
            onChange={(e) => setParam('q', e.target.value || null)}
            enterKeyHint="search"
          />
        </div>
        <div className="chips">
          <button className={`chip ${!cat ? 'active' : ''}`} onClick={() => setParam('c', null)}>
            All
          </button>
          {CATEGORIES.map((c) => (
            <button key={c} className={`chip ${cat === c ? 'active' : ''}`} onClick={() => setParam('c', c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && !items && <p className="error pad">{error}</p>}
      {!items && !error && (
        <div className="grid">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card-skeleton" />
          ))}
        </div>
      )}
      {items && shown.length === 0 && (
        <div className="empty">
          <p>No bags found{cat ? ` in ${cat}` : ''}{q ? ` for “${q}”` : ''}.</p>
          {(q || cat) && (
            <button className="btn" onClick={() => setParams({}, { replace: true })}>
              Show all bags
            </button>
          )}
        </div>
      )}

      <div className="grid">
        {shown.map((p, i) => (
          <div key={p.id} className="product-card">
            <Link
              to={`/p/${p.id}`}
              className="product-link"
              onClick={() => sessionStorage.setItem(SCROLL_KEY, String(window.scrollY))}
            >
              <div className="product-img">
                {p.cover ? (
                  <img src={thumbUrl(p.cover.storage_path)} alt={p.name} loading={i < 6 ? 'eager' : 'lazy'} decoding="async" />
                ) : (
                  <span className="muted small">No photo</span>
                )}
              </div>
              <div className="product-meta">
                <span className="product-name">{p.name}</span>
                <span className="product-code">{p.code}</span>
              </div>
            </Link>
            <WhatsAppButton product={p} variant="icon" />
          </div>
        ))}
      </div>
      {items && shown.length > 0 && (
        <p className="muted small center-text-plain">
          {shown.length} {shown.length === 1 ? 'bag' : 'bags'}
        </p>
      )}
    </main>
    </>
  );
}
