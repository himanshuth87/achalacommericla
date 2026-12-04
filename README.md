# Online Catalogue – Achala Commercial

A mobile-first web app (PWA) for Achala Commercial, a bag business. Built with React + TypeScript, Supabase and Cloudflare Pages.

Built in stages:

| Stage | What | Status |
|---|---|---|
| 1 | Admin panel and photo upload | ✅ done |
| 2 | Customer catalogue (grid, search, filter, gallery, install popup) | ✅ done |
| 3 | WhatsApp button and link preview | ✅ done |
| 4 | Push notifications | ✅ ready to test |

---

## Stage 1 setup (about 20 minutes)

### 1. Create the Supabase project
1. Go to https://supabase.com, sign up and click **New project**. Pick the region nearest your customers (for India: **Mumbai**).
2. When it's ready, open **SQL Editor → New query**. Paste the whole file
   `supabase/migrations/20261204000001_stage1_admin_products.sql` and click **Run**.
   You should see "Success". This creates the tables, the security rules and the photo storage.
3. **Turn off public sign-up:** **Authentication → Sign In / Providers** → switch off
   **"Allow new users to sign up"** → Save. Only the Owner can add team members.

### 2. Create the first Owner account
1. **Authentication → Users → Add user → Create new user**. Enter your email and a password and tick **Auto Confirm User**.
2. In **SQL Editor**, run (with your email):
   ```sql
   insert into public.profiles (id, email, full_name, role)
   select id, email, 'Your Name', 'owner' from auth.users where email = 'you@example.com';
   ```

### 3. Deploy the "manage staff" server function
This lets the Owner add and remove staff. The secret service key stays on Supabase's server.

**Easiest (in the browser):** **Edge Functions → Deploy a new function → Via Editor**. Name it exactly
`manage-staff`, replace the sample code with the contents of `supabase/functions/manage-staff/index.ts`, and click **Deploy**.

**Or with the command line:**
```bash
npx supabase login
```
```bash
npx supabase functions deploy manage-staff --project-ref YOUR-PROJECT-REF
```

### 4. Run the app on your computer (optional)
1. Copy `.env.example` to `.env.local` and fill in the values from **Project Settings → API**
   (Project URL and the **anon / publishable** key — never the service_role / secret key).
2. Run:
   ```bash
   npm install
   ```
   ```bash
   npm run dev
   ```
3. Open http://localhost:5173/admin

### 5. Put it online with Cloudflare
1. https://dash.cloudflare.com → **Compute → Workers & Pages → Create** → import the GitHub repository.
2. Build command: `npm run build`. Deploy command: `npx wrangler deploy` (settings are in `wrangler.jsonc`).
3. **Settings → Build → Variables and secrets** (these are *build* variables — the app reads them while it is built):
   - `VITE_SUPABASE_URL` – your Project URL
   - `VITE_SUPABASE_ANON_KEY` – the **sb_publishable_…** key (never the secret key)
   - `VITE_APP_NAME` – `Online Catalogue`
   - `VITE_BRAND_NAME` – `Achala Commercial`
   - `NODE_VERSION` – `22`
4. Deploy. Your app will be at `https://achalacommercial.<your-subdomain>.workers.dev`. Admin panel: `/admin`.
5. In Supabase → **Authentication → URL Configuration**, set **Site URL** to that address.

---

## Stage 1 test checklist (try it on your phone)

- [ ] Open `/admin`, sign in as Owner.
- [ ] **Settings**: the WhatsApp number is already set to `918092730281` (91 = India). Change it here any time.
- [ ] **Settings → Team**: add a Staff member. Sign in as them in another browser: they can add/edit but see no Delete button and no Settings options.
- [ ] **Add product**: pick 3–4 photos from the gallery and take one with the camera. Watch each photo compress and upload with a progress bar.
- [ ] Turn on airplane mode while uploading → the photo shows **Failed** → turn it off and tap **Retry**.
- [ ] Reorder with ◀ ▶, tap ★ to choose the cover.
- [ ] **Save draft** → it appears in the list as *Draft*, with "Added by … · date".
- [ ] Open it again, tap **Publish and notify** → confirm → status becomes *Published*.
  (The notification itself is connected in Stage 4.)
- [ ] **Hide from customers**, then **Show to customers again**.
- [ ] Try a second product with the same code → you get a clear error.
- [ ] As Owner, **Delete product** → confirm → gone (its photos are removed from storage too).
- [ ] Search and the Draft / Published / Hidden filters on the list.

---

## Stage 2 test checklist (customer side)

Publish 3–4 products first. Then open the main address (without `/admin`):

