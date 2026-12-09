import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ensureAdmin } from './bootstrap.ts';
import { resumeInterruptedRuns } from './engine/executor.ts';
import { startScheduler } from './engine/scheduler.ts';
import { api } from './routes/api.ts';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ limit: '2mb', type: 'text/*' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use('/api', api);

// Production: serve the built web app.
const dist = path.resolve(import.meta.dirname, '../../web/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

ensureAdmin();

const port = Number(process.env.PORT) || 8787;
const host = process.env.HOST || '127.0.0.1';
app.listen(port, host, () => {
  console.log(`⚡ Synapse API listening on http://${host}:${port}`);
  startScheduler();
  resumeInterruptedRuns();
});
