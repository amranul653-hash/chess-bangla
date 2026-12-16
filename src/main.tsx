import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { crazyGamesLifecycle, isCrazyGamesMode } from './lib/platform/crazygames';

const crazyGamesActive = isCrazyGamesMode();

if (crazyGamesActive) {
  crazyGamesLifecycle.markLoadingStarted();
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new CustomEvent('cb-pwa-offline-ready'));
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
