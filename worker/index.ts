/**
 * Cloudflare Worker: adds link-preview tags (title, description, photo) to shared links,
 * so WhatsApp / Facebook / Telegram show the product's cover photo.
 * Runs only for "/" and "/p/<id>" (see wrangler.jsonc); everything else is served as plain files.
 */

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface AppConfig {
  supabaseUrl: string;
  supabaseKey: string;
  appName: string;
  brandName: string;
}

interface ProductRow {
  id: string;
  name: string;
  code: string;
  category: string;
  description: string;
  cover: { storage_path: string } | null;
}

interface Meta {
  site: string;
  title: string;
  description: string;
  image: string;
  imageSize?: [number, number];
  url: string;
}

declare class HTMLRewriter {
  on(selector: string, handlers: { element?(el: Element): void }): HTMLRewriter;
  transform(res: Response): Response;
}
interface Element {
  append(content: string, options?: { html: boolean }): void;
  setInnerContent(content: string): void;
  remove(): void;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function loadConfig(env: Env, origin: string): Promise<AppConfig | null> {
  const res = await env.ASSETS.fetch(new Request(`${origin}/app-config.json`));
  return res.ok ? ((await res.json()) as AppConfig) : null;
}

async function loadProduct(cfg: AppConfig, id: string): Promise<ProductRow | null> {
  const select = 'id,name,code,category,description,cover:product_photos!products_cover_photo_id_fkey(storage_path)';
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/products?select=${encodeURIComponent(select)}&id=eq.${id}&status=eq.published&limit=1`,
    { headers: { apikey: cfg.supabaseKey, Accept: 'application/json' } },
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ProductRow[];
  return rows[0] ?? null;
}

const photoUrl = (cfg: AppConfig, path: string) =>
  `${cfg.supabaseUrl}/storage/v1/object/public/product-photos/${path.split('/').map(encodeURIComponent).join('/')}`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const page = await env.ASSETS.fetch(new Request(`${url.origin}/`, { headers: request.headers }));
    if (!page.ok || !(page.headers.get('content-type') || '').includes('text/html')) return page;

    let meta: Meta | null = null;
    try {
      const cfg = await loadConfig(env, url.origin);
      if (cfg) {
        const siteTitle = `${cfg.brandName} – ${cfg.appName}`;
        meta = {
          site: siteTitle,
          title: siteTitle,
          description: 'Business, Campus, Trekking, Junior and Trolley bags. Tap to see the latest bags and enquire on WhatsApp.',
          image: `${url.origin}/og-banner.jpg`,
          imageSize: [1200, 630],
          url: `${url.origin}/`,
        };
        const m = url.pathname.match(/^\/p\/([0-9a-f-]{36})\/?$/i);
        if (m) {
          const p = await loadProduct(cfg, m[1]);
          if (p) {
            meta = {
              site: siteTitle,
              title: `${p.name} (${p.code})`,
              description: p.description?.trim()
                ? p.description.trim().replace(/\s+/g, ' ').slice(0, 180)
                : `${p.category} bag by ${cfg.brandName}. Tap to see all photos and enquire on WhatsApp.`,
              // the ~600px thumbnail: small enough for WhatsApp to always show it
              image: p.cover ? photoUrl(cfg, p.cover.storage_path.replace(/\.jpg$/, '_thumb.jpg')) : meta.image,
              imageSize: p.cover ? undefined : [1200, 630],
              url: `${url.origin}/p/${p.id}`,
            };
          }
        }
      }
    } catch {
      meta = null; // never break the page because of preview tags
    }

    const headers = new Headers(page.headers);
    headers.set('Cache-Control', 'public, max-age=0, s-maxage=300');
    const base = new Response(page.body, { status: 200, headers });
    if (!meta) return base;

    const tags = [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${esc(meta.site)}" />`,
      `<meta property="og:title" content="${esc(meta.title)}" />`,
      `<meta property="og:description" content="${esc(meta.description)}" />`,
      `<meta property="og:url" content="${esc(meta.url)}" />`,
      `<meta property="og:image" content="${esc(meta.image)}" />`,
      `<meta property="og:image:secure_url" content="${esc(meta.image)}" />`,
      `<meta property="og:image:type" content="image/jpeg" />`,
      ...(meta.imageSize
        ? [
            `<meta property="og:image:width" content="${meta.imageSize[0]}" />`,
            `<meta property="og:image:height" content="${meta.imageSize[1]}" />`,
          ]
        : []),
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="description" content="${esc(meta.description)}" />`,
    ].join('\n    ');

    return new HTMLRewriter()
      .on('title', { element: (el) => el.setInnerContent(meta!.title) }) // plain text, escaped by Cloudflare
      .on('meta[name="description"]', { element: (el) => el.remove() })
      .on('head', { element: (el) => el.append(tags, { html: true }) })
      .transform(base);
  },
};
