import type { BirdSpecies } from './BirdCatalog.ts';

interface TelegramBackButtonLike {
  show?: () => void;
  hide?: () => void;
  onClick?: (cb: () => void) => void;
  offClick?: (cb: () => void) => void;
}

interface TelegramWebAppLike {
  ready?: () => void;
  expand?: () => void;
  initData?: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id?: number;
      first_name?: string;
      username?: string;
    };
  };
  BackButton?: TelegramBackButtonLike;
  openInvoice?: (
    url: string,
    callback?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void
  ) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

export type DonationTierId = 'star_10' | 'star_50' | 'star_100' | 'star_250' | 'star_500';

export interface DonationTierOption {
  id: DonationTierId;
  stars: number;
  bonusGameStars: number;
  i18nKey: 'tier10Name' | 'tier50Name' | 'tier100Name' | 'tier250Name' | 'tier500Name';
}

export const DONATION_TIER_OPTIONS: readonly DonationTierOption[] = [
  { id: 'star_10', stars: 10, bonusGameStars: 100, i18nKey: 'tier10Name' },
  { id: 'star_50', stars: 50, bonusGameStars: 550, i18nKey: 'tier50Name' },
  { id: 'star_100', stars: 100, bonusGameStars: 1200, i18nKey: 'tier100Name' },
  { id: 'star_250', stars: 250, bonusGameStars: 3500, i18nKey: 'tier250Name' },
  { id: 'star_500', stars: 500, bonusGameStars: 8000, i18nKey: 'tier500Name' },
];

export interface CloudLeaderboardEntry {
  playerId: string;
  playerName: string;
  species: BirdSpecies;
  leaderPower: number;
  totalTaps: number;
  isVerified?: boolean;
}

export interface CloudDonorEntry {
  playerId: string;
  playerName: string;
  species: BirdSpecies;
  totalStars: number;
  donationCount: number;
  lastDonatedAt?: string;
}

export interface DonorsLeaderboardResponse {
  donors: CloudDonorEntry[];
  totalStarsDonated: number;
  dbReady: boolean;
  botUsername?: string;
}

export interface StarsDonationOutcome {
  status: 'paid' | 'cancelled' | 'failed' | 'pending' | 'unavailable';
  starsAmount: number;
  bonusGameStars: number;
  errorMessage?: string;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppLike;
    };
  }
}

const GUEST_STORAGE_KEY = 'phoenicurus_guest_id_v1';

