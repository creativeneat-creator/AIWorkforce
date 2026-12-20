import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {GlobalFeedbackHost} from './components/GlobalFeedbackHost.tsx';
import './index.css';

if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        void reg.unregister();
      }
    })
    .catch(() => {});
  if (typeof caches !== 'undefined') {
    caches.keys().then((names) => {
      for (const name of names) {
        void caches.delete(name);
      }
    }).catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <GlobalFeedbackHost />
  </>,
);
