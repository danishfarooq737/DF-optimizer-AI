# DF Optimize — AI WordPress Optimizer

DF Optimize is a production-ready MVP based on the Day 1 proposal: a WordPress plugin, a secure backend API and an animated React dashboard. It scans a public website, explains the main speed and SEO issues in plain language, prepares safe one-click optimization actions, and stores before/after reports.

## What is included

- **Frontend dashboard:** React, Vite, Framer Motion and Lucide icons. Responsive for mobile, tablet, laptop and desktop.
- **Backend API:** Node.js, Express, MongoDB/Mongoose, Zod validation, Helmet, strict CORS, rate limiting, CSRF protection, idempotency keys and HttpOnly cookie sessions.
- **WordPress plugin:** site inventory, token connection, lazy loading, deferred JavaScript, resource hints, emoji/heartbeat controls, safe database cleanup, backup snapshot and rollback.
- **Free tools:** Google PageSpeed Insights API, Chrome UX Report (CrUX) real-user field data, Gemini API free tier, MongoDB Atlas M0 and custom PHP/JavaScript code. No paid tool or credit card is required for the MVP.
- **Demo mode:** if API keys or MongoDB are not configured yet, the manager demo still opens with a seeded demo account, demo site and clearly labelled demo scan. Add the free keys for live Google/Gemini data.

## Project structure

```text
DF-Optimize/
├── frontend/                 React dashboard (Vercel)
├── backend/                  Express API (Render or any Node host)
├── wordpress-plugin/
│   └── df-optimize/          Installable WordPress plugin folder
├── docs/                     Architecture, security, Agile, testing and deployment notes
├── render.yaml               Render backend blueprint
└── .gitignore                Excludes .env files and node_modules
```

Both `frontend/` and `backend/` contain their own `.env` and `.env.example` files. Real secrets must never be committed to GitHub.

## Quick local run

Open two terminals.

### Terminal 1 — backend

```bash
cd backend
npm install
npm run seed
npm run dev
```

Backend: `http://localhost:5000/api/v1/health`

### Terminal 2 — frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend: `http://localhost:5173`

### Demo login

```text
Email: demo@dfoptimize.local
Password: Demo@12345
```

Change or remove the demo account before a public production launch.

## Live data setup

1. Create a free Google Cloud API key, enable **PageSpeed Insights API**, and put it in `backend/.env` as `PAGESPEED_API_KEY`.
2. Create a free Gemini API key in Google AI Studio and put it in `backend/.env` as `GEMINI_API_KEY`.
3. Create a free MongoDB Atlas M0 database and put its connection string in `backend/.env` as `MONGODB_URI`.
4. Restart the backend. Scans will then be labelled **Live Google PageSpeed** instead of demo data.

Only speed-report data is sent to Gemini. Passwords, API keys and private customer content are never sent to the AI.

## Automatic mode

Click **1. Audit Website — Find Mistakes** first to review every issue. Then click **2. Optimize Now**; DF Optimize uses the audit to select safe actions and start the optimization job automatically, with no prompt. For code checks, run `npm run audit:auto`; GitHub Actions runs the same audit automatically on push, pull request and weekly.

## Tests

```bash
cd backend
npm test

cd ../frontend
npm test
npm run build
```

Backend tests cover unit, integration and system flows. Frontend tests cover the manager-facing scanner UI and score labels.

## Deployment summary

- Deploy `backend/` to Render using `render.yaml`, or any Node.js host.
- Deploy `frontend/` to Vercel with Root Directory set to `frontend`.
- Set frontend `VITE_API_URL` to the live backend URL ending in `/api/v1`.
- Set backend `CORS_ORIGINS` and `CLIENT_URL` to the exact live frontend origin.
- Set a strong production `JWT_SECRET`, MongoDB Atlas URI and the free API keys in the hosting dashboard.

Full instructions are in `docs/DEPLOYMENT.md`.

## Important honesty note

“Instantly optimize” means a guided one-click workflow. A full PageSpeed scan and safe fixes can take minutes. DF Optimize does not claim to fix slow hosting, and it does not pretend a website was changed when the WordPress plugin is not connected; in that case it creates a reviewed optimization plan. Audit and SEO recommendations work for any public website, but optimization is blocked with a clear message when the website is not built with WordPress.

Audit results include a current-vs-estimated graph for Performance, Accessibility, Best Practices and SEO, estimated Core Web Vitals improvement, and plain-language benefits. Estimates are based on the audit and are not guarantees; rescan after optimization for measured results.
