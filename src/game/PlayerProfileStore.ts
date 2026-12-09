import {
  BIRD_SPECIES_CATALOG,
  BIRD_SPECIES_MAP,
  MAX_TAP_UPGRADE_LEVEL,
  PAINT_PACKS,
  PLUMAGE_PRESETS,
  WING_TRAIL_CATALOG,
  getLeaderRankInfo,
  getTapUpgradeCost,
  type BirdSpecies,
  type CustomPlumageColors,
  type WingTrailId,
} from './BirdCatalog.ts';
import { t, tRankTitle } from './I18n.ts';

export type PaintableZone =
  | 'crown'
  | 'mantle'
  | 'breast'
  | 'belly'
  | 'cheek'
  | 'wingPrimary'
  | 'wingBar'
  | 'tailMain'
  | 'beakUpper';

export interface PlayerStats {
  seedsEaten: number;
  deedsCompleted: number;
  flightMeters: number;
  flightSeconds: number;
  maxSpeedKmh: number;
  maxAltitudeM: number;
  totalTaps: number;
  leaderPower: number;
  bestCombo: number;
}

export interface FlightTapResult {
  starsGained: number;
  powerGained: number;
  combo: number;
  comboMult: number;
  skyBonus: boolean;
  rankUp: string | null;
}

export interface PlayerProfileState {
  playerName: string;
  stars: number;
  totalStarsEarned: number;
  totalStarsSpent: number;
  unlockedSpecies: BirdSpecies[];
  selectedSpecies: BirdSpecies;
  unlockedPresets: string[];
  selectedPresetId: string | null;
  customPlumage: CustomPlumageColors;
  unlockedPaintPacks: Array<'classic' | 'royal' | 'tropical' | 'celestial'>;
  unlockedIridescence: boolean;
  iridescenceEnabled: boolean;
  unlockedTrails: WingTrailId[];
  selectedTrail: WingTrailId;
  crownUnlocked: boolean;
  crownEquipped: boolean;
  tapUpgradeLevel: number;
  dailyBonusLastDate: string;
  stats: PlayerStats;
}

const STORAGE_KEY = 'sparrow_flight_sim_profile_v1';
const INITIAL_STARS = 30;
const IRIDESCENCE_PRICE = 30;
const EARLY_CROWN_PRICE = 150;

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function createDefaultState(): PlayerProfileState {
  return {
    playerName: 'Огненная Горихвостка',
    stars: INITIAL_STARS,
    totalStarsEarned: INITIAL_STARS,
    totalStarsSpent: 0,
    unlockedSpecies: ['redstart', 'sparrow'],
    selectedSpecies: 'redstart',
    unlockedPresets: ['natural'],
    selectedPresetId: 'natural',
    customPlumage: {},
    unlockedPaintPacks: ['classic'],
    unlockedIridescence: false,
    iridescenceEnabled: false,
    unlockedTrails: ['air'],
    selectedTrail: 'air',
    crownUnlocked: false,
    crownEquipped: false,
    tapUpgradeLevel: 1,
    dailyBonusLastDate: '',
    stats: {
      seedsEaten: 0,
      deedsCompleted: 0,
      flightMeters: 0,
      flightSeconds: 0,
      maxSpeedKmh: 0,
      maxAltitudeM: 0,
      totalTaps: 0,
      leaderPower: 0,
      bestCombo: 0,
    },
  };
}

