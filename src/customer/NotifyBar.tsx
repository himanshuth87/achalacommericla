import { useEffect, useState } from 'react';
import { enablePush, getPushState, refreshPush, type PushState } from '../lib/push';

/** "Enable notifications" bar. Asks for permission only when the customer taps the button. */
export default function NotifyBar() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getPushState().then((s) => {
      setState(s);
      if (s === 'on') refreshPush();
    });
  }, []);

  async function enable() {
    setBusy(true);
    setError('');
    try {
      const s = await enablePush();
      setState(s);
      if (s === 'on') setJustEnabled(true);
    } catch (e) {
      setError((e as Error).message || 'Could not turn on notifications. Please try again.');
    }
    setBusy(false);
  }

  if (justEnabled) {
    return (
      <div className="notify-bar done">
        <span className="bell">✓</span>
        <span>Notifications are on. We'll tell you when new bags arrive.</span>
        <button className="linkish" onClick={() => setJustEnabled(false)}>
          OK
        </button>
      </div>
    );
  }
  if (!state || state === 'on' || state === 'unsupported' || state === 'not-ready') return null;

  if (state === 'needs-install') {
    return (
      <div className="notify-bar">
        <span className="bell">🔔</span>
        <span>To get new-bag notifications on iPhone, add this app to your Home Screen first.</span>
        <button className="btn small primary" onClick={() => window.dispatchEvent(new Event('show-install-steps'))}>
          How?
        </button>
      </div>
    );
  }
  if (state === 'denied') {
    return (
      <div className="notify-bar muted-bar">
        <span className="bell">🔕</span>
        <span>Notifications are blocked. To get new-bag alerts, allow notifications for this app in your phone settings.</span>
      </div>
    );
  }
  return (
    <div className="notify-bar">
      <span className="bell">🔔</span>
      <span>
        Get notified when new bags arrive.
        {error && (
          <>
            <br />
            <span className="error small">{error}</span>
          </>
        )}
      </span>
      <button className="btn small primary" disabled={busy} onClick={enable}>
        {busy ? 'Please wait…' : 'Enable notifications'}
      </button>
    </div>
  );
}
