# Automatic audit — no prompt required

DF Optimize now includes an automatic workflow. In the dashboard, **1. Audit Website — Find Mistakes** shows the issues first; **2. Optimize Now** then selects safe fixes from that audit and starts the optimization job, with no prompt. For code quality, `npm run audit:auto` runs project checks, backend tests, frontend tests and the production build, then writes `docs/AUTO-AUDIT-REPORT.md`. GitHub Actions also runs this audit automatically on push, pull request and weekly.

Google Antigravity is optional only; no prompt is required for the normal DF Optimize workflow.

## Optional Google Antigravity code audit

Google Antigravity can be used as a development-time AI coding/audit tool for DF Optimize. It is not a runtime dependency of the product and it does not replace Google PageSpeed, CrUX or Gemini API inside the deployed application.

## Safe use

1. Extract the project and open the `DF-Optimize` folder in Google Antigravity.
2. Before starting, remove real secrets from local `.env` files or keep those files closed/excluded from the agent workspace.
3. Ask for a read-only audit first. Review every proposed diff before allowing edits.
4. Run backend tests, frontend tests and the frontend production build after any accepted change.
5. For company/client code, follow the manager/company policy before uploading code to any AI development tool.

## Copy-paste audit prompt

```text
Audit this DF Optimize project as a senior security and full-stack engineer.

Do not edit files in the first pass. Do not read or print real .env secret values.

Review:
1. OWASP Top 10 risks, authentication, authorization, CSRF, CORS, XSS, injection and SSRF.
2. Express API validation, rate limiting, idempotency, error handling and MongoDB query safety.
3. React accessibility, responsive layout, loading/error states and double-submit protection.
4. WordPress plugin capability checks, nonce/settings safety, REST token authorization, backup and rollback.
5. Deployment readiness for Render backend and Vercel frontend.
6. Missing unit, integration and system tests.

Return findings ordered Critical, High, Medium and Low. For every finding give the exact file, evidence, risk and smallest safe fix. Clearly separate confirmed bugs from suggestions. Do not invent vulnerabilities.
```

## Product boundary

- **Antigravity:** developer audit, refactoring help and test generation.
- **PageSpeed + CrUX:** live website performance audit data.
- **Gemini API:** customer-facing AI recommendations inside DF Optimize.
- **WordPress plugin:** inventory and safe optimization actions on the connected site.
