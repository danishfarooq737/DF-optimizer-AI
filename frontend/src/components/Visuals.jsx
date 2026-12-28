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
