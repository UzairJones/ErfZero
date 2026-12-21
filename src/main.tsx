import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Brand typefaces (SIL Open Font License), bundled so the app works offline
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
