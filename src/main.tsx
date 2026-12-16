import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado no documento.');
}

// Previne pinch-to-zoom proprietário no iOS Safari para manter o comportamento de app nativo
document.addEventListener(
  'gesturestart',
  (event) => {
    event.preventDefault();
  },
  { passive: false },
);

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
