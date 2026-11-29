import {GoogleGenAI} from '@google/genai';

export type StandingZone = 'promotion' | 'playoff' | 'mid' | 'relegation';

export interface SyncedStandingRow {
  position: number;
  clubId: string;
  team: string;
  city: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zone: StandingZone;
  isLida: boolean;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface StandingsSyncPayload {
  seasonLabel: string;
  roundLabel: string;
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
  rows: SyncedStandingRow[];
}

export interface SyncedFixture {
  id: string;
  tournament: string;
  round: string;
  dateLabel: string;
  timeLabel: string;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  status: 'upcoming' | 'finished';
  homeScore?: number;
  awayScore?: number;
  note?: string;
  sortOrder: number;
}

export interface MatchCenterSyncPayload {
  lastSyncedIso: string;
  sourceNote: string;
  sources: GroundingSource[];
  nextMatch: {
    tournament: string;
    round: string;
    homeTeam: string;
    awayTeam: string;
    venue: string;
    dateLabel: string;
    timeLabel: string;
    kickoffIso?: string;
    status: 'upcoming' | 'finished';
    homeScore?: number;
    awayScore?: number;
    summaryNote?: string;
  };
  fixtures: SyncedFixture[];
}

const KNOWN_CLUBS: Array<{match: RegExp; clubId: string; city: string; isLida?: boolean}> = [
  {match: /лида|lida/i, clubId: 'lida', city: 'Лида', isLida: true},
  {match: /нива/i, clubId: 'niva', city: 'Долбизно'},
  {match: /слуцк/i, clubId: 'slutsk', city: 'Слуцк'},
  {match: /ска-1938|энергетик/i, clubId: 'ska-1938', city: 'Минск'},
  {match: /слоним/i, clubId: 'slonim', city: 'Слоним'},
  {match: /шахт[её]р/i, clubId: 'shakhtyor', city: 'Солигорск'},
  {match: /молодечн/i, clubId: 'molodechno', city: 'Молодечно'},
  {match: /волна/i, clubId: 'volna', city: 'Пинск'},
  {match: /бумпром/i, clubId: 'bumprom', city: 'Гомель'},
  {match: /островец/i, clubId: 'ostrovets', city: 'Островец'},
  {match: /юни/i, clubId: 'uni-minsk', city: 'Минск'},
  {match: /динамо.*2|динамо-2/i, clubId: 'dinamo-2', city: 'Минск'},
  {match: /сморгон/i, clubId: 'smorgon', city: 'Сморгонь'},
  {match: /минск.*2|минск-2/i, clubId: 'minsk-2', city: 'Минск'},
  {match: /орша/i, clubId: 'orsha', city: 'Орша'},
  {match: /осипович/i, clubId: 'osipovichi', city: 'Осиповичи'},
  {match: /гомель.*2|гомель-2/i, clubId: 'gomel-2', city: 'Гомель'},
  {match: /батэ.*2|батэ-2/i, clubId: 'bate-2', city: 'Борисов'},
  {match: /локомотив/i, clubId: 'lokomotiv', city: 'Гомель'},
  {match: /баранович/i, clubId: 'baranovichi', city: 'Барановичи'},
  {match: /белшин/i, clubId: 'belshina', city: 'Бобруйск'},
  {match: /днепр/i, clubId: 'dnepr', city: 'Могилёв'},
];

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function slugifyTeam(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) {
    if (TRANSLIT[ch] !== undefined) out += TRANSLIT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'club';
}

function clampInt(val: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function resolveZone(pos: number, totalRows: number): StandingZone {
  if (pos <= 2) return 'promotion';
  if (pos === 3) return 'playoff';
  if (totalRows >= 16 && pos >= totalRows - 1) return 'relegation';
  return 'mid';
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isGeminiSyncConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

let aiClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  if (!aiClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {'User-Agent': 'aistudio-build'},
      },
    });
  }
  return aiClient;
}

function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(raw)) {
    return new Error(
      'Недействительный ключ GEMINI_API_KEY. Проверьте ключ в Settings > Secrets.'
    );
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return new Error(
      'Превышен лимит запросов Google Search API (429). Попробуйте повторить позже.'
    );
  }
  return err instanceof Error ? err : new Error('Ошибка серверной синхронизации.');
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err ?? '');
      const transient = /500|502|503|504|ETIMEDOUT|ECONNRESET|fetch failed/i.test(msg);
      if (!transient || attempt === maxRetries) {
        throw formatGeminiError(err);
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw formatGeminiError(lastErr);
}

