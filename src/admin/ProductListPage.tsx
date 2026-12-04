import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime, friendlyError } from '../lib/format';
import { thumbUrl } from '../lib/photos';
import { supabase } from '../lib/supabase';
import { STATUS_LABEL, type Product, type ProductStatus } from '../lib/types';

type Row = Product & {
  cover: { storage_path: string } | null;
  creator: { full_name: string; email: string } | null;
};

const FILTERS: Array<'all' | ProductStatus> = ['all', 'draft', 'published', 'hidden'];

export default function ProductListPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | ProductStatus>('all');

  useEffect(() => {
    supabase
      .from('products')
      .select(
        '*, cover:product_photos!products_cover_photo_id_fkey(storage_path), creator:profiles!products_created_by_fkey(full_name, email)',
      )
      .order('created_at', { ascending: false })
      .limit(2000)
      .then(({ data, error }) => {
        if (error) setError(friendlyError(error));
        else setRows(data as unknown as Row[]);
      });
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (filter === 'all' || r.status === filter) &&
        (!q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)),
    );
  }, [rows, search, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0, draft: 0, published: 0, hidden: 0 };
    rows?.forEach((r) => c[r.status]++);
    return c;
  }, [rows]);

  return (
    <>
      <div className="row between">
        <h1>Products</h1>
        <Link to="/admin/products/new" className="btn primary">+ Add product</Link>
      </div>

      <p className="small">
        <a href="/" target="_blank" rel="noreferrer">
          View the customer catalogue ↗
        </a>
      </p>
      <input
        type="search"
        className="search"
        placeholder="Search name or code"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="chips">
        {FILTERS.map((f) => (
          <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : STATUS_LABEL[f]} ({counts[f]})
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="muted">Loading…</p>}
      {rows && shown.length === 0 && <p className="muted">No products found.</p>}

      <ul className="admin-list">
        {shown.map((p) => (
          <li key={p.id}>
            <Link to={`/admin/products/${p.id}`} className="admin-item">
              <div className="thumb">
                {p.cover ? <img src={thumbUrl(p.cover.storage_path)} alt="" loading="lazy" /> : <span>No photo</span>}
              </div>
              <div className="info">
                <div className="row between">
                  <strong className="name">{p.name}</strong>
                  <span className={`badge ${p.status}`}>{STATUS_LABEL[p.status]}</span>
                </div>
                <div className="muted small">
                  {p.code} · {p.category}
                </div>
                <div className="muted small">
                  Added by {p.creator?.full_name || p.creator?.email || 'removed user'} · {formatDateTime(p.created_at)}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
