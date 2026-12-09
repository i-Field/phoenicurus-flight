export interface D1PreparedStatementLike {
  bind(...values: unknown[]): {
    run(): Promise<unknown>;
    all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  };
}

export interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
}

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface AssetsFetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface WorkerEnv {
  ASSETS?: AssetsFetcherLike;
  DB?: D1DatabaseLike;
  CACHE?: KVNamespaceLike;
  BOT_TOKEN?: string;
  ADMIN_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  ADMIN_SECRET?: string;
  WEBAPP_URL?: string;
  BOT_USERNAME?: string;
}

const ALLOWED_SPECIES = new Set([
  'redstart',
  'sparrow',
  'tit',
  'robin',
  'blue_tit',
  'bullfinch',
  'goldfinch',
  'wagtail',
  'nuthatch',
  'waxwing',
  'swallow',
  'kingfisher',
  'starling',
  'magpie',
  'pigeon',
]);

const TELEGRAM_ORIGINS = new Set([
  'https://web.telegram.org',
  'https://webk.telegram.org',
  'https://weba.telegram.org',
  'https://k.web.telegram.org',
  'https://a.web.telegram.org',
  'https://z.web.telegram.org',
]);

const GUEST_ID_REGEX = /^guest_[a-zA-Z0-9_-]{6,48}$/;
const WEBHOOK_CACHE_KEY = 'tg:webhook:synced:v1';
const WEBHOOK_CACHE_TTL_SEC = 86_400; // 24h so free-tier KV stays well below daily limits
const INIT_DATA_MAX_AGE_SEC = 7 * 86_400;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const RATE_MAP_MAX_SIZE = 2000;

let schemaInitialized = false;
let lastWebhookSyncedUrl = '';
let lastWebhookSyncAtMs = 0;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Огненная Горихвостка';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24);
  return cleaned || 'Огненная Горихвостка';
}

function resolveWebAppUrl(configuredUrl: string | undefined, requestOrigin: string): string {
  const fallback = requestOrigin.startsWith('http://')
    ? requestOrigin
    : requestOrigin.replace(/\/+$/, '');
  if (!configuredUrl) return fallback;
  try {
    const parsed = new URL(configuredUrl.trim());
    const host = parsed.hostname.toLowerCase();
    // Ignore t.me links for WebApp origin (Telegram opens external HTTPS origins inside WebView)
    if (host === 't.me' || host === 'telegram.me' || parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallback;
  }
}

function resolveAllowedOrigin(request: Request, env: WorkerEnv, workerOrigin: string): string | null {
  const reqOrigin = request.headers.get('Origin');
  if (!reqOrigin) return workerOrigin;
  try {
    const parsed = new URL(reqOrigin);
    const origin = parsed.origin;
    if (origin === workerOrigin) return origin;
    if (TELEGRAM_ORIGINS.has(origin)) return origin;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return origin;
    const configuredOrigin = new URL(resolveWebAppUrl(env.WEBAPP_URL, workerOrigin)).origin;
    if (origin === configuredOrigin) return origin;
    return null;
  } catch {
    return null;
  }
}

function apiHeaders(allowedOrigin: string | null, isPublicRead = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Vary'] = 'Origin';
  } else if (isPublicRead) {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
  headers['Access-Control-Allow-Headers'] = 'Content-Type, X-Telegram-Init-Data, X-Admin-Secret';
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  allowedOrigin: string | null,
  isPublicRead = false
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: apiHeaders(allowedOrigin, isPublicRead),
  });
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > RATE_MAP_MAX_SIZE) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now || rateBuckets.size > RATE_MAP_MAX_SIZE * 0.8) {
        rateBuckets.delete(k);
      }
      if (rateBuckets.size <= RATE_MAP_MAX_SIZE * 0.75) break;
    }
  }
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

async function hmacSha256(keyBytes: BufferSource, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
}

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

interface VerifiedTelegramUser {
  id: string;
  displayName: string;
}

