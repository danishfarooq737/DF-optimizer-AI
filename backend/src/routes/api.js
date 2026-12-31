'use strict';

const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const store = require('../store');
const optimizer = require('../services/optimizer');
const { HttpError, cleanText, validatePublicUrl } = require('../utils/security');
const { issueSession, clearSession, requireAuthentication, requireCsrfToken, requireIdempotency } = require('../middleware/auth');

const router = express.Router();

const authenticationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Too many sign-in attempts. Please try again later.' },
});
const scanLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Scan limit reached for this hour. Please try again later.' },
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(10).max(128)
    .regex(/[a-z]/, 'Password needs a lowercase letter.')
    .regex(/[A-Z]/, 'Password needs an uppercase letter.')
    .regex(/[0-9]/, 'Password needs a number.'),
}).strict();
const loginSchema = z.object({ email: z.string().trim().email().max(160), password: z.string().min(1).max(128) }).strict();
const siteSchema = z.object({
  name: z.string().trim().min(2).max(100), url: z.string().trim().min(4).max(500),
}).strict();
const scanSchema = z.object({
  url: z.string().trim().min(4).max(500),
  strategy: z.enum(['mobile', 'desktop']).default('mobile'),
  siteId: z.string().trim().max(80).optional(),
}).strict();
const compareSchema = z.object({ url: z.string().trim().url().max(2048), competitorUrl: z.string().trim().url().max(2048), strategy: z.enum(['mobile', 'desktop']).default('mobile') }).strict(); const optimizeSchema = z.object({
  siteId: z.string().trim().max(80).optional(),
  scanId: z.string().trim().max(80).optional(),
  actions: z.array(z.enum([
    'image-webp', 'lazy-load', 'cache', 'minify', 'defer-javascript',
    'database-cleanup', 'seo-meta', 'alt-text', 'plugin-health',
  ])).min(1).max(9),
}).strict();

function parseBody(schema, body) {
  const parsedBody = schema.safeParse(body);
  if (!parsedBody.success) {
    throw new HttpError(400, parsedBody.error.issues[0]?.message || 'Please check the submitted information.');
  }
  return parsedBody.data;
}

const NON_WORDPRESS_MESSAGE = 'This website is not built with WordPress, so DF Optimize cannot optimize it. Audit and SEO recommendations are still available.';

function withPlatformDetails(scanResult, seoResult) {
  const isWordPress = Boolean(seoResult.isWordPress);
  return {
    ...scanResult,
    seo: seoResult,
    isWordPress,
    platform: isWordPress ? 'WordPress' : 'Non-WordPress',
    optimizationAllowed: isWordPress,
    estimatedOptimization: optimizer.estimateOptimizationImpact({ ...scanResult, seo: seoResult, isWordPress }), urduReport: optimizer.buildUrduReport({ ...scanResult, seo: seoResult, isWordPress }), fixPriority: optimizer.buildFixPriority(scanResult), imageWeight: optimizer.buildImageWeight(scanResult),
    optimizationMessage: isWordPress
      ? 'WordPress detected. Review the mistakes, then click Optimize Now.'
      : NON_WORDPRESS_MESSAGE,
  };
}

function publicUser(userRecord) {
  return { id: userRecord.id, name: userRecord.name, email: userRecord.email, role: userRecord.role };
}

router.get('/health', (request, response) => {
  response.json({
    success: true, service: 'DF Optimize API', status: 'healthy',
    database: store.databaseConnected() ? 'connected' : 'demo-memory',
    timestamp: new Date().toISOString(),
  });
});

router.post('/auth/register', authenticationLimiter, async (request, response, next) => {
  try {
    const registrationData = parseBody(registerSchema, request.body);
    const normalizedEmail = registrationData.email.toLowerCase();
    if (await store.findUserByEmail(normalizedEmail)) throw new HttpError(409, 'An account with this email already exists.');
    const passwordHash = await bcrypt.hash(registrationData.password, 12);
    const userRecord = await store.createUser({
      name: cleanText(registrationData.name, 80), email: normalizedEmail, passwordHash, role: 'user',
    });
    const csrfToken = issueSession(response, userRecord);
    response.status(201).json({ success: true, user: publicUser(userRecord), csrfToken });
  } catch (error) { next(error); }
});

router.post('/auth/login', authenticationLimiter, async (request, response, next) => {
  try {
    const loginData = parseBody(loginSchema, request.body);
    const userRecord = await store.findUserByEmail(loginData.email.toLowerCase());
    const passwordMatches = userRecord ? await bcrypt.compare(loginData.password, userRecord.passwordHash) : false;
    if (!userRecord || !passwordMatches) throw new HttpError(401, 'Email or password is incorrect.');
    const csrfToken = issueSession(response, userRecord);
    response.json({ success: true, user: publicUser(userRecord), csrfToken });
  } catch (error) { next(error); }
});

