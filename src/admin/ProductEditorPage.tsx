import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MAX_PHOTOS } from '../lib/config';
import { formatDateTime, friendlyError } from '../lib/format';
import { sendProductNotification } from '../lib/notify';
import { compressPhoto } from '../lib/compress';
import { thumbUrl } from '../lib/photos';
import { supabase } from '../lib/supabase';
import { CATEGORIES, STATUS_LABEL, type Category, type Product, type ProductPhoto, type ProductStatus } from '../lib/types';
import { deletePhotoFiles, uploadWithProgress } from '../lib/upload';
import { uuid } from '../lib/uuid';
import { useAuth } from './AuthContext';

interface PhotoItem {
  id: string;
  path: string; // storage path of the full-size photo
  preview: string; // what we show in the editor
  file?: File; // kept so a failed upload can be retried
  status: 'queued' | 'working' | 'done' | 'error';
  progress: number; // 0..100
  error?: string;
  width?: number | null;
  height?: number | null;
  saved: boolean; // already stored in the database
}

type ProductWithPeople = Product & {
  creator: { full_name: string; email: string } | null;
  editor: { full_name: string; email: string } | null;
};

const CONCURRENT_UPLOADS = 2;

/** Unsaved work is kept in the browser so it survives tab switches and page reloads. */
interface Draft {
  productId: string;
  name: string;
  code: string;
  category: Category | '';
  description: string;
  coverId: string | null;
  photos: Array<{ id: string; path: string; width?: number | null; height?: number | null; saved: boolean }>;
}
const draftKey = (routeId?: string) => `product-draft:${routeId ?? 'new'}`;
function readDraft(routeId?: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(routeId)) || 'null');
  } catch {
    return null;
  }
}
const clearDraft = (routeId?: string) => localStorage.removeItem(draftKey(routeId));
const draftPhotos = (d: Draft): PhotoItem[] =>
  d.photos.map((p) => ({ ...p, preview: thumbUrl(p.path), status: 'done', progress: 100 }));

