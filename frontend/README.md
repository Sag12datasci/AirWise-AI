# AirWise AI — Frontend (React + Vite)

Single-page React application for **AirWise AI** (`Urban Air Quality Assistant`).

## Security Headers for Production Hosting

Backend API security headers apply only to backend JSON responses and do **not** protect independently hosted frontend HTML/JS/CSS documents. Configure the static frontend hosting provider (e.g., Nginx, Cloudflare Pages, Vercel, Netlify) to send the following HTTP response headers on document requests:

- `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org; connect-src 'self' <YOUR_BACKEND_API_ORIGIN>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
- `X-Content-Type-Options`: `nosniff`
- `X-Frame-Options`: `DENY`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=(self)`

Note: `vite build` also injects a production `<meta http-equiv="Content-Security-Policy">` tag (without `frame-ancestors`, which must be delivered as an HTTP header) while `vite` dev mode configures a development-compatible policy allowing HMR and React Refresh. Initial theme application lives in `public/theme-init.js` so production `script-src` remains strictly `'self'` without `'unsafe-inline'`.

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Build production assets into `dist/`
- `npm run preview` — Preview `dist/` with production HTTP security headers
- `npm test` — Run unit & security regression tests
- `npm run lint` — Run Oxlint checks
