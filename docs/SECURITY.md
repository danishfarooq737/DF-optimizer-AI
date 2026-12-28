# Security and threat model

## Threats addressed

| Threat | Defence in DF Optimize |
| --- | --- |
| SQL/NoSQL injection | Zod strict schemas, Mongoose parameterized queries, Mongo operator stripping |
| XSS | React escaping, text cleaning, Helmet content-security policy, no unsafe HTML rendering |
| CSRF | Double-submit CSRF token required for authenticated mutations |
| Broken access control | Every site, scan and job query is scoped to the signed-in owner |
| SSRF through scan URL | HTTP/HTTPS only, credential URLs rejected, localhost/private/reserved IPs and DNS results blocked |
| Brute force and abuse | Authentication, scan and global API rate limits |
| Duplicate submissions | Frontend button disabling plus backend idempotency keys |
| Session theft | JWT in HttpOnly cookie; no auth token in localStorage; bcrypt password hashing with cost 12 |
| Secret leakage | Secrets only in backend environment variables; frontend env contains only public API URL |
| Information disclosure | Production API returns generic errors; stack traces stay in server logs |
| WordPress plugin abuse | Administrator capability or hashed site token required; token shown once and stored as SHA-256 hash |
| Unsafe optimization | Backup snapshot before plugin actions, selected actions only, rollback endpoint |

## Cookie note

For local development the session cookie uses `SameSite=Lax`. When the frontend and backend are deployed on different domains, production uses `Secure` plus `SameSite=None`, because browsers otherwise refuse to send the login cookie cross-site. CSRF protection remains enabled. If both services are placed under one parent domain, set `COOKIE_SAME_SITE=lax` or `strict` after testing the exact deployment.

## Production checklist

- Replace the demo password and remove demo data before public launch.
- Set a unique `JWT_SECRET` of at least 32 random characters.
- Restrict `CORS_ORIGINS` to exact trusted frontend origins; never use `*`.
- Use HTTPS everywhere.
- Restrict MongoDB Atlas network access and use a least-privilege database user.
- Rotate PageSpeed, Gemini and WordPress site tokens if they are ever exposed.
- Keep dependencies updated and review `npm audit` before each release.
