'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, cookieHeaderFromResponse } = require('./helpers');

test('system: register, add site, scan, optimize and load dashboard', async () => {
  const { server, baseUrl } = await startTestServer();
  const uniqueEmail = `system-${Date.now()}@example.com`;
  try {
    const registerResponse = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'System Tester', email: uniqueEmail, password: 'StrongPass123' }),
    });
    assert.equal(registerResponse.status, 201);
    const registerBody = await registerResponse.json();
    const cookieHeader = cookieHeaderFromResponse(registerResponse);
    const secureHeaders = {
      'Content-Type': 'application/json', Cookie: cookieHeader, 'X-CSRF-Token': registerBody.csrfToken,
    };

    const siteResponse = await fetch(`${baseUrl}/api/v1/sites`, {
      method: 'POST', headers: { ...secureHeaders, 'Idempotency-Key': 'system-site-000001' },
      body: JSON.stringify({ name: 'Example WordPress', url: 'https://wordpress.org/' }),
    });
    assert.equal(siteResponse.status, 201);
    const siteBody = await siteResponse.json();
    assert.ok(siteBody.siteToken.length >= 32);
    assert.equal(siteBody.site.siteTokenHash, undefined);

    const scanResponse = await fetch(`${baseUrl}/api/v1/scans`, {
      method: 'POST', headers: { ...secureHeaders, 'Idempotency-Key': 'system-scan-000001' },
      body: JSON.stringify({ url: 'https://wordpress.org/', strategy: 'desktop', siteId: siteBody.site.id }),
    });
    assert.equal(scanResponse.status, 201);
    const scanBody = await scanResponse.json();
    assert.ok(scanBody.scan.recommendations.length > 0);

    const optimizeResponse = await fetch(`${baseUrl}/api/v1/optimize`, {
      method: 'POST', headers: { ...secureHeaders, 'Idempotency-Key': 'system-optimize-0001' },
      body: JSON.stringify({ siteId: siteBody.site.id, scanId: scanBody.scan.id, actions: ['lazy-load', 'cache', 'seo-meta'] }),
    });
    assert.equal(optimizeResponse.status, 201);
    assert.equal((await optimizeResponse.json()).job.status, 'needs-plugin');

    const dashboardResponse = await fetch(`${baseUrl}/api/v1/dashboard`, { headers: { Cookie: cookieHeader } });
    assert.equal(dashboardResponse.status, 200);
    const dashboardBody = await dashboardResponse.json();
    assert.equal(dashboardBody.summary.totalSites, 1);
    assert.equal(dashboardBody.summary.totalScans, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
