import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '@fontsource/inter/400.css';
import './index.css';
import { AppThemeProvider } from './theme/ThemeProvider';
import App from './App.jsx';
import { captureIncomingLink } from './lib/links';

captureIncomingLink(); // ?join=… / ?sticker=… — запоминаем до входа в аккаунт

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppThemeProvider>
      <App />
    </AppThemeProvider>
  </StrictMode>
);
