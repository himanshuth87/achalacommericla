import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Writes manifest.webmanifest (the "app" description phones use when installing). */
function manifest(env: Record<string, string>): Plugin {
  const name = env.VITE_APP_NAME || 'Online Catalogue';
  const brand = env.VITE_BRAND_NAME || 'Achala Commercial';
  const json = JSON.stringify(
    {
      name: `${brand} – ${name}`,
      short_name: brand, // name under the home-screen icon and in notifications
      description: `${brand} bag catalogue: Business, Campus, Trekking, Junior and Trolley bags.`,
      id: '/',
      start_url: '/?source=app',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#f4f5f8',
      theme_color: '#1c3591',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  );
  return {
    name: 'web-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(json);
      });
    },
    transformIndexHtml(html) {
      // iPhone uses this as the name under the home-screen icon and in notifications
      return html.replace(/(name="apple-mobile-web-app-title" content=")[^"]*"/, `$1${brand.replace(/"/g, '')}"`);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: json });
      // Read by the Cloudflare Worker (worker/index.ts) to build WhatsApp link previews.
      // Only public values: the same ones already inside the app's JavaScript.
      this.emitFile({
        type: 'asset',
        fileName: 'app-config.json',
        source: JSON.stringify({
          supabaseUrl: env.VITE_SUPABASE_URL || '',
          supabaseKey: env.VITE_SUPABASE_ANON_KEY || '',
          appName: name,
          brandName: brand,
        }),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return { plugins: [react(), manifest(env)] };
});
