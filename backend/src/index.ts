import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`🚀 Smart Queue 2.0 Backend running on port ${env.PORT} [${env.NODE_ENV}]`);
  console.log(`🔗 API Base: http://localhost:${env.PORT}${env.API_PREFIX}`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});
