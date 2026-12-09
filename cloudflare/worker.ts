interface D1DatabaseLike {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
    };
  };
}

interface WorkerEnv {
  DB: D1DatabaseLike;
  BOT_TOKEN: string;
  WEBAPP_URL: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

async function sendTelegramStartMenu(
  botToken: string,
  chatId: number,
  webAppUrl: string
): Promise<void> {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: 'Привет! Это «Полёт Горихвостки» — вылетай в небо, тапай крыльями, открывай 15 птиц и становись лидером квартала!',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: 'Играть в «Полёт Горихвостки»',
              web_app: { url: webAppUrl },
            },
          ],
        ],
      },
    }),
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    // 1. Save / Update Player Tapper Score in Cloudflare D1
    if (url.pathname === '/api/score' && request.method === 'POST') {
      const body = (await request.json()) as {
        playerId?: string;
        playerName?: string;
        species?: string;
        leaderPower?: number;
        totalTaps?: number;
        stars?: number;
      };
      const playerId = String(body.playerId || '').slice(0, 64);
      const playerName = String(body.playerName || 'Горихвостка').slice(0, 24);
      const species = String(body.species || 'redstart').slice(0, 24);
      const leaderPower = Math.max(0, Math.floor(Number(body.leaderPower) || 0));
      const totalTaps = Math.max(0, Math.floor(Number(body.totalTaps) || 0));
      const stars = Math.max(0, Math.floor(Number(body.stars) || 0));

      if (!playerId) {
        return jsonResponse({ error: 'Missing playerId' }, 400);
      }

      await env.DB.prepare(
        `INSERT INTO players (player_id, player_name, species, leader_power, total_taps, stars, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))
         ON CONFLICT(player_id) DO UPDATE SET
           player_name = excluded.player_name,
           species = excluded.species,
           leader_power = MAX(players.leader_power, excluded.leader_power),
           total_taps = MAX(players.total_taps, excluded.total_taps),
           stars = excluded.stars,
           updated_at = datetime('now')`
      )
        .bind(playerId, playerName, species, leaderPower, totalTaps, stars)
        .run();

      return jsonResponse({ ok: true });
    }

    // 2. Fetch Top Leaders from Cloudflare D1
    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      const res = await env.DB.prepare(
        `SELECT
           player_id AS playerId,
           player_name AS playerName,
           species,
           leader_power AS leaderPower,
           total_taps AS totalTaps
         FROM players
         ORDER BY leader_power DESC
         LIMIT 25`
      ).bind().all();

      return jsonResponse({ leaders: res.results ?? [] });
    }

    // 3. Telegram Bot Webhook (/telegram-webhook)
    if (url.pathname === '/telegram-webhook' && request.method === 'POST') {
      const update = (await request.json()) as {
        message?: { chat?: { id?: number }; text?: string };
      };
      const chatId = update.message?.chat?.id;
      const text = update.message?.text || '';
      if (chatId && text.startsWith('/start') && env.BOT_TOKEN && env.WEBAPP_URL) {
        await sendTelegramStartMenu(env.BOT_TOKEN, chatId, env.WEBAPP_URL);
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ status: 'ok', service: 'sparrow-flight-api' });
  },
};
