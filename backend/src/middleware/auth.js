'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const store = require('../store');
const { HttpError } = require('../utils/security');

function cookieOptions(httpOnly = true) {
  return {
    httpOnly,
    secure: config.isProduction,
    sameSite: config.cookieSameSite,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

function issueSession(response, userRecord) {
  const accessToken = jwt.sign(
    { subject: userRecord.id, email: userRecord.email, role: userRecord.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn, issuer: 'df-optimize', audience: 'df-optimize-web' },
  );
  const csrfToken = crypto.randomBytes(32).toString('hex');
  response.cookie('df_access_token', accessToken, cookieOptions(true));
  response.cookie('df_csrf_token', csrfToken, cookieOptions(false));
  return csrfToken;
}

function clearSession(response) {
  response.clearCookie('df_access_token', { ...cookieOptions(true), maxAge: undefined });
  response.clearCookie('df_csrf_token', { ...cookieOptions(false), maxAge: undefined });
}

async function requireAuthentication(request, response, next) {
  try {
    const accessToken = request.cookies?.df_access_token;
    if (!accessToken) throw new HttpError(401, 'Please sign in to continue.');
    const tokenPayload = jwt.verify(accessToken, config.jwtSecret, {
      issuer: 'df-optimize', audience: 'df-optimize-web',
    });
    const userRecord = await store.findUserById(tokenPayload.subject);
    if (!userRecord) throw new HttpError(401, 'Your session is no longer valid.');
    request.user = { id: userRecord.id, name: userRecord.name, email: userRecord.email, role: userRecord.role };
    next();
  } catch (error) {
    next(error instanceof HttpError ? error : new HttpError(401, 'Your session has expired. Please sign in again.'));
  }
}

function requireCsrfToken(request, response, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const cookieToken = request.cookies?.df_csrf_token || '';
  const headerToken = request.get('x-csrf-token') || '';
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  if (!cookieToken || cookieBuffer.length !== headerBuffer.length || !crypto.timingSafeEqual(cookieBuffer, headerBuffer)) {
    return next(new HttpError(403, 'Security token missing or invalid. Refresh the page and try again.'));
  }
  return next();
}

const idempotencyRecords = new Map();

function requireIdempotency(request, response, next) {
  const idempotencyKey = request.get('idempotency-key');
  if (!idempotencyKey || idempotencyKey.length < 12 || idempotencyKey.length > 100) {
    return next(new HttpError(400, 'A valid Idempotency-Key header is required for this action.'));
  }
  const recordKey = `${request.user.id}:${request.method}:${request.originalUrl}:${idempotencyKey}`;
  const existingRecord = idempotencyRecords.get(recordKey);
  if (existingRecord && existingRecord.expiresAt > Date.now()) {
    return response.status(existingRecord.statusCode).json(existingRecord.body);
  }
  const originalJson = response.json.bind(response);
  response.json = (body) => {
    if (response.statusCode < 500) {
      idempotencyRecords.set(recordKey, {
        statusCode: response.statusCode, body, expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      });
    }
    return originalJson(body);
  };
  return next();
}

module.exports = { issueSession, clearSession, requireAuthentication, requireCsrfToken, requireIdempotency };
