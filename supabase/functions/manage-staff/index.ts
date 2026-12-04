// Server function: lets the Owner add or remove admin users.
// Runs on Supabase Edge Functions (Deno). The service-role key never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Who is calling? Must be a signed-in Owner.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return json({ error: 'Please sign in again' }, 401);
  const callerId = userData.user.id;
  const { data: caller } = await admin.from('profiles').select('role').eq('id', callerId).maybeSingle();
  if (caller?.role !== 'owner') return json({ error: 'Only the Owner can manage staff' }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  if (body.action === 'create') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const fullName = String(body.full_name ?? '').trim();
    const role = body.role === 'owner' ? 'owner' : 'staff';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a valid email' }, 400);
    if (password.length < 8) return json({ error: 'Password must be at least 8 characters' }, 400);
    if (!fullName) return json({ error: 'Enter a name' }, 400);

    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error || !created.user) return json({ error: error?.message ?? 'Could not create user' }, 400);

    const { error: profErr } = await admin
      .from('profiles')
      .insert({ id: created.user.id, email, full_name: fullName, role });
    if (profErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: profErr.message }, 400);
    }
    return json({ ok: true });
  }

  if (body.action === 'remove') {
    const userId = String(body.user_id ?? '');
    if (userId === callerId) return json({ error: 'You cannot remove yourself' }, 400);
    const { error } = await admin.auth.admin.deleteUser(userId); // profile row is removed by cascade
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: 'Unknown action' }, 400);
});
