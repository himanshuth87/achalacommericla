import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

export interface PublicSettings {
  whatsapp_number: string;
  vapid_public_key: string; // empty until the Owner sets up notifications
}

let promise: Promise<PublicSettings> | null = null;

/** Public shop settings, loaded once per visit. */
export function getSettings(): Promise<PublicSettings> {
  if (!promise) {
    // select=* so this keeps working even before newer columns exist
    promise = fetch(`${SUPABASE_URL}/rest/v1/settings?select=*&id=eq.1`, {
      headers: { apikey: SUPABASE_ANON_KEY, Accept: 'application/json' },
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Array<Partial<PublicSettings>>) => ({
        whatsapp_number: rows[0]?.whatsapp_number ?? '',
        vapid_public_key: rows[0]?.vapid_public_key ?? '',
      }))
      .catch(() => {
        promise = null; // try again next time
        return { whatsapp_number: '', vapid_public_key: '' };
      });
  }
  return promise;
}
