import { defineConfig } from 'vite'
import { escalaLetra } from './escala-letra'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
// `npm run dev:movil` sirve la app por https en la red local: los celulares solo
// permiten usar la cámara (escáner de Vender) e instalar la app en páginas seguras.
export default defineConfig(({ mode }) => ({
  // Letra más compacta en el celular (ver escala-letra.ts)
  css: { postcss: { plugins: [escalaLetra] } },
  // El lector de códigos corre en un worker de módulo (ES), igual en desarrollo y en producción
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      output: {
        // Librerías aparte de la app: se descargan en paralelo y se reutilizan entre versiones
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react'
          if (/node_modules\/(@mui|@emotion)\//.test(id)) return 'mui'
          return undefined
        },
      },
    },
  },
  plugins: [
    react(),
    ...(mode === 'movil' ? [basicSsl()] : []),
    VitePWA({
      registerType: 'prompt',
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
        background_color: '#FFFFFF',
        theme_color: '#2E4A4F',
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
        clientsClaim: true,
        // El WASM del lector se descarga al abrir la cámara y luego queda disponible sin conexión.
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['**/*.wasm', 'ocr/**', 'modelos/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Lector de texto del teléfono (respaldo sin internet): se guarda la primera vez que se descarga
            urlPattern: /\/ocr\//,
            handler: 'CacheFirst',
            options: { cacheName: 'lector-texto', expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: /\.wasm$/,
            handler: 'CacheFirst',
            options: { cacheName: 'lector-wasm', expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            // Modelo que quita el fondo de las fotos: se descarga una sola vez
            urlPattern: /\/modelos\//,
            handler: 'CacheFirst',
            options: { cacheName: 'modelo-fondo', expiration: { maxEntries: 1 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
      // En desarrollo también se registra, para probar la instalación desde el celular
      devOptions: { enabled: mode === 'movil', navigateFallback: 'index.html', type: 'module' },
    }),
  ],
}))
