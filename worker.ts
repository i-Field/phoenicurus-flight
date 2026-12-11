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
  'blue_tit',
  'robin',
  'goldfinch',
  'warbler',
  'finch',
  'great_tit',
  'bullfinch',
  'kingfisher',
  'swallow',
  'canary',
  'waxwing',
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
const WEBHOOK_CACHE_KEY = 'tg:webhook:synced:v2';
const WEBHOOK_CACHE_TTL_SEC = 86_400; // 24h so free-tier KV stays well below daily limits
const INIT_DATA_MAX_AGE_SEC = 7 * 86_400;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const RATE_MAP_MAX_SIZE = 2000;

interface DonationTierConfig {
  id: 'star_10' | 'star_50' | 'star_100' | 'star_250' | 'star_500';
  stars: number;
  bonusGameStars: number;
  title: string;
  description: string;
}

const DONATION_TIERS: readonly DonationTierConfig[] = [
  {
    id: 'star_10',
    stars: 10,
    bonusGameStars: 100,
    title: 'Зёрнышко поддержки (10 ★)',
    description: '10 Telegram Stars для развития «Полёта Горихвостки» + 100 ★ в игре',
  },
  {
    id: 'star_50',
    stars: 50,
    bonusGameStars: 550,
    title: 'Тёплое крыло (50 ★)',
    description: '50 Telegram Stars для сервера и новых птиц + 550 ★ в игре',
  },
  {
    id: 'star_100',
    stars: 100,
    bonusGameStars: 1200,
    title: 'Золотое перо (100 ★)',
    description: '100 Telegram Stars · место в Зале меценатов + 1200 ★ в игре',
  },
  {
    id: 'star_250',
    stars: 250,
    bonusGameStars: 3500,
    title: 'Хранитель квартала (250 ★)',
    description: '250 Telegram Stars · поддержка 3D-обновлений + 3500 ★ в игре',
  },
  {
    id: 'star_500',
    stars: 500,
    bonusGameStars: 8000,
    title: 'Король неба (500 ★)',
    description: '500 Telegram Stars · высший почёт мецената + 8000 ★ в игре',
  },
];

const DONATION_TIER_MAP = new Map<string, DonationTierConfig>(
  DONATION_TIERS.map((tier) => [tier.id, tier])
);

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

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS donations (
        charge_id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        player_name TEXT NOT NULL,
        species TEXT NOT NULL DEFAULT 'redstart',
        stars_amount INTEGER NOT NULL,
        tier_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .bind()
    .run();

  await db
    .prepare(
      `CREATE INDEX IF NOT EXISTS idx_donations_player
       ON donations (player_id, stars_amount DESC)`
    )
    .bind()
    .run();

  schemaInitialized = true;
}

async function buildSignedDonationPayload(
  botToken: string,
  tgUserId: string,
  tierId: string,
  species: string
): Promise<string> {
  const safeSpecies = ALLOWED_SPECIES.has(species) ? species : 'redstart';
  const randBytes = new Uint8Array(4);
  crypto.getRandomValues(randBytes);
  const nonce = bufferToHex(randBytes.buffer);
  const base = `d|${tgUserId}|${tierId}|${safeSpecies}|${nonce}`;
  const mac = bufferToHex(await hmacSha256(new TextEncoder().encode(botToken), base)).slice(0, 10);
  // Telegram invoice_payload limit is 128 bytes; base + mac is ~57 bytes
  return `${base}|${mac}`;
}

