import {isGeminiSyncConfigured} from '../server/lidaSync.ts';

interface ServerlessRes {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => {json: (body: unknown) => void};
}

export default function handler(_req: {method?: string}, res: ServerlessRes): void {
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
  res.status(200).json({ok: true, googleSyncConfigured: isGeminiSyncConfigured()});
}
