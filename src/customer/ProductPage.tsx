import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { APP_NAME, BRAND_NAME } from '../lib/config';
import { cachedCatalogue, fetchProduct, type ProductDetail } from './data';
import Gallery from './Gallery';
import WhatsAppButton from './WhatsAppButton';

export default function ProductPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState<ProductDetail | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
    setProduct(undefined);
    fetchProduct(id)
      .then(setProduct)
      .catch(() => setError('Could not load this product. Check your internet and try again.'));
  }, [id]);

  useEffect(() => {
    document.title = product ? `${product.name} (${product.code}) – ${BRAND_NAME}` : APP_NAME;
    return () => {
      document.title = APP_NAME;
    };
  }, [product]);

  // Opened from the catalogue → go back (keeps scroll position); opened from a shared link → go to catalogue
  const back = () => (location.key !== 'default' && cachedCatalogue() ? navigate(-1) : navigate('/'));

  return (
    <main className="shop-main product-page">
      <button className="back-link" onClick={back}>
        ‹ All bags
      </button>

      {error && <p className="error pad">{error}</p>}
      {product === undefined && !error && <div className="gallery skeleton-gallery" />}
      {product === null && (
        <div className="empty">
          <p>This product is no longer available.</p>
          <Link to="/" className="btn primary">
            See all bags
          </Link>
        </div>
      )}
      {product && (
        <>
          <Gallery photos={product.photos} alt={product.name} />
          <section className="product-info">
            <span className="category-pill">{product.category}</span>
            <h1>{product.name}</h1>
            <p className="code-line">
              Code: <strong>{product.code}</strong>
            </p>
            {product.description && <p className="description">{product.description}</p>}
            <div className="wa-bar">
              <WhatsAppButton product={product} variant="full" />
            </div>
          </section>
        </>
      )}
    </main>
  );
}