async function verifySignedDonationPayload(
  botToken: string | undefined,
  payload: string
): Promise<{ tgUserId: string; tierId: string; species: string } | null> {
  const parts = payload.split('|');
  if (parts.length !== 6 || parts[0] !== 'd') return null;
  const [, tgUserId, tierId, species, nonce, mac] = parts;
  if (
    !/^[0-9]{1,24}$/.test(tgUserId) ||
    !DONATION_TIER_MAP.has(tierId) ||
    !/^[0-9a-z]{4,16}$/i.test(nonce) ||
    !/^[0-9a-f]{10}$/i.test(mac)
  ) {
    return null;
  }
  if (!botToken) return null;
  const base = `d|${tgUserId}|${tierId}|${species}|${nonce}`;
  const expectedMac = bufferToHex(await hmacSha256(new TextEncoder().encode(botToken), base)).slice(
    0,
    10
  );
  if (!timingSafeEqualStr(mac.toLowerCase(), expectedMac)) return null;
  return {
    tgUserId,
    tierId,
    species: ALLOWED_SPECIES.has(species) ? species : 'redstart',
  };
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
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${webhookUrl}|${secretToken}|v2:stars-donate`)
    )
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
      allowed_updates: ['message', 'pre_checkout_query', 'callback_query'],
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
  const playButton = isPrivate
    ? { text: 'Играть в «Полёт Горихвостки»', web_app: { url: webAppUrl } }
    : {
        text: 'Открыть «Полёт Горихвостки»',
        url: cleanBotUser ? `https://t.me/${cleanBotUser}?startapp=flight` : webAppUrl,
      };

  const donateRow = isPrivate
    ? [{ text: 'Поддержать звёздами 🌟', callback_data: 'donate_menu' }]
    : [
        {
          text: 'Поддержать звёздами 🌟',
          url: cleanBotUser ? `https://t.me/${cleanBotUser}?start=donate` : webAppUrl,
        },
      ];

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
      inline_keyboard: [[playButton], donateRow],
    },
  });
}

async function sendTelegramDonateMenu(env: WorkerEnv, chatId: number): Promise<void> {
  if (!env.BOT_TOKEN) return;
  const rows = [
    [
      { text: '10 🌟 (+100 ★)', callback_data: 'donate_tier:star_10' },
      { text: '50 🌟 (+550 ★)', callback_data: 'donate_tier:star_50' },
    ],
    [
      { text: '100 🌟 (+1200 ★)', callback_data: 'donate_tier:star_100' },
      { text: '250 🌟 (+3500 ★)', callback_data: 'donate_tier:star_250' },
    ],
    [{ text: '500 🌟 · Король неба (+8000 ★)', callback_data: 'donate_tier:star_500' }],
  ];
  await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text: [
      '<b>Поддержать «Полёт Горихвостки» звёздами 🌟</b>',
      'Выберите сумму подарка в Telegram Stars. После оплаты вы получите тёплую благодарность, бонусные ★ в игре и почётное место в рейтинге меценатов!',
    ].join('\n\n'),
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: rows },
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