async function verifyTelegramInitData(
  initData: string | null,
  botToken: string | undefined
): Promise<VerifiedTelegramUser | null> {
  if (!initData || !botToken) return null;
  const trimmed = initData.trim();
  if (!trimmed || trimmed.length > 4096) return null;

  const params = new URLSearchParams(trimmed);
  const hash = params.get('hash');
  const authDateStr = params.get('auth_date');
  if (!hash || !authDateStr || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const authDate = Number(authDateStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > nowSec + 300 || nowSec - authDate > INIT_DATA_MAX_AGE_SEC) {
    return null;
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      pairs.push(`${key}=${value}`);
    }
  });
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = await hmacSha256(new TextEncoder().encode('WebAppData'), botToken);
  const signature = await hmacSha256(secretKey, dataCheckString);
  const expectedHex = bufferToHex(signature);

  if (!timingSafeEqualStr(expectedHex, hash.toLowerCase())) {
    return null;
  }

  const userJson = params.get('user');
  if (!userJson) return null;
  try {
    const userObj = JSON.parse(userJson) as {
      id?: number | string;
      first_name?: string;
      username?: string;
    };
    if (!userObj || !userObj.id) return null;
    const idStr = String(userObj.id).replace(/[^0-9]/g, '');
    if (!idStr) return null;
    const displayName = sanitizePlayerName(userObj.first_name || userObj.username || 'Огненная Горихвостка');
    return { id: idStr, displayName };
  } catch {
    return null;
  }
}

async function ensureD1Schema(db: D1DatabaseLike): Promise<void> {
  if (schemaInitialized) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS players (
        player_id TEXT PRIMARY KEY,
        player_name TEXT NOT NULL,
        species TEXT NOT NULL DEFAULT 'redstart',
        leader_power INTEGER NOT NULL DEFAULT 0,
        total_taps INTEGER NOT NULL DEFAULT 0,
        stars INTEGER NOT NULL DEFAULT 30,
        best_combo INTEGER NOT NULL DEFAULT 0,
        is_verified INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_players_leader_power
       ON players (leader_power DESC)`
    )
    .bind()
    .run();

  // Safe migration for tables created from the initial schema.sql
  try {
    await db
      .prepare(`ALTER TABLE players ADD COLUMN best_combo INTEGER NOT NULL DEFAULT 0`)
      .bind()
      .run();
  } catch {
    // Column already exists
  }
  try {
    await db
      .prepare(`ALTER TABLE players ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 0`)
      .bind()
      .run();
  } catch {
    // Column already exists
  }

  schemaInitialized = true;
}

async function callTelegramApi<T = unknown>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  return (await res.json()) as { ok: boolean; result?: T; description?: string };
}

async function resolveWebhookSecret(env: WorkerEnv, workerOrigin: string): Promise<string> {
  if (env.TELEGRAM_WEBHOOK_SECRET && env.TELEGRAM_WEBHOOK_SECRET.trim()) {
    return env.TELEGRAM_WEBHOOK_SECRET.trim();
  }
  if (!env.BOT_TOKEN) return '';
  const adminScope = (env.ADMIN_CHAT_ID || 'owner').trim();
  const digest = await hmacSha256(
    new TextEncoder().encode(env.BOT_TOKEN),
    `phoenicurus:tg-webhook:v1:${workerOrigin}:${adminScope}`
  );
  // 64-char hex is strictly valid for Telegram secret_token ([A-Za-z0-9_-]{1,256}) and never leaks BOT_TOKEN
  return bufferToHex(digest);
}

async function syncTelegramWebhook(
  env: WorkerEnv,
  workerOrigin: string,
  force = false
): Promise<{ synced: boolean; skipped?: boolean; reason?: string }> {
  if (!env.BOT_TOKEN) {
    return { synced: false, skipped: true, reason: 'BOT_TOKEN not configured' };
  }

  const webhookUrl = `${workerOrigin}/telegram-webhook`;
  const secretToken = await resolveWebhookSecret(env, workerOrigin);
  const fingerprint = bufferToHex(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${webhookUrl}|${secretToken}`))
  ).slice(0, 16);
  const cacheValue = `${webhookUrl}#${fingerprint}`;

  if (
    !force &&
    lastWebhookSyncedUrl === cacheValue &&
    Date.now() - lastWebhookSyncAtMs < WEBHOOK_CACHE_TTL_SEC * 1000
  ) {
    return { synced: true, skipped: true, reason: 'memory-cached' };
  }

  if (!force && env.CACHE) {
    try {
      const cached = await env.CACHE.get(WEBHOOK_CACHE_KEY);
      if (cached === cacheValue) {
        lastWebhookSyncedUrl = cacheValue;
        lastWebhookSyncAtMs = Date.now();
        return { synced: true, skipped: true, reason: 'cached' };
      }
    } catch {
      // Proceed to setWebhook
    }
  }

  try {
    const payload: Record<string, unknown> = {
      url: webhookUrl,
      allowed_updates: ['message'],
      secret_token: secretToken,
    };
    const resp = await callTelegramApi(env.BOT_TOKEN, 'setWebhook', payload);
    if (resp.ok) {
      lastWebhookSyncedUrl = cacheValue;
      lastWebhookSyncAtMs = Date.now();
      if (env.CACHE) {
        await env.CACHE.put(WEBHOOK_CACHE_KEY, cacheValue, {
          expirationTtl: WEBHOOK_CACHE_TTL_SEC,
        });
      }
    }
    return { synced: Boolean(resp.ok), reason: resp.ok ? 'updated' : resp.description };
  } catch {
    return { synced: false, reason: 'network_error' };
  }
}