function sanitizeLoadedState(raw: unknown): PlayerProfileState {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;

  const validSpecies = new Set(BIRD_SPECIES_CATALOG.map((b) => b.id));
  const unlockedSpecies: BirdSpecies[] = Array.isArray(obj.unlockedSpecies)
    ? (obj.unlockedSpecies.filter(
        (s): s is BirdSpecies => typeof s === 'string' && validSpecies.has(s as BirdSpecies)
      ) as BirdSpecies[])
    : ['redstart', 'sparrow'];
  if (!unlockedSpecies.includes('sparrow')) unlockedSpecies.unshift('sparrow');
  if (!unlockedSpecies.includes('redstart')) unlockedSpecies.unshift('redstart');

  let selectedSpecies: BirdSpecies =
    typeof obj.selectedSpecies === 'string' &&
    validSpecies.has(obj.selectedSpecies as BirdSpecies) &&
    unlockedSpecies.includes(obj.selectedSpecies as BirdSpecies)
      ? (obj.selectedSpecies as BirdSpecies)
      : 'redstart';

  const rawStatsObj =
    obj.stats && typeof obj.stats === 'object' ? (obj.stats as Record<string, unknown>) : {};
  const hasNoProgress =
    selectedSpecies === 'sparrow' &&
    unlockedSpecies.length <= 2 &&
    Number(obj.totalStarsSpent ?? 0) === 0 &&
    Number(rawStatsObj.totalTaps ?? 0) === 0;
  if (hasNoProgress) {
    selectedSpecies = 'redstart';
  }

  const rawName =
    typeof obj.playerName === 'string' && obj.playerName.trim().length > 0
      ? obj.playerName.trim().slice(0, 24)
      : def.playerName;
  const migratedPlayerName = rawName === 'Небесный Воробей' ? 'Огненная Горихвостка' : rawName;

  const validTrails = new Set(WING_TRAIL_CATALOG.map((t) => t.id));
  const unlockedTrails: WingTrailId[] = Array.isArray(obj.unlockedTrails)
    ? (obj.unlockedTrails.filter(
        (t): t is WingTrailId => typeof t === 'string' && validTrails.has(t as WingTrailId)
      ) as WingTrailId[])
    : ['air'];
  if (!unlockedTrails.includes('air')) unlockedTrails.unshift('air');

  const selectedTrail: WingTrailId =
    typeof obj.selectedTrail === 'string' &&
    validTrails.has(obj.selectedTrail as WingTrailId) &&
    unlockedTrails.includes(obj.selectedTrail as WingTrailId)
      ? (obj.selectedTrail as WingTrailId)
      : 'air';

  const validPacks = new Set(PAINT_PACKS.map((p) => p.id));
  const unlockedPaintPacks = Array.isArray(obj.unlockedPaintPacks)
    ? obj.unlockedPaintPacks.filter(
        (p): p is 'classic' | 'royal' | 'tropical' | 'celestial' =>
          typeof p === 'string' && validPacks.has(p as 'classic' | 'royal' | 'tropical' | 'celestial')
      )
    : ['classic' as const];
  if (!unlockedPaintPacks.includes('classic')) unlockedPaintPacks.unshift('classic');

  const validPresets = new Set(PLUMAGE_PRESETS.map((p) => p.id));
  const unlockedPresets = Array.isArray(obj.unlockedPresets)
    ? obj.unlockedPresets.filter((p): p is string => typeof p === 'string' && validPresets.has(p))
    : ['natural'];
  if (!unlockedPresets.includes('natural')) unlockedPresets.unshift('natural');

  const rawStats = (obj.stats && typeof obj.stats === 'object'
    ? obj.stats
    : {}) as Record<string, unknown>;

  const customPlumage: CustomPlumageColors = {};
  if (obj.customPlumage && typeof obj.customPlumage === 'object') {
    const cp = obj.customPlumage as Record<string, unknown>;
    const keys: Array<keyof CustomPlumageColors> = [
      'crown',
      'mantle',
      'scapular',
      'breast',
      'belly',
      'cheek',
      'bib',
      'faceBlaze',
      'wingBar',
      'wingPrimary',
      'tailMain',
      'tailOuter',
      'beakUpper',
      'beakLower',
      'leg',
    ];
    for (const k of keys) {
      const val = cp[k];
      if (typeof val === 'number' && Number.isFinite(val)) {
        (customPlumage as Record<string, number | null>)[k] = Math.max(
          0,
          Math.min(0xffffff, Math.floor(val))
        );
      } else if (val === null && (k === 'bib' || k === 'faceBlaze')) {
        customPlumage[k] = null;
      }
    }
  }

  return {
    playerName: migratedPlayerName,
    stars:
      typeof obj.stars === 'number' && Number.isFinite(obj.stars)
        ? Math.max(0, Math.floor(obj.stars))
        : INITIAL_STARS,
    totalStarsEarned:
      typeof obj.totalStarsEarned === 'number' && Number.isFinite(obj.totalStarsEarned)
        ? Math.max(0, Math.floor(obj.totalStarsEarned))
        : INITIAL_STARS,
    totalStarsSpent:
      typeof obj.totalStarsSpent === 'number' && Number.isFinite(obj.totalStarsSpent)
        ? Math.max(0, Math.floor(obj.totalStarsSpent))
        : 0,
    unlockedSpecies,
    selectedSpecies,
    unlockedPresets,
    selectedPresetId:
      typeof obj.selectedPresetId === 'string' && validPresets.has(obj.selectedPresetId)
        ? obj.selectedPresetId
        : obj.selectedPresetId === null
          ? null
          : 'natural',
    customPlumage,
    unlockedPaintPacks,
    unlockedIridescence: Boolean(obj.unlockedIridescence),
    iridescenceEnabled: Boolean(obj.iridescenceEnabled) && Boolean(obj.unlockedIridescence),
    unlockedTrails,
    selectedTrail,
    crownUnlocked: Boolean(obj.crownUnlocked),
    crownEquipped: Boolean(obj.crownEquipped) && Boolean(obj.crownUnlocked),
    tapUpgradeLevel:
      typeof obj.tapUpgradeLevel === 'number' && Number.isFinite(obj.tapUpgradeLevel)
        ? Math.max(1, Math.min(MAX_TAP_UPGRADE_LEVEL, Math.floor(obj.tapUpgradeLevel)))
        : 1,
    dailyBonusLastDate: typeof obj.dailyBonusLastDate === 'string' ? obj.dailyBonusLastDate : '',
    stats: {
      seedsEaten:
        typeof rawStats.seedsEaten === 'number' && Number.isFinite(rawStats.seedsEaten)
          ? Math.max(0, Math.floor(rawStats.seedsEaten))
          : 0,
      deedsCompleted:
        typeof rawStats.deedsCompleted === 'number' && Number.isFinite(rawStats.deedsCompleted)
          ? Math.max(0, Math.floor(rawStats.deedsCompleted))
          : 0,
      flightMeters:
        typeof rawStats.flightMeters === 'number' && Number.isFinite(rawStats.flightMeters)
          ? Math.max(0, rawStats.flightMeters)
          : 0,
      flightSeconds:
        typeof rawStats.flightSeconds === 'number' && Number.isFinite(rawStats.flightSeconds)
          ? Math.max(0, rawStats.flightSeconds)
          : 0,
      maxSpeedKmh:
        typeof rawStats.maxSpeedKmh === 'number' && Number.isFinite(rawStats.maxSpeedKmh)
          ? Math.max(0, rawStats.maxSpeedKmh)
          : 0,
      maxAltitudeM:
        typeof rawStats.maxAltitudeM === 'number' && Number.isFinite(rawStats.maxAltitudeM)
          ? Math.max(0, rawStats.maxAltitudeM)
          : 0,
      totalTaps:
        typeof rawStats.totalTaps === 'number' && Number.isFinite(rawStats.totalTaps)
          ? Math.max(0, Math.floor(rawStats.totalTaps))
          : 0,
      leaderPower:
        typeof rawStats.leaderPower === 'number' && Number.isFinite(rawStats.leaderPower)
          ? Math.max(0, Math.floor(rawStats.leaderPower))
          : 0,
      bestCombo:
        typeof rawStats.bestCombo === 'number' && Number.isFinite(rawStats.bestCombo)
          ? Math.max(0, Math.floor(rawStats.bestCombo))
          : 0,
    },
  };
}