router.post('/auth/logout', requireAuthentication, requireCsrfToken, (request, response) => {
  clearSession(response);
  response.json({ success: true, message: 'Signed out successfully.' });
});

router.get('/auth/me', requireAuthentication, (request, response) => {
  response.json({ success: true, user: request.user, csrfToken: request.cookies.df_csrf_token || '' });
});

router.get('/sites', requireAuthentication, async (request, response, next) => {
  try { response.json({ success: true, sites: await store.listSites(request.user.id) }); } catch (error) { next(error); }
});

router.post('/sites', requireAuthentication, requireCsrfToken, requireIdempotency, async (request, response, next) => {
  try {
    const siteData = parseBody(siteSchema, request.body);
    const validatedUrl = await validatePublicUrl(siteData.url);
    const websiteInspection = await optimizer.inspectSeo(validatedUrl);
    if (!websiteInspection.isWordPress) throw new HttpError(422, NON_WORDPRESS_MESSAGE);
    const siteToken = crypto.randomBytes(32).toString('hex');
    const siteTokenHash = crypto.createHash('sha256').update(siteToken).digest('hex');
    const siteRecord = await store.createSite({
      ownerId: request.user.id, name: cleanText(siteData.name, 100), url: validatedUrl,
      platform: 'WordPress', connectionStatus: 'not-connected', siteTokenHash, inventory: {},
    });
    delete siteRecord.siteTokenHash;
    response.status(201).json({
      success: true, site: siteRecord, siteToken,
      message: 'Save this site token now. It is shown once and connects the WordPress plugin.',
    });
  } catch (error) { next(error); }
});

router.get('/scans', requireAuthentication, async (request, response, next) => {
  try { response.json({ success: true, scans: await store.listScans(request.user.id) }); } catch (error) { next(error); }
});

router.post('/scans', requireAuthentication, requireCsrfToken, scanLimiter, requireIdempotency, async (request, response, next) => {
  try {
    const scanData = parseBody(scanSchema, request.body);
    const validatedUrl = await validatePublicUrl(scanData.url);
    if (scanData.siteId && !(await store.findSite(scanData.siteId, request.user.id))) {
      throw new HttpError(404, 'Selected website was not found.');
    }
    const [scanResult, seoResult] = await Promise.all([
      optimizer.runPageSpeedScan(validatedUrl, scanData.strategy),
      optimizer.inspectSeo(validatedUrl),
    ]);
    const completeScan = withPlatformDetails(scanResult, seoResult);
    const aiResult = await optimizer.buildAiRecommendations(completeScan);
    const savedScan = await store.createScan({
      ownerId: request.user.id, siteId: scanData.siteId || undefined,
      ...completeScan, recommendations: aiResult.items, recommendationProvider: aiResult.provider,
    });
    response.status(201).json({
      success: true, scan: savedScan,
      automaticActions: completeScan.isWordPress ? optimizer.chooseAutomaticActions(completeScan) : [],
      message: completeScan.optimizationMessage,
    });
  } catch (error) { next(error); }
});

