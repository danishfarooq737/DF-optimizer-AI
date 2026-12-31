'use strict';

const crypto = require('crypto');
const config = require('../config/env');
const { cleanText, fetchWithTimeout } = require('../utils/security');

function scoreFromCategory(category) {
  return Math.round(Number(category?.score || 0) * 100);
}

function auditDisplayValue(audits, auditId, fallbackValue) {
  return cleanText(audits?.[auditId]?.displayValue || fallbackValue, 40);
}

function parsePageSpeedResponse(responseData, requestedUrl, strategy) {
  const lighthouseResult = responseData.lighthouseResult || {};
  const categories = lighthouseResult.categories || {};
  const audits = lighthouseResult.audits || {};
  const opportunityIds = [
    'modern-image-formats', 'offscreen-images', 'unused-javascript', 'unused-css-rules',
    'render-blocking-resources', 'unminified-javascript', 'unminified-css', 'uses-text-compression',
    'uses-responsive-images', 'server-response-time',
  ];
  const opportunities = opportunityIds
    .map((auditId) => audits[auditId])
    .filter((audit) => audit && Number(audit.score) < 1)
    .map((audit) => ({
      id: cleanText(audit.id, 80),
      title: cleanText(audit.title, 140),
      savings: cleanText(audit.displayValue || 'Review recommended', 60),
      impact: Number(audit.score) < 0.5 ? 'High' : 'Medium',
    }))
    .slice(0, 6);
  const cruxMetrics = responseData.loadingExperience?.metrics || {};
  const cruxCategory = (metricName) => cleanText(cruxMetrics[metricName]?.category || 'No field data', 40).replaceAll('_', ' ');
  return {
    url: requestedUrl,
    strategy,
    source: 'pagespeed',
    scores: {
      performance: scoreFromCategory(categories.performance),
      accessibility: scoreFromCategory(categories.accessibility),
      bestPractices: scoreFromCategory(categories['best-practices']),
      seo: scoreFromCategory(categories.seo),
    },
    metrics: {
      lcp: auditDisplayValue(audits, 'largest-contentful-paint', 'Not available'),
      cls: auditDisplayValue(audits, 'cumulative-layout-shift', 'Not available'),
      inp: auditDisplayValue(audits, 'interaction-to-next-paint', 'Not available'),
      tbt: auditDisplayValue(audits, 'total-blocking-time', 'Not available'),
      speedIndex: auditDisplayValue(audits, 'speed-index', 'Not available'),
    },
    crux: {
      lcp: cruxCategory('LARGEST_CONTENTFUL_PAINT_MS'),
      cls: cruxCategory('CUMULATIVE_LAYOUT_SHIFT_SCORE'),
      inp: cruxCategory('INTERACTION_TO_NEXT_PAINT'),
    },
    opportunities,
  };
}

function createDemoScan(url, strategy) {
  const hashValue = crypto.createHash('sha256').update(`${url}-${strategy}`).digest();
  const performanceScore = 58 + (hashValue[0] % 34);
  return {
    url, strategy, source: 'demo',
    scores: {
      performance: performanceScore,
      accessibility: 88 + (hashValue[1] % 11),
      bestPractices: 90 + (hashValue[2] % 10),
      seo: 84 + (hashValue[3] % 15),
    },
    metrics: {
      lcp: `${(2.4 + (hashValue[4] % 20) / 10).toFixed(1)} s`,
      cls: (0.03 + (hashValue[5] % 12) / 100).toFixed(2),
      inp: `${160 + (hashValue[6] % 160)} ms`,
      tbt: `${220 + (hashValue[7] % 420)} ms`,
      speedIndex: `${(3.2 + (hashValue[8] % 22) / 10).toFixed(1)} s`,
    },
    crux: { lcp: 'Needs improvement', cls: 'Good', inp: 'Needs improvement' },
    opportunities: [
      { id: 'modern-image-formats', title: 'Serve images in next-gen formats', savings: 'Potential saving 1.1 s', impact: 'High' },
      { id: 'unused-javascript', title: 'Reduce unused JavaScript', savings: 'Potential saving 0.7 s', impact: 'Medium' },
      { id: 'render-blocking-resources', title: 'Eliminate render-blocking resources', savings: 'Potential saving 0.5 s', impact: 'Medium' },
      { id: 'offscreen-images', title: 'Defer offscreen images', savings: 'Potential saving 0.4 s', impact: 'Medium' },
    ],
  };
}

