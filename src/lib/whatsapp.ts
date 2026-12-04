import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

let numberPromise: Promise<string> | null = null;

/** The shop's WhatsApp number (set by the Owner in admin Settings). Loaded once. */
export function getWhatsAppNumber(): Promise<string> {
  if (!numberPromise) {
    numberPromise = fetch(`${SUPABASE_URL}/rest/v1/settings?select=whatsapp_number&id=eq.1`, {
      headers: { apikey: SUPABASE_ANON_KEY, Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Array<{ whatsapp_number: string }>) => rows[0]?.whatsapp_number ?? '')
      .catch(() => {
        numberPromise = null; // try again next time
        return '';
      });
  }
  return numberPromise;
}

export function productUrl(id: string): string {
  return `${window.location.origin}/p/${id}`;
}

export function whatsAppLink(number: string, p: { id: string; name: string; code: string }): string {
  const text = `Hello, I am interested in ${p.name}, code ${p.code}. Link: ${productUrl(p.id)}. Please share details.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
