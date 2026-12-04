import imageCompression from 'browser-image-compression';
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

export interface CompressedPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

/** Shrinks a camera photo to ~1600px (≈200–400 KB) plus a ~600px thumbnail, both JPEG. */
export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  const common = { useWebWorker: true, fileType: 'image/jpeg', preserveExif: false } as const;
  const full = await imageCompression(file, { ...common, maxWidthOrHeight: 1600, maxSizeMB: 0.4, initialQuality: 0.82 });
  const thumb = await imageCompression(full, { ...common, maxWidthOrHeight: 600, maxSizeMB: 0.08, initialQuality: 0.75 });
  const bitmap = await createImageBitmap(full);
  const result = { full, thumb, width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return result;
}
