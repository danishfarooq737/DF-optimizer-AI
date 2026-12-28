# Deployment guide — Render, Vercel and custom domain

## 1. Push to GitHub

From the `DF-Optimize` folder:

```bash
git init
git add .
git commit -m "Build DF Optimize AI WordPress Optimizer MVP"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/df-optimize.git
git push -u origin main
```

The root `.gitignore` excludes `.env` files and `node_modules`. Only `.env.example` files should be committed.

## 2. Create free services

1. **MongoDB Atlas:** create a free M0 cluster, database user and connection string.
2. **Google PageSpeed:** in Google Cloud Console, enable PageSpeed Insights API and create an API key.
3. **Gemini:** create a free API key in Google AI Studio.

No credit card is required for these MVP free tiers, but quotas can change; check the provider dashboards before a commercial launch.

## 3. Deploy backend on Render

Option A: use the included `render.yaml` Blueprint.

Option B: create a Web Service manually:

- Root Directory: `backend`
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/api/v1/health`

Set these environment variables in Render:

```text
NODE_ENV=production
CORS_ORIGINS=https://YOUR-FRONTEND-DOMAIN
CLIENT_URL=https://YOUR-FRONTEND-DOMAIN
MONGODB_URI=your-mongodb-atlas-connection-string
JWT_SECRET=a-unique-random-secret-at-least-32-characters
COOKIE_SAME_SITE=none
PAGESPEED_API_KEY=your-free-pagespeed-key
GEMINI_API_KEY=your-free-gemini-key
GEMINI_MODEL=gemini-3.5-flash-lite
DEMO_MODE=false
```

After deployment, open:

```text
https://YOUR-BACKEND-DOMAIN/api/v1/health
```

It should return `status: healthy`.

## 4. Deploy frontend on Vercel

- Import the GitHub repository.
- Root Directory: `frontend`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`

Set this environment variable in Vercel:

```text
VITE_API_URL=https://YOUR-BACKEND-DOMAIN/api/v1
```

Redeploy after changing `VITE_API_URL`, because Vite embeds it at build time.

## 5. Connect the domains

1. Copy the final Vercel/custom frontend domain.
2. Update Render `CORS_ORIGINS` and `CLIENT_URL` to that exact origin, with no trailing path.
3. Restart/redeploy the backend.
4. Open the frontend, sign in, run a scan and confirm the report says **Live Google PageSpeed**.

## 6. Install the WordPress plugin

1. Zip the `wordpress-plugin/df-optimize` folder itself, or upload that folder to `wp-content/plugins/`.
2. Activate **DF Optimize** in WordPress Admin.
3. Add the site in the dashboard and copy the one-time token.
4. Paste the token in WordPress Admin > DF Optimize and save.
5. Test optimization and rollback on staging before production.

## 7. Production safety

- Remove or change the demo account.
- Use HTTPS for frontend, backend and WordPress.
- Never paste real `.env` values into GitHub, chat or screenshots.
- Render free services may sleep when idle; the first request can be slow. Use a paid instance or company server for customer production traffic.
- Vercel Hobby is for personal/non-commercial use; use an appropriate plan or company hosting for commercial deployment.
