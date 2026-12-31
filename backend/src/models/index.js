'use strict';

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'user'], default: 'user' },
}, { timestamps: true });

const siteSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  url: { type: String, required: true, trim: true },
  platform: { type: String, default: 'WordPress' },
  connectionStatus: { type: String, enum: ['connected', 'not-connected', 'demo'], default: 'not-connected' },
  siteTokenHash: { type: String, select: false },
  inventory: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

const scanSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  siteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Site' },
  url: { type: String, required: true },
  strategy: { type: String, enum: ['mobile', 'desktop'], default: 'mobile' },
  source: { type: String, enum: ['pagespeed', 'demo'], default: 'demo' },
  scores: { type: mongoose.Schema.Types.Mixed, default: {} },
  metrics: { type: mongoose.Schema.Types.Mixed, default: {} },
  crux: { type: mongoose.Schema.Types.Mixed, default: {} },
  opportunities: { type: [mongoose.Schema.Types.Mixed], default: [] },
  seo: { type: mongoose.Schema.Types.Mixed, default: {} },
  isWordPress: { type: Boolean, default: false },
  platform: { type: String, default: 'Non-WordPress' },
  optimizationAllowed: { type: Boolean, default: false },
  recommendationProvider: { type: String, default: '' },
  estimatedOptimization: { type: mongoose.Schema.Types.Mixed, default: {} }, urduReport: { type: mongoose.Schema.Types.Mixed, default: {} }, fixPriority: { type: mongoose.Schema.Types.Mixed, default: {} }, imageWeight: { type: mongoose.Schema.Types.Mixed, default: {} },
  recommendations: { type: [mongoose.Schema.Types.Mixed], default: [] },
}, { timestamps: true });

const jobSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  siteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Site' },
  scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan' },
  status: { type: String, enum: ['queued', 'completed', 'needs-plugin', 'rollback-queued', 'rolled-back', 'failed'], default: 'queued' },
  actions: { type: [String], default: [] },
  result: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

module.exports = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Site: mongoose.models.Site || mongoose.model('Site', siteSchema),
  Scan: mongoose.models.Scan || mongoose.model('Scan', scanSchema),
  OptimizationJob: mongoose.models.OptimizationJob || mongoose.model('OptimizationJob', jobSchema),
};
