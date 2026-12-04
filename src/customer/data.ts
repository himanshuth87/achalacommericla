import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/config';
import type { Category, ProductPhoto } from '../lib/types';

export interface CatalogueItem {
  id: string;
  name: string;
  code: string;
  category: Category;
  published_at: string;
  cover: { storage_path: string; width: number | null; height: number | null } | null;
}

export interface ProductDetail extends Omit<CatalogueItem, 'cover'> {
  description: string;
  cover_photo_id: string | null;
  photos: ProductPhoto[];
}

/** Reads public data straight from Supabase's REST API (no big client library for customers). */
async function rest<T>(query: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

// Kept in memory so going back from a product page is instant.
let cache: CatalogueItem[] | null = null;
export const cachedCatalogue = () => cache;

export async function fetchCatalogue(): Promise<CatalogueItem[]> {
  const select = 'id,name,code,category,published_at,cover:product_photos!products_cover_photo_id_fkey(storage_path,width,height)';
  cache = await rest<CatalogueItem[]>(
    `products?select=${encodeURIComponent(select)}&status=eq.published&order=published_at.desc&limit=1000`,
  );
  return cache;
}

export async function fetchProduct(id: string): Promise<ProductDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const select =
    'id,name,code,category,description,published_at,cover_photo_id,photos:product_photos!product_photos_product_id_fkey(*)';
  const rows = await rest<ProductDetail[]>(
    `products?select=${encodeURIComponent(select)}&id=eq.${id}&status=eq.published&limit=1`,
  );
  const p = rows[0];
  if (!p) return null;
  p.photos.sort((a, b) => a.position - b.position);
  return p;
}
