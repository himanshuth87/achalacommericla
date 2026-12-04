-- =====================================================================
-- Stage 1: admins, products, photos, settings
-- Run this once in Supabase > SQL Editor (or `supabase db push`).
-- =====================================================================

-- ---------- Types ----------
create type public.product_category as enum ('Business', 'Campus', 'Trekking', 'Junior', 'Trolley');
create type public.product_status   as enum ('draft', 'published', 'hidden');
create type public.admin_role       as enum ('owner', 'staff');

-- ---------- Admin profiles ----------
-- Only people with a row here can use /admin. Rows are created by the
-- `manage-staff` server function (or by hand for the first owner).
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text not null default '',
  role       public.admin_role not null default 'staff',
  created_at timestamptz not null default now()
);

-- ---------- Products ----------
create table public.products (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(btrim(name)) between 1 and 120),
  code           text not null check (length(btrim(code)) between 1 and 40),
  category       public.product_category not null,
  description    text not null default '' check (length(description) <= 1000),
  status         public.product_status not null default 'draft',
  cover_photo_id uuid,
  created_by     uuid,
  created_at     timestamptz not null default now(),
  updated_by     uuid,
  updated_at     timestamptz not null default now(),
  published_at   timestamptz,           -- first time it was published (sort order for customers)
  notified_at    timestamptz,           -- when the push notification was sent (stage 4)
  constraint products_created_by_fkey foreign key (created_by) references public.profiles (id) on delete set null,
  constraint products_updated_by_fkey foreign key (updated_by) references public.profiles (id) on delete set null
);
create unique index products_code_unique on public.products (lower(btrim(code)));
create index products_status_published_idx on public.products (status, published_at desc);

-- ---------- Product photos (1 to 8 per product) ----------
-- storage_path is the full-size photo; a small thumbnail is stored next to it
-- as <same name>_thumb.jpg (used for grids and the WhatsApp preview).
create table public.product_photos (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null,
  storage_path text not null unique,
  position     int  not null default 0,
  width        int,
  height       int,
  created_at   timestamptz not null default now(),
  constraint product_photos_product_id_fkey foreign key (product_id) references public.products (id) on delete cascade
);
create index product_photos_product_idx on public.product_photos (product_id, position);

alter table public.products
  add constraint products_cover_photo_id_fkey foreign key (cover_photo_id)
  references public.product_photos (id) on delete set null;

-- ---------- Settings (single row) ----------
create table public.settings (
  id              int primary key default 1 check (id = 1),
  whatsapp_number text not null default '' check (whatsapp_number ~ '^[0-9]{0,15}$'),
  updated_at      timestamptz not null default now()
);
insert into public.settings (id, whatsapp_number) values (1, '918092730281');

-- ---------- Helper functions ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
$$;

-- Stamp who/when on every product change.
create or replace function public.products_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
    new.notified_at := null;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    -- only the notify server function (no signed-in user) may change notified_at
    if auth.uid() is not null then
      new.notified_at := old.notified_at;
    end if;
  end if;
  new.updated_by := coalesce(auth.uid(), case when tg_op = 'UPDATE' then old.updated_by end);
  new.updated_at := now();
  new.code := btrim(new.code);
  new.name := btrim(new.name);
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end $$;

create trigger products_stamp before insert or update on public.products
for each row execute function public.products_stamp();

