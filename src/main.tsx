import './lib/polyfills';
import './lib/canvasPolyfill';
import { DAppKitProvider } from '@mysten/dapp-kit-react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ScreenGuard } from './components/ScreenGuard';
import { dAppKit } from './dapp-kit';
import './index.css';

// After an update, a page left open asks for files that are gone: load the new version, once
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('frosti_reloaded') ?? 0) < 60_000) return;
    sessionStorage.setItem('frosti_reloaded', String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <ScreenGuard>
    <DAppKitProvider dAppKit={dAppKit}>
      <App />
    </DAppKitProvider>
  </ScreenGuard>
);
