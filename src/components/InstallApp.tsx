/**
 * "Put PianoPath on your desktop": installs the app (Chrome / Edge) or shows
 * the steps for this browser. Used in the first-run setup and in Settings.
 */
import { useState } from 'react';
import { useInstall, WEBSITE } from '../install';
import { Icon } from './Icon';

export function InstallApp() {
  const { isApp, justInstalled, way, localCopy, install } = useInstall();
  const [declined, setDeclined] = useState(false);

  if (isApp) {
    return (
      <p className="ok">
        <Icon name="check" size={20} /> PianoPath is open as an app. You can start it from its own icon.
      </p>
    );
  }
  if (justInstalled) {
    return (
      <p className="ok">
        <Icon name="check" size={20} /> Done! Look for the PianoPath icon on the desktop or in the Start menu.
      </p>
    );
  }

  return (
    <div className="install-app">
      {localCopy && (
        <p className="muted">
          This copy runs from the PianoPath window on this computer, so the app would only open while that window is
          running. To get an app that works on its own, open <a href={WEBSITE}>the PianoPath website</a> and install it
          from there.
        </p>
      )}
      {way === 'button' ? (
        <>
          <button
            className="btn primary"
            onClick={() => {
              void install().then((ok) => setDeclined(!ok));
            }}
          >
            <Icon name="install" size={18} /> Put PianoPath on the desktop
          </button>
          {declined && <p className="muted">No problem. You can do this later in Settings.</p>}
        </>
      ) : way === 'chrome-menu' ? (
        <p>
          Click the <strong>Install</strong> icon at the right end of the address bar (a little screen with an arrow).
          No icon? Open the browser menu and look for <strong>Install PianoPath</strong> or{' '}
          <strong>Install page as app</strong>.
        </p>
      ) : way === 'ios' ? (
        <p>
          Tap the <strong>Share</strong> button (a square with an arrow pointing up), then{' '}
          <strong>Add to Home Screen</strong>.
        </p>
      ) : way === 'mac-safari' ? (
        <p>
          In the menu bar choose <strong>File → Add to Dock</strong>. PianoPath then opens from the Dock like other
          apps.
        </p>
      ) : (
        <p>
          This browser can&rsquo;t install apps. Open PianoPath in <strong>Chrome</strong> or <strong>Edge</strong> and
          install it from there. Stars and players stay in each browser, so use Save to a file in Settings to bring them
          along.
        </p>
      )}
      <p className="muted">
        {way === 'ios' || way === 'mac-safari'
          ? 'It opens in its own window. Safari gives the app its own stars and players, so use Save to a file in Settings first, then Load from a file in the app.'
          : 'It opens in its own window with the same stars and players as here. After it has been used online once, it also works without the internet.'}
      </p>
    </div>
  );
}