function extractGroundingSources(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{web?: {uri?: string; title?: string}}>;
    };
  }>;
}): GroundingSource[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const out: GroundingSource[] = [];
  for (const ch of chunks) {
    const uri = ch.web?.uri?.trim();
    if (!uri || !isSafeHttpUrl(uri) || seen.has(uri)) continue;
    seen.add(uri);
    const title = (ch.web?.title?.trim() || new URL(uri).hostname).slice(0, 80);
    out.push({title, url: uri.slice(0, 240)});
    if (out.length >= 6) break;
  }
  return out;
}

// ── Keyless Wikimedia Parser for Belarus First League Standings ────────

async function tryFetchWikimediaFirstLeagueStandings(): Promise<StandingsSyncPayload | null> {
  const pageTitle = encodeURIComponent(
    'Первая лига Белоруссии по футболу 2026'
  );
  const url = `https://ru.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=${pageTitle}`;
  try {
    const resp = await fetch(url, {
      headers: {'User-Agent': 'FCLidaPortal/1.0 (+https://fclida.by)'},
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      query?: {pages?: Array<{revisions?: Array<{slots?: {main?: {content?: string}}}>}>};
    };
    const wikitext = json.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content;
    if (!wikitext || wikitext.length < 300) return null;

    const teamMap = new Map<string, string>();
    for (const m of wikitext.matchAll(/\|name_([A-Za-zА-Яа-я0-9_-]+)\s*=\s*([^\n|]+)/g)) {
      const clean = m[2]
        .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/\{\{[^}]+\}\}/g, '')
        .replace(/''+/g, '')
        .trim();
      if (clean) teamMap.set(m[1].trim(), clean);
    }

    const rows: SyncedStandingRow[] = [];
    const teamOrderMatch = wikitext.match(/\|team(\d+)\s*=\s*([A-Za-zА-Яа-я0-9_-]+)/g);
    if (!teamOrderMatch || teamOrderMatch.length < 10) return null;

    const codes: Array<{pos: number; code: string}> = [];
    for (const entry of teamOrderMatch) {
      const m = entry.match(/\|team(\d+)\s*=\s*([A-Za-zА-Яа-я0-9_-]+)/);
      if (m) codes.push({pos: Number(m[1]), code: m[2].trim()});
    }
    codes.sort((a, b) => a.pos - b.pos);

    const getNum = (prefix: string, code: string): number => {
      const re = new RegExp(`\\|${prefix}_${code}\\s*=\\s*(\\d+)`);
      const m = wikitext.match(re);
      return m ? Number(m[1]) : 0;
    };

    for (const {pos, code} of codes) {
      const won = getNum('win', code);
      const drawn = getNum('draw', code);
      const lost = getNum('loss', code);
      const played = won + drawn + lost;
      const gf = getNum('gf', code);
      const ga = getNum('ga', code);
      const points = won * 3 + drawn;
      const rawName = teamMap.get(code) || code;
      const known = KNOWN_CLUBS.find((c) => c.match.test(rawName));
      rows.push({
        position: pos,
        clubId: known?.clubId ?? slugifyTeam(rawName),
        team: rawName.slice(0, 60),
        city: known?.city ?? 'Беларусь',
        played,
        won,
        drawn,
        lost,
        goalsFor: gf,
        goalsAgainst: ga,
        points,
        zone: resolveZone(pos, codes.length),
        isLida: Boolean(known?.isLida || /лида/i.test(rawName)),
      });
    }

    if (rows.length < 10 || !rows.some((r) => r.isLida)) return null;
    const maxPlayed = Math.max(...rows.map((r) => r.played));

    return {
      seasonLabel: 'Первая лига 2026',
      roundLabel: maxPlayed >= 34 ? 'Итоговая таблица (34 тура)' : `После ${maxPlayed} туров`,
      lastSyncedIso: new Date().toISOString(),
      sourceNote: 'Автообновление · Википедия / АБФФ (Первая лига Беларуси)',
      sources: [
        {
          title: 'Первая лига Беларуси по футболу 2026 — Википедия',
          url: 'https://ru.wikipedia.org/wiki/%D0%9F%D0%B5%D1%80%D0%B2%D0%B0%D1%8F_%D0%BB%D0%B8%D0%B3%D0%B0_%D0%91%D0%B5%D0%BB%D0%BE%D1%80%D1%83%D1%81%D1%81%D0%B8%D0%B8_%D0%BF%D0%BE_%D1%84%D1%83%D1%82%D0%B1%D0%BE%D0%BB%D1%83_2026',
        },
      ],
      rows,
    };
  } catch {
    return null;
  }
}

// ── Standings Sync Cache & Gemini Google Search Grounding ──────────────

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let cachedStandings: {data: StandingsSyncPayload; fetchedAt: number} | null = null;
let inflightStandings: Promise<StandingsSyncPayload> | null = null;

