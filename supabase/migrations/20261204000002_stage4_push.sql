-- =====================================================================
-- Stage 4: push notifications
-- Run this once in Supabase > SQL Editor (after the Stage 1 file).
-- =====================================================================

-- Public key customers' phones need to subscribe (readable by everyone).
alter table public.settings add column if not exists vapid_public_key text not null default '';

-- Private key used to sign notifications. No policies = nobody can read it through
-- the API; only the server function (service role) can.
create table if not exists public.push_config (
  id          int primary key default 1 check (id = 1),
  public_key  text not null,
  private_key text not null,
  created_at  timestamptz not null default now()
);
alter table public.push_config enable row level security;

-- One row per phone/browser that tapped "Enable notifications".
create table if not exists public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  endpoint        text not null unique,
  p256dh          text not null,
  auth            text not null,
  user_agent      text not null default '',
  created_at      timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  last_success_at timestamptz,
  fail_count      int not null default 0
);
alter table public.push_subscriptions enable row level security;
-- No policies: customers save/remove their own subscription only through the functions below.

-- Owner sets the keys once (generated in the Owner's browser in admin Settings).
create or replace function public.set_push_keys(p_public text, p_private text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'Only the Owner can set up notifications' using errcode = '42501';
  end if;
  if exists (select 1 from public.push_config) then
    raise exception 'Notifications are already set up';
  end if;
  if p_public !~ '^[A-Za-z0-9_-]{80,100}$' or p_private !~ '^[A-Za-z0-9_-]{40,50}$' then
    raise exception 'Invalid keys';
  end if;
  insert into public.push_config (id, public_key, private_key) values (1, p_public, p_private);
  update public.settings set vapid_public_key = p_public where id = 1;
end $$;

-- Customer phones register / refresh their subscription.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default '')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or p_p256dh !~ '^[A-Za-z0-9_=-]{80,100}$' or p_auth !~ '^[A-Za-z0-9_=-]{16,30}$' then
    raise exception 'Invalid subscription';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, user_agent)
  values (p_endpoint, p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent,
        last_seen_at = now(), fail_count = 0;
end $$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- Number of subscribed phones, shown to admins.
create or replace function public.push_subscriber_count()
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then return 0; end if;
  return (select count(*) from public.push_subscriptions);
end $$;

revoke execute on function public.set_push_keys(text, text) from anon, public;
grant execute on function public.set_push_keys(text, text) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text) to anon, authenticated;
grant execute on function public.delete_push_subscription(text) to anon, authenticated;
revoke execute on function public.push_subscriber_count() from anon, public;
grant execute on function public.push_subscriber_count() to authenticated;
