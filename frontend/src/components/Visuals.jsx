import { motion, useReducedMotion } from 'framer-motion';
import { scoreLabel } from '../lib/api';

export function ScoreGauge({ score = 0, label = 'Performance' }) {
  const reducedMotion = useReducedMotion();
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const progressOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  return (
    <div className="score-gauge" aria-label={`${label} score ${score}, ${scoreLabel(score)}`}>
      <svg viewBox="0 0 160 160" role="img">
        <circle className="gauge-track" cx="80" cy="80" r={radius} />
        <motion.circle
          className="gauge-progress"
          cx="80" cy="80" r={radius}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reducedMotion ? progressOffset : circumference }}
          animate={{ strokeDashoffset: progressOffset }}
          transition={{ duration: reducedMotion ? 0 : 1.15, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="gauge-copy"><strong>{score}</strong><span>{label}</span><small>{scoreLabel(score)}</small></div>
    </div>
  );
}

export function ScoreCard({ title, score, icon: IconComponent, delay = 0 }) {
  return (
    <motion.article
      className="score-card"
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, delay }}
      whileHover={{ y: -4 }}
    >
      <div className="score-card-heading"><span className="icon-box"><IconComponent size={19} /></span><span>{title}</span></div>
      <strong>{score}<small>/100</small></strong>
      <div className="score-bar"><motion.span initial={{ width: 0 }} whileInView={{ width: `${score}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay }} /></div>
      <p>{scoreLabel(score)}</p>
    </motion.article>
  );
}

export function HistoryChart({ scans = [] }) {
  const chartScans = [...scans].slice(0, 8).reverse();
  if (chartScans.length < 2) {
    return <div className="empty-chart">Run two scans to see the before-and-after performance trend.</div>;
  }
  const points = chartScans.map((scan, index) => {
    const xCoordinate = 24 + (index * 312) / (chartScans.length - 1);
    const yCoordinate = 132 - (scan.scores.performance / 100) * 104;
    return `${xCoordinate},${yCoordinate}`;
  }).join(' ');
  return (
    <svg className="history-chart" viewBox="0 0 360 160" role="img" aria-label="Performance score history chart">
      {[28, 62, 96, 132].map((yCoordinate) => <line key={yCoordinate} x1="24" x2="336" y1={yCoordinate} y2={yCoordinate} />)}
      <motion.polyline points={points} initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.1 }} />
      {chartScans.map((scan, index) => {
        const xCoordinate = 24 + (index * 312) / (chartScans.length - 1);
        const yCoordinate = 132 - (scan.scores.performance / 100) * 104;
        return <g key={scan.id}><circle cx={xCoordinate} cy={yCoordinate} r="5" /><text x={xCoordinate} y={yCoordinate - 12} textAnchor="middle">{scan.scores.performance}</text></g>;
      })}
    </svg>
  );
}

export function LoadingSkeleton() {
  return (
    <div className="skeleton-grid" aria-label="Loading dashboard">
      {[1, 2, 3, 4].map((itemNumber) => <div className="skeleton-card" key={itemNumber} />)}
    </div>
  );
}

export function UrduReportPanel({ report }) { if (!report) return null; return (<article className="urdu-panel"><h3>{report.title || 'Urdu AI Report'}</h3><ul>{(report.lines || []).map((line) => <li key={line}>{line}</li>)}</ul></article>); } export function ProofReportPanel({ scan, previousScan }) { if (!scan) return null; const categories = [['performance', 'Performance'], ['accessibility', 'Accessibility'], ['bestPractices', 'Best Practices'], ['seo', 'SEO']]; return (<article className="proof-panel"><h3>Proof Report</h3>{previousScan ? <div className="proof-rows">{categories.map(([key, label]) => { const before = previousScan.scores?.[key] ?? 0; const after = scan.scores?.[key] ?? 0; const difference = after - before; return (<div className="proof-row" key={key}><span>{label}</span><strong>Before {before} → After {after}</strong><span>{difference > 0 ? '+' : ''}{difference}</span></div>); })}</div> : <p>Awaiting rescan: run the same website again to see before and after proof scores.</p>}</article>); } export function CompetitorComparisonPanel({ comparison }) { if (!comparison) return null; const categories = [['performance', 'Performance'], ['accessibility', 'Accessibility'], ['bestPractices', 'Best Practices'], ['seo', 'SEO']]; return (<article className="competitor-panel"><h3>Competitor Comparison</h3><p>{comparison.summary}</p><p><strong>Winner:</strong> {comparison.winner}</p><div className="competitor-rows">{categories.map(([key, label]) => { const difference = comparison.differences?.[key] ?? 0; return (<div className="competitor-row" key={key}><span>{label}</span><strong>{comparison.primary?.scores?.[key] ?? 0} vs {comparison.competitor?.scores?.[key] ?? 0}</strong><span>Difference {difference > 0 ? '+' : ''}{difference}</span></div>); })}</div><p>{comparison.primary?.url} vs {comparison.competitor?.url}</p></article>); } export function FixPriorityPanel({ scan }) {
  const data = scan?.fixPriority || {};
  const fixes = Array.isArray(data.fixes) ? data.fixes : [];
  if (!fixes.length) return null;
  return (<article className="panel"><h3>{data.title || 'AI Fix Priority Score'}</h3><ul>{fixes.map((fix, index) => (<li key={String(fix.title || 'fix') + index}><strong>{fix.label || 'Later'}: {fix.title}</strong><span> {fix.priorityScore ?? 0}/100{fix.savings ? ' - ' + fix.savings : ''}</span></li>))}</ul></article>);
}
export function ImageWeightPanel({ scan }) {
  const data = scan?.imageWeight || {};
  const items = Array.isArray(data.items) ? data.items : [];
  if (!data.summary && !items.length) return null;
  return (<article className="panel"><h3>{data.title || 'Image Weight Finder'}</h3>{data.summary ? <p>{data.summary}</p> : null}<ul>{items.map((item, index) => (<li key={String(item.title || 'image') + index}><strong>{item.title}</strong>{item.savings ? <span> {item.savings}</span> : null}<p>{item.advice || 'Compress, resize and convert this image to WebP.'}</p></li>))}</ul></article>);
}
export function AuditImpactChart({ scan }) {
  const estimate = scan.estimatedOptimization || {};
  const currentScores = estimate.currentScores || scan.scores || {};
  const estimatedScores = estimate.estimatedScores || {
    performance: Math.min(96, Number(currentScores.performance || 0) + 12),
    accessibility: Math.min(98, Number(currentScores.accessibility || 0) + 3),
    bestPractices: Math.min(98, Number(currentScores.bestPractices || 0) + 2),
    seo: Math.min(98, Number(currentScores.seo || 0) + 4),
  };
  const scoreRows = [
    ['Performance', currentScores.performance, estimatedScores.performance],
    ['Accessibility', currentScores.accessibility, estimatedScores.accessibility],
    ['Best Practices', currentScores.bestPractices, estimatedScores.bestPractices],
    ['SEO', currentScores.seo, estimatedScores.seo],
  ];
  const metricRows = Object.entries(estimate.metrics || {}).map(([metricName, metricData]) => ({
    metricName: metricName === 'speedIndex' ? 'Speed Index' : metricName.toUpperCase(),
    ...metricData,
  }));
  const benefits = estimate.benefits || [
    'Performance and loading speed may improve after the recommended fixes.',
    'Rescan after optimization to measure the real improvement.',
  ];
  return (
    <motion.article className="panel impact-panel" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}>
      <div className="panel-heading">
        <h3>{scan.isWordPress ? 'Estimated benefit after optimization' : 'Potential benefit after fixing these issues'}</h3>
        <span>Graph estimate</span>
      </div>
      <div className="chart-legend"><span><i className="legend-current" />Current audit</span><span><i className="legend-estimated" />Estimated after fixes</span></div>
      <div className="impact-chart" role="img" aria-label="Current and estimated audit scores chart">
        {scoreRows.map(([scoreName, currentScore, estimatedScore]) => (
          <div className="impact-row" key={scoreName}>
            <div className="impact-row-heading"><strong>{scoreName}</strong><span>{currentScore} → {estimatedScore} <b>+{Math.max(0, estimatedScore - currentScore)}</b></span></div>
            <div className="impact-bars">
              <div className="impact-track"><motion.span className="impact-current" initial={{ width: 0 }} whileInView={{ width: `${currentScore}%` }} viewport={{ once: true }} transition={{ duration: 0.8 }} /></div>
              <div className="impact-track"><motion.span className="impact-estimated" initial={{ width: 0 }} whileInView={{ width: `${estimatedScore}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.12 }} /></div>
            </div>
          </div>
        ))}
      </div>
      {metricRows.length > 0 && (
        <div className="benefit-metrics">
          {metricRows.map((metricRow) => (
            <div key={metricRow.metricName}>
              <span>{metricRow.metricName}</span>
              <strong>{metricRow.current} → {metricRow.estimated}</strong>
              <small>{metricRow.improvementPercent}% faster/better estimated</small>
            </div>
          ))}
        </div>
      )}
      <div className="benefit-list">
        <strong>{scan.isWordPress ? 'If you optimize this WordPress website:' : 'If these issues are fixed:'}</strong>
        <ul>{benefits.map((benefitText) => <li key={benefitText}>{benefitText}</li>)}</ul>
        <small>{estimate.disclaimer || 'This is an estimate from the audit, not a guarantee. Rescan after fixes to measure the real result.'}</small>
      </div>
    </motion.article>
  );
}
