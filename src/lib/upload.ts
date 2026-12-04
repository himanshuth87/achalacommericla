import { PHOTO_BUCKET, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { supabase } from './supabase';

/**
 * Uploads a file to Supabase Storage with progress reporting.
 * (supabase-js has no progress callback, so this talks to the Storage API directly.)
 */
export async function uploadWithProgress(
  path: string,
  blob: Blob,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Signed out. Please sign in again.');

  const url = `${SUPABASE_URL}/storage/v1/object/${PHOTO_BUCKET}/${path}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Content-Type', blob.type || 'image/jpeg');
    xhr.setRequestHeader('cache-control', 'max-age=31536000');
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Upload failed (${xhr.status})`;
      try {
        msg = JSON.parse(xhr.responseText).message || msg;
      } catch {
        /* keep default */
      }
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error('Network error. Check your connection and retry.'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(blob);
  });
}

export async function deletePhotoFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const all = paths.flatMap((p) => [p, p.replace(/\.jpg$/, '_thumb.jpg')]);
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove(all);
  if (error) console.warn('Could not delete some photo files', error);
}