async function fetchStandingsInternal(): Promise<StandingsSyncPayload> {
  const wikiData = await tryFetchWikimediaFirstLeagueStandings();
  if (wikiData) {
    cachedStandings = {data: wikiData, fetchedAt: Date.now()};
    return wikiData;
  }

  const ai = getAIClient();
  if (!ai) {
    throw new Error(
      'Не удалось загрузить таблицу напрямую, а резервный GEMINI_API_KEY не настроен.'
    );
  }

  const prompt = `Найди через Google Search самую актуальную на сегодняшний день турнирную таблицу чемпионата Беларуси по футболу, в котором выступает ФК «Лида» (Первая лига Беларуси 2026 или Высшая лига, если уже стартовал новый сезон).
Верни СТРОГО валидный JSON-объект без пояснений:
{
  "seasonLabel": "Первая лига 2026",
  "roundLabel": "Итоги сезона (34 тура)",
  "rows": [
    {
      "position": 1,
      "team": "Название клуба на русском",
      "city": "Город",
      "played": 34,
      "won": 23,
      "drawn": 5,
      "lost": 6,
      "goalsFor": 86,
      "goalsAgainst": 39,
      "points": 74
    }
  ]
}
Все числа должны быть целыми, список отсортирован по месту, ФК «Лида» обязательно должна быть в таблице.`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: getGeminiModelName(),
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    })
  );

  const parsed = extractJsonObject(response.text ?? '');
  if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length < 8) {
    throw new Error('Не удалось распознать турнирную таблицу из ответа Google Search.');
  }

  const rawRows = parsed.rows.slice(0, 22) as Array<Record<string, unknown>>;
  const rows: SyncedStandingRow[] = rawRows.map((raw, idx) => {
    const team = String(raw.team ?? '').trim().slice(0, 60) || `Команда ${idx + 1}`;
    const known = KNOWN_CLUBS.find((c) => c.match.test(team));
    const position = clampInt(raw.position, 1, 24, idx + 1);
    const played = clampInt(raw.played, 0, 60, 0);
    const won = clampInt(raw.won, 0, 60, 0);
    const drawn = clampInt(raw.drawn, 0, 60, 0);
    const lost = clampInt(raw.lost, 0, 60, Math.max(0, played - won - drawn));
    const goalsFor = clampInt(raw.goalsFor, 0, 200, 0);
    const goalsAgainst = clampInt(raw.goalsAgainst, 0, 200, 0);
    const points = clampInt(raw.points, 0, 180, won * 3 + drawn);
    return {
      position,
      clubId: known?.clubId ?? slugifyTeam(team),
      team,
      city: String(raw.city ?? known?.city ?? 'Беларусь').trim().slice(0, 40),
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      points,
      zone: resolveZone(position, rawRows.length),
      isLida: Boolean(known?.isLida || /лида/i.test(team)),
    };
  });

  rows.sort((a, b) => a.position - b.position);

  const payload: StandingsSyncPayload = {
    seasonLabel: String(parsed.seasonLabel ?? 'Первая лига 2026').trim().slice(0, 80),
    roundLabel: String(parsed.roundLabel ?? 'Актуальное положение').trim().slice(0, 120),
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автообновление через Google Search (ФК «Лида»)',
    sources: extractGroundingSources(response),
    rows,
  };

  cachedStandings = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getStandingsSynced(forceFresh: boolean): Promise<StandingsSyncPayload> {
  if (
    !forceFresh &&
    cachedStandings &&
    Date.now() - cachedStandings.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedStandings.data;
  }
  if (!inflightStandings) {
    inflightStandings = fetchStandingsInternal().finally(() => {
      inflightStandings = null;
    });
  }
  return inflightStandings;
}

// ── Match Center Sync Cache & Gemini Google Search Grounding ───────────

let cachedMatchCenter: {data: MatchCenterSyncPayload; fetchedAt: number} | null = null;
let inflightMatchCenter: Promise<MatchCenterSyncPayload> | null = null;

