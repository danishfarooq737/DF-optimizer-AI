import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Accessibility, Activity, ArrowRight, BadgeCheck, BarChart3, Check, ChevronRight, CircleGauge,
  Database, Gauge, Globe2, Image, Layers3, LayoutDashboard, LoaderCircle, LockKeyhole, LogOut,
  Menu, MonitorSmartphone, Play, Plus, RotateCcw, SearchCheck, ShieldCheck, Smartphone, Sparkles,
  Wrench, X, Zap,
} from 'lucide-react';
import { api } from './lib/api';
import { AuditImpactChart, CompetitorComparisonPanel, HistoryChart, ProofReportPanel, FixPriorityPanel, ImageWeightPanel, UrduReportPanel, LoadingSkeleton, ScoreCard, ScoreGauge } from './components/Visuals';

const optimizationActions = [
  { id: 'image-webp', label: 'Compress images to WebP', description: 'Reduce image weight while keeping visual quality.', icon: Image },
  { id: 'lazy-load', label: 'Lazy-load offscreen media', description: 'Load images and embeds only when visitors reach them.', icon: Layers3 },
  { id: 'cache', label: 'Enable page cache', description: 'Serve ready pages instead of rebuilding every request.', icon: Zap },
  { id: 'minify', label: 'Minify CSS and JavaScript', description: 'Remove unnecessary characters from frontend assets.', icon: Wrench },
  { id: 'defer-javascript', label: 'Defer non-critical JavaScript', description: 'Let important content render before secondary scripts.', icon: Activity },
  { id: 'database-cleanup', label: 'Clean database safely', description: 'Remove expired transients, spam and old revisions.', icon: Database },
  { id: 'seo-meta', label: 'Improve SEO metadata', description: 'Prepare missing titles and meta descriptions for approval.', icon: SearchCheck },
  { id: 'alt-text', label: 'Generate image alt text', description: 'Create descriptive suggestions and publish after approval.', icon: Accessibility },
  { id: 'plugin-health', label: 'Check plugin health', description: 'Flag inactive, outdated and heavy plugins.', icon: ShieldCheck },
];

const featureCards = [
  { icon: CircleGauge, title: 'Real speed scan', text: 'Google PageSpeed and Chrome UX Report data show lab scores plus real-user Core Web Vitals.' },
  { icon: Sparkles, title: 'AI explanations', text: 'Gemini turns technical audits into a prioritized action plan in plain language.' },
  { icon: Wrench, title: 'Safe one-click fixes', text: 'The WordPress plugin applies selected fixes only after creating a rollback snapshot.' },
  { icon: BarChart3, title: 'Before / after proof', text: 'Every rescan is stored so managers can see measurable improvement over time.' },
];

function createSubmissionKey(prefix) {
  return `${prefix}-${globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Date.now()}`;
}

