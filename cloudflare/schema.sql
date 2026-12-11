CREATE TABLE IF NOT EXISTS players (
  player_id TEXT PRIMARY KEY,
  player_name TEXT NOT NULL,
  species TEXT NOT NULL DEFAULT 'redstart',
  leader_power INTEGER NOT NULL DEFAULT 0,
  total_taps INTEGER NOT NULL DEFAULT 0,
  stars INTEGER NOT NULL DEFAULT 30,
  best_combo INTEGER NOT NULL DEFAULT 0,
  is_verified INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_players_leader_power
  ON players (leader_power DESC);

CREATE TABLE IF NOT EXISTS donations (
  charge_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  species TEXT NOT NULL DEFAULT 'redstart',
  stars_amount INTEGER NOT NULL,
  tier_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_donations_player
  ON donations (player_id, stars_amount DESC);
