import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// `npm run dev:movil` sirve la app por https en la red local: los celulares solo
// permiten usar la cámara (escáner de Vender) e instalar la app en páginas seguras.
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    ...(mode === 'movil' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icono.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FarmaControl',
        short_name: 'FarmaControl',
        description: 'Inventario por lote y vencimiento, y venta con FEFO para la droguería.',
        lang: 'es-CO',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F2F6F5',
        theme_color: '#14323A',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Vender', url: '/vender', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Inventario', url: '/inventario', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // El lector de códigos (wasm) pesa ~1 MB: se guarda para que el escáner abra rápido y sin conexión
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'CacheFirst',
            options: { cacheName: 'fuentes', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
      // En desarrollo también se registra, para probar la instalación desde el celular
      devOptions: { enabled: mode === 'movil', navigateFallback: 'index.html', type: 'module' },
    }),
  ],
}))