-- ---------- Save a product and its photo list in one transaction ----------
-- p_photos: ordered JSON array of {id, storage_path, width, height}.
-- Returns the storage paths of photos that were removed, so the app can
-- delete those files.
create or replace function public.save_product(
  p_id          uuid,
  p_name        text,
  p_code        text,
  p_category    public.product_category,
  p_description text,
  p_status      public.product_status,
  p_photos      jsonb,
  p_cover_id    uuid
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_count   int := jsonb_array_length(coalesce(p_photos, '[]'::jsonb));
  v_removed text[];
  v_cover   uuid;
  v_prefix  text := 'products/' || p_id::text || '/';
begin
  if not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v_count > 8 then
    raise exception 'A product can have at most 8 photos';
  end if;
  if p_status = 'published' and v_count = 0 then
    raise exception 'Add at least one photo before publishing';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) e
             where left(e->>'storage_path', length(v_prefix)) <> v_prefix) then
    raise exception 'Invalid photo path';
  end if;

  insert into public.products (id, name, code, category, description, status)
  values (p_id, p_name, p_code, p_category, coalesce(p_description, ''), p_status)
  on conflict (id) do update
    set name = excluded.name,
        code = excluded.code,
        category = excluded.category,
        description = excluded.description,
        status = excluded.status;

  select coalesce(array_agg(pp.storage_path), '{}') into v_removed
  from public.product_photos pp
  where pp.product_id = p_id
    and pp.id not in (select (e->>'id')::uuid from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) e);

  delete from public.product_photos pp
  where pp.product_id = p_id
    and pp.id not in (select (e->>'id')::uuid from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) e);

  insert into public.product_photos (id, product_id, storage_path, position, width, height)
  select (t.e->>'id')::uuid, p_id, t.e->>'storage_path', (t.ord - 1)::int,
         nullif(t.e->>'width', '')::int, nullif(t.e->>'height', '')::int
  from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) with ordinality as t(e, ord)
  on conflict (id) do update set position = excluded.position
  where public.product_photos.product_id = p_id;

  select pp.id into v_cover from public.product_photos pp
  where pp.product_id = p_id
  order by (pp.id = p_cover_id) desc, pp.position asc
  limit 1;

  update public.products set cover_photo_id = v_cover where id = p_id;

  return jsonb_build_object('id', p_id, 'removed_paths', to_jsonb(v_removed));
end $$;

-- ---------- Row Level Security ----------
alter table public.profiles       enable row level security;
alter table public.products       enable row level security;
alter table public.product_photos enable row level security;
alter table public.settings       enable row level security;

-- profiles: admins can see the team; changes only through the server function
create policy "admins read profiles" on public.profiles
  for select to authenticated using (public.is_admin());

-- products: everyone sees published ones; admins see and change everything;
-- only the owner can delete
create policy "public read published products" on public.products
  for select to anon, authenticated using (status = 'published' or public.is_admin());
create policy "admins insert products" on public.products
  for insert to authenticated with check (public.is_admin());
create policy "admins update products" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "owner deletes products" on public.products
  for delete to authenticated using (public.is_owner());

-- photos follow their product
create policy "public read photos of published products" on public.product_photos
  for select to anon, authenticated using (
    public.is_admin()
    or exists (select 1 from public.products p where p.id = product_id and p.status = 'published')
  );
create policy "admins insert photos" on public.product_photos
  for insert to authenticated with check (public.is_admin());
create policy "admins update photos" on public.product_photos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins delete photos" on public.product_photos
  for delete to authenticated using (public.is_admin());

-- settings: everyone can read (customers need the WhatsApp number); owner edits
create policy "public read settings" on public.settings
  for select to anon, authenticated using (true);
create policy "owner updates settings" on public.settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

grant execute on function public.save_product(uuid, text, text, public.product_category, text, public.product_status, jsonb, uuid) to authenticated;
revoke execute on function public.save_product(uuid, text, text, public.product_category, text, public.product_status, jsonb, uuid) from anon, public;

-- ---------- Photo storage ----------
-- Public bucket: anyone can view a photo by its URL; only admins can upload or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 3145728, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

create policy "admins read photo files" on storage.objects
  for select to authenticated using (bucket_id = 'product-photos' and public.is_admin());
create policy "admins upload photo files" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-photos' and public.is_admin());
create policy "admins update photo files" on storage.objects
  for update to authenticated using (bucket_id = 'product-photos' and public.is_admin());
create policy "admins delete photo files" on storage.objects
  for delete to authenticated using (bucket_id = 'product-photos' and public.is_admin());
