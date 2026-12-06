const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');
const config = require('./config');

const authRoutes = require('./routes/authRoutes');
const caseRoutes = require('./routes/caseRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const evidenceRoutes = require('./routes/evidenceRoutes');
const timelineAuditRoutes = require('./routes/timelineAuditRoutes');
const documentRoutes = require('./routes/documentRoutes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"]
        }
      },
      frameguard: { action: 'deny' },
      noSniff: true,
      referrerPolicy: { policy: 'no-referrer' }
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'namma-evidence-api',
      aiProvider: config.aiProvider,
      llmProvider: config.llmProvider
    });
  });

  app.use('/api', authRoutes);
  app.use('/api', caseRoutes);
  app.use('/api', incidentRoutes);
  app.use('/api', evidenceRoutes);
  app.use('/api', timelineAuditRoutes);
  app.use('/api', documentRoutes);

  // Serve built frontend when SERVE_FRONTEND=true (e.g., single-container deployment)
  if (process.env.SERVE_FRONTEND === 'true') {
    const distDir = path.resolve(__dirname, '../../frontend/dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        return res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use((err, _req, res, _next) => {
    if (err && err.message === 'Not allowed by CORS') {
      return res.status(403).json({ error: 'CORS origin denied' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
