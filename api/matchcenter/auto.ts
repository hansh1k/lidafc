import {getMatchCenterSynced} from '../../server/lidaSync.ts';

interface ServerlessRes {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => {json: (body: unknown) => void};
}

export default async function handler(
  req: {method?: string},
  res: ServerlessRes
): Promise<void> {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  if (req.method && req.method !== 'GET') {
    res.status(405).json({error: 'Метод не поддерживается.'});
    return;
  }
  try {
    const data = await getMatchCenterSynced(false);
    res.status(200).json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Ошибка синхронизации матч-центра.';
    res.status(503).json({error: msg});
  }
}