router.post('/compare', requireAuthentication, requireCsrfToken, scanLimiter, async (request, response, next) => { try { const compareData = parseBody(compareSchema, request.body); const validatedUrl = await validatePublicUrl(compareData.url); const validatedCompetitorUrl = await validatePublicUrl(compareData.competitorUrl); const [primaryResult, primarySeo, competitorResult, competitorSeo] = await Promise.all([optimizer.runPageSpeedScan(validatedUrl, compareData.strategy), optimizer.inspectSeo(validatedUrl), optimizer.runPageSpeedScan(validatedCompetitorUrl, compareData.strategy), optimizer.inspectSeo(validatedCompetitorUrl)]); const comparison = optimizer.compareScans(withPlatformDetails(primaryResult, primarySeo), withPlatformDetails(competitorResult, competitorSeo)); response.json({ success: true, comparison }); } catch (error) { next(error); } }); router.post('/auto-optimize', requireAuthentication, requireCsrfToken, scanLimiter, requireIdempotency, async (request, response, next) => {
  try {
    const autoData = parseBody(scanSchema, request.body);
    const validatedUrl = await validatePublicUrl(autoData.url);
    let siteRecord = autoData.siteId ? await store.findSite(autoData.siteId, request.user.id) : null;
    if (autoData.siteId && !siteRecord) throw new HttpError(404, 'Selected website was not found.');
    const [scanResult, seoResult] = await Promise.all([
      optimizer.runPageSpeedScan(validatedUrl, autoData.strategy),
      optimizer.inspectSeo(validatedUrl),
    ]);
    const completeScan = withPlatformDetails(scanResult, seoResult);
    const aiResult = await optimizer.buildAiRecommendations(completeScan);
    if (!completeScan.isWordPress && siteRecord?.connectionStatus !== 'connected') {
      const savedScan = await store.createScan({
        ownerId: request.user.id,
        ...completeScan, recommendations: aiResult.items, recommendationProvider: aiResult.provider,
      });
      return response.status(201).json({
        success: true, automatic: false, site: null, scan: savedScan, job: null,
        actions: [], message: NON_WORDPRESS_MESSAGE,
      });
    }
    let siteToken = '';
    if (!siteRecord) {
      const existingSites = await store.listSites(request.user.id);
      siteRecord = existingSites.find((site) => new URL(site.url).hostname === new URL(validatedUrl).hostname) || null;
    }
    if (!siteRecord) {
      siteToken = crypto.randomBytes(32).toString('hex');
      const siteTokenHash = crypto.createHash('sha256').update(siteToken).digest('hex');
      siteRecord = await store.createSite({
        ownerId: request.user.id, name: new URL(validatedUrl).hostname, url: validatedUrl,
        platform: 'WordPress', connectionStatus: 'not-connected', siteTokenHash, inventory: {},
      });
      delete siteRecord.siteTokenHash;
    }
    const savedScan = await store.createScan({
      ownerId: request.user.id, siteId: siteRecord.id,
      ...completeScan, recommendations: aiResult.items, recommendationProvider: aiResult.provider,
    });
    const automaticActions = optimizer.chooseAutomaticActions(completeScan);
    const pluginConnected = siteRecord.connectionStatus === 'connected';
    const jobRecord = await store.createJob({
      ownerId: request.user.id, siteId: siteRecord.id, scanId: savedScan.id,
      status: pluginConnected ? 'queued' : 'needs-plugin', actions: automaticActions,
      result: {
        backupCreated: pluginConnected,
        automatic: true,
        message: pluginConnected
          ? 'Auto audit completed. Safe actions are queued and the connected WordPress plugin will apply them automatically on its next sync.'
          : 'Auto audit completed and the optimization plan was prepared automatically. Connect the WordPress plugin to apply the changes.',
        rollbackAvailable: pluginConnected,
      },
    });
    response.status(201).json({
      success: true, automatic: true, site: siteRecord, scan: savedScan, job: jobRecord,
      actions: automaticActions, ...(siteToken ? { siteToken } : {}),
    });
  } catch (error) { next(error); }
});

router.get('/scans/:scanId', requireAuthentication, async (request, response, next) => {
  try {
    const scanRecord = await store.findScan(request.params.scanId, request.user.id);
    if (!scanRecord) throw new HttpError(404, 'Scan report was not found.');
    response.json({ success: true, scan: scanRecord });
  } catch (error) { next(error); }
});

router.get('/jobs', requireAuthentication, async (request, response, next) => {
  try { response.json({ success: true, jobs: await store.listJobs(request.user.id) }); } catch (error) { next(error); }
});

router.post('/optimize', requireAuthentication, requireCsrfToken, requireIdempotency, async (request, response, next) => {
  try {
    const optimizationData = parseBody(optimizeSchema, request.body);
    const siteRecord = optimizationData.siteId ? await store.findSite(optimizationData.siteId, request.user.id) : null;
    if (optimizationData.siteId && !siteRecord) throw new HttpError(404, 'Selected website was not found.');
    const pluginConnected = siteRecord?.connectionStatus === 'connected';
    const scanRecord = optimizationData.scanId ? await store.findScan(optimizationData.scanId, request.user.id) : null;
    if (optimizationData.scanId && !scanRecord) throw new HttpError(404, 'Scan report was not found.');
    if (!scanRecord && !pluginConnected) throw new HttpError(422, 'Run Audit Website first. Optimization is available only for WordPress websites.');
    if (scanRecord && !scanRecord.isWordPress && !pluginConnected) throw new HttpError(422, NON_WORDPRESS_MESSAGE);
    const jobRecord = await store.createJob({
      ownerId: request.user.id, siteId: optimizationData.siteId || undefined, scanId: optimizationData.scanId || undefined,
      status: pluginConnected ? 'queued' : 'needs-plugin', actions: optimizationData.actions,
      result: {
        backupCreated: pluginConnected,
        message: pluginConnected
          ? 'Safe optimization actions are queued. The connected WordPress plugin will apply them automatically on its next sync.'
          : 'Optimization plan is ready. Install the DF Optimize WordPress plugin and connect this site to apply changes.',
        rollbackAvailable: pluginConnected,
      },
    });
    response.status(201).json({ success: true, job: jobRecord });
  } catch (error) { next(error); }
});