- [ ] Grid of cover photos, newest first. Only **Published** products appear (not Draft or Hidden).
- [ ] Search by name and by code; tap each category; "All" shows everything.
- [ ] Tap a product → swipe the photos left/right; the dots and "1 / 3" counter follow.
- [ ] "‹ All bags" goes back to the same place in the list.
- [ ] **Android (Chrome):** open a product link → after ~4 seconds the popup "Install our app for daily product updates" appears → **Install** opens Chrome's install box → app icon appears on the home screen.
- [ ] Open the installed app → no popup.
- [ ] **iPhone (Safari):** popup → **Install** shows the Share → Add to Home Screen steps.
- [ ] **iPhone (Chrome):** popup asks to open the link in Safari, with a Copy link button.
- [ ] Send the link in Instagram/Facebook and open it there → popup asks to open in Chrome/Safari.
- [ ] Tap **Not now** → reload → popup does not come back (it waits 7 days).
- [ ] Hide a product in admin → its link shows "This product is no longer available".

Tip: to see the popup again while testing, use a private/incognito tab.

## Stage 3 test checklist (WhatsApp)

- [ ] Every product card has a green WhatsApp button; the product page has "Enquire on WhatsApp".
- [ ] Tapping it opens WhatsApp to the number in Settings with:
      "Hello, I am interested in <name>, code <code>. Link: <product link>. Please share details."
- [ ] Change the number in admin Settings → the buttons use the new number (reload the page).
- [ ] Paste a product link into a WhatsApp chat → the preview shows the bag's cover photo and name.
- [ ] Paste the main link → the preview shows the store banner.

WhatsApp remembers previews. If you shared a link before Stage 3, add `?v=2` to the end to see the new preview.

## Stage 4 setup: push notifications (about 5 minutes)

1. **Supabase → SQL Editor → New query**: paste and run
   `supabase/migrations/20261204000002_stage4_push.sql`. It should say "Success".
2. **Supabase → Edge Functions → Deploy a new function → Via Editor**: name it exactly
   `notify-product`, paste `supabase/functions/notify-product/index.ts`, click **Deploy**.
3. Open your app's `/admin` → **Settings** → **Push notifications** → **Set up notifications** (Owner, once).

## Stage 4 test checklist

- [ ] **Android:** open the catalogue in Chrome (or the installed app) → yellow bar
      "Get notified when new bags arrive" → **Enable notifications** → allow → "Notifications are on ✓".
- [ ] **iPhone (iOS 16.4 or newer):** in Safari the bar says to add the app to the Home Screen first
      (**How?** shows the steps). Open the app from the Home Screen icon → bar → **Enable notifications** → Allow.
- [ ] Admin **Settings → Push notifications** shows the number of subscribed phones.
- [ ] **Add product** with photos → **Publish and notify** → confirm → message "notification sent to N phones".
- [ ] The phone gets ONE notification ("New bag: …") with the photo (Android). Tapping it opens that bag.
- [ ] Pressing again does not send a second notification for the same product.
- [ ] Products published before Stage 4 show a **Send notification** button (once).

Phones that uninstall the app or turn notifications off are removed automatically the next time you send.

## How it is built

- `src/customer/` – customer catalogue (`/`) and product page (`/p/<id>`), plus the install popup.
- `src/admin/` – admin panel (`/admin`), loaded only for admins so customers download less.
- `public/sw.js` + `manifest.webmanifest` – make the site installable as an app.
- `worker/index.ts` – Cloudflare Worker that adds the WhatsApp link-preview tags (cover photo, name) to `/` and `/p/<id>`.
- `src/lib/photos.ts` – compresses each photo in the browser to max 1600px (~200–400 KB) plus a 600px thumbnail before upload.
- `src/lib/upload.ts` – uploads with a progress bar; failed uploads can be retried.
- `supabase/migrations/` – database tables and security rules:
  - Anyone can read **published** products and the settings (WhatsApp number).
  - Only signed-in team members can add or edit; only the Owner can delete products, change settings or manage staff.
  - `save_product` saves a product and its ordered photo list in one step.
- `supabase/functions/manage-staff/` – server function for adding/removing team members.
- `supabase/functions/notify-product/` – sends one Web Push notification per product to every subscribed phone; removes expired subscriptions.

Note: photo files are in a public bucket with random file names. A hidden product's photos can't be found by customers in the app, but anyone who already has a photo's exact link can still open it.

## Free tier limits (check the pricing pages; they change)

**Supabase Free**
- 1 GB file storage → roughly 3,000–5,000 compressed photos (with thumbnails).
- 5 GB egress (data downloaded) per month, plus 5 GB cached. This is the limit you are most likely to hit: the app shows small thumbnails in lists to save bandwidth.
- 500 MB database (far more than this app needs).
- 500,000 Edge Function calls per month.
- 2 free projects. **A free project pauses after 1 week with no activity.** You can restore it from the dashboard. Upgrade to Pro (about $25/month) to stop that.

**Cloudflare Free (Workers static assets)**
- Unlimited visits and bandwidth for the app itself.
- 500 builds (deploys) per month, one at a time.
- Code that runs on Cloudflare (used in Stage 3 for WhatsApp link previews) has a free limit of 100,000 requests per day.