async function sendTelegramStartMenu(
  env: WorkerEnv,
  chatId: number,
  chatType: string,
  workerOrigin: string
): Promise<void> {
  if (!env.BOT_TOKEN) return;
  const webAppUrl = resolveWebAppUrl(env.WEBAPP_URL, workerOrigin);
  const cleanBotUser = (env.BOT_USERNAME || '').replace(/^@/, '').trim();
  const isPrivate = chatType === 'private';

  // In groups/channels web_app buttons trigger BUTTON_TYPE_INVALID, so use t.me link there
  const button = isPrivate
    ? { text: 'Играть в «Полёт Горихвостки»', web_app: { url: webAppUrl } }
    : {
        text: 'Открыть «Полёт Горихвостки»',
        url: cleanBotUser ? `https://t.me/${cleanBotUser}?startapp=flight` : webAppUrl,
      };

  const text = [
    '<b>Полёт Горихвостки</b>',
    '3D-симулятор полёта над кварталом + тапалка в небе.',
    'Тапайте крыльями, открывайте 15 видов птиц, меняйте окрас и поднимайтесь в общий рейтинг!',
  ].join('\n\n');

  await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [[button]],
    },
  });
}

async function sendTelegramTopLeaders(
  env: WorkerEnv,
  chatId: number
): Promise<void> {
  if (!env.BOT_TOKEN) return;
  if (!env.DB) {
    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: 'База лидеров D1 ещё не подключена к Worker.',
    });
    return;
  }
  await ensureD1Schema(env.DB);
  const res = await env.DB.prepare(
    `SELECT player_name, leader_power, total_taps
     FROM players
     ORDER BY leader_power DESC
     LIMIT 5`
  )
    .bind()
    .all<{ player_name: string; leader_power: number; total_taps: number }>();

  const rows = res.results ?? [];
  const body =
    rows.length === 0
      ? 'Пока никто не попал в облачный рейтинг — станьте первым!'
      : rows
          .map(
            (r, i) =>
              `${i + 1}. <b>${escapeHtml(r.player_name)}</b> — ${Number(r.leader_power)} силы (${Number(r.total_taps)} тапов)`
          )
          .join('\n');

  await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text: `<b>Топ-5 пилотов квартала:</b>\n\n${body}`,
    parse_mode: 'HTML',
  });
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: ExecutionContextLike
  ): Promise<Response> {
    const url = new URL(request.url);
    const workerOrigin = url.origin;
    const allowedOrigin = resolveAllowedOrigin(request, env, workerOrigin);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      if (!allowedOrigin && request.headers.get('Origin')) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: apiHeaders(allowedOrigin),
      });
    }

    // 1. Health & Diagnostics (/api/health?checkTelegram=1)
    if (url.pathname === '/api/health' && request.method === 'GET') {
      if (env.BOT_TOKEN && ctx) {
        ctx.waitUntil(syncTelegramWebhook(env, workerOrigin, false));
      }
      let telegramInfo: Record<string, unknown> | undefined;
      if (url.searchParams.get('checkTelegram') === '1' && env.BOT_TOKEN) {
        try {
          const [me, wh] = await Promise.all([
            callTelegramApi<{ username?: string }>(env.BOT_TOKEN, 'getMe'),
            callTelegramApi<{ url?: string; pending_update_count?: number }>(
              env.BOT_TOKEN,
              'getWebhookInfo'
            ),
          ]);
          telegramInfo = {
            botOk: Boolean(me.ok),
            username: me.result?.username ?? null,
            webhookUrl: wh.result?.url ?? null,
            pendingUpdates: wh.result?.pending_update_count ?? 0,
          };
        } catch {
          telegramInfo = { botOk: false };
        }
      }
      return jsonResponse(
        {
          ok: true,
          service: 'phoenicurus-flight',
          dbBound: Boolean(env.DB),
          kvBound: Boolean(env.CACHE),
          botConfigured: Boolean(env.BOT_TOKEN),
          adminBound: Boolean(env.ADMIN_CHAT_ID),
          webhookSecretConfigured: Boolean(env.BOT_TOKEN),
          webappUrl: resolveWebAppUrl(env.WEBAPP_URL, workerOrigin),
          ...(telegramInfo ? { telegram: telegramInfo } : {}),
        },
        200,
        allowedOrigin,
        true
      );
    }

    // 2. Manual / One-Tap Webhook Setup (/setup)
    if (url.pathname === '/setup' && (request.method === 'GET' || request.method === 'POST')) {
      if (env.ADMIN_SECRET) {
        const provided =
          request.headers.get('X-Admin-Secret') || url.searchParams.get('secret') || '';
        if (!provided || !timingSafeEqualStr(provided, env.ADMIN_SECRET)) {
          return jsonResponse({ error: 'Forbidden' }, 403, allowedOrigin);
        }
      }
      const result = await syncTelegramWebhook(env, workerOrigin, true);
      if (env.DB) {
        await ensureD1Schema(env.DB);
      }
      return jsonResponse(
        {
          ok: result.synced,
          webhook: result,
          dbInitialized: Boolean(env.DB && schemaInitialized),
        },
        result.synced ? 200 : 500,
        allowedOrigin
      );
    }

    // 3. Telegram User Identity Verification (/api/me)
    if (url.pathname === '/api/me' && request.method === 'GET') {
      const initData = request.headers.get('X-Telegram-Init-Data');
      const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      if (verified) {
        return jsonResponse(
          {
            verified: true,
            playerId: `tg_${verified.id}`,
            displayName: verified.displayName,
          },
          200,
          allowedOrigin
        );
      }
      return jsonResponse(
        { verified: false, playerId: null, displayName: null },
        200,
        allowedOrigin
      );
    }

    // 4. Save / Update Player Tapper Score (/api/score)
    if (url.pathname === '/api/score' && request.method === 'POST') {
      if (request.headers.get('Origin') && !allowedOrigin) {
        return jsonResponse({ error: 'Forbidden origin' }, 403, null);
      }
      if (!env.DB) {
        return jsonResponse({ error: 'D1 database not bound yet' }, 503, allowedOrigin);
      }

      const rawText = await request.text();
      if (rawText.length > 8192) {
        return jsonResponse({ error: 'Payload too large' }, 413, allowedOrigin);
      }

      let body: Record<string, unknown>;
      try {
        body = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400, allowedOrigin);
      }

      const initData = request.headers.get('X-Telegram-Init-Data');
      const verifiedTg = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      const claimedPlayerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';

      // Enforce Telegram HMAC verification for any tg_* user ID
      if (claimedPlayerId.startsWith('tg_') && !verifiedTg) {
        return jsonResponse(
          { error: 'Unauthorized: valid X-Telegram-Init-Data required for Telegram profile' },
          401,
          allowedOrigin
        );
      }
      if (initData && env.BOT_TOKEN && !verifiedTg) {
        return jsonResponse({ error: 'Invalid Telegram initData signature' }, 401, allowedOrigin);
      }

      let playerId: string;
      let isVerified = 0;
      if (verifiedTg) {
        playerId = `tg_${verifiedTg.id}`;
        isVerified = 1;
      } else if (GUEST_ID_REGEX.test(claimedPlayerId)) {
        playerId = claimedPlayerId;
      } else {
        return jsonResponse({ error: 'Invalid guest playerId' }, 400, allowedOrigin);
      }

      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!checkRateLimit(`${clientIp}:${playerId}`)) {
        return jsonResponse({ error: 'Too many requests' }, 429, allowedOrigin);
      }

      const playerName = sanitizePlayerName(body.playerName);
      const speciesRaw = typeof body.species === 'string' ? body.species.trim() : 'redstart';
      const species = ALLOWED_SPECIES.has(speciesRaw) ? speciesRaw : 'redstart';

      const leaderPower = Math.max(
        0,
        Math.min(10_000_000, Math.floor(Number(body.leaderPower) || 0))
      );
      const totalTaps = Math.max(
        0,
        Math.min(5_000_000, Math.floor(Number(body.totalTaps) || 0))
      );
      const stars = Math.max(0, Math.min(10_000_000, Math.floor(Number(body.stars) || 0)));
      const bestCombo = Math.max(0, Math.min(10_000, Math.floor(Number(body.bestCombo) || 0)));

      await ensureD1Schema(env.DB);
      await env.DB.prepare(
        `INSERT INTO players (player_id, player_name, species, leader_power, total_taps, stars, best_combo, is_verified, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, datetime('now'))
         ON CONFLICT(player_id) DO UPDATE SET
           player_name = excluded.player_name,
           species = excluded.species,
           leader_power = MAX(players.leader_power, excluded.leader_power),
           total_taps = MAX(players.total_taps, excluded.total_taps),
           stars = excluded.stars,
           best_combo = MAX(players.best_combo, excluded.best_combo),
           is_verified = MAX(players.is_verified, excluded.is_verified),
           updated_at = datetime('now')`
      )
        .bind(playerId, playerName, species, leaderPower, totalTaps, stars, bestCombo, isVerified)
        .run();

      return jsonResponse({ ok: true, playerId, verified: Boolean(isVerified) }, 200, allowedOrigin);
    }

    // 5. Delete Verified Player Cloud Score (/api/score)
    if (url.pathname === '/api/score' && request.method === 'DELETE') {
      if (request.headers.get('Origin') && !allowedOrigin) {
        return jsonResponse({ error: 'Forbidden origin' }, 403, null);
      }
      const verifiedTg = await verifyTelegramInitData(
        request.headers.get('X-Telegram-Init-Data'),
        env.BOT_TOKEN
      );
      if (!verifiedTg) {
        return jsonResponse({ error: 'Unauthorized' }, 401, allowedOrigin);
      }
      if (!env.DB) {
        return jsonResponse({ ok: true }, 200, allowedOrigin);
      }
      await ensureD1Schema(env.DB);
      await env.DB.prepare(`DELETE FROM players WHERE player_id = ?1`)
        .bind(`tg_${verifiedTg.id}`)
        .run();
      return jsonResponse({ ok: true }, 200, allowedOrigin);
    }

    // 6. Leaderboard (/api/leaderboard)
    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      if (!env.DB) {
        return jsonResponse({ leaders: [], dbReady: false }, 200, allowedOrigin, true);
      }
      await ensureD1Schema(env.DB);
      const res = await env.DB.prepare(
        `SELECT
           player_id AS playerId,
           player_name AS playerName,
           species,
           leader_power AS leaderPower,
           total_taps AS totalTaps,
           is_verified AS isVerified
         FROM players
         ORDER BY leader_power DESC
         LIMIT 25`
      )
        .bind()
        .all<{
          playerId: string;
          playerName: string;
          species: string;
          leaderPower: number;
          totalTaps: number;
          isVerified?: number;
        }>();

      const leaders = (res.results ?? []).map((row) => ({
        playerId: row.playerId,
        playerName: row.playerName,
        species: ALLOWED_SPECIES.has(row.species) ? row.species : 'redstart',
        leaderPower: Number(row.leaderPower) || 0,
        totalTaps: Number(row.totalTaps) || 0,
        isVerified: Boolean(row.isVerified),
      }));

      return jsonResponse({ leaders, dbReady: true }, 200, allowedOrigin, true);
    }

    // 7. Telegram Bot Webhook (/telegram-webhook)
    if (url.pathname === '/telegram-webhook' && request.method === 'POST') {
      if (env.BOT_TOKEN) {
        const expectedSecret = await resolveWebhookSecret(env, workerOrigin);
        const headerSecret = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
        if (!expectedSecret || !headerSecret || !timingSafeEqualStr(headerSecret, expectedSecret)) {
          return jsonResponse({ error: 'Forbidden' }, 403, null);
        }
      }

      let update: {
        message?: {
          from?: { id?: number };
          chat?: { id?: number; type?: string };
          text?: string;
        };
      };
      try {
        update = (await request.json()) as typeof update;
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400, null);
      }

      const fromId = update.message?.from?.id;
      const chatId = update.message?.chat?.id;
      const chatType = update.message?.chat?.type || 'private';
      const text = (update.message?.text || '').trim();

      if (chatId && env.BOT_TOKEN) {
        if (
          text.startsWith('/stats') &&
          env.ADMIN_CHAT_ID &&
          fromId &&
          String(fromId) === env.ADMIN_CHAT_ID.trim()
        ) {
          if (env.DB) {
            await ensureD1Schema(env.DB);
            const countRes = await env.DB.prepare(
              `SELECT COUNT(*) AS cnt, SUM(total_taps) AS taps FROM players`
            )
              .bind()
              .all<{ cnt: number; taps: number }>();
            const row = countRes.results?.[0];
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: chatId,
              text: `<b>Статистика сервера:</b>\nИгроков в D1: ${Number(row?.cnt ?? 0)}\nВсего тапов: ${Number(row?.taps ?? 0)}`,
              parse_mode: 'HTML',
            });
          } else {
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: chatId,
              text: 'База D1 пока не подключена.',
            });
          }
        } else if (text.startsWith('/top')) {
          await sendTelegramTopLeaders(env, chatId);
        } else if (
          text.startsWith('/start') ||
          text.startsWith('/play') ||
          text.startsWith('/help')
        ) {
          await sendTelegramStartMenu(env, chatId, chatType, workerOrigin);
        }
      }
      return jsonResponse({ ok: true }, 200, null);
    }

    // Never fall through to SPA assets for unknown /api/* routes
    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not found' }, 404, allowedOrigin);
    }

    // Lazy background webhook sync (cached in KV for 24h so no 429 flood)
    if (env.BOT_TOKEN && (url.pathname === '/' || url.pathname === '/index.html') && ctx) {
      ctx.waitUntil(syncTelegramWebhook(env, workerOrigin, false));
    }

    // 8. Serve built Vite SPA static bundle from env.ASSETS
    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const headers = new Headers(assetResponse.headers);
        headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        headers.set('X-Content-Type-Options', 'nosniff');
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return assetResponse;
    }

    return jsonResponse({ status: 'ok', service: 'phoenicurus-flight' }, 200, allowedOrigin, true);
  },
};
