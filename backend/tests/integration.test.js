'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startTestServer, cookieHeaderFromResponse } = require('./helpers');

test('integration: health, demo login, CSRF and idempotent scan flow', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const healthResponse = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(healthResponse.status, 200);
    assert.equal((await healthResponse.json()).status, 'healthy');

    const loginResponse = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@dfoptimize.local', password: 'Demo@12345' }),
    });
    assert.equal(loginResponse.status, 200);
    const loginBody = await loginResponse.json();
    const cookieHeader = cookieHeaderFromResponse(loginResponse);
    assert.match(cookieHeader, /df_access_token=/);

    const csrfBlockedResponse = await fetch(`${baseUrl}/api/v1/scans`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookieHeader, 'Idempotency-Key': 'integration-scan-0001' },
      body: JSON.stringify({ url: 'https://example.com/', strategy: 'mobile' }),
    });
    assert.equal(csrfBlockedResponse.status, 403);

    const scanRequest = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Cookie: cookieHeader,
        'X-CSRF-Token': loginBody.csrfToken, 'Idempotency-Key': 'integration-scan-0002',
      },
      body: JSON.stringify({ url: 'https://example.com/', strategy: 'mobile' }),
    };
    const firstScanResponse = await fetch(`${baseUrl}/api/v1/scans`, scanRequest);
    const secondScanResponse = await fetch(`${baseUrl}/api/v1/scans`, scanRequest);
    assert.equal(firstScanResponse.status, 201);
    assert.equal(secondScanResponse.status, 201);
    const firstScanBody = await firstScanResponse.json();
    const secondScanBody = await secondScanResponse.json();
    assert.equal(firstScanBody.scan.id, secondScanBody.scan.id);
    assert.equal(firstScanBody.scan.source, 'demo');
    assert.equal(firstScanBody.scan.isWordPress, false);
    assert.deepEqual(firstScanBody.automaticActions, []);
    const optimizeResponse = await fetch(`${baseUrl}/api/v1/optimize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Cookie: cookieHeader,
        'X-CSRF-Token': loginBody.csrfToken, 'Idempotency-Key': 'integration-optimize-0001',
      },
      body: JSON.stringify({ scanId: firstScanBody.scan.id, actions: ['cache'] }),
    });
    assert.equal(optimizeResponse.status, 422);
    assert.match((await optimizeResponse.json()).message, /not built with WordPress/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