router.post('/jobs/:jobId/rollback', requireAuthentication, requireCsrfToken, requireIdempotency, async (request, response, next) => {
  try {
    const jobRecord = await store.findJob(request.params.jobId, request.user.id);
    if (!jobRecord) throw new HttpError(404, 'Optimization job was not found.');
    const siteRecord = jobRecord.siteId ? await store.findSite(jobRecord.siteId, request.user.id) : null;
    const pluginConnected = siteRecord?.connectionStatus === 'connected';
    const updatedJob = await store.updateJob(jobRecord.id, request.user.id, {
      status: pluginConnected ? 'rollback-queued' : 'rolled-back',
      result: {
        ...jobRecord.result,
        message: pluginConnected
          ? 'Rollback is queued. The WordPress plugin will restore the latest backup automatically on its next sync.'
          : 'Rollback requested from the latest plugin backup.',
      },
    });
    response.json({ success: true, job: updatedJob });
  } catch (error) { next(error); }
});

const pluginSyncSchema = z.object({ inventory: z.record(z.unknown()).default({}) }).strict();
const pluginCompleteSchema = z.object({
  appliedActions: z.array(z.string().max(80)).max(20).default([]),
  manualReviewActions: z.array(z.string().max(80)).max(20).default([]),
  cleanup: z.record(z.unknown()).default({}),
  message: z.string().max(500).optional(),
}).strict();

async function authenticatePlugin(request, response, next) {
  try {
    const submittedHash = String(request.get('x-df-site-token-hash') || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(submittedHash)) throw new HttpError(401, 'Plugin authentication failed.');
    const siteRecord = await store.findSiteByTokenHash(submittedHash);
    if (!siteRecord?.siteTokenHash) throw new HttpError(401, 'Plugin authentication failed.');
    const expectedBuffer = Buffer.from(siteRecord.siteTokenHash, 'hex');
    const submittedBuffer = Buffer.from(submittedHash, 'hex');
    if (expectedBuffer.length !== submittedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, submittedBuffer)) {
      throw new HttpError(401, 'Plugin authentication failed.');
    }
    request.pluginSite = siteRecord;
    next();
  } catch (error) { next(error); }
}

router.post('/plugin/sync', authenticatePlugin, async (request, response, next) => {
  try {
    const syncData = parseBody(pluginSyncSchema, request.body || {});
    const updatedSite = await store.updateSite(request.pluginSite.id, request.pluginSite.ownerId, {
      connectionStatus: 'connected',
      inventory: syncData.inventory,
    });
    const siteJobs = await store.listJobsForSite(request.pluginSite.id);
    const pendingJobs = siteJobs.filter((job) => ['queued', 'rollback-queued'].includes(job.status));
    delete updatedSite.siteTokenHash;
    response.json({ success: true, site: updatedSite, jobs: pendingJobs });
  } catch (error) { next(error); }
});

router.post('/plugin/jobs/:jobId/complete', authenticatePlugin, async (request, response, next) => {
  try {
    const completionData = parseBody(pluginCompleteSchema, request.body || {});
    const jobRecord = await store.findJob(request.params.jobId, request.pluginSite.ownerId);
    if (!jobRecord || jobRecord.siteId !== request.pluginSite.id) throw new HttpError(404, 'Optimization job was not found.');
    const isRollback = jobRecord.status === 'rollback-queued';
    const updatedJob = await store.updateJob(jobRecord.id, request.pluginSite.ownerId, {
      status: isRollback ? 'rolled-back' : 'completed',
      result: {
        ...jobRecord.result,
        backupCreated: true,
        rollbackAvailable: !isRollback,
        appliedActions: completionData.appliedActions,
        manualReviewActions: completionData.manualReviewActions,
        cleanup: completionData.cleanup,
        message: completionData.message || (isRollback
          ? 'WordPress plugin restored the latest DF Optimize backup.'
          : 'WordPress plugin applied the safe optimization actions automatically.'),
      },
    });
    response.json({ success: true, job: updatedJob });
  } catch (error) { next(error); }
});

router.get('/dashboard', requireAuthentication, async (request, response, next) => {
  try {
    const [sites, scans, jobs] = await Promise.all([
      store.listSites(request.user.id), store.listScans(request.user.id), store.listJobs(request.user.id),
    ]);
    const latestScan = scans[0] || null;
    const previousScan = scans[1] || null;
    response.json({
      success: true, sites, scans, jobs,
      summary: {
        totalSites: sites.length, totalScans: scans.length, completedJobs: jobs.filter((job) => job.status === 'completed').length,
        latestPerformance: latestScan?.scores?.performance || 0,
        performanceChange: latestScan && previousScan
          ? latestScan.scores.performance - previousScan.scores.performance : 0,
      },
    });
  } catch (error) { next(error); }
});

module.exports = router;
