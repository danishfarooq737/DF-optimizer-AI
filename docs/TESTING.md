# Testing report

## Automated tests included

### Backend unit tests
- PageSpeed response parsing into scores, metrics, opportunities and CrUX data.
- Mongo operator removal and script-markup cleaning.
- Private IP and localhost SSRF protection.
- Recommendation prioritization.

### Backend integration tests
- Health endpoint.
- Demo login and HttpOnly session cookie.
- CSRF rejection when the token is missing.
- Idempotent scan creation: repeating the same request returns the same scan instead of creating a duplicate.

### Backend system test
- Register a new user.
- Add a website and receive a one-time plugin token without exposing its hash.
- Run a scan and receive recommendations.
- Create an optimization job.
- Load the dashboard summary.

### Frontend tests
- Manager-facing heading, scanner, scan button and optimization choices render.
- Score labels are consistent.

## Commands

```bash
cd backend
npm test
npm run test:unit
npm run test:integration
npm run test:system

cd ../frontend
npm test
npm run build
```

## Manual acceptance checklist

- Open the dashboard on mobile, tablet and laptop widths; no horizontal scrolling.
- Sign in with the demo account.
- Run a mobile and desktop scan.
- Add a website and confirm the plugin token is shown once.
- Select optimization actions and confirm a job is created.
- Install the WordPress plugin on a staging site, save the token and check inventory.
- Apply safe actions on staging, rescan, then test rollback.
- Confirm production errors do not expose stack traces or secrets.
