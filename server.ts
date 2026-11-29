import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  checkForceSyncCooldown,
  checkIpRateLimit,
  verifyAdminBearerToken,
} from './server/authGuard.ts';
import {
  getMatchCenterSynced,
  getStandingsSynced,
  isGeminiSyncConfigured,
} from './server/lidaSync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '512kb'}));

  // Security headers (iframe-compatible: no X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true, googleSyncConfigured: isGeminiSyncConfigured()});
  });

  // Public cached standings read (rate-limited)
  app.get('/api/standings/auto', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`auto-standings:${getClientIp(req)}`, 30, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({error: 'Слишком много запросов. Повторите через минуту.'});
      return;
    }
    try {
      const data = await getStandingsSynced(false);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  });

  // Protected admin-only forced standings sync (POST only + verified Firebase Admin JWT + cooldown)
  app.post('/api/standings/sync', async (req: Request, res: Response) => {
    const auth = await verifyAdminBearerToken(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({error: auth.error});
      return;
    }
    const cooldown = checkForceSyncCooldown('standings-sync', 45_000);
    if (!cooldown.allowed) {
      res.setHeader('Retry-After', String(cooldown.retryAfterSec));
      res.status(429).json({
        error: `Синхронизация уже выполнялась недавно. Повторите через ${cooldown.retryAfterSec} сек.`,
      });
      return;
    }
    try {
      const data = await getStandingsSynced(true);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации таблицы.';
      res.status(503).json({error: msg});
    }
  });

  // Public cached match center read (rate-limited)
  app.get('/api/matchcenter/auto', async (req: Request, res: Response) => {
    const rate = checkIpRateLimit(`auto-mc:${getClientIp(req)}`, 30, 60_000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({error: 'Слишком много запросов. Повторите через минуту.'});
      return;
    }
    try {
      const data = await getMatchCenterSynced(false);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  });

  // Protected admin-only forced match center sync (POST only + verified Firebase Admin JWT + cooldown)
  app.post('/api/matchcenter/sync', async (req: Request, res: Response) => {
    const auth = await verifyAdminBearerToken(req.headers.authorization);
    if (!auth.ok) {
      res.status(auth.status).json({error: auth.error});
      return;
    }
    const cooldown = checkForceSyncCooldown('matchcenter-sync', 45_000);
    if (!cooldown.allowed) {
      res.setHeader('Retry-After', String(cooldown.retryAfterSec));
      res.status(429).json({
        error: `Синхронизация матч-центра уже выполнялась. Повторите через ${cooldown.retryAfterSec} сек.`,
      });
      return;
    }
    try {
      const data = await getMatchCenterSynced(true);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
      res.status(503).json({error: msg});
    }
  });

  // Reject any unmatched /api/* route with JSON
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({error: 'API-маршрут не найден.'});
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FC Lida portal server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
