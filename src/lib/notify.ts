import { BRAND_NAME } from './config';
import { supabase } from './supabase';

export interface NotifyResult {
  sent: number;
  removed: number;
  failed: number;
}

/** Calls a server function and returns its JSON, or throws with its error message. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const j = await ctx.json().catch(() => null);
      if (j?.error) message = j.error;
    }
    if (/Failed to send a request|not found|404/i.test(message)) {
      message = `The "${name}" server function is not deployed yet (see README).`;
    }
    throw new Error(message);
  }
  return data as T;
}

/**
 * Sends ONE push notification for a product to all subscribed phones.
 * Only call after the product is saved as published (all photos uploaded).
 */
export function sendProductNotification(productId: string): Promise<NotifyResult> {
  return callFunction<NotifyResult>('notify-product', {
    product_id: productId,
    site_url: window.location.origin,
    brand_name: BRAND_NAME,
  });
}
