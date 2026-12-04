export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const APP_NAME = (import.meta.env.VITE_APP_NAME as string) || 'Bag Catalogue';
export const BRAND_NAME = (import.meta.env.VITE_BRAND_NAME as string) || APP_NAME;

export const PHOTO_BUCKET = 'product-photos';
export const MAX_PHOTOS = 8;
