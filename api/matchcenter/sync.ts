import {
  checkForceSyncCooldown,
  verifyAdminBearerToken,
} from '../../server/authGuard.ts';
import {getMatchCenterSynced} from '../../server/lidaSync.ts';

interface ServerlessReq {
  method?: string;
  headers?: {authorization?: string};
}
interface ServerlessRes {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => {json: (body: unknown) => void};
}

export default async function handler(
  req: ServerlessReq,
  res: ServerlessRes
): Promise<void> {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Разрешён только POST-запрос с авторизацией.'});
    return;
  }
  const auth = await verifyAdminBearerToken(req.headers?.authorization);
  if (!auth.ok) {
    res.status(auth.status).json({error: auth.error});
    return;
  }
  const cooldown = checkForceSyncCooldown('matchcenter-sync', 45_000);
  if (!cooldown.allowed) {
    res.status(429).json({
      error: `Повторите синхронизацию через ${cooldown.retryAfterSec} сек.`,
    });
    return;
  }
  try {
    const data = await getMatchCenterSynced(true);
    res.status(200).json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
    res.status(503).json({error: msg});
  }
}
