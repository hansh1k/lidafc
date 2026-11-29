import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const BOOTSTRAPPED_ADMIN_EMAIL = 'feschaaa@gmail.com';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  const candidates = [
    path.resolve(__dirname, '../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(
          fs.readFileSync(filePath, 'utf-8')
        ) as FirebaseAppletConfig;
        if (parsed.projectId) return parsed.projectId;
      }
    } catch {
      // ignore and try next candidate
    }
  }
  return process.env.FIREBASE_PROJECT_ID || '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: {certs: Record<string, string>; expiresAt: number} | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, {
    signal: AbortSignal.timeout(6000),
  });
  if (!resp.ok) {
    throw new Error('Не удалось получить сертификаты проверки подписи Firebase.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedCerts = {certs, expiresAt: Date.now() + Math.min(ttlMs, 6 * 3600 * 1000)};
  return certs;
}

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export interface VerifiedAuthResult {
  ok: true;
  uid: string;
  email: string;
}

export interface AuthErrorResult {
  ok: false;
  status: number;
  error: string;
}

/**
 * Cryptographically verifies a Firebase ID Token (RS256) from Authorization: Bearer <token>
 * against Google's official public X.509 certificates and checks email verification.
 */
export async function verifyAdminBearerToken(
  authHeader: string | undefined
): Promise<VerifiedAuthResult | AuthErrorResult> {
  if (!FIREBASE_PROJECT_ID) {
    return {
      ok: false,
      status: 500,
      error: 'Конфигурация Firebase проекта не найдена на сервере.',
    };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Требуется авторизация администратора (отсутствует Bearer-токен).',
    };
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return {ok: false, status: 401, error: 'Некорректный формат токена авторизации.'};
  }

  let header: {alg?: string; kid?: string};
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf-8')) as typeof header;
    payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf-8')) as typeof payload;
  } catch {
    return {ok: false, status: 401, error: 'Не удалось декодировать токен.'};
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return {ok: false, status: 401, error: 'Неподдерживаемый алгоритм подписи токена.'};
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return {ok: false, status: 401, error: 'Токен истёк или выдан для другого проекта.'};
  }

  try {
    const certs = await getGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      return {ok: false, status: 401, error: 'Ключ подписи токена не найден.'};
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signature = base64UrlToBuffer(parts[2]);
    if (!verifier.verify(certPem, signature)) {
      return {ok: false, status: 401, error: 'Подпись токена недействительна.'};
    }
  } catch (err) {
    return {
      ok: false,
      status: 503,
      error:
        err instanceof Error
          ? err.message
          : 'Ошибка криптографической проверки токена.',
    };
  }

  if (!payload.email || payload.email_verified !== true) {
    return {
      ok: false,
      status: 403,
      error: 'Требуется подтверждённый email-адрес администратора.',
    };
  }

  // Verify admin privilege: bootstrapped admin or explicit allowlist via ADMIN_EMAILS env
  const extraAdmins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const emailLower = payload.email.toLowerCase();
  const isAllowedAdmin =
    emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
    extraAdmins.includes(emailLower);

  if (!isAllowedAdmin) {
    return {
      ok: false,
      status: 403,
      error: 'Недостаточно прав для принудительной серверной синхронизации.',
    };
  }

  return {ok: true, uid: payload.sub, email: payload.email};
}

// ── Sliding-Window In-Memory Rate Limiter & Sync Cooldown ──────────────

interface RateBucket {
  timestamps: number[];
}

const ipBuckets = new Map<string, RateBucket>();
const lastSyncByScope = new Map<string, number>();

export function checkIpRateLimit(
  ipKey: string,
  maxRequests: number,
  windowMs: number
): {allowed: boolean; retryAfterSec: number} {
  const now = Date.now();
  const bucket = ipBuckets.get(ipKey) ?? {timestamps: []};
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    ipBuckets.set(ipKey, bucket);
    return {allowed: false, retryAfterSec};
  }

  bucket.timestamps.push(now);
  ipBuckets.set(ipKey, bucket);

  // Periodic cleanup to keep memory bounded
  if (ipBuckets.size > 500) {
    for (const [k, v] of ipBuckets.entries()) {
      if (v.timestamps.every((ts) => now - ts >= windowMs)) {
        ipBuckets.delete(k);
      }
    }
  }
  return {allowed: true, retryAfterSec: 0};
}

export function checkForceSyncCooldown(
  scope: string,
  cooldownMs = 45_000
): {allowed: boolean; retryAfterSec: number} {
  const now = Date.now();
  const prev = lastSyncByScope.get(scope) ?? 0;
  if (now - prev < cooldownMs) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((cooldownMs - (now - prev)) / 1000)),
    };
  }
  lastSyncByScope.set(scope, now);
  return {allowed: true, retryAfterSec: 0};
}
