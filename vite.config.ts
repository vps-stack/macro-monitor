import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { getAnalyticsWebsiteId, UMAMI_ENDPOINT } from './src/consent/analyticsConfig'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const analytics = mode === 'production' && getAnalyticsWebsiteId(env.VITE_UMAMI_ENABLED, env.VITE_UMAMI_WEBSITE_ID)
  const connections = ["'self'", 'https://api.nal.usda.gov', 'https://world.openfoodfacts.org',
    'https://images.openfoodfacts.org', 'https://static.openfoodfacts.org']
  if (analytics) connections.push(UMAMI_ENDPOINT)

  // The frontend is deployed as static files. Install the policy before Vite's generated assets.
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "style-src-attr 'unsafe-inline'",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://res.cloudinary.com https://images.openfoodfacts.org https://static.openfoodfacts.org",
    `connect-src ${connections.join(' ')}`,
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')

  return {
    plugins: [react(), {
      name: 'macromonitor-csp',
      apply: 'build',
      transformIndexHtml() {
        return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
      },
    }],
  }
})