async function runPageSpeedScan(url, strategy) {
  if (!config.pageSpeedApiKey) return createDemoScan(url, strategy);
  const requestUrl = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  requestUrl.searchParams.set('url', url);
  requestUrl.searchParams.set('strategy', strategy);
  requestUrl.searchParams.set('key', config.pageSpeedApiKey);
  for (const categoryName of ['performance', 'accessibility', 'best-practices', 'seo']) {
    requestUrl.searchParams.append('category', categoryName);
  }
  const response = await fetchWithTimeout(requestUrl.toString(), { headers: { Accept: 'application/json' } }, 90000);
  if (!response.ok) throw new Error(`PageSpeed request failed with status ${response.status}`);
  return parsePageSpeedResponse(await response.json(), url, strategy);
}

function detectWordPress(htmlContent, responseHeaders) {
  const linkHeader = responseHeaders?.get?.('link') || '';
  const detectionSignals = [
    /\/wp-content\//i,
    /\/wp-includes\//i,
    /wp-json/i,
    /<meta[^>]+name=["']generator["'][^>]+content=["']WordPress/i,
    /class=["'][^"']*\bwp-/i,
  ];
  return detectionSignals.some((signalPattern) => signalPattern.test(htmlContent))
    || /rel=["']https:\/\/api\.w\.org\//i.test(linkHeader);
}

async function hasWordPressRestApi(url) {
  try {
    const restApiUrl = new URL('/wp-json/', url).toString();
    const response = await fetchWithTimeout(restApiUrl, {
      headers: { Accept: 'application/json', 'User-Agent': 'DF-Optimize/1.0 (+https://df-optimize.local)' },
    }, 10000);
    if (!response.ok) return false;
    const responseData = await response.json();
    return Boolean(responseData && (responseData.namespaces || responseData.routes || responseData.authentication));
  } catch {
    return false;
  }
}

async function inspectSeo(url) {
  try {
    const response = await fetchWithTimeout(url, {
      headers: { Accept: 'text/html', 'User-Agent': 'DF-Optimize/1.0 (+https://df-optimize.local)' },
    }, 15000);
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('text/html')) throw new Error('HTML unavailable');
    const htmlContent = (await response.text()).slice(0, 750000);
    const imageTags = htmlContent.match(/<img\b[^>]*>/gi) || [];
    const isWordPress = detectWordPress(htmlContent, response.headers) || await hasWordPressRestApi(url);
    return {
      titlePresent: /<title[^>]*>\s*[^<]+<\/title>/i.test(htmlContent),
      metaDescriptionPresent: /<meta[^>]+name=["']description["'][^>]+content=["'][^"']+/i.test(htmlContent),
      h1Count: (htmlContent.match(/<h1\b/gi) || []).length,
      imagesMissingAlt: imageTags.filter((tag) => !/\balt\s*=\s*["'][^"']+["']/i.test(tag)).length,
      canonicalPresent: /<link[^>]+rel=["']canonical["']/i.test(htmlContent),
      isWordPress,
      platform: isWordPress ? 'WordPress' : 'Non-WordPress',
    };
  } catch {
    const isWordPress = await hasWordPressRestApi(url);
    return {
      titlePresent: false, metaDescriptionPresent: false, h1Count: 0, imagesMissingAlt: 0,
      canonicalPresent: false, unavailable: true, isWordPress,
      platform: isWordPress ? 'WordPress' : 'Non-WordPress',
    };
  }
}

function buildRuleRecommendations(scan) {
  const recommendations = scan.opportunities.map((opportunity, index) => ({
    priority: index + 1,
    title: opportunity.title,
    action: scan.isWordPress
      ? `Apply the safe DF Optimize fix for “${opportunity.title}”, create a backup first, then rescan the same page.`
      : `Fix “${opportunity.title}” in the website code or hosting settings, then rescan the same page. DF Optimize cannot apply changes because this is not a WordPress website.`,
    impact: opportunity.impact,
    effort: opportunity.impact === 'High' ? 'Medium' : 'Low',
  }));
  if (scan.seo?.imagesMissingAlt > 0) {
    recommendations.push({
      priority: recommendations.length + 1,
      title: 'Add descriptive image alt text',
      action: `${scan.seo.imagesMissingAlt} image(s) need alt text. Generate suggestions with AI and approve them before publishing.`,
      impact: 'Medium', effort: 'Low',
    });
  }
  if (!scan.seo?.metaDescriptionPresent) {
    recommendations.push({
      priority: recommendations.length + 1,
      title: 'Add a meta description',
      action: 'Write one clear 140–160 character summary for search results and social sharing.',
      impact: 'Medium', effort: 'Low',
    });
  }
  return recommendations.slice(0, 7);
}

async function buildAiRecommendations(scan) {
  const fallbackRecommendations = buildRuleRecommendations(scan);
  if (!config.geminiApiKey) return { provider: 'DF Optimize rules engine', items: fallbackRecommendations };
  const safeScanSummary = {
    scores: scan.scores, metrics: scan.metrics, opportunities: scan.opportunities, seo: scan.seo,
  };
  const promptText = `You are a WordPress performance consultant. Using only this speed-report JSON, return a JSON array of at most 6 objects with priority, title, action, impact and effort. Do not invent private data. Report: ${JSON.stringify(safeScanSummary)}`;
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`;
    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiApiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }], generationConfig: { responseMimeType: 'application/json' } }),
    }, 30000);
    if (!response.ok) throw new Error('Gemini unavailable');
    const responseData = await response.json();
    const responseText = responseData.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '[]';
    const parsedRecommendations = JSON.parse(responseText);
    if (!Array.isArray(parsedRecommendations) || !parsedRecommendations.length) throw new Error('Empty AI response');
    return {
      provider: 'Gemini AI',
      items: parsedRecommendations.slice(0, 6).map((item, index) => ({
        priority: index + 1,
        title: cleanText(item.title, 140),
        action: cleanText(item.action, 360),
        impact: ['High', 'Medium', 'Low'].includes(item.impact) ? item.impact : 'Medium',
        effort: ['High', 'Medium', 'Low'].includes(item.effort) ? item.effort : 'Medium',
      })),
    };
  } catch {
    return { provider: 'DF Optimize rules engine', items: fallbackRecommendations };
  }
}

function parseMetricNumber(metricValue) {
  const numericValue = Number.parseFloat(String(metricValue || '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(numericValue) ? numericValue : null;
}

function estimateOptimizationImpact(scan) {
  const opportunities = scan.opportunities || [];
  const highImpactCount = opportunities.filter((opportunity) => opportunity.impact === 'High').length;
  const mediumImpactCount = opportunities.filter((opportunity) => opportunity.impact === 'Medium').length;
  const currentPerformance = Number(scan.scores?.performance || 0);
  const performanceGain = Math.min(
    Math.max(0, 96 - currentPerformance),
    Math.max(4, highImpactCount * 7 + mediumImpactCount * 4),
  );
  const estimatedPerformance = Math.max(currentPerformance, Math.min(96, currentPerformance + performanceGain));
  const seoGain = Math.min(
    Math.max(0, 98 - Number(scan.scores?.seo || 0)),
    (scan.seo?.metaDescriptionPresent ? 0 : 4)
      + (scan.seo?.titlePresent ? 0 : 4)
      + Math.min(5, Number(scan.seo?.imagesMissingAlt || 0)),
  );
  const accessibilityGain = Math.min(
    Math.max(0, 98 - Number(scan.scores?.accessibility || 0)),
    Math.min(6, Number(scan.seo?.imagesMissingAlt || 0)),
  );
  const improvementPercent = performanceGain > 0 ? Math.min(45, Math.max(10, performanceGain * 1.4)) : 0;
  const estimateMetric = (metricValue, unit, decimals) => {
    const currentValue = parseMetricNumber(metricValue);
    if (currentValue === null) return { current: metricValue || 'Not available', estimated: 'Not available', improvementPercent: 0 };
    const estimatedValue = currentValue * (1 - improvementPercent / 100);
    return {
      current: `${currentValue.toFixed(decimals)} ${unit}`.trim(),
      estimated: `${estimatedValue.toFixed(decimals)} ${unit}`.trim(),
      improvementPercent: currentValue > 0 ? Math.round(improvementPercent) : 0,
    };
  };
  const estimatedScores = {
    performance: estimatedPerformance,
    accessibility: Math.max(Number(scan.scores?.accessibility || 0), Math.min(98, Number(scan.scores?.accessibility || 0) + accessibilityGain)),
    bestPractices: Math.max(Number(scan.scores?.bestPractices || 0), Math.min(98, Number(scan.scores?.bestPractices || 0) + Math.min(4, mediumImpactCount))),
    seo: Math.max(Number(scan.scores?.seo || 0), Math.min(98, Number(scan.scores?.seo || 0) + seoGain)),
  };
  return {
    isEstimate: true,
    currentScores: scan.scores,
    estimatedScores,
    scoreGains: {
      performance: estimatedScores.performance - currentPerformance,
      accessibility: estimatedScores.accessibility - Number(scan.scores?.accessibility || 0),
      bestPractices: estimatedScores.bestPractices - Number(scan.scores?.bestPractices || 0),
      seo: estimatedScores.seo - Number(scan.scores?.seo || 0),
    },
    metrics: {
      lcp: estimateMetric(scan.metrics?.lcp, 's', 1),
      cls: estimateMetric(scan.metrics?.cls, '', 2),
      inp: estimateMetric(scan.metrics?.inp, 'ms', 0),
      tbt: estimateMetric(scan.metrics?.tbt, 'ms', 0),
      speedIndex: estimateMetric(scan.metrics?.speedIndex, 's', 1),
    },
    benefits: [
      `Performance score may improve by about ${performanceGain} points, from ${currentPerformance} to ${estimatedPerformance}.`,
      `Main content may load about ${Math.round(improvementPercent)}% faster after image, cache, JavaScript and render-blocking fixes.`,
      seoGain > 0
        ? `SEO score may improve by about ${seoGain} points after metadata and image alt-text fixes.`
        : 'SEO checks are already strong, so optimization mainly protects the current SEO score while improving speed.',
      'Faster pages usually give visitors a smoother experience and can reduce waiting time on mobile.',
    ],
    disclaimer: 'Estimated benefit based on this audit. Actual result depends on hosting, theme, plugins and the fixes applied; rescan after optimization to measure the real improvement.',
  };
}

function chooseAutomaticActions(scan) {
  const opportunityText = (scan.opportunities || [])
    .map((opportunity) => `${opportunity.id} ${opportunity.title}`.toLowerCase())
    .join(' ');
  const automaticActions = new Set(['lazy-load', 'cache', 'defer-javascript', 'plugin-health']);
  if (/image|webp|avif|responsive/.test(opportunityText)) automaticActions.add('image-webp');
  if (/minify|unused|javascript|css|render-blocking/.test(opportunityText)) automaticActions.add('minify');
  if (/server|database|cache|response/.test(opportunityText)) automaticActions.add('database-cleanup');
  if (!scan.seo?.metaDescriptionPresent || !scan.seo?.titlePresent) automaticActions.add('seo-meta');
  if ((scan.seo?.imagesMissingAlt || 0) > 0) automaticActions.add('alt-text');
  return [...automaticActions];
}

function buildUrduReport(scan = {}) { const performance = scan.scores?.performance ?? 0; const lines = [performance >= 90 ? 'Aap ki website ki raftaar bohat achi hai (Performance ' + performance + '/100).' : performance >= 70 ? 'Aap ki website ki raftaar darmiyani hai (Performance ' + performance + '/100); mazeed behtari mumkin hai.' : 'Aap ki website ki raftaar kam hai (Performance ' + performance + '/100); optimization zaroori hai.', 'SEO score ' + (scan.scores?.seo ?? 0) + '/100 hai.', scan.isWordPress ? 'Yeh WordPress website hai, is liye DF Optimize ke WordPress fixes istemal ho sakte hain.' : 'Yeh WordPress website nahi lagti, is liye aam speed aur SEO fixes tajweez kiye jate hain.']; if ((scan.seo?.imagesMissingAlt || 0) > 0) lines.push(scan.seo.imagesMissingAlt + ' tasaveer mein alt text missing hai.'); if (scan.seo && !scan.seo.metaDescriptionPresent) lines.push('Meta description missing hai, isay lazmi add karein.'); return { title: 'Urdu AI Report', lines }; } function compareScans(primary = {}, competitor = {}) { const categories = ['performance', 'accessibility', 'bestPractices', 'seo']; const differences = {}; let primaryWins = 0; let competitorWins = 0; for (const category of categories) { const difference = (primary.scores?.[category] ?? 0) - (competitor.scores?.[category] ?? 0); differences[category] = difference; if (difference > 0) primaryWins += 1; else if (difference < 0) competitorWins += 1; } const winner = primaryWins > competitorWins ? 'primary' : competitorWins > primaryWins ? 'competitor' : 'tie'; const summary = winner === 'tie' ? 'Both websites are evenly matched across the compared categories.' : winner === 'primary' ? 'Your website wins more categories than the competitor.' : 'The competitor wins more categories than your website.'; return { primary: { url: primary.url, scores: primary.scores, isWordPress: Boolean(primary.isWordPress) }, competitor: { url: competitor.url, scores: competitor.scores, isWordPress: Boolean(competitor.isWordPress) }, differences, winner, summary }; } module.exports = {
  parsePageSpeedResponse, createDemoScan, runPageSpeedScan, inspectSeo, detectWordPress,
  buildRuleRecommendations, buildAiRecommendations, chooseAutomaticActions, estimateOptimizationImpact, buildUrduReport, buildFixPriority, buildImageWeight, compareScans,
};
function buildFixPriority(scan = {}) {
  const impactPoints = { High: 40, Medium: 25, Low: 10 };
  const fixes = (Array.isArray(scan?.opportunities) ? scan.opportunities : []).map((opportunity, index) => {
    const savingsSeconds = Number.parseFloat(String(opportunity?.savings || '').match(/[0-9]+([.][0-9]+)?/)?.[0] || 0) || 0;
    const priorityScore = Math.min(100, Math.round((impactPoints[opportunity?.impact] || 10) + savingsSeconds * 20 + Math.max(0, 15 - index * 3)));
    return { title: opportunity?.title || 'Optimization fix', impact: opportunity?.impact || 'Low', savings: opportunity?.savings || '', savingsSeconds, priorityScore, label: priorityScore >= 70 ? 'Fix first' : priorityScore >= 45 ? 'Fix next' : 'Later' };
  }).sort((a, b) => b.priorityScore - a.priorityScore);
  return { title: 'AI Fix Priority Score', fixes };
}
function buildImageWeight(scan = {}) {
  const items = (Array.isArray(scan?.opportunities) ? scan.opportunities : []).filter((opportunity) => /image|webp|avif|responsive/i.test(String(opportunity?.id || '') + ' ' + String(opportunity?.title || ''))).map((opportunity) => ({ title: opportunity?.title || 'Image optimization', savings: opportunity?.savings || '', impact: opportunity?.impact || 'Low', advice: 'Compress and resize this image, then serve it as WebP (or AVIF) at the displayed size.' }));
  return { title: 'Image Weight Finder', items, summary: items.length ? items.length + ' image issue' + (items.length === 1 ? '' : 's') + ' found. Compress, resize and convert heavy images to WebP.' : 'No image weight issue found in this scan.' };
}

