import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function resolveConnectOrigin(apiBaseUrl) {
  try {
    const parsed = new URL(apiBaseUrl)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin
    }
  } catch {
    // Relative path or unset falls back to local dev API origins
  }
  return ''
}

function buildCsp({ isDev, apiOrigin, includeFrameAncestors }) {
  const connectSources = [
    "'self'",
    'http://127.0.0.1:8000',
    'http://localhost:8000',
  ]
  if (apiOrigin && !connectSources.includes(apiOrigin)) {
    connectSources.push(apiOrigin)
  }
  if (isDev) {
    connectSources.push('ws://localhost:*', 'ws://127.0.0.1:*')
  }

  const directives = [
    "default-src 'self'",
    // Dev mode needs Vite React Refresh inline preamble; production strictly enforces 'self'
    isDev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]
  if (includeFrameAncestors) {
    directives.push("frame-ancestors 'none'")
  }
  return directives.join('; ')
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiOrigin = resolveConnectOrigin(env.VITE_API_BASE_URL || '')

  const prodMetaCsp = buildCsp({
    isDev: false,
    apiOrigin,
    includeFrameAncestors: false,
  })
  const prodHeaderCsp = buildCsp({
    isDev: false,
    apiOrigin,
    includeFrameAncestors: true,
  })
  const devHeaderCsp = buildCsp({
    isDev: true,
    apiOrigin,
    includeFrameAncestors: true,
  })

  const sharedHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'airwise-production-csp-meta',
        transformIndexHtml(html) {
          if (command !== 'build') return html
          return html.replace(
            '<meta name="viewport"',
            `<meta http-equiv="Content-Security-Policy" content="${prodMetaCsp}" />\n    <meta name="viewport"`
          )
        },
      },
    ],
    server: {
      headers: {
        ...sharedHeaders,
        'Content-Security-Policy': devHeaderCsp,
      },
    },
    preview: {
      headers: {
        ...sharedHeaders,
        'Content-Security-Policy': prodHeaderCsp,
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-map',
                test: /[\\/]node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-charts',
                test: /[\\/]node_modules[\\/](recharts|victory-vendor|d3-[^\\/]+|@reduxjs[\\/]toolkit|react-redux|redux|reselect|immer|es-toolkit)[\\/]/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
  }
})
