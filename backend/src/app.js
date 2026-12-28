'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const config = require('./config/env');
const apiRouter = require('./routes/api');
const { HttpError, removeMongoOperators } = require('./utils/security');

function createApplication() {
  const application = express();
  application.disable('x-powered-by');
  application.set('trust proxy', config.isProduction ? 1 : false);
  application.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));
  application.use(cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
      return callback(new HttpError(403, 'This origin is not allowed.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key'],
  }));
  application.use(express.json({ limit: '100kb' }));
  application.use(express.urlencoded({ extended: false, limit: '100kb' }));
  application.use(cookieParser());
  application.use((request, response, next) => {
    request.body = removeMongoOperators(request.body || {});
    request.sanitizedQuery = removeMongoOperators(request.query || {});
    next();
  });
  application.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please try again later.' },
  }));
  application.use('/api/v1', apiRouter);
  application.use((request, response) => {
    response.status(404).json({ success: false, message: 'The requested API route was not found.' });
  });
  application.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    const statusCode = error instanceof HttpError ? error.statusCode : 500;
    if (statusCode >= 500) console.error('[DF Optimize API]', error);
    return response.status(statusCode).json({
      success: false,
      message: error instanceof HttpError ? error.publicMessage : 'Something went wrong. Please try again.',
    });
  });
  return application;
}

module.exports = createApplication;
