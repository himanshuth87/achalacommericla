import { useEffect, useState } from 'react';
import { APP_NAME, BRAND_NAME } from '../lib/config';
import {
  chromeIntentUrl,
  getInstallPrompt,
  inAppBrowserName,
  isAndroid,
  isIOS,
  isIOSNonSafari,
  isStandalone,
  onInstallChange,
  promptInstall,
} from '../lib/pwa';

const DISMISS_KEY = 'install-dismissed-at';
const WAIT_DAYS = 7;
const SHOW_AFTER_MS = 3500; // let the customer see the product first

type Mode = 'prompt' | 'ios' | 'ios-other' | 'android-manual' | 'inapp';

function dismissedRecently() {
  const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
  return Date.now() - at < WAIT_DAYS * 24 * 60 * 60 * 1000;
}

function currentMode(): Mode | null {
  if (isStandalone()) return null;
  if (inAppBrowserName()) return 'inapp';
  if (isIOSNonSafari()) return 'ios-other';
  if (isIOS()) return 'ios';
  if (getInstallPrompt()) return 'prompt';
  if (localStorage.getItem('app-installed')) return null;
  if (isAndroid()) return 'android-manual';
  return null; // computer without install support: stay quiet
}

export default function InstallPrompt() {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode | null>(currentMode);
  const [showSteps, setShowSteps] = useState(false);
  const [closed, setClosed] = useState(dismissedRecently);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), SHOW_AFTER_MS);
    const showSteps = () => {
      setMode(currentMode());
      setClosed(false);
      setReady(true);
      setShowSteps(true);
    };
    window.addEventListener('show-install-steps', showSteps);
    const off = onInstallChange(() => {
      if (getInstallPrompt()) localStorage.removeItem('app-installed');
      setMode(currentMode());
    });
    return () => {
      clearTimeout(t);
      off();
      window.removeEventListener('show-install-steps', showSteps);
    };
  }, []);

  if (!ready || closed || !mode) return null;

  function notNow() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setClosed(true);
  }

  async function install() {
    if (mode === 'prompt') {
      const accepted = await promptInstall();
      if (accepted) setClosed(true);
      else setMode(currentMode());
      return;
    }
    setShowSteps(true);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      window.prompt('Copy this link:', window.location.href);
    }
  }

  const inApp = inAppBrowserName();
  const browser = isIOS() ? 'Safari' : 'Chrome';

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div className="sheet">
        <div className="sheet-head">
          <img src="/icons/icon-192.png" alt="" className="sheet-icon" />
          <div>
            <h2 id="install-title">Install our app for daily product updates</h2>
            <p className="muted small">
              {BRAND_NAME} · {APP_NAME}
            </p>
          </div>
        </div>

        {mode === 'inapp' ? (
          <>
            <p>
              You opened this link inside {inApp}. To install the app, open it in <strong>{browser}</strong>.
            </p>
            {isAndroid() ? (
              <a className="btn primary block" href={chromeIntentUrl()}>
                Open in Chrome
              </a>
            ) : (
              <ol className="steps">
                <li>
                  Tap the <strong>•••</strong> or <strong>Share</strong> button of {inApp}
                </li>
                <li>
                  Choose <strong>Open in Safari</strong> (or Open in browser)
                </li>
              </ol>
            )}
            <button className="btn block" onClick={copyLink}>
              {copied ? 'Link copied ✓ – paste it in ' + browser : 'Copy link'}
            </button>
          </>
        ) : mode === 'ios-other' ? (
          <>
            <p>
              On iPhone, the app can be installed from <strong>Safari</strong>. Copy this link and open it in Safari.
            </p>
            <button className="btn primary block" onClick={copyLink}>
              {copied ? 'Link copied ✓ – now open Safari and paste' : 'Copy link'}
            </button>
          </>
        ) : showSteps && mode === 'ios' ? (
          <ol className="steps">
            <li>
              Make sure this page is open in <strong>Safari</strong>
            </li>
            <li>
              Tap the <strong>Share</strong> button <ShareIcon /> at the bottom of the screen.
              <br />
              <span className="muted small">
                Newer iPhones: tap <strong>•••</strong> at the bottom right first, then <strong>Share</strong>.
              </span>
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong> <span className="plus-box">+</span>
              <br />
              <span className="muted small">
                Not in the list? Tap <strong>Edit Actions</strong> / <strong>More</strong> at the bottom and add it.
              </span>
            </li>
            <li>
              Keep <strong>Open as Web App</strong> switched on (if shown) and tap <strong>Add</strong>.
            </li>
            <li>
              Open the <strong>AC</strong> icon from your Home Screen, then tap <strong>Enable notifications</strong>.
            </li>
          </ol>
        ) : showSteps && mode === 'android-manual' ? (
          <ol className="steps">
            <li>
              Tap the <strong>⋮</strong> menu at the top right of Chrome
            </li>
            <li>
              Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>
            </li>
            <li>
              Tap <strong>Install</strong>
            </li>
          </ol>
        ) : (
          <p className="muted">See new bags first. Opens instantly from your home screen, like any other app.</p>
        )}

        <div className="sheet-actions">
          <button className="btn ghost" onClick={notNow}>
            Not now
          </button>
          {(mode === 'prompt' || ((mode === 'ios' || mode === 'android-manual') && !showSteps)) && (
            <button className="btn primary" onClick={install}>
              Install
            </button>
          )}
          {showSteps && (
            <button className="btn primary" onClick={notNow}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ShareIcon() {
  return (
    <svg className="inline-icon" viewBox="0 0 24 24" width="18" height="18" aria-label="Share" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}
