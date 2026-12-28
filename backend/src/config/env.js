'use strict';

const dotenv = require('dotenv');

dotenv.config();

const productionEnvironment = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET || 'local-development-only-change-before-production-2026';

if (productionEnvironment && (jwtSecret.length < 32 || jwtSecret.includes('change-before-production'))) {
  throw new Error('JWT_SECRET must be a strong production secret of at least 32 characters.');
}

const corsOrigins = (process.env.CORS_ORIGINS || process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((originValue) => originValue.trim())
  .filter(Boolean);

if (productionEnvironment && corsOrigins.includes('*')) {
  throw new Error('Wildcard CORS origins are not allowed in production.');
}

module.exports = Object.freeze({
  nodeEnvironment: process.env.NODE_ENV || 'development',
  isProduction: productionEnvironment,
  port: Number(process.env.PORT || 5000),
  corsOrigins,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieSameSite: process.env.COOKIE_SAME_SITE || (productionEnvironment ? 'none' : 'lax'),
  pageSpeedApiKey: process.env.PAGESPEED_API_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  demoMode: String(process.env.DEMO_MODE || 'true').toLowerCase() === 'true',
});