export default function ProductEditorPage() {
  const { id: routeId } = useParams();
  const isNew = !routeId;
  const navigate = useNavigate();
  const { profile } = useAuth();

  const [draft] = useState(() => readDraft(routeId));
  const startDraft = isNew ? draft : null; // drafts of existing products are applied after loading
  const [productId] = useState(() => routeId ?? draft?.productId ?? uuid());
  const [existing, setExisting] = useState<ProductWithPeople | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [name, setName] = useState(startDraft?.name ?? '');
  const [code, setCode] = useState(startDraft?.code ?? '');
  const [category, setCategory] = useState<Category | ''>(startDraft?.category ?? '');
  const [description, setDescription] = useState(startDraft?.description ?? '');
  const [photos, setPhotos] = useState<PhotoItem[]>(() => (startDraft ? draftPhotos(startDraft) : []));
  const [coverId, setCoverId] = useState<string | null>(startDraft?.coverId ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(!!draft);
  const [restored] = useState(!!draft);

  const started = useRef(new Set<string>());
  const aborters = useRef(new Map<string, AbortController>());

  // ---------- Load existing product ----------
  useEffect(() => {
    if (isNew) return;
    (async () => {
      const { data, error } = await supabase
        .from('products')
        .select(
          '*, creator:profiles!products_created_by_fkey(full_name, email), editor:profiles!products_updated_by_fkey(full_name, email), photos:product_photos!product_photos_product_id_fkey(*)',
        )
        .eq('id', productId)
        .maybeSingle();
      setLoading(false);
      if (error || !data) {
        setError(error ? friendlyError(error) : 'Product not found');
        return;
      }
      const p = data as unknown as ProductWithPeople & { photos: ProductPhoto[] };
      setExisting(p);
      setName(p.name);
      setCode(p.code);
      setCategory(p.category);
      setDescription(p.description);
      setCoverId(p.cover_photo_id);
      setPhotos(
        [...p.photos]
          .sort((a, b) => a.position - b.position)
          .map((ph) => ({
            id: ph.id,
            path: ph.storage_path,
            preview: thumbUrl(ph.storage_path),
            status: 'done',
            progress: 100,
            width: ph.width,
            height: ph.height,
            saved: true,
          })),
      );
      if (draft) {
        setName(draft.name);
        setCode(draft.code);
        setCategory(draft.category);
        setDescription(draft.description);
        setCoverId(draft.coverId);
        setPhotos(draftPhotos(draft));
      }
    })();
  }, [isNew, productId]);

  // ---------- Warn before leaving with unsaved changes ----------
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // ---------- Keep a copy of unsaved work ----------
  useEffect(() => {
    if (!dirty || loading) return;
    const d: Draft = {
      productId,
      name,
      code,
      category,
      description,
      coverId,
      // only finished photos can be restored; unfinished ones must be chosen again
      photos: photos
        .filter((p) => p.status === 'done')
        .map((p) => ({ id: p.id, path: p.path, width: p.width, height: p.height, saved: p.saved })),
    };
    localStorage.setItem(draftKey(routeId), JSON.stringify(d));
  }, [dirty, loading, productId, routeId, name, code, category, description, coverId, photos]);

  const update = useCallback((id: string, patch: Partial<PhotoItem>) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  // ---------- Compress + upload queue ----------
  const runUpload = useCallback(
    async (item: PhotoItem) => {
      const ctrl = new AbortController();
      aborters.current.set(item.id, ctrl);
      try {
        update(item.id, { status: 'working', progress: 2, error: undefined });
        const c = await compressPhoto(item.file!);
        if (ctrl.signal.aborted) return;
        update(item.id, { progress: 10 });
        await uploadWithProgress(item.path, c.full, (f) => update(item.id, { progress: 10 + Math.round(f * 75) }), ctrl.signal);
        await uploadWithProgress(
          item.path.replace(/\.jpg$/, '_thumb.jpg'),
          c.thumb,
          (f) => update(item.id, { progress: 85 + Math.round(f * 15) }),
          ctrl.signal,
        );
        update(item.id, { status: 'done', progress: 100, width: c.width, height: c.height });
      } catch (e) {
        if (ctrl.signal.aborted) return;
        update(item.id, { status: 'error', error: (e as Error).message || 'Upload failed' });
      } finally {
        aborters.current.delete(item.id);
        started.current.delete(item.id);
      }
    },
    [update],
  );

  useEffect(() => {
    const working = photos.filter((p) => p.status === 'working').length;
    const free = CONCURRENT_UPLOADS - working;
    if (free <= 0) return;
    photos
      .filter((p) => p.status === 'queued' && !started.current.has(p.id))
      .slice(0, free)
      .forEach((p) => {
        started.current.add(p.id);
        runUpload(p);
      });
  }, [photos, runUpload]);

  // Stop uploads if the page is closed
  useEffect(
    () => () => {
      aborters.current.forEach((c) => c.abort());
    },
    [],
  );

  // ---------- Photo actions ----------
  function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/') || f.type === '');
    if (list.length > room) setError(`Only ${MAX_PHOTOS} photos allowed. ${list.length - room} photo(s) were not added.`);
    else setError('');
    const items: PhotoItem[] = list.slice(0, Math.max(0, room)).map((file) => {
      const id = uuid();
      return {
        id,
        path: `products/${productId}/${id}.jpg`,
        preview: URL.createObjectURL(file),
        file,
        status: 'queued',
        progress: 0,
        saved: false,
      };
    });
    if (items.length === 0) return;
    setPhotos((prev) => [...prev, ...items]);
    if (!coverId && photos.length === 0) setCoverId(items[0].id);
    setDirty(true);
  }

  function retry(id: string) {
    update(id, { status: 'queued', progress: 0, error: undefined });
  }

  function remove(item: PhotoItem) {
    aborters.current.get(item.id)?.abort();
    if (!item.saved && item.status !== 'queued') deletePhotoFiles([item.path]); // tidy up uploaded-but-unsaved files
    if (item.preview.startsWith('blob:')) URL.revokeObjectURL(item.preview);
    const rest = photos.filter((p) => p.id !== item.id);
    setPhotos(rest);
    if (coverId === item.id) setCoverId(rest[0]?.id ?? null);
    setDirty(true);
  }

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= photos.length) return;
    const next = [...photos];
    [next[index], next[to]] = [next[to], next[index]];
    setPhotos(next);
    setDirty(true);
  }

  // ---------- Save ----------
  const uploading = photos.some((p) => p.status === 'queued' || p.status === 'working');
  const failed = photos.filter((p) => p.status === 'error').length;
  const currentStatus: ProductStatus = existing?.status ?? 'draft';
  const effectiveCover = photos.find((p) => p.id === coverId)?.id ?? photos[0]?.id ?? null;

  async function save(status: ProductStatus, opts: { notify?: boolean } = {}) {
    setError('');
    if (!name.trim()) return setError('Enter the product name.');
    if (!code.trim()) return setError('Enter the product code.');
    if (!category) return setError('Choose a category.');
    if (uploading) return setError('Please wait until all photos finish uploading.');
    if (failed) return setError('Some photos failed to upload. Tap “Retry” or remove them.');
    if (status === 'published' && photos.length === 0) return setError('Add at least one photo before publishing.');

    if (opts.notify && !window.confirm(`${currentStatus === 'published' ? 'Save' : 'Publish'} “${name.trim()}” and send a notification to all customers? This can only be sent once per product.`)) return;

    setBusy(true);
    const { data, error } = await supabase.rpc('save_product', {
      p_id: productId,
      p_name: name.trim(),
      p_code: code.trim(),
      p_category: category,
      p_description: description.trim(),
      p_status: status,
      p_photos: photos.map((p) => ({ id: p.id, storage_path: p.path, width: p.width ?? null, height: p.height ?? null })),
      p_cover_id: effectiveCover,
    });
    if (error) {
      setBusy(false);
      return setError(friendlyError(error));
    }
    const removed = ((data as { removed_paths?: string[] })?.removed_paths ?? []) as string[];
    await deletePhotoFiles(removed);

    if (opts.notify) {
      try {
        const r = await sendProductNotification(productId);
        window.alert(
          r.sent === 0
            ? 'Product published. No customers have turned on notifications yet.'
            : `Product published and notification sent to ${r.sent} phone${r.sent === 1 ? '' : 's'}.`,
        );
      } catch (e) {
        window.alert(`Product published, but the notification was not sent: ${(e as Error).message}`);
      }
    }
    clearDraft(routeId);
    setDirty(false);
    setBusy(false);
    navigate('/admin', { replace: true });
  }

  async function deleteProduct() {
    if (!existing) return;
    if (!window.confirm(`Delete “${existing.name}” permanently? This cannot be undone.`)) return;
    setBusy(true);
    const paths = photos.filter((p) => p.saved).map((p) => p.path);
    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (error) {
      setBusy(false);
      return setError(friendlyError(error));
    }
    await deletePhotoFiles(paths);
    clearDraft(routeId);
    setDirty(false);
    navigate('/admin', { replace: true });
  }

  function cancel() {
    if (dirty && !window.confirm('Discard your changes?')) return;
    // photos uploaded in this session but never saved are removed
    const orphans = photos.filter((p) => !p.saved && p.status === 'done').map((p) => p.path);
    deletePhotoFiles(orphans);
    clearDraft(routeId);
    setDirty(false);
    navigate('/admin');
  }

  if (loading) return <p className="muted">Loading…</p>;
  if (!isNew && !existing) return <p className="error">{error || 'Product not found'}</p>;

  const neverNotified = !existing?.notified_at;
  const disabled = busy || uploading;

  return (
    <div className="editor">
      <button className="back-link flush" disabled={busy} onClick={cancel}>
        ‹ Products
      </button>
      <div className="row between">
        <h1>{isNew ? 'Add product' : 'Edit product'}</h1>
        {existing && <span className={`badge ${existing.status}`}>{STATUS_LABEL[existing.status]}</span>}
      </div>
      {existing && (
        <p className="muted small">
          Added by {existing.creator?.full_name || existing.creator?.email || 'removed user'} on {formatDateTime(existing.created_at)}
          {existing.editor && existing.updated_at !== existing.created_at && (
            <>
              <br />
              Last edited by {existing.editor.full_name || existing.editor.email} on {formatDateTime(existing.updated_at)}
            </>
          )}
        </p>
      )}

      {restored && (
        <p className="notice">
          Your unsaved changes were restored.{' '}
          <button
            type="button"
            className="linkish"
            onClick={async () => {
              if (!window.confirm('Discard the restored changes?')) return;
              await deletePhotoFiles(photos.filter((p) => !p.saved && p.status === 'done').map((p) => p.path));
              clearDraft(routeId);
              window.location.reload();
            }}
          >
            Start over
          </button>
        </p>
      )}

      {/* ---------- Photos ---------- */}
      <section className="card">
        <div className="row between">
          <h2>Photos</h2>
          <span className="muted small">
            {photos.length}/{MAX_PHOTOS}
          </span>
        </div>
        <div className="photo-grid">
          {photos.map((p, i) => (
            <div key={p.id} className={`photo-tile ${p.id === effectiveCover ? 'is-cover' : ''}`}>
              <img src={p.preview} alt={`Photo ${i + 1}`} />
              {p.id === effectiveCover && <span className="cover-label">Cover</span>}
              {(p.status === 'queued' || p.status === 'working') && (
                <div className="overlay">
                  <div className="progress">
                    <div style={{ width: `${p.progress}%` }} />
                  </div>
                  <span>{p.status === 'queued' ? 'Waiting…' : p.progress < 10 ? 'Compressing…' : `${p.progress}%`}</span>
                </div>
              )}
              {p.status === 'error' && (
                <div className="overlay error-overlay">
                  <span>Failed</span>
                  <button type="button" className="btn small" onClick={() => retry(p.id)}>
                    Retry
                  </button>
                </div>
              )}
              <div className="tile-actions">
                <button type="button" aria-label="Move left" disabled={i === 0} onClick={() => move(i, -1)}>
                  ◀
                </button>
                <button
                  type="button"
                  aria-label="Make cover"
                  className={p.id === effectiveCover ? 'on' : ''}
                  onClick={() => {
                    setCoverId(p.id);
                    setDirty(true);
                  }}
                >
                  ★
                </button>
                <button type="button" aria-label="Move right" disabled={i === photos.length - 1} onClick={() => move(i, 1)}>
                  ▶
                </button>
                <button type="button" aria-label="Remove photo" onClick={() => remove(p)}>
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
        {photos.length < MAX_PHOTOS && (
          <div className="row gap">
            <label className="btn">
              🖼 Choose photos
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            <label className="btn">
              📷 Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}
        <p className="muted small">★ = cover photo shown in the catalogue. Use ◀ ▶ to change the order.</p>
      </section>

      {/* ---------- Details ---------- */}
      <section className="card stack">
        <label>
          Product name *
          <input
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
          />
        </label>
        <label>
          Product code *
          <input
            value={code}
            maxLength={40}
            autoCapitalize="characters"
            onChange={(e) => {
              setCode(e.target.value);
              setDirty(true);
            }}
          />
        </label>
        <label>
          Category *
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as Category);
              setDirty(true);
            }}
          >
            <option value="" disabled>
              Choose…
            </option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Short description
          <textarea
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setDirty(true);
            }}
          />
        </label>
      </section>

      {error && <p className="error">{error}</p>}
      {uploading && <p className="muted small">Uploading photos… you can keep typing.</p>}

      {/* ---------- Actions ---------- */}
      <div className="actions">
        {currentStatus === 'draft' && (
          <>
            <button className="btn" disabled={disabled} onClick={() => save('draft')}>
              Save draft
            </button>
            <button className="btn primary" disabled={disabled} onClick={() => save('published', { notify: true })}>
              Publish and notify
            </button>
          </>
        )}
        {currentStatus === 'published' && (
          <>
            <button className="btn primary" disabled={disabled} onClick={() => save('published')}>
              Save changes
            </button>
            <button className="btn" disabled={disabled} onClick={() => save('hidden')}>
              Hide from customers
            </button>
            {neverNotified && (
              <button className="btn" disabled={disabled} onClick={() => save('published', { notify: true })}>
                Send notification
              </button>
            )}
          </>
        )}
        {currentStatus === 'hidden' && (
          <>
            <button className="btn" disabled={disabled} onClick={() => save('hidden')}>
              Save changes
            </button>
            {neverNotified ? (
              <button className="btn primary" disabled={disabled} onClick={() => save('published', { notify: true })}>
                Publish and notify
              </button>
            ) : (
              <button className="btn primary" disabled={disabled} onClick={() => save('published')}>
                Show to customers again
              </button>
            )}
          </>
        )}
      </div>

      {existing && profile?.role === 'owner' && (
        <div className="danger-zone">
          <button className="btn danger" disabled={busy} onClick={deleteProduct}>
            Delete product
          </button>
        </div>
      )}
    </div>
  );
}
