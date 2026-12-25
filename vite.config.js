import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { copyFileSync, existsSync } from 'node:fs'

// GitHub Pages: для адресов вида /Findly/forum/thread/17 отдаёт 404.html — кладём туда копию index.html,
// чтобы приложение открывалось по любой ссылке форума.
const spa404 = {
  name: 'findly-spa-404',
  apply: 'build',
  closeBundle() { if (existsSync('dist/index.html')) copyFileSync('dist/index.html', 'dist/404.html'); },
};

// base берётся из переменной окружения VITE_BASE_PATH, которую
// подставляет GitHub Actions (см. .github/workflows/deploy.yml) —
// значение равно "/<имя-репозитория>/". Локально (npm run dev) base = "/".
// Для Android-приложения (VITE_TARGET=android) сервис-воркер/PWA не нужен:
// файлы лежат внутри приложения, а кеш мешал бы обновлениям.
const isAndroidBuild = process.env.VITE_TARGET === 'android';

export default defineConfig({
  plugins: [
    react(),
    spa404,
    !isAndroidBuild && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Findly',
        short_name: 'Findly',
        description: 'Findly — кросс-платформенный мессенджер',
        theme_color: '#4355B9',
        background_color: '#FCFAFF',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Кешируем интерфейс приложения на устройстве; сами данные (чаты,
        // сообщения) всегда идут напрямую в Supabase, не кешируются.
        globPatterns: ['**/*.{js,css,html,woff,woff2,png,svg}'],
        // обработчики push-уведомлений (public/push-sw.js)
        importScripts: ['push-sw.js'],
      },
    }),
  ].filter(Boolean),
  base: process.env.VITE_BASE_PATH || '/',
})
