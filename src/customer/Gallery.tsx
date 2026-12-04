import { useEffect, useRef, useState } from 'react';
import { photoUrl, thumbUrl } from '../lib/photos';
import type { ProductPhoto } from '../lib/types';

/** Swipeable photo gallery using the phone's native scrolling (smooth on Android and iPhone). */
export default function Gallery({ photos, alt }: { photos: ProductPhoto[]; alt: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  function go(i: number) {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }

  if (photos.length === 0) return <div className="gallery empty-gallery">No photos</div>;

  return (
    <div className="gallery">
      <div className="gallery-track" ref={track}>
        {photos.map((p, i) => (
          <div className="gallery-slide" key={p.id}>
            <img
              src={photoUrl(p.storage_path)}
              alt={`${alt} – photo ${i + 1}`}
              loading={i === 0 ? 'eager' : 'lazy'}
              style={{ backgroundImage: `url(${thumbUrl(p.storage_path)})` }}
            />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <span className="gallery-count">
            {index + 1} / {photos.length}
          </span>
          <button className="gallery-arrow left" aria-label="Previous photo" disabled={index === 0} onClick={() => go(index - 1)}>
            ‹
          </button>
          <button className="gallery-arrow right" aria-label="Next photo" disabled={index === photos.length - 1} onClick={() => go(index + 1)}>
            ›
          </button>
          <div className="dots">
            {photos.map((p, i) => (
              <button key={p.id} className={i === index ? 'on' : ''} aria-label={`Photo ${i + 1}`} onClick={() => go(i)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
