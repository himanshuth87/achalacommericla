import imageCompression from 'browser-image-compression';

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
