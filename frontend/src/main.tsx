import { guardStrayDrops } from './files.tsx';
guardStrayDrops();
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles/base.css';
import './styles/controls.css';
import './styles/today.css';
import './styles/layout.css';
import './styles/entries.css';
import './styles/forms.css';
import './styles/calendar.css';
import './styles/projects.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// App installierbar machen (nur mit HTTPS oder auf localhost, nur in der fertigen Version)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
