import { useEffect, useState, type FormEvent } from 'react';
import { formatDateTime, friendlyError } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { AdminRole, Profile } from '../lib/types';
import { useAuth } from './AuthContext';
import { callFunction } from '../lib/notify';

const callManageStaff = (body: Record<string, unknown>) => callFunction('manage-staff', body);

export default function SettingsPage() {
  const { profile, signOut, session } = useAuth();
  const isOwner = profile?.role === 'owner';

  return (
    <>
      <h1>Settings</h1>
      <section className="card">
        <p>
          Signed in as <strong>{profile?.full_name || session?.user.email}</strong> ({profile?.role === 'owner' ? 'Owner' : 'Staff'})
          <br />
          <span className="muted small">{session?.user.email}</span>
        </p>
        <button className="btn" onClick={signOut}>Sign out</button>
      </section>
      {isOwner ? (
        <>
          <WhatsAppSettings />
          <NotificationSettings />
          <StaffSettings myId={profile!.id} />
        </>
      ) : (
        <p className="muted">Only the Owner can change the WhatsApp number or manage staff.</p>
      )}
    </>
  );
}

function WhatsAppSettings() {
  const [number, setNumber] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('settings').select('whatsapp_number').eq('id', 1).single().then(({ data }) => {
      setNumber(data?.whatsapp_number ?? '');
    });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    const digits = number.replace(/\D/g, '');
    if (digits.length < 10) return setMsg('Enter the full number with country code, e.g. 919876543210');
    setBusy(true);
    const { error } = await supabase.from('settings').update({ whatsapp_number: digits, updated_at: new Date().toISOString() }).eq('id', 1);
    setBusy(false);
    setNumber(digits);
    setMsg(error ? friendlyError(error) : 'Saved ✓');
  }

  return (
    <section className="card">
      <h2>WhatsApp number</h2>
      <form onSubmit={save} className="stack">
        <label>
          Number with country code (digits only)
          <input
            inputMode="numeric"
            placeholder="919876543210"
            value={number}
            onChange={(e) => {
              setNumber(e.target.value);
              setMsg('');
            }}
          />
        </label>
        {msg && <p className={msg.startsWith('Saved') ? 'ok' : 'error'}>{msg}</p>}
        <button className="btn primary" disabled={busy}>Save number</button>
      </form>
    </section>
  );
}

function StaffSettings({ myId }: { myId: string }) {
  const [team, setTeam] = useState<Profile[]>([]);
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'staff' as AdminRole });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase.from('profiles').select('*').order('created_at');
    setTeam((data as Profile[]) ?? []);
  }
  useEffect(() => {
    load();
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      await callManageStaff({ action: 'create', ...form });
      setMsg(`Added ${form.email}. Share the password with them privately.`);
      setForm({ full_name: '', email: '', password: '', role: 'staff' });
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
    setBusy(false);
  }

  async function removeMember(p: Profile) {
    if (!window.confirm(`Remove ${p.full_name || p.email} from the team? They will no longer be able to sign in.`)) return;
    setBusy(true);
    try {
      await callManageStaff({ action: 'remove', user_id: p.id });
      load();
    } catch (err) {
      window.alert((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className="card">
      <h2>Team</h2>
      <ul className="team">
        {team.map((p) => (
          <li key={p.id} className="row between">
            <div>
              <strong>{p.full_name || p.email}</strong> <span className="badge">{p.role === 'owner' ? 'Owner' : 'Staff'}</span>
              <div className="muted small">
                {p.email} · since {formatDateTime(p.created_at)}
              </div>
            </div>
            {p.id !== myId && (
              <button className="btn small danger" disabled={busy} onClick={() => removeMember(p)}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      <h3>Add a team member</h3>
      <form onSubmit={add} className="stack">
        <label>
          Name
          <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </label>
        <label>
          Email
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label>
          Password (at least 8 characters)
          <input type="text" required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </label>
        <label>
          Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as AdminRole })}>
            <option value="staff">Staff – add and edit products</option>
            <option value="owner">Owner – everything</option>
          </select>
        </label>
        {msg && <p className={msg.startsWith('Added') ? 'ok' : 'error'}>{msg}</p>}
        <button className="btn primary" disabled={busy}>Add member</button>
      </form>
    </section>
  );
}

function b64url(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function NotificationSettings() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await supabase.from('settings').select('*').eq('id', 1).single();
    if (error) return setMsg(friendlyError(error));
    const hasColumn = data && 'vapid_public_key' in data;
    if (!hasColumn) return setMsg('Run the Stage 4 SQL file in Supabase first (see README).');
    setReady(!!data.vapid_public_key);
    const { data: n } = await supabase.rpc('push_subscriber_count');
    setCount(typeof n === 'number' ? n : 0);
  }
  useEffect(() => {
    load();
  }, []);

  async function setup() {
    if (!window.confirm('Set up push notifications now? This is done only once.')) return;
    setBusy(true);
    setMsg('');
    try {
      // The key pair is made here in your browser; the private half goes straight to the database,
      // where only the server function can read it.
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      const pub = b64url(await crypto.subtle.exportKey('raw', kp.publicKey));
      const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
      const { error } = await supabase.rpc('set_push_keys', { p_public: pub, p_private: jwk.d });
      if (error) throw error;
      setMsg('Notifications are set up ✓');
      await load();
    } catch (e) {
      setMsg(friendlyError(e));
    }
    setBusy(false);
  }

  return (
    <section className="card">
      <h2>Push notifications</h2>
      {ready === true && (
        <p>
          ✅ Set up. <strong>{count ?? '…'}</strong> phone{count === 1 ? '' : 's'} subscribed.
          <br />
          <span className="muted small">Use “Publish and notify” on a product to send one notification.</span>
        </p>
      )}
      {ready === false && (
        <>
          <p className="muted">Customers can't turn on notifications until this is set up.</p>
          <button className="btn primary" disabled={busy} onClick={setup}>
            {busy ? 'Setting up…' : 'Set up notifications'}
          </button>
        </>
      )}
      {msg && <p className={msg.endsWith('✓') ? 'ok' : 'error'}>{msg}</p>}
    </section>
  );
}
