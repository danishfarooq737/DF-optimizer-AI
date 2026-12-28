'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startTestServer, cookieHeaderFromResponse } = require('./helpers');

test('system: auto optimize audits, selects actions and creates job without a prompt', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const registerResponse = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Auto Tester',
        email: `auto-${Date.now()}@example.com`,
        password: 'StrongPass123',
      }),
    });
    assert.equal(registerResponse.status, 201);
    const registerBody = await registerResponse.json();
    const autoResponse = await fetch(`${baseUrl}/api/v1/auto-optimize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeaderFromResponse(registerResponse),
        'X-CSRF-Token': registerBody.csrfToken,
        'Idempotency-Key': 'auto-optimize-000001',
      },
      body: JSON.stringify({ url: 'https://wordpress.org/', strategy: 'mobile' }),
    });
    assert.equal(autoResponse.status, 201);
    const autoBody = await autoResponse.json();
    assert.equal(autoBody.automatic, true);
    assert.ok(autoBody.site.id);
    assert.ok(autoBody.siteToken.length >= 32);
    assert.ok(autoBody.scan.recommendations.length > 0);
    assert.ok(autoBody.actions.includes('lazy-load'));
    assert.equal(autoBody.job.result.automatic, true);
    assert.equal(autoBody.job.status, 'needs-plugin');

    const siteTokenHash = crypto.createHash('sha256').update(autoBody.siteToken).digest('hex');
    const pluginHeaders = { 'Content-Type': 'application/json', 'X-DF-Site-Token-Hash': siteTokenHash };
    const syncResponse = await fetch(`${baseUrl}/api/v1/plugin/sync`, {
      method: 'POST', headers: pluginHeaders,
      body: JSON.stringify({ inventory: { wordpressVersion: '6.8', phpVersion: '8.3' } }),
    });
    assert.equal(syncResponse.status, 200);
    assert.equal((await syncResponse.json()).site.connectionStatus, 'connected');

    const secondAutoResponse = await fetch(`${baseUrl}/api/v1/auto-optimize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeaderFromResponse(registerResponse),
        'X-CSRF-Token': registerBody.csrfToken,
        'Idempotency-Key': 'auto-optimize-000002',
      },
      body: JSON.stringify({ url: 'https://wordpress.org/', strategy: 'mobile', siteId: autoBody.site.id }),
    });
    assert.equal(secondAutoResponse.status, 201);
    const secondAutoBody = await secondAutoResponse.json();
    assert.equal(secondAutoBody.job.status, 'queued');

    const jobSyncResponse = await fetch(`${baseUrl}/api/v1/plugin/sync`, {
      method: 'POST', headers: pluginHeaders, body: JSON.stringify({ inventory: {} }),
    });
    const jobSyncBody = await jobSyncResponse.json();
    assert.equal(jobSyncBody.jobs[0].id, secondAutoBody.job.id);

    const completeResponse = await fetch(`${baseUrl}/api/v1/plugin/jobs/${secondAutoBody.job.id}/complete`, {
      method: 'POST', headers: pluginHeaders,
      body: JSON.stringify({ appliedActions: ['lazy-load', 'cache'], manualReviewActions: [], cleanup: {} }),
    });
    assert.equal(completeResponse.status, 200);
    assert.equal((await completeResponse.json()).job.status, 'completed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
