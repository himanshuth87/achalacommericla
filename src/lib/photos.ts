import { PHOTO_BUCKET, SUPABASE_URL } from './config';

/** Public URL of a photo file in storage. */
export function photoUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Each photo has a small thumbnail stored next to it. */
export function thumbPath(path: string): string {
  return path.replace(/\.jpg$/, '_thumb.jpg');
}

export function thumbUrl(path: string): string {
  return photoUrl(thumbPath(path));
}
