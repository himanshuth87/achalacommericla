// Server function: sends ONE push notification for a product to every subscribed phone.
// Called by the admin app after "Publish and notify" (all photos are uploaded by then).
// Runs on Supabase Edge Functions (Deno). The private key never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

interface Sub {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  fail_count: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Caller must be a signed-in team member (Owner or Staff)
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData } = await admin.auth.getUser(token);
  if (!userData?.user) return json({ error: 'Please sign in again' }, 401);
  const { data: me } = await admin.from('profiles').select('id').eq('id', userData.user.id).maybeSingle();
  if (!me) return json({ error: 'Not allowed' }, 403);

  const body = await req.json().catch(() => ({}));
  const productId = String(body.product_id ?? '');
  const siteUrl = String(body.site_url ?? req.headers.get('origin') ?? '').replace(/\/+$/, '');
  const brand = String(body.brand_name ?? '').trim().slice(0, 60) || 'our shop';
  if (!/^https?:\/\//.test(siteUrl)) return json({ error: 'Missing site address' }, 400);

  const { data: config } = await admin.from('push_config').select('public_key, private_key').eq('id', 1).maybeSingle();
  if (!config) return json({ error: 'Notifications are not set up yet. The Owner can set them up in Settings.' }, 400);

  // Mark as notified first (only if not yet notified): guarantees ONE notification per product,
  // even if the button is pressed twice.
  const { data: product, error: markErr } = await admin
    .from('products')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', productId)
    .eq('status', 'published')
    .is('notified_at', null)
    .select('id, name, code, category, cover:product_photos!products_cover_photo_id_fkey(storage_path)')
    .maybeSingle();
  if (markErr) return json({ error: markErr.message }, 400);
  if (!product) return json({ error: 'Already notified, or the product is not published.' }, 409);

  const cover = (product.cover as unknown as { storage_path: string } | null)?.storage_path;
  const image = cover
    ? `${supabaseUrl}/storage/v1/object/public/product-photos/${cover.replace(/\.jpg$/, '_thumb.jpg')}`
    : undefined;
  const payload = JSON.stringify({
    title: `New arrival from ${brand}`,
    body: `${product.name} · ${product.category} · Code ${product.code}. Tap to see photos.`,
    url: `/p/${product.id}`,
    image,
    tag: `product-${product.id}`,
  });

  webpush.setVapidDetails(siteUrl.startsWith('https://') ? siteUrl : 'mailto:notifications@invalid.example', config.public_key, config.private_key);

  let sent = 0;
  let removed = 0;
  let failed = 0;
  // Load every subscription first (in pages), then send
  const all: Sub[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth, fail_count')
      .order('created_at')
      .range(from, from + 999);
    all.push(...((data ?? []) as Sub[]));
    if (!data || data.length < 1000) break;
  }

  // send in small batches so it stays fast but polite to the push services
  for (let i = 0; i < all.length; i += 25) {
    await Promise.all(
      all.slice(i, i + 25).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
            TTL: 60 * 60 * 24 * 3, // keep trying for 3 days if the phone is off
            urgency: 'normal',
          });
          sent++;
          await admin.from('push_subscriptions').update({ last_success_at: new Date().toISOString(), fail_count: 0 }).eq('id', s.id);
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode ?? 0;
          // 404 / 410 = the phone unsubscribed or the subscription expired → remove it.
          // Other repeated failures (e.g. bad keys) → remove after 3 tries.
          if (status === 404 || status === 410 || s.fail_count >= 2) {
            await admin.from('push_subscriptions').delete().eq('id', s.id);
            removed++;
          } else {
            await admin.from('push_subscriptions').update({ fail_count: s.fail_count + 1 }).eq('id', s.id);
            failed++;
          }
        }
      }),
    );
  }

  return json({ ok: true, sent, removed, failed });
});
