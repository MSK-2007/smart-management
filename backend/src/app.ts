import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import apiRouter from './routes/index.js';
import { healthCheckHandler } from './routes/systemRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp(): Express {
  const app = express();

  // Trust single reverse-proxy hop (Vercel Edge) for accurate client IP in rate limiting
  app.set('trust proxy', 1);

  // 1. Security Headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: false, // Managed by reverse proxy/SPA in production
      crossOriginEmbedderPolicy: false,
    })
  );

  // 2. CORS configuration (allows explicit CORS_ORIGIN entries + same-origin Vercel deployments)
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  app.use((req, res, next) => {
    const host = req.headers.host;
    const sameOriginHttps = host ? `https://${host}` : null;
    const sameOriginHttp = host ? `http://${host}` : null;
    cors({
      origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
        if (
          !origin ||
          allowedOrigins.includes('*') ||
          allowedOrigins.includes(origin) ||
          (sameOriginHttps && origin === sameOriginHttps) ||
          (sameOriginHttp && origin === sameOriginHttp)
        ) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })(req, res, next);
  });

  // 3. Request Logging
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('combined'));
  }

  // 4. Rate Limiting
  const limiter = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'Too many requests from this IP. Please try again later.',
    },
  });
  app.use(limiter);

  // 5. Body Parsers
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // 6. Health & API Routes
  app.get('/api/health', healthCheckHandler);
  app.get(`${env.API_PREFIX}/health`, healthCheckHandler);
  app.use(env.API_PREFIX, apiRouter);

  // 7. 404 Handler
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: 'Endpoint not found',
    });
  });

  // 8. Global Error Handler
  app.use(errorHandler);

  return app;
}

export const app = createApp();
