import { getSettings } from './settings';

/** The shop's WhatsApp number (set by the Owner in admin Settings). */
export const getWhatsAppNumber = () => getSettings().then((s) => s.whatsapp_number);

export function productUrl(id: string): string {
  return `${window.location.origin}/p/${id}`;
}

export function whatsAppLink(number: string, p: { id: string; name: string; code: string }): string {
  const text = `Hello, I am interested in ${p.name}, code ${p.code}. Link: ${productUrl(p.id)}. Please share details.`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
