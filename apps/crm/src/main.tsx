import { createQueryClient } from '@pet/client';
import { UpdateNotice } from '@pet/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { App } from './App';
import './index.css';

function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  return needRefresh ? <UpdateNotice onReload={() => updateServiceWorker(true)} /> : null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
        <UpdatePrompt />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