async function fetchMatchCenterInternal(): Promise<MatchCenterSyncPayload> {
  const ai = getAIClient();
  if (!ai) {
    throw new Error('Не настроен GEMINI_API_KEY для автообновления матч-центра.');
  }

  const prompt = `Найди через Google Search последние сыгранные и ближайшие предстоящие официальные матчи белорусского футбольного клуба «Лида» (Первая лига Беларуси 2026 / Кубок Беларуси / Высшая лига).
Верни СТРОГО валидный JSON-объект без лишнего текста:
{
  "nextMatch": {
    "tournament": "Первая лига Беларуси 2026",
    "round": "34-й тур",
    "homeTeam": "Лида",
    "awayTeam": "Островец",
    "venue": "Стадион «Старт», Лида",
    "dateLabel": "22 ноября 2026",
    "timeLabel": "14:00",
    "status": "finished",
    "homeScore": 2,
    "awayScore": 1,
    "summaryNote": "Голы: Тымонюк (19'), Хвостович (68') · Серебро и выход в Высшую лигу"
  },
  "fixtures": [
    {
      "tournament": "Первая лига Беларуси 2026",
      "round": "34-й тур",
      "dateLabel": "22.11.2026",
      "timeLabel": "14:00",
      "homeTeam": "Лида",
      "awayTeam": "Островец",
      "venue": "Стадион «Старт», Лида",
      "status": "finished",
      "homeScore": 2,
      "awayScore": 1,
      "note": "Голы: Тымонюк, Хвостович"
    }
  ]
}
Верни до 10 самых актуальных матчей ФК «Лида» (последние сыгранные и ближайшие предстоящие, если есть).`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: getGeminiModelName(),
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    })
  );

  const parsed = extractJsonObject(response.text ?? '');
  if (!parsed || !parsed.nextMatch || !Array.isArray(parsed.fixtures)) {
    throw new Error('Не удалось распознать календарь матчей из ответа Google Search.');
  }

  const nm = parsed.nextMatch as Record<string, unknown>;
  const nmStatus = nm.status === 'upcoming' ? 'upcoming' : 'finished';

  const fixtures: SyncedFixture[] = (parsed.fixtures as Array<Record<string, unknown>>)
    .slice(0, 16)
    .map((f, idx) => {
      const st = f.status === 'upcoming' ? 'upcoming' : 'finished';
      const item: SyncedFixture = {
        id: `sync-fix-${idx + 1}`,
        tournament: String(f.tournament ?? 'Первая лига Беларуси').trim().slice(0, 120),
        round: String(f.round ?? `${idx + 1}-й тур`).trim().slice(0, 80),
        dateLabel: String(f.dateLabel ?? 'Дата уточняется').trim().slice(0, 60),
        timeLabel: String(f.timeLabel ?? '').trim().slice(0, 30),
        homeTeam: String(f.homeTeam ?? 'Лида').trim().slice(0, 80),
        awayTeam: String(f.awayTeam ?? 'Соперник').trim().slice(0, 80),
        venue: String(f.venue ?? 'Стадион «Старт», Лида').trim().slice(0, 140),
        status: st,
        note: String(f.note ?? '').trim().slice(0, 240),
        sortOrder: idx + 1,
      };
      if (st === 'finished') {
        item.homeScore = clampInt(f.homeScore, 0, 50, 0);
        item.awayScore = clampInt(f.awayScore, 0, 50, 0);
      }
      return item;
    });

  const payload: MatchCenterSyncPayload = {
    lastSyncedIso: new Date().toISOString(),
    sourceNote: 'Автообновление матч-центра через Google Search (ФК «Лида»)',
    sources: extractGroundingSources(response),
    nextMatch: {
      tournament: String(nm.tournament ?? 'Первая лига Беларуси 2026').trim().slice(0, 120),
      round: String(nm.round ?? 'Актуальный матч').trim().slice(0, 80),
      homeTeam: String(nm.homeTeam ?? 'Лида').trim().slice(0, 80),
      awayTeam: String(nm.awayTeam ?? 'Соперник').trim().slice(0, 80),
      venue: String(nm.venue ?? 'Стадион «Старт», Лида').trim().slice(0, 140),
      dateLabel: String(nm.dateLabel ?? 'Дата уточняется').trim().slice(0, 60),
      timeLabel: String(nm.timeLabel ?? '14:00').trim().slice(0, 40),
      kickoffIso: nm.kickoffIso ? String(nm.kickoffIso).slice(0, 40) : undefined,
      status: nmStatus,
      homeScore: nmStatus === 'finished' ? clampInt(nm.homeScore, 0, 50, 0) : undefined,
      awayScore: nmStatus === 'finished' ? clampInt(nm.awayScore, 0, 50, 0) : undefined,
      summaryNote: String(nm.summaryNote ?? '').trim().slice(0, 240),
    },
    fixtures,
  };

  cachedMatchCenter = {data: payload, fetchedAt: Date.now()};
  return payload;
}

export async function getMatchCenterSynced(
  forceFresh: boolean
): Promise<MatchCenterSyncPayload> {
  if (
    !forceFresh &&
    cachedMatchCenter &&
    Date.now() - cachedMatchCenter.fetchedAt < CACHE_TTL_MS
  ) {
    return cachedMatchCenter.data;
  }
  if (!inflightMatchCenter) {
    inflightMatchCenter = fetchMatchCenterInternal().finally(() => {
      inflightMatchCenter = null;
    });
  }
  return inflightMatchCenter;
}
