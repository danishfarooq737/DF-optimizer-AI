# Architecture and Agile delivery

## System architecture

```text
Visitor / Manager
      |
      v
React dashboard (frontend/)
      |  HttpOnly cookie + CSRF token + idempotency key
      v
Express API (backend/) ---- Google PageSpeed + CrUX
      |                    ---- Gemini AI recommendations
      |                    ---- SEO HTML inspection
      v
MongoDB Atlas (users, sites, scans, optimization jobs)
      |
      v
DF Optimize WordPress plugin (inventory, safe fixes, backup, rollback)
```

## Design principles

- **Single responsibility:** routes validate and coordinate; services scan/analyse; the store layer owns persistence; middleware owns authentication, CSRF and idempotency.
- **Modular frontend:** API client, visual components and page composition are separated.
- **Defensive defaults:** unknown input is rejected, private-network scan targets are blocked, and optimization actions require a connected plugin before claiming a site changed.
- **Resilience:** frontend GET requests use timeout plus exponential backoff; submit buttons disable while work is running; backend mutations require idempotency keys to prevent double-click duplicates.
- **Scalability path:** MongoDB connection pooling is configured. For a larger production deployment, move idempotency records and rate-limit counters to Redis and run scans through a job queue.

## Agile sprints used for this MVP

### Sprint 1 — Foundation and scanner
- Project structure, environment files and deployment configuration.
- Authentication, dashboard shell and demo seed data.
- PageSpeed/CrUX scan parsing and SEO inspection.

### Sprint 2 — AI analysis and reporting
- Gemini recommendation service with rules-engine fallback.
- Score cards, Core Web Vitals, opportunities and before/after trend.
- Website management and one-time plugin token generation.

### Sprint 3 — Optimization and WordPress plugin
- Safe action selection and optimization job records.
- WordPress inventory, lazy load, deferred JavaScript, cleanup, backup and rollback.
- Honest `needs-plugin` state when a site is not connected.

### Sprint 4 — Hardening and handover
- Security review, rate limits, CSRF, SSRF checks and silent production errors.
- Unit, integration, system and frontend tests.
- Responsive UI polish, documentation and manager ZIP.

## Edge cases covered

- Double-clicking scan, add-site, optimize or rollback.
- Slow network, request timeout and temporary API failure.
- Missing PageSpeed/Gemini keys or MongoDB during a manager demo.
- Invalid, credential-bearing, localhost or private-network scan URLs.
- Expired session, missing CSRF token and cross-origin requests.
- Duplicate registration and incorrect login details.
- Plugin not connected, so no false “site optimized” claim.
- Rollback requested when no plugin backup exists.
- Mobile layout, keyboard focus and reduced-motion preferences.
