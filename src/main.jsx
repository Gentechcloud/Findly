import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
import '@fontsource/inter/400.css';
import './index.css';
import './theme/skins.css';
import { AppThemeProvider } from './theme/ThemeProvider';
import App from './App.jsx';
import { captureIncomingLink } from './lib/links';
import { captureForumLink, handleIncomingUrl } from './lib/appLinks';
import { isNative, registerDeepLinks } from './native';
import { initNativeNotifications } from './features/notifications/nativePush';

captureIncomingLink(); // ?join=… / ?sticker=… — запоминаем до входа в аккаунт
captureForumLink(); // /forum/thread/17 — запоминаем и открываем после входа
if (isNative) { registerDeepLinks(handleIncomingUrl); initNativeNotifications(); }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppThemeProvider>
      <App />
    </AppThemeProvider>
  </StrictMode>
);