function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{6,48}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `guest_${randomPart}`;
    window.localStorage.setItem(GUEST_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 14)}`;
  }
}

function resolveApiBase(): string {
  const configuredBase =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).trim()
      : '';
  if (configuredBase) {
    return configuredBase.replace(/\/+$/, '');
  }
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.toLowerCase();
  // Pure static hosts (GitHub Pages, AI Studio preview, local Vite dev) do not serve /api/* unless VITE_API_BASE_URL is set
  if (
    host.endsWith('.github.io') ||
    host.endsWith('.run.app') ||
    host === 'localhost' ||
    host === '127.0.0.1'
  ) {
    return '';
  }
  // Unified Cloudflare Worker serves both dist/ assets and /api/* on the same origin
  return window.location.origin;
}

export class TelegramBridge {
  private readonly webApp: TelegramWebAppLike | null;
  private readonly apiBaseUrl: string;
  private readonly guestId: string;
  private verifiedUser: { id: string; playerId: string; displayName: string } | null = null;
  private lastCloudSyncMs = 0;
  private activeBackHandler: (() => void) | null = null;

  constructor() {
    this.webApp =
      typeof window !== 'undefined' ? (window.Telegram?.WebApp ?? null) : null;
    this.apiBaseUrl = resolveApiBase();
    this.guestId = typeof window !== 'undefined' ? getOrCreateGuestId() : 'guest_default01';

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
    return Boolean(this.webApp && (this.webApp.initData || this.webApp.initDataUnsafe?.user?.id));
  }

  public getTelegramDisplayHint(): string | null {
    const user = this.webApp?.initDataUnsafe?.user;
    if (!user) return null;
    const raw = (user.first_name || user.username || '').trim();
    return raw ? raw.slice(0, 24) : null;
  }

  public getVerifiedUser(): { id: string; playerId: string; displayName: string } | null {
    return this.verifiedUser;
  }

  /**
   * Authoritative client ID: uses tg_<id> ONLY after server HMAC verification succeeded.
   * Otherwise uses a stable guest_<id> stored in localStorage.
   */
  public getEffectivePlayerId(): string {
    return this.verifiedUser ? this.verifiedUser.playerId : this.guestId;
  }

  public async verifyIdentity(): Promise<{
    verified: boolean;
    playerId: string | null;
    displayName: string | null;
  }> {
    const initData = this.webApp?.initData?.trim() || '';
    if (!this.apiBaseUrl || !initData) {
      this.verifiedUser = null;
      return { verified: false, playerId: null, displayName: null };
    }
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/me`, {
        method: 'GET',
        headers: {
          'X-Telegram-Init-Data': initData,
        },
      });
      if (!res.ok) return { verified: false, playerId: null, displayName: null };
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return { verified: false, playerId: null, displayName: null };
      }
      const data = (await res.json()) as {
        verified?: boolean;
        playerId?: string | null;
        displayName?: string | null;
      };
      if (data.verified && data.playerId && data.playerId.startsWith('tg_')) {
        this.verifiedUser = {
          id: data.playerId.slice(3),
          playerId: data.playerId,
          displayName: data.displayName || this.getTelegramDisplayHint() || 'Огненная Горихвостка',
        };
        return {
          verified: true,
          playerId: data.playerId,
          displayName: this.verifiedUser.displayName,
        };
      }
      this.verifiedUser = null;
      return { verified: false, playerId: null, displayName: null };
    } catch {
      this.verifiedUser = null;
      return { verified: false, playerId: null, displayName: null };
    }
  }

  public setBackButtonVisible(visible: boolean, onBack?: () => void): void {
    const bb = this.webApp?.BackButton;
    if (!bb) return;
    try {
      if (this.activeBackHandler) {
        bb.offClick?.(this.activeBackHandler);
        this.activeBackHandler = null;
      }
      if (visible) {
        if (onBack) {
          this.activeBackHandler = onBack;
          bb.onClick?.(onBack);
        }
        bb.show?.();
      } else {
        bb.hide?.();
      }
    } catch {
      // Optional Telegram BackButton API
    }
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
    playerName: string;
    species: BirdSpecies;
    leaderPower: number;
    totalTaps: number;
    stars: number;
    bestCombo: number;
  }): Promise<void> {
    if (!this.apiBaseUrl) return;
    const now = performance.now();
    if (now - this.lastCloudSyncMs < 4500) return;
    this.lastCloudSyncMs = now;

    const initData = this.webApp?.initData?.trim() || '';
    try {
      await fetch(`${this.apiBaseUrl}/api/score`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
        },
        body: JSON.stringify({
          playerId: this.getEffectivePlayerId(),
          ...payload,
        }),
      });
    } catch {
      // Offline / static host fallback stays completely silent
    }
  }

  public async deleteCloudScore(): Promise<void> {
    const initData = this.webApp?.initData?.trim() || '';
    if (!this.apiBaseUrl || !initData || !this.verifiedUser) return;
    try {
      await fetch(`${this.apiBaseUrl}/api/score`, {
        method: 'DELETE',
        headers: {
          'X-Telegram-Init-Data': initData,
        },
      });
    } catch {
      // Ignore offline error
    }
  }

  public async fetchLeaderboard(): Promise<CloudLeaderboardEntry[] | null> {
    if (!this.apiBaseUrl) return null;
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/leaderboard`, {
        method: 'GET',
      });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      const data = (await res.json()) as { leaders?: CloudLeaderboardEntry[] };
      return Array.isArray(data.leaders) ? data.leaders : null;
    } catch {
      return null;
    }
  }

  public async fetchDonorsLeaderboard(): Promise<DonorsLeaderboardResponse | null> {
    if (!this.apiBaseUrl) return null;
    try {
      const res = await fetch(`${this.apiBaseUrl}/api/donors`, {
        method: 'GET',
      });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      const data = (await res.json()) as DonorsLeaderboardResponse;
      if (!Array.isArray(data.donors)) return null;
      return {
        donors: data.donors,
        totalStarsDonated: Number(data.totalStarsDonated) || 0,
        dbReady: Boolean(data.dbReady),
        botUsername: typeof data.botUsername === 'string' ? data.botUsername : '',
      };
    } catch {
      return null;
    }
  }

  public canOpenStarsInvoiceInApp(): boolean {
    return Boolean(
      this.apiBaseUrl &&
        this.webApp?.initData?.trim() &&
        typeof this.webApp?.openInvoice === 'function'
    );
  }

  public getStartTabHint(): 'donors' | null {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'donors') return 'donors';
      const startParam = this.webApp?.initDataUnsafe?.start_param || params.get('tgWebAppStartParam');
      if (startParam === 'donors') return 'donors';
    } catch {
      // Ignore query parse failures
    }
    return null;
  }

  public getSafeTelegramBotLink(botUsername?: string): string {
    const clean = (botUsername || 'redstart_sky_bot').replace(/^@/, '').trim();
    const valid = /^[a-zA-Z0-9_]{3,64}$/.test(clean) ? clean : 'redstart_sky_bot';
    return `https://t.me/${valid}?start=donate`;
  }

  public openBotDonateInTelegram(botUsername?: string): void {
    const url = this.getSafeTelegramBotLink(botUsername);
    try {
      if (typeof this.webApp?.openTelegramLink === 'function') {
        this.webApp.openTelegramLink(url);
        return;
      }
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch {
      // Fallback ignored
    }
  }

  public async openStarsDonation(
    tierId: DonationTierId,
    species: BirdSpecies
  ): Promise<StarsDonationOutcome> {
    const tierOpt = DONATION_TIER_OPTIONS.find((t) => t.id === tierId) ?? DONATION_TIER_OPTIONS[0];
    const initData = this.webApp?.initData?.trim() || '';
    if (!this.apiBaseUrl || !initData || typeof this.webApp?.openInvoice !== 'function') {
      return {
        status: 'unavailable',
        starsAmount: tierOpt.stars,
        bonusGameStars: tierOpt.bonusGameStars,
      };
    }

    try {
      const res = await fetch(`${this.apiBaseUrl}/api/donate/invoice`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Init-Data': initData,
        },
        body: JSON.stringify({ tierId, species }),
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? ((await res.json()) as {
            ok?: boolean;
            invoiceUrl?: string;
            starsAmount?: number;
            bonusGameStars?: number;
            error?: string;
          })
        : {};

      let safeInvoiceUrl = '';
      if (res.ok && typeof data.invoiceUrl === 'string') {
        try {
          const parsedInvoice = new URL(data.invoiceUrl.trim());
          const host = parsedInvoice.hostname.toLowerCase();
          if (
            parsedInvoice.protocol === 'https:' &&
            (host === 't.me' || host === 'telegram.me')
          ) {
            safeInvoiceUrl = parsedInvoice.toString();
          }
        } catch {
          safeInvoiceUrl = '';
        }
      }

      if (!safeInvoiceUrl) {
        return {
          status: 'failed',
          starsAmount: tierOpt.stars,
          bonusGameStars: tierOpt.bonusGameStars,
          errorMessage: data.error,
        };
      }

      const invoiceUrl = safeInvoiceUrl;
      const starsAmount = Number(data.starsAmount) || tierOpt.stars;
      const bonusGameStars = Number(data.bonusGameStars) || tierOpt.bonusGameStars;

      const status = await new Promise<'paid' | 'cancelled' | 'failed' | 'pending'>((resolve) => {
        let settled = false;
        const finish = (st: 'paid' | 'cancelled' | 'failed' | 'pending') => {
          if (settled) return;
          settled = true;
          resolve(st);
        };
        try {
          this.webApp!.openInvoice!(invoiceUrl, (st) => {
            finish(st || 'failed');
          });
        } catch {
          finish('failed');
        }
      });

      if (status === 'paid') {
        try {
          this.webApp?.HapticFeedback?.notificationOccurred?.('success');
        } catch {
          // Optional Telegram haptic
        }
      }

      return { status, starsAmount, bonusGameStars };
    } catch {
      return {
        status: 'failed',
        starsAmount: tierOpt.stars,
        bonusGameStars: tierOpt.bonusGameStars,
      };
    }
  }
}
