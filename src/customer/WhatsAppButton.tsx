import { useEffect, useState } from 'react';
import { getWhatsAppNumber, whatsAppLink } from '../lib/whatsapp';

interface Props {
  product: { id: string; name: string; code: string };
  variant: 'icon' | 'full';
}

export default function WhatsAppButton({ product, variant }: Props) {
  const [number, setNumber] = useState('');
  useEffect(() => {
    getWhatsAppNumber().then(setNumber);
  }, []);
  if (!number) return null;

  return (
    <a
      className={variant === 'icon' ? 'wa-icon' : 'btn wa-btn'}
      href={whatsAppLink(number, product)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ask about ${product.name} on WhatsApp`}
    >
      <WhatsAppLogo />
      {variant === 'full' && <span>Enquire on WhatsApp</span>}
    </a>
  );
}

function WhatsAppLogo() {
  return (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" fill="currentColor">
      <path d="M16.04 3C8.86 3 3.03 8.82 3.03 16c0 2.29.6 4.53 1.74 6.5L3 29l6.68-1.75A12.95 12.95 0 0 0 16.04 29C23.2 29 29.03 23.18 29.03 16S23.2 3 16.04 3Zm0 23.8c-2 0-3.95-.54-5.65-1.55l-.4-.24-3.97 1.04 1.06-3.86-.26-.4A10.76 10.76 0 0 1 5.24 16c0-5.95 4.85-10.8 10.8-10.8 5.96 0 10.8 4.85 10.8 10.8 0 5.96-4.84 10.8-10.8 10.8Zm5.93-8.08c-.32-.16-1.92-.95-2.22-1.06-.3-.11-.51-.16-.73.16-.21.32-.84 1.06-1.03 1.27-.19.22-.38.24-.7.08-.33-.16-1.37-.5-2.6-1.6-.97-.86-1.62-1.92-1.81-2.25-.19-.32-.02-.5.14-.66.15-.14.33-.38.49-.57.16-.19.21-.32.32-.54.11-.21.05-.4-.03-.57-.08-.16-.73-1.76-1-2.4-.26-.63-.53-.55-.73-.56h-.62c-.21 0-.57.08-.86.4-.3.33-1.13 1.11-1.13 2.7 0 1.6 1.16 3.13 1.32 3.35.16.21 2.28 3.48 5.52 4.88.77.33 1.37.53 1.84.68.77.25 1.48.21 2.03.13.62-.09 1.92-.79 2.19-1.54.27-.76.27-1.4.19-1.54-.08-.14-.3-.22-.62-.38Z" />
    </svg>
  );
}