export class PlayerProfileStore {
  public static readonly IRIDESCENCE_PRICE = IRIDESCENCE_PRICE;
  public static readonly EARLY_CROWN_PRICE = EARLY_CROWN_PRICE;
  public static readonly DAILY_BONUS_STARS = 20;

  private state: PlayerProfileState;
  private listeners = new Set<(state: PlayerProfileState) => void>();
  private starToastListeners = new Set<(delta: number, reason: string) => void>();
  private flightMeterMilestoneBucket = 0;
  private persistThrottleTimer: number | null = null;
  private comboStreak = 0;
  private lastTapAtMs = 0;

  constructor() {
    this.state = this.load();
    this.flightMeterMilestoneBucket = Math.floor(this.state.stats.flightMeters / 150);
  }

  private load(): PlayerProfileState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return sanitizeLoadedState(JSON.parse(raw));
    } catch {
      return createDefaultState();
    }
  }

  private saveNow(): void {
    if (this.persistThrottleTimer !== null) {
      window.clearTimeout(this.persistThrottleTimer);
      this.persistThrottleTimer = null;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }

  private scheduleSave(): void {
    if (this.persistThrottleTimer !== null) return;
    this.persistThrottleTimer = window.setTimeout(() => {
      this.persistThrottleTimer = null;
      this.saveNow();
    }, 800);
  }

  private emit(immediateSave = true): void {
    if (immediateSave) {
      this.saveNow();
    } else {
      this.scheduleSave();
    }
    for (const cb of this.listeners) {
      cb(this.state);
    }
  }

  public getState(): PlayerProfileState {
    return this.state;
  }

  public subscribe(cb: (state: PlayerProfileState) => void): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public onStarEarned(cb: (delta: number, reason: string) => void): () => void {
    this.starToastListeners.add(cb);
    return () => {
      this.starToastListeners.delete(cb);
    };
  }

  public addStars(amount: number, reason: string, silentToast = false): void {
    const clean = Math.max(0, Math.floor(amount));
    if (clean <= 0) return;
    this.state.stars += clean;
    this.state.totalStarsEarned += clean;
    this.emit(true);
    if (!silentToast) {
      for (const cb of this.starToastListeners) {
        cb(clean, reason);
      }
    }
  }

  private spendStars(cost: number): boolean {
    const clean = Math.max(0, Math.floor(cost));
    if (this.state.stars < clean) return false;
    this.state.stars -= clean;
    this.state.totalStarsSpent += clean;
    return true;
  }

  public setPlayerName(name: string): void {
    const trimmed = name.trim().slice(0, 24);
    if (!trimmed) return;
    this.state.playerName = trimmed;
    this.emit(true);
  }

  public canClaimDailyBonus(): boolean {
    return this.state.dailyBonusLastDate !== todayKey();
  }

  public claimDailyBonus(): boolean {
    const today = todayKey();
    if (this.state.dailyBonusLastDate === today) return false;
    this.state.dailyBonusLastDate = today;
    this.addStars(PlayerProfileStore.DAILY_BONUS_STARS, t('reasonDaily'));
    return true;
  }

  public unlockOrSelectSpecies(id: BirdSpecies): boolean {
    const def = BIRD_SPECIES_MAP.get(id);
    if (!def) return false;
    if (!this.state.unlockedSpecies.includes(id)) {
      if (!this.spendStars(def.priceStars)) return false;
      this.state.unlockedSpecies.push(id);
    }
    this.state.selectedSpecies = id;
    this.emit(true);
    return true;
  }

  public unlockOrApplyPreset(presetId: string): boolean {
    const preset = PLUMAGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return false;
    if (!this.state.unlockedPresets.includes(presetId)) {
      if (!this.spendStars(preset.priceStars)) return false;
      this.state.unlockedPresets.push(presetId);
    }
    this.state.selectedPresetId = presetId;
    this.state.customPlumage = { ...preset.colors };
    if (preset.iridescence !== undefined && preset.iridescence > 0 && !this.state.unlockedIridescence) {
      // Preset includes its own iridescence preview automatically via effective iridescence
    }
    this.emit(true);
    return true;
  }

  public unlockPaintPack(packId: 'classic' | 'royal' | 'tropical' | 'celestial'): boolean {
    const pack = PAINT_PACKS.find((p) => p.id === packId);
    if (!pack) return false;
    if (this.state.unlockedPaintPacks.includes(packId)) return true;
    if (!this.spendStars(pack.priceStars)) return false;
    this.state.unlockedPaintPacks.push(packId);
    this.emit(true);
    return true;
  }

  public setZoneColor(zone: PaintableZone, hex: number): void {
    this.state.selectedPresetId = null;
    const next = { ...this.state.customPlumage };
    if (zone === 'mantle') {
      next.mantle = hex;
      next.scapular = hex;
    } else if (zone === 'tailMain') {
      next.tailMain = hex;
      next.tailOuter = hex;
    } else if (zone === 'beakUpper') {
      next.beakUpper = hex;
      next.beakLower = hex;
    } else {
      next[zone] = hex;
    }
    this.state.customPlumage = next;
    this.emit(true);
  }

  public clearCustomPlumage(): void {
    this.state.selectedPresetId = 'natural';
    this.state.customPlumage = {};
    this.emit(true);
  }

  public unlockOrToggleIridescence(): boolean {
    if (!this.state.unlockedIridescence) {
      if (!this.spendStars(IRIDESCENCE_PRICE)) return false;
      this.state.unlockedIridescence = true;
      this.state.iridescenceEnabled = true;
    } else {
      this.state.iridescenceEnabled = !this.state.iridescenceEnabled;
    }
    this.emit(true);
    return true;
  }

  public unlockOrSelectTrail(id: WingTrailId): boolean {
    const trail = WING_TRAIL_CATALOG.find((t) => t.id === id);
    if (!trail) return false;
    if (!this.state.unlockedTrails.includes(id)) {
      if (!this.spendStars(trail.priceStars)) return false;
      this.state.unlockedTrails.push(id);
    }
    this.state.selectedTrail = id;
    this.emit(true);
    return true;
  }

  public unlockCrownFromCompletion(): void {
    if (!this.state.crownUnlocked) {
      this.state.crownUnlocked = true;
    }
    this.state.crownEquipped = true;
    this.emit(true);
  }

  public unlockOrToggleCrown(): boolean {
    if (!this.state.crownUnlocked) {
      if (!this.spendStars(EARLY_CROWN_PRICE)) return false;
      this.state.crownUnlocked = true;
      this.state.crownEquipped = true;
    } else {
      this.state.crownEquipped = !this.state.crownEquipped;
    }
    this.emit(true);
    return true;
  }

  public getEffectiveIridescence(): number {
    const speciesDef = BIRD_SPECIES_MAP.get(this.state.selectedSpecies);
    const preset = this.state.selectedPresetId
      ? PLUMAGE_PRESETS.find((p) => p.id === this.state.selectedPresetId)
      : undefined;
    const baseIrid = preset?.iridescence ?? speciesDef?.defaultIridescence ?? 0;
    return this.state.iridescenceEnabled ? Math.max(0.75, baseIrid) : baseIrid;
  }

  public getEffectivePlumage(): CustomPlumageColors | null {
    const keys = Object.keys(this.state.customPlumage);
    if (keys.length === 0) return null;
    return this.state.customPlumage;
  }

  public getCurrentTapBreakdown(): {
    baseStarsPerTap: number;
    basePowerPerTap: number;
    upgradeMultiplier: number;
    effectiveStarsPerTap: number;
    effectivePowerPerTap: number;
    comboStreak: number;
    upgradeLevel: number;
    nextUpgradeCost: number | null;
  } {
    const bird = BIRD_SPECIES_MAP.get(this.state.selectedSpecies) ?? BIRD_SPECIES_CATALOG[0];
    const level = this.state.tapUpgradeLevel;
    const upgradeMultiplier = 1 + (level - 1) * 0.25;
    const effectiveStarsPerTap = Math.max(1, Math.round(bird.tapStars * upgradeMultiplier));
    const effectivePowerPerTap = Math.max(1, Math.round(bird.tapPower * (1 + (level - 1) * 0.35)));
    return {
      baseStarsPerTap: bird.tapStars,
      basePowerPerTap: bird.tapPower,
      upgradeMultiplier,
      effectiveStarsPerTap,
      effectivePowerPerTap,
      comboStreak: this.getActiveComboStreak(),
      upgradeLevel: level,
      nextUpgradeCost:
        level >= MAX_TAP_UPGRADE_LEVEL ? null : getTapUpgradeCost(level),
    };
  }

  public getActiveComboStreak(): number {
    if (this.comboStreak <= 0) return 0;
    if (performance.now() - this.lastTapAtMs > 2300) {
      this.comboStreak = 0;
    }
    return this.comboStreak;
  }

  public upgradeTapPower(): boolean {
    if (this.state.tapUpgradeLevel >= MAX_TAP_UPGRADE_LEVEL) return false;
    const cost = getTapUpgradeCost(this.state.tapUpgradeLevel);
    if (!this.spendStars(cost)) return false;
    this.state.tapUpgradeLevel += 1;
    this.emit(true);
    return true;
  }

  public recordFlightTap(context: {
    isFlying: boolean;
    speedKmh: number;
    altitudeM: number;
  }): FlightTapResult {
    const now = performance.now();
    const breakdown = this.getCurrentTapBreakdown();
    const prevRank = getLeaderRankInfo(this.state.stats.leaderPower).current.id;

    if (context.isFlying) {
      if (now - this.lastTapAtMs <= 2300) {
        this.comboStreak += 1;
      } else {
        this.comboStreak = 1;
      }
      this.lastTapAtMs = now;
    } else {
      this.comboStreak = 0;
      this.lastTapAtMs = now;
    }

    if (this.comboStreak > this.state.stats.bestCombo) {
      this.state.stats.bestCombo = this.comboStreak;
    }

    const skyBonus =
      context.isFlying && (context.altitudeM >= 14 || context.speedKmh >= 24);
    const streakSteps = Math.min(8, Math.floor(this.comboStreak / 5));
    const comboMult = context.isFlying
      ? Number((1 + streakSteps * 0.25 + (skyBonus ? 0.5 : 0)).toFixed(2))
      : 0.5;

    const powerGained = Math.max(
      1,
      Math.round(breakdown.effectivePowerPerTap * comboMult)
    );
    const starsGained = context.isFlying
      ? Math.max(1, Math.round(breakdown.effectiveStarsPerTap * Math.min(2.5, comboMult)))
      : Math.max(1, Math.floor(breakdown.effectiveStarsPerTap * 0.5));

    this.state.stats.totalTaps += 1;
    this.state.stats.leaderPower += powerGained;
    this.state.stars += starsGained;
    this.state.totalStarsEarned += starsGained;

    const nextRank = getLeaderRankInfo(this.state.stats.leaderPower).current;
    const rankUp =
      nextRank.id !== prevRank ? tRankTitle(nextRank.id, nextRank.titleRu) : null;

    this.emit(false);

    if (rankUp) {
      for (const cb of this.starToastListeners) {
        cb(15, `${t('rankUpPrefix')}: ${rankUp}!`);
      }
      this.state.stars += 15;
      this.state.totalStarsEarned += 15;
      this.emit(true);
    }

    return {
      starsGained,
      powerGained,
      combo: this.comboStreak,
      comboMult,
      skyBonus,
      rankUp,
    };
  }

  public recordSeedEaten(): void {
    this.state.stats.seedsEaten += 1;
    this.state.stats.leaderPower += 8;
    this.addStars(2, t('reasonSeed'), true);
  }

  public recordDeedCompleted(): void {
    this.state.stats.deedsCompleted += 1;
    this.state.stats.leaderPower += 120;
    this.addStars(25, t('reasonDeed'));
  }

  public recordFlightSample(
    distanceMetersDelta: number,
    flightDt: number,
    speedKmh: number,
    altitudeM: number
  ): void {
    let changed = false;
    if (distanceMetersDelta > 0) {
      this.state.stats.flightMeters += distanceMetersDelta;
      changed = true;
      const bucket = Math.floor(this.state.stats.flightMeters / 150);
      if (bucket > this.flightMeterMilestoneBucket) {
        this.flightMeterMilestoneBucket = bucket;
        this.state.stats.leaderPower += 35;
        this.addStars(5, t('reasonDistance'));
      }
    }
    if (flightDt > 0) {
      this.state.stats.flightSeconds += flightDt;
      changed = true;
    }
    if (speedKmh > this.state.stats.maxSpeedKmh) {
      this.state.stats.maxSpeedKmh = speedKmh;
      changed = true;
    }
    if (altitudeM > this.state.stats.maxAltitudeM) {
      this.state.stats.maxAltitudeM = altitudeM;
      changed = true;
    }
    if (changed) {
      this.emit(false);
    }
  }

  public resetProfile(): void {
    this.state = createDefaultState();
    this.flightMeterMilestoneBucket = 0;
    this.comboStreak = 0;
    this.lastTapAtMs = 0;
    this.emit(true);
  }
}