function AuthPanel({ onAuthenticated, onClose }) {
  const [authMode, setAuthMode] = useState('login');
  const [formData, setFormData] = useState({ name: '', email: 'demo@dfoptimize.local', password: 'Demo@12345' });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

    function switchAuthMode(modeName) {
    setAuthMode(modeName);
    setErrorMessage('');
    setFormData(modeName === 'login'
      ? { name: '', email: 'demo@dfoptimize.local', password: 'Demo@12345' }
      : { name: '', email: '', password: '' });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const response = authMode === 'login'
        ? await api.login({ email: formData.email, password: formData.password })
        : await api.register(formData);
      onAuthenticated(response.user);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.section className="auth-modal" initial={{ opacity: 0, y: 28, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 18 }}>
        <button className="icon-button modal-close" type="button" onClick={onClose} aria-label="Close sign in"><X size={20} /></button>
        <span className="brand-mark"><Zap size={22} /></span>
        <h2>{authMode === 'login' ? 'Welcome back' : 'Create your workspace'}</h2>
        <div className="segmented-control" role="tablist" aria-label="Authentication mode">
          {['login', 'register'].map((modeName) => (
            <button key={modeName} type="button" className={authMode === modeName ? 'active' : ''} onClick={() => switchAuthMode(modeName)}>
              {modeName === 'login' ? 'Sign in' : 'Register'}
            </button>
          ))}
        </div>
        <form onSubmit={handleSubmit} className="form-stack">
          {authMode === 'register' && (
            <label>Full name<input required minLength="2" value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} placeholder="Danish Farooq" /></label>
          )}
          <label>Email address<input required type="email" value={formData.email} onChange={(event) => setFormData({ ...formData, email: event.target.value })} /></label>
          <label>Password<input required type="password" minLength="10" value={formData.password} onChange={(event) => setFormData({ ...formData, password: event.target.value })} /></label>
          {errorMessage && <div className="alert error" role="alert">{errorMessage}</div>}
          <button className="primary-button full-width" type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="spin" size={19} /> : <LockKeyhole size={19} />}
            {submitting ? 'Please wait…' : authMode === 'login' ? 'Sign in securely' : 'Create account'}
          </button>
        </form>
      </motion.section>
    </motion.div>
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [dashboardData, setDashboardData] = useState({ sites: [], scans: [], jobs: [], summary: {} });
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scanUrl, setScanUrl] = useState('');
  const [strategy, setStrategy] = useState('mobile');
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [selectedActions, setSelectedActions] = useState([]);
  const [siteForm, setSiteForm] = useState({ name: '', url: '' });
  const [busyAction, setBusyAction] = useState(''); const [competitorUrl, setCompetitorUrl] = useState(''); const [comparison, setComparison] = useState(null);
  const [currentScan, setCurrentScan] = useState(undefined);
  const [notice, setNotice] = useState(null);
  const submissionKeys = useRef({});

  const latestScan = currentScan === undefined ? (dashboardData.scans[0] || null) : currentScan;
  const isWordPressScan = Boolean(latestScan?.isWordPress);
  const optimizationAllowed = Boolean(latestScan?.optimizationAllowed || isWordPressScan);
  const previousScan = dashboardData.scans.find((scan) => latestScan && scan.id !== latestScan.id && scan.url === latestScan.url && scan.strategy === latestScan.strategy) || null;
  const selectedSite = useMemo(
    () => dashboardData.sites.find((site) => site.id === selectedSiteId) || dashboardData.sites[0] || null,
    [dashboardData.sites, selectedSiteId],
  );

  const loadDashboard = useCallback(async () => {
    const response = await api.dashboard();
    setDashboardData(response);
    if (response.sites[0]) setSelectedSiteId((currentValue) => currentValue || response.sites[0].id);
  }, []);

  useEffect(() => {
    let activeRequest = true;
    api.me()
      .then(async (response) => {
        if (!activeRequest) return;
        setCurrentUser(response.user);
        await loadDashboard();
      })
      .catch(() => undefined)
      .finally(() => { if (activeRequest) setLoadingDashboard(false); });
    return () => { activeRequest = false; };
  }, [loadDashboard]);

  function showNotice(type, message) {
    setNotice({ type, message, id: Date.now() });
  }

  async function handleAuthenticated(userRecord) {
    setCurrentUser(userRecord);
    setAuthOpen(false);
    setLoadingDashboard(true);
    try {
      await loadDashboard();
      showNotice('success', `Welcome, ${userRecord.name}. Your optimization workspace is ready.`);
    } finally {
      setLoadingDashboard(false);
    }
  }

  function requireUser() {
    if (currentUser) return true;
    setAuthOpen(true);
    showNotice('info', 'Sign in with the demo account to run scans and save reports.');
    return false;
  }

  async function handleCompare(event) { event.preventDefault(); if (!requireUser() || busyAction || !latestScan || !competitorUrl.trim()) return; setBusyAction('compare'); try { const response = await api.compare({ url: latestScan.url, competitorUrl: competitorUrl.trim(), strategy }); setComparison(response.comparison); showNotice('success', 'Competitor comparison is ready.'); } catch (error) { showNotice('error', error.message); } finally { setBusyAction(''); } } async function handleScan(event) {
    event.preventDefault();
    if (!requireUser() || busyAction) return;
    setBusyAction('scan');
    setCurrentScan(null);
    setSelectedActions([]);
    submissionKeys.current.scan = submissionKeys.current.scan || createSubmissionKey('scan');
    try {
      const response = await api.scan(
        { url: scanUrl, strategy, siteId: selectedSite?.id || undefined },
        submissionKeys.current.scan,
      );
      submissionKeys.current.scan = '';
      setCurrentScan(response.scan);
      setSelectedActions(response.scan.isWordPress ? (response.automaticActions || []) : []);
      await loadDashboard();
      if (!response.scan.isWordPress) {
        showNotice('error', 'This website is not built with WordPress, so DF Optimize cannot optimize it. Audit and SEO recommendations are still available.');
      } else {
        showNotice('success', response.scan.source === 'pagespeed'
          ? 'WordPress detected. Audit completed. Review the mistakes below, then click Optimize Now.'
          : 'WordPress detected. Demo audit completed. Review the mistakes below, then click Optimize Now.');
      }
      document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      showNotice('error', error.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleCreateSite(event) {
    event.preventDefault();
    if (!requireUser() || busyAction) return;
    setBusyAction('site');
    submissionKeys.current.site = submissionKeys.current.site || createSubmissionKey('site');
    try {
      const response = await api.createSite(siteForm, submissionKeys.current.site);
      submissionKeys.current.site = '';
      setSiteForm({ name: '', url: '' });
      await loadDashboard();
      setSelectedSiteId(response.site.id);
      showNotice('success', `Website added. Plugin token (shown once): ${response.siteToken}`);
    } catch (error) {
      showNotice('error', error.message);
    } finally {
      setBusyAction('');
    }
  }

  function toggleAction(actionId) {
    setSelectedActions((currentActions) => currentActions.includes(actionId)
      ? currentActions.filter((currentAction) => currentAction !== actionId)
      : [...currentActions, actionId]);
  }

  async function handleOptimize() {
    if (!requireUser() || busyAction || !selectedActions.length) return;
    setBusyAction('optimize');
    submissionKeys.current.optimize = submissionKeys.current.optimize || createSubmissionKey('optimize');
    try {
      const response = await api.optimize({
        siteId: selectedSite?.id || undefined,
        scanId: latestScan?.id || undefined,
        actions: selectedActions,
      }, submissionKeys.current.optimize);
      submissionKeys.current.optimize = '';
      await loadDashboard();
      showNotice(response.job.status === 'completed' ? 'success' : 'info', response.job.result.message);
    } catch (error) {
      showNotice('error', error.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleRollback(jobId) {
    if (busyAction) return;
    setBusyAction(`rollback-${jobId}`);
    try {
      await api.rollback(jobId, createSubmissionKey('rollback'));
      await loadDashboard();
      showNotice('success', 'Rollback request recorded for the connected plugin backup.');
    } catch (error) {
      showNotice('error', error.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleLogout() {
    try { await api.logout(); } catch { /* Local session is cleared below even if the network is unavailable. */ }
    setCurrentUser(null);
    setDashboardData({ sites: [], scans: [], jobs: [], summary: {} });
    showNotice('success', 'Signed out successfully.');
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="site-header">
        <a className="brand" href="#top" aria-label="DF Optimize home"><span className="brand-mark"><Zap size={21} /></span><span>DF <strong>Optimize</strong></span></a>
        <nav className={mobileMenuOpen ? 'main-nav open' : 'main-nav'} aria-label="Main navigation">
          <a href="#scanner" onClick={() => setMobileMenuOpen(false)}>Scanner</a>
          <a href="#results" onClick={() => setMobileMenuOpen(false)}>Results</a>
          <a href="#optimize" onClick={() => setMobileMenuOpen(false)}>Optimize</a>
          <a href="#history" onClick={() => setMobileMenuOpen(false)}>Reports</a>
        </nav>
        <div className="header-actions">
          {currentUser ? (
            <>
              <span className="user-chip"><BadgeCheck size={16} />{currentUser.name}</span>
              <button className="ghost-button" type="button" onClick={handleLogout}><LogOut size={17} />Sign out</button>
            </>
          ) : (
            <button className="primary-button compact" type="button" onClick={() => setAuthOpen(true)}>Sign in<ArrowRight size={17} /></button>
          )}
          <button className="icon-button menu-button" type="button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label="Toggle navigation">
            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero-section">
          <motion.div className="hero-copy" initial="hidden" animate="visible" variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.09 } } }}>
            {[
              <span className="eyebrow" key="eyebrow"><Sparkles size={16} />AI WordPress Optimizer</span>,
              <h1 key="heading">Make WordPress feel <span>instant.</span></h1>,
              <p key="copy">Audit any public website, understand exactly what is slowing it down, and optimize WordPress websites with backup, rollback and before/after proof. Non-WordPress websites receive audit and SEO recommendations only.</p>,
            ].map((heroElement, index) => (
              <motion.div key={index} variants={{ hidden: { opacity: 0, y: 24 }, visible: { opacity: 1, y: 0 } }} transition={{ duration: 0.55 }}>
                {heroElement}
              </motion.div>
            ))}
            <motion.form id="scanner" className="scan-panel" onSubmit={handleScan} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28, duration: 0.55 }}>
              <label htmlFor="scan-url">Paste your website link here</label>
              <div className="scan-row">
                <div className="url-input"><Globe2 size={19} /><input id="scan-url" type="url" required value={scanUrl} onChange={(event) => { setScanUrl(event.target.value); setCurrentScan(null); setSelectedActions([]); setComparison(null); }} placeholder="Paste website link: https://your-website.com" /></div>
                <div className="strategy-switch" aria-label="Scan strategy">
                  <button type="button" className={strategy === 'mobile' ? 'active' : ''} onClick={() => setStrategy('mobile')}><Smartphone size={16} />Mobile</button>
                  <button type="button" className={strategy === 'desktop' ? 'active' : ''} onClick={() => setStrategy('desktop')}><MonitorSmartphone size={16} />Desktop</button>
                </div>
                <button className="primary-button scan-button" type="submit" disabled={busyAction === 'scan'}>
                  {busyAction === 'scan' ? <LoaderCircle className="spin" size={19} /> : <Play size={19} />}
                  {busyAction === 'scan' ? 'Auditing…' : '1. Audit Website — Find Mistakes'}
                </button>
              </div>
              <button className="secondary-button auto-optimize-button" type="button" onClick={handleOptimize} disabled={Boolean(busyAction) || !latestScan || !optimizationAllowed || !selectedActions.length}>
                {busyAction === 'optimize' ? <LoaderCircle className="spin" size={19} /> : <Sparkles size={19} />}
                {busyAction === 'optimize' ? 'Optimization starting…' : !latestScan ? '2. Optimize Now — audit first' : optimizationAllowed ? '2. Optimize Now' : '2. Optimize Now — WordPress only'}
              </button>
              <small>Step 1 audits any public website and shows every mistake first. Step 2 optimizes only WordPress websites. If the website is not built with WordPress, DF Optimize will show a clear message and will not start optimization.</small>
              {latestScan && !optimizationAllowed && <div className="alert error" role="alert">This website is not built with WordPress, so DF Optimize cannot optimize it. Audit and SEO recommendations are still available.</div>}
            </motion.form>
            <div className="trust-row">
              <span><ShieldCheck size={17} />SSRF protected</span>
              <span><RotateCcw size={17} />Backup & rollback</span>
              <span><LockKeyhole size={17} />HttpOnly sessions</span>
            </div>
          </motion.div>

          <motion.aside className="hero-dashboard" initial={{ opacity: 0, x: 36, rotate: 1 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ duration: 0.7, delay: 0.15 }}>
            <div className="dashboard-topline"><span><LayoutDashboard size={17} />Live optimization overview</span><span className="live-pill"><i />Ready</span></div>
            <div className="hero-score-row">
              <ScoreGauge score={latestScan?.scores?.performance || 72} />
              <div className="metric-stack">
                <div><span>Largest Contentful Paint</span><strong>{latestScan?.metrics?.lcp || '3.4 s'}</strong></div>
                <div><span>Interaction to Next Paint</span><strong>{latestScan?.metrics?.inp || '210 ms'}</strong></div>
                <div><span>Cumulative Layout Shift</span><strong>{latestScan?.metrics?.cls || '0.08'}</strong></div>
              </div>
            </div>
            <div className="mini-opportunities">
              {(latestScan?.opportunities || []).slice(0, 3).map((opportunity) => (
                <div key={opportunity.id}><span className={`impact ${opportunity.impact.toLowerCase()}`}>{opportunity.impact}</span><p>{opportunity.title}</p><ChevronRight size={17} /></div>
              ))}
              {!latestScan && <p className="muted">Sign in and run a scan to populate this overview.</p>}
            </div>
          </motion.aside>
        </section>

        <section className="feature-grid" aria-label="Platform features">
          {featureCards.map((feature, index) => (
            <motion.article key={feature.title} className="feature-card" initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.07 }} whileHover={{ y: -5 }}>
              <span className="icon-box large"><feature.icon size={23} /></span><h3>{feature.title}</h3><p>{feature.text}</p>
            </motion.article>
          ))}
        </section>

        <section id="results" className="content-section">
          <div className="section-heading">
            <div><span className="eyebrow">Scan report</span><h2>Performance, accessibility and SEO in one view</h2></div>
            {latestScan && <span className="source-badge">{latestScan.isWordPress ? 'WordPress detected' : 'Not a WordPress website'} · {latestScan.source === 'pagespeed' ? 'Live Google PageSpeed' : 'Demo data — add API key for live scan'}</span>}
          </div>
          {loadingDashboard ? <LoadingSkeleton /> : latestScan ? (
            <>
              <div className="score-grid">
                <ScoreCard title="Performance" score={latestScan.scores.performance} icon={Gauge} />
                <ScoreCard title="Accessibility" score={latestScan.scores.accessibility} icon={Accessibility} delay={0.06} />
                <ScoreCard title="Best Practices" score={latestScan.scores.bestPractices} icon={BadgeCheck} delay={0.12} />
                <ScoreCard title="SEO" score={latestScan.scores.seo} icon={SearchCheck} delay={0.18} />
              </div>
              <AuditImpactChart scan={latestScan} /> <div className="report-grid"><UrduReportPanel report={latestScan.urduReport} /><ProofReportPanel scan={latestScan} previousScan={previousScan} /><FixPriorityPanel scan={latestScan} /><ImageWeightPanel scan={latestScan} /></div> <form className="competitor-form" onSubmit={handleCompare}><label>Competitor URL<input type="url" required value={competitorUrl} onChange={(event) => setCompetitorUrl(event.target.value)} placeholder="https://competitor.example" /></label><button className="secondary-button" type="submit" disabled={busyAction === 'compare'}>{busyAction === 'compare' ? 'Comparing...' : 'Compare Competitor'}</button></form> <CompetitorComparisonPanel comparison={comparison} />
              <div className="report-grid">
                <motion.article className="panel" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
                  <div className="panel-heading"><h3>Core Web Vitals</h3><span>{latestScan.strategy}</span></div>
                  <div className="vitals-grid">
                    {Object.entries(latestScan.metrics).map(([metricName, metricValue]) => (
                      <div key={metricName}><span>{metricName.toUpperCase()}</span><strong>{metricValue}</strong></div>
                    ))}
                  </div>
                  <div className="crux-box">
                    <strong>Chrome UX Report — real users</strong>
                    <p>LCP: {latestScan.crux?.lcp || 'No field data'} · CLS: {latestScan.crux?.cls || 'No field data'} · INP: {latestScan.crux?.inp || 'No field data'}</p>
                  </div>
                  <div className="seo-box">
                    <strong>SEO checks</strong>
                    <ul>
                      <li className={latestScan.seo?.titlePresent ? 'pass' : 'fail'}>{latestScan.seo?.titlePresent ? <Check size={16} /> : <X size={16} />}Page title</li>
                      <li className={latestScan.seo?.metaDescriptionPresent ? 'pass' : 'fail'}>{latestScan.seo?.metaDescriptionPresent ? <Check size={16} /> : <X size={16} />}Meta description</li>
                      <li className={latestScan.seo?.imagesMissingAlt ? 'fail' : 'pass'}>{latestScan.seo?.imagesMissingAlt ? <X size={16} /> : <Check size={16} />}{latestScan.seo?.imagesMissingAlt || 0} images missing alt text</li>
                    </ul>
                  </div>
                </motion.article>
                <motion.article className="panel" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.08 }}>
                  <div className="panel-heading"><h3>AI action plan</h3><span>{latestScan.recommendationProvider || 'DF Optimize'}</span></div>
                  <div className="recommendation-list">
                    {(latestScan.recommendations || []).map((recommendation) => (
                      <motion.div key={`${recommendation.priority}-${recommendation.title}`} whileHover={{ x: 4 }}>
                        <span className="priority-number">{recommendation.priority}</span>
                        <div><strong>{recommendation.title}</strong><p>{recommendation.action}</p><small>{recommendation.impact} impact · {recommendation.effort} effort</small></div>
                      </motion.div>
                    ))}
                  </div>
                </motion.article>
              </div>
            </>
          ) : (
            <div className="empty-state"><CircleGauge size={38} /><h3>No scan report yet</h3><p>Sign in with the demo account, then run your first website scan.</p><button className="primary-button" type="button" onClick={() => setAuthOpen(true)}>Open demo workspace</button></div>
          )}
        </section>

        <section id="optimize" className="content-section optimize-section">
          <div className="section-heading">
            <div><span className="eyebrow">Automatic optimization</span><h2>Auto-selected safe fixes. Backup first, always.</h2></div>
            <button className="primary-button" type="button" onClick={handleOptimize} disabled={busyAction === 'optimize' || !latestScan || !optimizationAllowed || !selectedActions.length}>
              {busyAction === 'optimize' ? <LoaderCircle className="spin" size={19} /> : <Zap size={19} />}
              {busyAction === 'optimize' ? 'Preparing…' : latestScan && !optimizationAllowed ? '2. Optimize Now — WordPress only' : `2. Optimize Now (${selectedActions.length} fixes)`}
            </button>
          </div>
          <div className="action-grid">
            {optimizationActions.map((action, index) => {
              const actionSelected = selectedActions.includes(action.id);
              return (
                <motion.button
                  key={action.id} type="button" aria-pressed={actionSelected}
                  className={actionSelected ? 'action-card selected' : 'action-card'}
                  onClick={() => toggleAction(action.id)} disabled={Boolean(latestScan && !optimizationAllowed)}
                  initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.035 }}
                  whileHover={{ y: -4 }} whileTap={{ scale: 0.985 }}
                >
                  <span className="action-check">{actionSelected && <Check size={15} />}</span>
                  <span className="icon-box"><action.icon size={20} /></span>
                  <strong>{action.label}</strong><p>{action.description}</p>
                </motion.button>
              );
            })}
          </div>
          {latestScan && !optimizationAllowed
            ? <p className="safety-note"><ShieldCheck size={18} />This website is not built with WordPress, so optimization is blocked. You can still use the audit and SEO recommendations above.</p>
            : <p className="safety-note"><ShieldCheck size={18} />Optimization is available only for WordPress websites. Changes are applied only through the connected WordPress plugin; if it is not connected, DF Optimize prepares the plan and waits for connection.</p>}
        </section>

        <section className="content-section workspace-grid">
          <article className="panel">
            <div className="panel-heading"><h3>Connected websites</h3><span>{dashboardData.sites.length} total</span></div>
            <div className="site-list">
              {dashboardData.sites.map((site) => (
                <button key={site.id} type="button" className={selectedSite?.id === site.id ? 'site-row selected' : 'site-row'} onClick={() => { setSelectedSiteId(site.id); setScanUrl(site.url); }}>
                  <span className="site-avatar">{site.name.slice(0, 1).toUpperCase()}</span>
                  <span><strong>{site.name}</strong><small>{site.url}</small></span>
                  <span className={`status-pill ${site.connectionStatus}`}>{site.connectionStatus.replace('-', ' ')}</span>
                </button>
              ))}
              {!dashboardData.sites.length && <p className="muted">No websites yet. Add your first WordPress site below.</p>}
            </div>
            <form className="site-form" onSubmit={handleCreateSite}>
              <input required value={siteForm.name} onChange={(event) => setSiteForm({ ...siteForm, name: event.target.value })} placeholder="Website name" aria-label="Website name" />
              <input required type="url" value={siteForm.url} onChange={(event) => setSiteForm({ ...siteForm, url: event.target.value })} placeholder="https://example.com" aria-label="New website URL" />
              <button className="secondary-button" type="submit" disabled={busyAction === 'site'}>
                {busyAction === 'site' ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}Add website
              </button>
            </form>
          </article>

          <article id="history" className="panel">
            <div className="panel-heading"><h3>Before / after trend</h3><span>{previousScan ? `${dashboardData.summary.performanceChange >= 0 ? '+' : ''}${dashboardData.summary.performanceChange} points` : 'Awaiting rescan'}</span></div>
            <HistoryChart scans={dashboardData.scans} />
            <div className="job-list">
              {dashboardData.jobs.slice(0, 4).map((job) => (
                <div key={job.id} className="job-row">
                  <div><strong>{job.actions.length} optimization actions</strong><small>{job.result?.message || job.status}</small></div>
                  <span className={`status-pill ${job.status}`}>{job.status.replace('-', ' ')}</span>
                  {job.status === 'completed' && (
                    <button className="ghost-button small" type="button" onClick={() => handleRollback(job.id)} disabled={busyAction === `rollback-${job.id}`}>
                      <RotateCcw size={15} />Rollback
                    </button>
                  )}
                </div>
              ))}
              {!dashboardData.jobs.length && <p className="muted">Optimization jobs and rollback history will appear here.</p>}
            </div>
          </article>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand" href="#top"><span className="brand-mark"><Zap size={19} /></span><span>DF <strong>Optimize</strong></span></a>
        <p>Plugin + secure API + animated dashboard. Built for measurable WordPress performance.</p>
        <span>Free stack: PageSpeed · CrUX · Gemini · MongoDB Atlas</span>
      </footer>

      <AnimatePresence>
        {authOpen && <AuthPanel onAuthenticated={handleAuthenticated} onClose={() => setAuthOpen(false)} />}
      </AnimatePresence>
      <AnimatePresence>
        {notice && (
          <motion.div key={notice.id} className={`toast ${notice.type}`} initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} role="status">
            <span>{notice.message}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification"><X size={17} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