async function sendTelegramTopDonors(env: WorkerEnv, chatId: number): Promise<void> {
  if (!env.BOT_TOKEN) return;
  if (!env.DB) {
    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: 'База D1 ещё не подключена к Worker.',
    });
    return;
  }
  await ensureD1Schema(env.DB);
  const res = await env.DB.prepare(
    `SELECT player_name, SUM(stars_amount) AS total_stars, COUNT(*) AS gifts
     FROM donations
     GROUP BY player_id
     ORDER BY total_stars DESC, MAX(created_at) ASC
     LIMIT 10`
  )
    .bind()
    .all<{ player_name: string; total_stars: number; gifts: number }>();

  const rows = res.results ?? [];
  const body =
    rows.length === 0
      ? 'Список меценатов пока открыт — станьте первым, кто поддержит игру звёздами 🌟!'
      : rows
          .map(
            (r, i) =>
              `${i + 1}. <b>${escapeHtml(r.player_name)}</b> — ${Number(r.total_stars)} 🌟`
          )
          .join('\n');

  await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
    chat_id: chatId,
    text: `<b>Зал меценатов (звёзды 🌟):</b>\n\n${body}`,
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

    // 6b. Create Telegram Stars Donation Invoice (/api/donate/invoice)
    if (url.pathname === '/api/donate/invoice' && request.method === 'POST') {
      if (request.headers.get('Origin') && !allowedOrigin) {
        return jsonResponse({ error: 'Forbidden origin' }, 403, null);
      }
      if (!env.BOT_TOKEN) {
        return jsonResponse({ error: 'Bot token not configured' }, 503, allowedOrigin);
      }
      const initData = request.headers.get('X-Telegram-Init-Data');
      const verifiedTg = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      if (!verifiedTg) {
        return jsonResponse(
          { error: 'Telegram authorization required for Stars invoice' },
          401,
          allowedOrigin
        );
      }

      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!checkRateLimit(`donate:${clientIp}:${verifiedTg.id}`)) {
        return jsonResponse({ error: 'Too many requests' }, 429, allowedOrigin);
      }

      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400, allowedOrigin);
      }

      const tierId = typeof body.tierId === 'string' ? body.tierId.trim() : '';
      const tier = DONATION_TIER_MAP.get(tierId);
      if (!tier) {
        return jsonResponse({ error: 'Invalid donation tier' }, 400, allowedOrigin);
      }

      const speciesRaw = typeof body.species === 'string' ? body.species.trim() : 'redstart';
      const species = ALLOWED_SPECIES.has(speciesRaw) ? speciesRaw : 'redstart';
      const payload = await buildSignedDonationPayload(env.BOT_TOKEN, verifiedTg.id, tier.id, species);

      const invoiceRes = await callTelegramApi<string>(env.BOT_TOKEN, 'createInvoiceLink', {
        title: tier.title,
        description: tier.description,
        payload,
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: tier.title, amount: tier.stars }],
      });

      if (!invoiceRes.ok || !invoiceRes.result) {
        return jsonResponse(
          { error: invoiceRes.description || 'Failed to create Stars invoice' },
          502,
          allowedOrigin
        );
      }

      return jsonResponse(
        {
          ok: true,
          invoiceUrl: invoiceRes.result,
          tierId: tier.id,
          starsAmount: tier.stars,
          bonusGameStars: tier.bonusGameStars,
        },
        200,
        allowedOrigin
      );
    }

    // 6c. Telegram Stars Donors Leaderboard (/api/donors)
    if (url.pathname === '/api/donors' && request.method === 'GET') {
      const botUsername = (env.BOT_USERNAME || '').replace(/^@/, '').trim();
      if (!env.DB) {
        return jsonResponse(
          { donors: [], totalStarsDonated: 0, dbReady: false, botUsername },
          200,
          allowedOrigin,
          true
        );
      }
      await ensureD1Schema(env.DB);
      const [listRes, sumRes] = await Promise.all([
        env.DB.prepare(
          `SELECT
             player_id AS playerId,
             MAX(player_name) AS playerName,
             MAX(species) AS species,
             SUM(stars_amount) AS totalStars,
             COUNT(*) AS donationCount,
             MAX(created_at) AS lastDonatedAt
           FROM donations
           GROUP BY player_id
           ORDER BY totalStars DESC, lastDonatedAt ASC
           LIMIT 25`
        )
          .bind()
          .all<{
            playerId: string;
            playerName: string;
            species: string;
            totalStars: number;
            donationCount: number;
            lastDonatedAt: string;
          }>(),
        env.DB.prepare(`SELECT COALESCE(SUM(stars_amount), 0) AS grandTotal FROM donations`)
          .bind()
          .all<{ grandTotal: number }>(),
      ]);

      const donors = (listRes.results ?? []).map((row) => ({
        playerId: row.playerId,
        playerName: row.playerName,
        species: ALLOWED_SPECIES.has(row.species) ? row.species : 'redstart',
        totalStars: Number(row.totalStars) || 0,
        donationCount: Number(row.donationCount) || 1,
        lastDonatedAt: row.lastDonatedAt,
      }));
      const totalStarsDonated = Number(sumRes.results?.[0]?.grandTotal ?? 0) || 0;

      return jsonResponse(
        { donors, totalStarsDonated, dbReady: true, botUsername },
        200,
        allowedOrigin,
        true
      );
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
        pre_checkout_query?: {
          id: string;
          from?: { id?: number; first_name?: string; username?: string };
          currency?: string;
          total_amount?: number;
          invoice_payload?: string;
        };
        callback_query?: {
          id: string;
          from?: { id?: number; first_name?: string; username?: string };
          message?: { chat?: { id?: number; type?: string } };
          data?: string;
        };
        message?: {
          from?: { id?: number; first_name?: string; username?: string };
          chat?: { id?: number; type?: string };
          text?: string;
          successful_payment?: {
            currency?: string;
            total_amount?: number;
            invoice_payload?: string;
            telegram_payment_charge_id?: string;
          };
        };
      };
      try {
        update = (await request.json()) as typeof update;
      } catch {
        return jsonResponse({ error: 'Invalid JSON' }, 400, null);
      }

      // 7a. Pre-Checkout Approval for Telegram Stars
      if (update.pre_checkout_query && env.BOT_TOKEN) {
        const pcq = update.pre_checkout_query;
        const parsed = await verifySignedDonationPayload(
          env.BOT_TOKEN,
          pcq.invoice_payload || ''
        );
        const tier = parsed ? DONATION_TIER_MAP.get(parsed.tierId) : undefined;
        const valid =
          pcq.currency === 'XTR' &&
          Boolean(parsed) &&
          Boolean(tier) &&
          Number(pcq.total_amount) === tier?.stars &&
          (!pcq.from?.id || String(pcq.from.id) === parsed?.tgUserId);

        await callTelegramApi(env.BOT_TOKEN, 'answerPreCheckoutQuery', {
          pre_checkout_query_id: pcq.id,
          ok: valid,
          ...(valid ? {} : { error_message: 'Некорректные параметры счёта Telegram Stars.' }),
        });
        return jsonResponse({ ok: true }, 200, null);
      }

      // 7b. Inline Button Callback (Donate Menu & Tier Invoice in Chat)
      if (update.callback_query && env.BOT_TOKEN) {
        const cq = update.callback_query;
        const data = (cq.data || '').trim();
        const chatId = cq.message?.chat?.id;
        const fromId = cq.from?.id;

        if (data === 'donate_menu' && chatId) {
          await callTelegramApi(env.BOT_TOKEN, 'answerCallbackQuery', {
            callback_query_id: cq.id,
          });
          await sendTelegramDonateMenu(env, chatId);
        } else if (data.startsWith('donate_tier:') && chatId && fromId) {
          const tierId = data.slice('donate_tier:'.length);
          const tier = DONATION_TIER_MAP.get(tierId);
          await callTelegramApi(env.BOT_TOKEN, 'answerCallbackQuery', {
            callback_query_id: cq.id,
          });
          if (tier) {
            const payload = await buildSignedDonationPayload(
              env.BOT_TOKEN,
              String(fromId),
              tier.id,
              'redstart'
            );
            await callTelegramApi(env.BOT_TOKEN, 'sendInvoice', {
              chat_id: chatId,
              title: tier.title,
              description: tier.description,
              payload,
              provider_token: '',
              currency: 'XTR',
              prices: [{ label: tier.title, amount: tier.stars }],
            });
          }
        } else {
          await callTelegramApi(env.BOT_TOKEN, 'answerCallbackQuery', {
            callback_query_id: cq.id,
          });
        }
        return jsonResponse({ ok: true }, 200, null);
      }

      // 7c. Successful Telegram Stars Payment Recording & Thank-You Message
      if (update.message?.successful_payment && env.BOT_TOKEN) {
        const msg = update.message;
        const sp = msg.successful_payment!;
        const fromUser = msg.from;
        const chatId = msg.chat?.id;
        const parsed = await verifySignedDonationPayload(
          env.BOT_TOKEN,
          sp.invoice_payload || ''
        );

        const tier = parsed ? DONATION_TIER_MAP.get(parsed.tierId) : undefined;
        const payerMatches =
          !fromUser?.id || (parsed ? String(fromUser.id) === parsed.tgUserId : false);

        if (
          sp.currency === 'XTR' &&
          parsed &&
          tier &&
          payerMatches &&
          Number(sp.total_amount) === tier.stars &&
          sp.telegram_payment_charge_id
        ) {
          const starsAmount = tier.stars;
          const playerId = `tg_${parsed.tgUserId}`;
          const donorName = sanitizePlayerName(
            fromUser?.first_name || fromUser?.username || 'Щедрый Пилот'
          );
          const chargeId = sp.telegram_payment_charge_id.slice(0, 128);

          if (env.DB) {
            await ensureD1Schema(env.DB);
            await env.DB.prepare(
              `INSERT OR IGNORE INTO donations
               (charge_id, player_id, player_name, species, stars_amount, tier_id, created_at)
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))`
            )
              .bind(chargeId, playerId, donorName, parsed.species, starsAmount, parsed.tierId)
              .run();
          }

          if (chatId) {
            const webAppUrl = resolveWebAppUrl(env.WEBAPP_URL, workerOrigin);
            const donorsWebAppUrl = webAppUrl.includes('?')
              ? `${webAppUrl}&tab=donors`
              : `${webAppUrl}?tab=donors`;
            const cleanBotUser = (env.BOT_USERNAME || '').replace(/^@/, '').trim();
            const isPrivate = msg.chat?.type === 'private';
            const openBtn = isPrivate
              ? { text: 'Открыть рейтинг меценатов 🌟', web_app: { url: donorsWebAppUrl } }
              : {
                  text: 'Открыть игру',
                  url: cleanBotUser ? `https://t.me/${cleanBotUser}?startapp=donors` : webAppUrl,
                };
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: chatId,
              text: [
                `<b>Спасибо за поддержку, ${escapeHtml(donorName)}! 🌟</b>`,
                `Ваш подарок в <b>${starsAmount} 🌟 Telegram Stars</b> записан в Зал меценатов «Полёта Горихвостки».`,
                'Мы искренне ценим вклад в развитие игры и новых птиц!',
              ].join('\n\n'),
              parse_mode: 'HTML',
              reply_markup: { inline_keyboard: [[openBtn]] },
            });
          }

          if (env.ADMIN_CHAT_ID && String(chatId ?? '') !== env.ADMIN_CHAT_ID.trim()) {
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: env.ADMIN_CHAT_ID.trim(),
              text: `🌟 Новый донат: <b>${escapeHtml(donorName)}</b> подарил(а) <b>${starsAmount} 🌟</b>`,
              parse_mode: 'HTML',
            });
          }
        }
        return jsonResponse({ ok: true }, 200, null);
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
            const [countRes, donRes] = await Promise.all([
              env.DB.prepare(`SELECT COUNT(*) AS cnt, SUM(total_taps) AS taps FROM players`)
                .bind()
                .all<{ cnt: number; taps: number }>(),
              env.DB.prepare(
                `SELECT COUNT(*) AS cnt, COALESCE(SUM(stars_amount), 0) AS stars FROM donations`
              )
                .bind()
                .all<{ cnt: number; stars: number }>(),
            ]);
            const row = countRes.results?.[0];
            const dRow = donRes.results?.[0];
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: chatId,
              text: `<b>Статистика сервера:</b>\nИгроков в D1: ${Number(row?.cnt ?? 0)}\nВсего тапов: ${Number(row?.taps ?? 0)}\nДонатов Stars: ${Number(dRow?.cnt ?? 0)} (${Number(dRow?.stars ?? 0)} 🌟)`,
              parse_mode: 'HTML',
            });
          } else {
            await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: chatId,
              text: 'База D1 пока не подключена.',
            });
          }
        } else if (text.startsWith('/donors')) {
          await sendTelegramTopDonors(env, chatId);
        } else if (text.startsWith('/donate') || text === '/start donate') {
          await sendTelegramDonateMenu(env, chatId);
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
