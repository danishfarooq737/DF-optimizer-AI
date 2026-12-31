'use strict';

process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const optimizer = require('../src/services/optimizer');
const security = require('../src/utils/security');

test('unit: PageSpeed response is parsed into scores, metrics and CrUX data', () => {
  const parsedScan = optimizer.parsePageSpeedResponse({
    lighthouseResult: {
      categories: {
        performance: { score: 0.72 }, accessibility: { score: 0.94 },
        'best-practices': { score: 0.96 }, seo: { score: 0.91 },
      },
      audits: {
        'largest-contentful-paint': { displayValue: '3.4 s' },
        'modern-image-formats': { id: 'modern-image-formats', title: 'Serve images in next-gen formats', score: 0.4, displayValue: '1.2 s' },
      },
    },
    loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { category: 'AVERAGE' } } },
  }, 'https://example.com/', 'mobile');
  assert.equal(parsedScan.scores.performance, 72);
  assert.equal(parsedScan.metrics.lcp, '3.4 s');
  assert.equal(parsedScan.crux.lcp, 'AVERAGE');
  assert.equal(parsedScan.opportunities[0].impact, 'High');
});

test('unit: Mongo operators and script markup are removed', () => {
  assert.deepEqual(security.removeMongoOperators({ email: 'a@test.com', $where: 'bad', nested: { 'a.b': 1, safe: true } }),
    { email: 'a@test.com', nested: { safe: true } });
  assert.equal(security.cleanText('<script>alert(1)</script>Safe'), 'alert(1)Safe');
});

test('unit: private addresses are identified for SSRF protection', async () => {
  assert.equal(security.isPrivateIpAddress('127.0.0.1'), true);
  assert.equal(security.isPrivateIpAddress('192.168.1.10'), true);
  assert.equal(security.isPrivateIpAddress('8.8.8.8'), false);
  await assert.rejects(() => security.validatePublicUrl('http://localhost:5000'), /Local and internal/);
});

test('unit: AI fix priority ranks fixes and image weight finds image issues', () => {
  const scan = { opportunities: [{ id: 'modern-image-formats', title: 'Serve images in next-gen formats', savings: '1.2 s', impact: 'High' }, { id: 'unused-css-rules', title: 'Reduce unused CSS', savings: '0.2 s', impact: 'Low' }] };
  const priority = optimizer.buildFixPriority(scan);
  assert.equal(priority.title, 'AI Fix Priority Score');
  assert.equal(priority.fixes[0].label, 'Fix first');
  assert.ok(priority.fixes[0].priorityScore >= 70 && priority.fixes[0].priorityScore <= 100);
  assert.ok(priority.fixes[0].priorityScore > priority.fixes[1].priorityScore);
  const imageWeight = optimizer.buildImageWeight(scan);
  assert.equal(imageWeight.items.length, 1);
  assert.match(imageWeight.items[0].advice, /WebP/);
  assert.match(imageWeight.summary, /1 image issue/);
  assert.match(optimizer.buildImageWeight({ opportunities: [] }).summary, /No image weight issue/);
});

test('unit: Urdu report and competitor comparison are built', () => { const report = optimizer.buildUrduReport({ scores: { performance: 95, seo: 88 }, isWordPress: true, seo: { imagesMissingAlt: 2, metaDescriptionPresent: false } }); assert.equal(report.title, 'Urdu AI Report'); assert.ok(report.lines.some((line) => line.includes('bohat achi'))); assert.ok(report.lines.some((line) => line.includes('SEO score 88'))); assert.ok(report.lines.some((line) => line.includes('WordPress'))); assert.ok(report.lines.some((line) => line.includes('alt text'))); assert.ok(report.lines.some((line) => line.includes('Meta description'))); const comparison = optimizer.compareScans({ url: 'https://example.com/', isWordPress: true, scores: { performance: 90, accessibility: 80, bestPractices: 85, seo: 95 } }, { url: 'https://competitor.example/', isWordPress: false, scores: { performance: 70, accessibility: 85, bestPractices: 80, seo: 75 } }); assert.equal(comparison.winner, 'primary'); assert.equal(comparison.differences.performance, 20); assert.equal(comparison.differences.accessibility, -5); assert.equal(comparison.primary.isWordPress, true); assert.equal(comparison.competitor.isWordPress, false); assert.ok(comparison.summary.length > 0); }); test('unit: recommendations are prioritized from scan opportunities', () => {
  const recommendations = optimizer.buildRuleRecommendations({
    opportunities: [{ title: 'Reduce unused JavaScript', impact: 'High' }],
    seo: { imagesMissingAlt: 2, metaDescriptionPresent: false },
  });
  assert.equal(recommendations.length, 3);
  assert.equal(recommendations[0].priority, 1);
});


test('unit: WordPress detection accepts WordPress signals and rejects plain HTML', () => {
  assert.equal(optimizer.detectWordPress('<link href="/wp-content/themes/demo/style.css">'), true);
  assert.equal(optimizer.detectWordPress('<html><body>Plain website</body></html>'), false);
});


test('unit: optimization estimate shows score and speed benefit from audit', () => {
  const estimate = optimizer.estimateOptimizationImpact({
    scores: { performance: 62, accessibility: 90, bestPractices: 92, seo: 84 },
    metrics: { lcp: '4.0 s', cls: '0.20', inp: '300 ms', tbt: '500 ms', speedIndex: '5.0 s' },
    opportunities: [{ impact: 'High' }, { impact: 'Medium' }],
    seo: { titlePresent: true, metaDescriptionPresent: false, imagesMissingAlt: 3 },
  });
  assert.ok(estimate.estimatedScores.performance > 62);
  assert.ok(estimate.scoreGains.performance > 0);
  assert.match(estimate.metrics.lcp.estimated, /s/);
  assert.ok(estimate.benefits.length >= 3);
});
