import { nativeApp } from './lib/platform';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts: no third-party requests (see docs/architecture.md, privacy).
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import './styles/app.css';
import { init, refresh } from './data/store';
import { App } from './App';
import './styles/today.css';
import './styles/notebook.css';
import './styles/journal.css';
import './styles/tea.css';
import { registerOffline } from './lib/offline';

void init();

// A suspended tab or cached page can miss the cross-window broadcast.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) refresh();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
if (typeof BroadcastChannel === 'undefined') window.addEventListener('focus', refresh);

// Offline support for the installed app (production builds only; the dev server must stay uncached).
if (!nativeApp && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Settings can check the installed files and retry if installation failed.
    void registerOffline().catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
import './styles/handheld.css';
import './styles/club.css';

import './styles/phase.css';
import './styles/intro.css';
import './styles/daily.css';
import './styles/shore.css';
import './styles/readings.css';
