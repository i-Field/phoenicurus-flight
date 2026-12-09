import type { BirdSpecies } from './BirdCatalog.ts';

interface TelegramWebAppLike {
  ready?: () => void;
  expand?: () => void;
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      username?: string;
    };
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
  };
}

export interface CloudLeaderboardEntry {
  playerId: string;
  playerName: string;
  species: BirdSpecies;
  leaderPower: number;
  totalTaps: number;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppLike;
    };
  }
}

export class TelegramBridge {
  private readonly webApp: TelegramWebAppLike | null;
  private readonly apiBaseUrl: string;
  private lastCloudSyncMs = 0;

  constructor() {
    this.webApp =
      typeof window !== 'undefined' ? window.Telegram?.WebApp ?? null : null;
    const configuredBase =
      typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
        ? String(import.meta.env.VITE_API_BASE_URL).trim()
        : '';
    this.apiBaseUrl = configuredBase.replace(/\/+$/, '');

    if (this.webApp) {
      try {
        this.webApp.ready?.();
        this.webApp.expand?.();
      } catch {
        // Ignore non-Telegram browser wrappers
      }
    }
  }

  public isTelegramMiniApp(): boolean {
    return Boolean(this.webApp);
  }

  public getTelegramUser(): { id: string; displayName: string } | null {
    const user = this.webApp?.initDataUnsafe?.user;
    if (!user || !user.id) return null;
    const displayName = (user.first_name || user.username || 'Огненная Горихвостка').slice(0, 24);
    return { id: String(user.id), displayName };
  }

  public pulseHaptic(style: 'light' | 'medium' = 'light'): void {
    try {
      this.webApp?.HapticFeedback?.impactOccurred?.(style);
    } catch {
      // Optional Telegram haptic feedback
    }
  }

  public hasRemoteBackend(): boolean {
    return this.apiBaseUrl.length > 0;
  }

  public async syncScore(payload: {
    playerId: string;
    playerName: string;
    species: BirdSpecies;
    leaderPower: number;
    totalTaps: number;
    stars: number;
  }): Promise<void> {
    if (!this.apiBaseUrl) return;
    const now = performance.now();
    if (now - this.lastCloudSyncMs < 4500) return;
    this.lastCloudSyncMs = now;

    try {
      await fetch(`${this.apiBaseUrl}/api/score`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.webApp?.initData ? { 'X-Telegram-Init-Data': this.webApp.initData } : {}),
        },
        body: JSON.stringify(payload),
      });
    } catch {
      // Offline / static GitHub Pages fallback stays completely silent
    }
  }

  public async fetchLeaderboard(): Promise<CloudLeaderboardEntry[] | null> {
    if (!this.apiBaseUrl) return null;
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/leaderboard`, {
        method: 'GET',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { leaders?: CloudLeaderboardEntry[] };
      return Array.isArray(data.leaders) ? data.leaders : null;
    } catch {
      return null;
    }
  }
}
