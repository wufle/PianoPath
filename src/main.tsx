import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { bus, midiButtons } from './input/bus';
import { restoreFromFile } from './saveSync';
import { initInstall } from './install';
import { reloadWhenOutdated } from './lazyScreens';
import './styles.css';
import './shortScreens.css';

// Development only: lets automated checks simulate a MIDI keyboard.
if (import.meta.env.DEV) Object.assign(window, { __pianopath: { bus, midiButtons } });

// Catch the browser's install offer early (it can come before the app has drawn).
initInstall();
reloadWhenOutdated();

// Load the save file first, so the app starts with the right players and stars.
void restoreFromFile().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
