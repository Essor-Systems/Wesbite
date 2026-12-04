import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LeakageScene } from './LeakageScene';

const r3fContainer = document.getElementById('r3f-root');
if (r3fContainer) {
  createRoot(r3fContainer).render(
    <StrictMode>
      <LeakageScene />
    </StrictMode>,
  );
}
