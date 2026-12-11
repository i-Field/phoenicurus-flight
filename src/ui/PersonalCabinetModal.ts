import {
  BIRD_SPECIES_CATALOG,
  BIRD_SPECIES_MAP,
  PAINT_PACKS,
  PAINT_SWATCHES,
  PLUMAGE_PRESETS,
  RIVAL_LEADERS,
  WING_TRAIL_CATALOG,
  getLeaderRankInfo,
  type BirdSpecies,
  type WingTrailId,
} from '../game/BirdCatalog.ts';
import {
  PlayerProfileStore,
  type PaintableZone,
  type PlayerProfileState,
} from '../game/PlayerProfileStore.ts';
import {
  DONATION_TIER_OPTIONS,
  type CloudLeaderboardEntry,
  type DonationTierId,
  type DonorsLeaderboardResponse,
  type StarsDonationOutcome,
} from '../game/TelegramBridge.ts';
import {
  subscribeLanguage,
  t,
  tBirdName,
  tBirdTagline,
  tPackName,
  tPresetName,
  tRankTitle,
  tSwatchName,
  tTrailName,
  tTrailSub,
  tZoneLabel,
} from '../game/I18n.ts';
import { createBirdIllustrationSVG } from './BirdIllustrationSVG.ts';
import { LanguageSwitcher } from './LanguageSwitcher.ts';

type CabinetTab = 'birds' | 'paint' | 'trails' | 'leaders' | 'donors' | 'profile';

const PAINT_ZONES: ReadonlyArray<{ id: PaintableZone; labelRu: string }> = [
  { id: 'crown', labelRu: 'Шапочка' },
  { id: 'mantle', labelRu: 'Спинка' },
  { id: 'breast', labelRu: 'Грудка' },
  { id: 'belly', labelRu: 'Брюшко' },
  { id: 'cheek', labelRu: 'Щёчки' },
  { id: 'wingPrimary', labelRu: 'Крылья' },
  { id: 'wingBar', labelRu: 'Полоса крыла' },
  { id: 'tailMain', labelRu: 'Хвост' },
  { id: 'beakUpper', labelRu: 'Клюв' },
];

function hexToCss(hex: number): string {
  return `#${Math.max(0, Math.min(0xffffff, Math.floor(hex))).toString(16).padStart(6, '0')}`;
}

export class PersonalCabinetModal {
  private readonly overlay: HTMLDivElement;
  private readonly modal: HTMLDivElement;
  private readonly headerAvatarHost: HTMLDivElement;
  private readonly headerNameEl: HTMLDivElement;
  private readonly headerSpeciesEl: HTMLDivElement;
  private readonly starBalanceEl: HTMLSpanElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly langSwitcher: LanguageSwitcher;
  private readonly tabButtons = new Map<CabinetTab, HTMLButtonElement>();
  private readonly bodyEl: HTMLDivElement;

  private isOpen = false;
  private activeTab: CabinetTab = 'birds';
  private activeZone: PaintableZone = 'breast';
  private resetConfirmArmed = false;
  private feedbackMessage = '';
  private feedbackTimer: number | null = null;
  private cloudLeaders: CloudLeaderboardEntry[] | null = null;
  private donorsData: DonorsLeaderboardResponse | null = null;
  private donorsLoading = false;
  private selectedTierId: DonationTierId = 'star_50';
  private donatingInFlight = false;
  private thankYouInfo: { starsAmount: number; bonusGameStars: number; donorName: string } | null =
    null;

  public onOpenChange?: (open: boolean) => void;
  public onPurchaseSuccess?: () => void;
  public onRequestCloudLeaders?: () => Promise<CloudLeaderboardEntry[] | null>;
  public onRequestDonorsLeaderboard?: () => Promise<DonorsLeaderboardResponse | null>;
  public onDonateTier?: (
    tierId: DonationTierId,
    species: BirdSpecies
  ) => Promise<StarsDonationOutcome>;
  public onOpenBotDonate?: (botUsername?: string) => void;
  public canPayInApp?: () => boolean;
  public getVerifiedPlayerId?: () => string;
  public onProfileReset?: () => void;

  constructor(
    parent: HTMLElement,
    private readonly store: PlayerProfileStore
  ) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'cabinet-overlay is-hidden';
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', t('cabinetModalAria'));
    this.overlay.setAttribute('aria-hidden', 'true');

    this.modal = document.createElement('div');
    this.modal.className = 'cabinet-modal';

    // Stop clicks/touches inside overlay from leaking to game canvas/loading screen
    const stopAll = (e: Event) => e.stopPropagation();
    this.overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === this.overlay) {
        this.close();
      }
    });
    this.overlay.addEventListener('touchstart', stopAll, { passive: true });
    this.overlay.addEventListener('touchend', stopAll, { passive: true });
    this.modal.addEventListener('click', stopAll);
    this.modal.addEventListener('mousedown', stopAll);

    // Header
    const header = document.createElement('div');
    header.className = 'cabinet-header';

    const identityWrap = document.createElement('div');
    identityWrap.className = 'cabinet-identity';

    this.headerAvatarHost = document.createElement('div');
    this.headerAvatarHost.className = 'cabinet-avatar';

    const titleCol = document.createElement('div');
    titleCol.className = 'cabinet-title-col';
    this.headerNameEl = document.createElement('div');
    this.headerNameEl.className = 'cabinet-player-name';
    this.headerSpeciesEl = document.createElement('div');
    this.headerSpeciesEl.className = 'cabinet-player-species';
    titleCol.appendChild(this.headerNameEl);
    titleCol.appendChild(this.headerSpeciesEl);

    identityWrap.appendChild(this.headerAvatarHost);
    identityWrap.appendChild(titleCol);

    const rightControls = document.createElement('div');
    rightControls.className = 'cabinet-header-right';

    const starBox = document.createElement('div');
    starBox.className = 'cabinet-stars-balance';
    const starGlyph = document.createElement('span');
    starGlyph.className = 'cabinet-star-glyph';
    starGlyph.textContent = '★';
    this.starBalanceEl = document.createElement('span');
    this.starBalanceEl.className = 'cabinet-star-count';
    starBox.appendChild(starGlyph);
    starBox.appendChild(this.starBalanceEl);

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'cabinet-close-btn';
    this.closeBtn.setAttribute('aria-label', t('cabinetCloseAria'));
    this.closeBtn.textContent = '✕';
    this.closeBtn.addEventListener('click', () => this.close());

    this.langSwitcher = new LanguageSwitcher('cabinet');

    rightControls.appendChild(this.langSwitcher.root);
    rightControls.appendChild(starBox);
    rightControls.appendChild(this.closeBtn);

    header.appendChild(identityWrap);
    header.appendChild(rightControls);

    // Navigation Tabs
    const nav = document.createElement('div');
    nav.className = 'cabinet-tabs';
    const tabs: Array<{ id: CabinetTab; label: string }> = [
      { id: 'birds', label: `${t('tabBirds')} (${BIRD_SPECIES_CATALOG.length})` },
      { id: 'paint', label: t('tabPaint') },
      { id: 'trails', label: t('tabTrails') },
      { id: 'leaders', label: t('tabLeaders') },
      { id: 'donors', label: t('tabDonors') },
      { id: 'profile', label: t('tabProfile') },
    ];
    for (const tabItem of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cabinet-tab-btn';
      btn.textContent = tabItem.label;
      btn.addEventListener('click', () => {
        this.activeTab = tabItem.id;
        this.resetConfirmArmed = false;
        if (tabItem.id === 'leaders') {
          this.loadCloudLeaders();
        } else if (tabItem.id === 'donors') {
          this.loadDonorsLeaderboard();
        }
        this.render();
      });
      nav.appendChild(btn);
      this.tabButtons.set(tabItem.id, btn);
    }

    // Body
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'cabinet-body';

    this.modal.appendChild(header);
    this.modal.appendChild(nav);
    this.modal.appendChild(this.bodyEl);
    this.overlay.appendChild(this.modal);
    parent.appendChild(this.overlay);

    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    });

    this.store.subscribe(() => {
      if (this.isOpen) {
        this.render();
      }
    });

    subscribeLanguage(() => {
      if (this.isOpen) {
        this.render();
      }
    });
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  public open(initialTab?: CabinetTab): void {
    if (initialTab) {
      this.activeTab = initialTab;
    }
    this.resetConfirmArmed = false;
    this.isOpen = true;
    this.overlay.classList.remove('is-hidden');
    this.overlay.setAttribute('aria-hidden', 'false');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (this.activeTab === 'leaders') {
      this.loadCloudLeaders();
    } else if (this.activeTab === 'donors') {
      this.loadDonorsLeaderboard();
    }
    this.render();
    this.onOpenChange?.(true);
  }

  private loadCloudLeaders(): void {
    if (!this.onRequestCloudLeaders) return;
    void this.onRequestCloudLeaders().then((rows) => {
      if (rows && this.isOpen && this.activeTab === 'leaders') {
        this.cloudLeaders = rows;
        this.render();
      }
    });
  }

  private loadDonorsLeaderboard(): void {
    if (!this.onRequestDonorsLeaderboard) return;
    this.donorsLoading = true;
    void this.onRequestDonorsLeaderboard().then((resp) => {
      this.donorsLoading = false;
      if (resp) {
        this.donorsData = resp;
      }
      if (this.isOpen && this.activeTab === 'donors') {
        this.render();
      }
    });
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.resetConfirmArmed = false;
    this.overlay.classList.add('is-hidden');
    this.overlay.setAttribute('aria-hidden', 'true');
    this.onOpenChange?.(false);
  }

  public toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  private flashFeedback(msg: string): void {
    this.feedbackMessage = msg;
    if (this.feedbackTimer !== null) {
      window.clearTimeout(this.feedbackTimer);
    }
    this.feedbackTimer = window.setTimeout(() => {
      this.feedbackTimer = null;
      this.feedbackMessage = '';
      if (this.isOpen) this.render();
    }, 2400);
    this.render();
  }

  private render(): void {
    const state = this.store.getState();
    const speciesDef = BIRD_SPECIES_MAP.get(state.selectedSpecies) ?? BIRD_SPECIES_CATALOG[0];

    const speciesName = tBirdName(speciesDef.id, speciesDef.nameRu);
    this.overlay.setAttribute('aria-label', t('cabinetModalAria'));
    this.closeBtn.setAttribute('aria-label', t('cabinetCloseAria'));
    this.headerNameEl.textContent = state.playerName;
    this.headerSpeciesEl.textContent = `${speciesName} · ${t('unlockedSpeciesCount')}: ${state.unlockedSpecies.length}/${BIRD_SPECIES_CATALOG.length}`;
    this.starBalanceEl.textContent = String(state.stars);

    const avatarSvg = createBirdIllustrationSVG({
      species: state.selectedSpecies,
      customPlumage: this.store.getEffectivePlumage(),
      iridescence: this.store.getEffectiveIridescence(),
      showCrown: state.crownEquipped,
      sizePx: 64,
    });
    this.headerAvatarHost.replaceChildren(avatarSvg);

    const tabLabelMap: Record<CabinetTab, string> = {
      birds: `${t('tabBirds')} (${BIRD_SPECIES_CATALOG.length})`,
      paint: t('tabPaint'),
      trails: t('tabTrails'),
      leaders: t('tabLeaders'),
      donors: t('tabDonors'),
      profile: t('tabProfile'),
    };
    for (const [id, btn] of this.tabButtons.entries()) {
      btn.textContent = tabLabelMap[id];
      btn.classList.toggle('is-active', id === this.activeTab);
    }

    this.bodyEl.replaceChildren();

    if (this.feedbackMessage) {
      const banner = document.createElement('div');
      banner.className = 'cabinet-feedback-banner';
      banner.textContent = this.feedbackMessage;
      this.bodyEl.appendChild(banner);
    }

    if (this.activeTab === 'birds') {
      this.renderBirdsTab(state);
    } else if (this.activeTab === 'paint') {
      this.renderPaintTab(state);
    } else if (this.activeTab === 'trails') {
      this.renderTrailsTab(state);
    } else if (this.activeTab === 'leaders') {
      this.renderLeadersTab(state);
    } else if (this.activeTab === 'donors') {
      this.renderDonorsTab(state);
    } else {
      this.renderProfileTab(state);
    }
  }

  private renderBirdsTab(state: PlayerProfileState): void {
    const intro = document.createElement('div');
    intro.className = 'cabinet-section-hint';
    intro.textContent = t('birdsHint');
    this.bodyEl.appendChild(intro);

    const grid = document.createElement('div');
    grid.className = 'cabinet-birds-grid';

    for (const bird of BIRD_SPECIES_CATALOG) {
      const unlocked = state.unlockedSpecies.includes(bird.id);
      const selected = state.selectedSpecies === bird.id;
      const birdDisplayName = tBirdName(bird.id, bird.nameRu);

      const card = document.createElement('div');
      card.className = 'cabinet-bird-card';
      if (selected) card.classList.add('is-selected');
      if (!unlocked) card.classList.add('is-locked');

      const artWrap = document.createElement('div');
      artWrap.className = 'cabinet-bird-art';
      const svg = createBirdIllustrationSVG({
        species: bird.id,
        customPlumage: selected ? this.store.getEffectivePlumage() : null,
        iridescence: selected ? this.store.getEffectiveIridescence() : bird.defaultIridescence,
        showCrown: selected && state.crownEquipped,
        sizePx: 148,
      });
      artWrap.appendChild(svg);

      // Bird Name explicitly placed directly underneath the bird illustration
      const nameEl = document.createElement('div');
      nameEl.className = 'cabinet-bird-name';
      nameEl.textContent = birdDisplayName;

      const latinSub = document.createElement('div');
      latinSub.className = 'cabinet-bird-subname';
      latinSub.textContent = bird.nameEn;

      const descEl = document.createElement('div');
      descEl.className = 'cabinet-bird-desc';
      descEl.textContent = tBirdTagline(bird.id, bird.taglineRu);

      const tapYieldEl = document.createElement('div');
      tapYieldEl.className = 'cabinet-bird-tap-meta';
      tapYieldEl.textContent = `+${bird.tapStars} ★ / ${t('tapWord')} · +${bird.tapPower} ${t('powerSuffix')}`;

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'cabinet-action-btn';

      if (selected) {
        actionBtn.classList.add('is-equipped');
        actionBtn.textContent = t('selectedBtn');
        actionBtn.disabled = true;
      } else if (unlocked) {
        actionBtn.classList.add('is-ready');
        actionBtn.textContent = t('chooseBirdBtn');
        actionBtn.addEventListener('click', () => {
          this.store.unlockOrSelectSpecies(bird.id);
          this.onPurchaseSuccess?.();
        });
      } else {
        const canAfford = state.stars >= bird.priceStars;
        actionBtn.classList.add(canAfford ? 'is-buy' : 'is-cant-afford');
        actionBtn.textContent = `${t('unlockBtn')} · ${bird.priceStars} ★`;
        actionBtn.disabled = !canAfford;
        actionBtn.addEventListener('click', () => {
          if (this.store.unlockOrSelectSpecies(bird.id)) {
            this.onPurchaseSuccess?.();
            this.flashFeedback(`${t('unlockedBirdToast')}: ${birdDisplayName}!`);
          }
        });
      }

      card.appendChild(artWrap);
      card.appendChild(nameEl);
      card.appendChild(latinSub);
      card.appendChild(descEl);
      card.appendChild(tapYieldEl);
      card.appendChild(actionBtn);
      grid.appendChild(card);
    }

    this.bodyEl.appendChild(grid);
  }

  private renderPaintTab(state: PlayerProfileState): void {
    const speciesDef = BIRD_SPECIES_MAP.get(state.selectedSpecies) ?? BIRD_SPECIES_CATALOG[0];

    const layout = document.createElement('div');
    layout.className = 'cabinet-paint-layout';

    // Left live bird preview + Iridescence + Reset
    const previewCol = document.createElement('div');
    previewCol.className = 'cabinet-paint-preview-col';

    const previewCard = document.createElement('div');
    previewCard.className = 'cabinet-paint-preview-card';

    const previewSvg = createBirdIllustrationSVG({
      species: state.selectedSpecies,
      customPlumage: this.store.getEffectivePlumage(),
      iridescence: this.store.getEffectiveIridescence(),
      showCrown: state.crownEquipped,
      sizePx: 220,
    });
    previewCard.appendChild(previewSvg);

    const previewTitle = document.createElement('div');
    previewTitle.className = 'cabinet-bird-name';
    previewTitle.textContent = tBirdName(speciesDef.id, speciesDef.nameRu);
    previewCard.appendChild(previewTitle);

    const iridBtn = document.createElement('button');
    iridBtn.type = 'button';
    iridBtn.className = 'cabinet-action-btn';
    if (!state.unlockedIridescence) {
      const canBuy = state.stars >= PlayerProfileStore.IRIDESCENCE_PRICE;
      iridBtn.classList.add(canBuy ? 'is-buy' : 'is-cant-afford');
      iridBtn.textContent = `${t('iridescenceBuy')} · ${PlayerProfileStore.IRIDESCENCE_PRICE} ★`;
      iridBtn.disabled = !canBuy;
    } else {
      iridBtn.classList.add(state.iridescenceEnabled ? 'is-equipped' : 'is-ready');
      iridBtn.textContent = state.iridescenceEnabled
        ? t('iridescenceOn')
        : t('iridescenceOff');
    }
    iridBtn.addEventListener('click', () => {
      if (this.store.unlockOrToggleIridescence()) {
        this.onPurchaseSuccess?.();
      }
    });

    const resetPaintBtn = document.createElement('button');
    resetPaintBtn.type = 'button';
    resetPaintBtn.className = 'cabinet-secondary-btn';
    resetPaintBtn.textContent = t('resetNaturalBtn');
    resetPaintBtn.addEventListener('click', () => {
      this.store.clearCustomPlumage();
      this.onPurchaseSuccess?.();
    });

    previewCard.appendChild(iridBtn);
    previewCard.appendChild(resetPaintBtn);
    previewCol.appendChild(previewCard);

    // Right studio controls (Presets + Zone Painting + Pigment Packs)
    const studioCol = document.createElement('div');
    studioCol.className = 'cabinet-paint-studio-col';

    // 1. Designer Presets
    const presetHeading = document.createElement('div');
    presetHeading.className = 'cabinet-sub-heading';
    presetHeading.textContent = t('presetsHeading');
    studioCol.appendChild(presetHeading);

    const presetsGrid = document.createElement('div');
    presetsGrid.className = 'cabinet-presets-grid';
    for (const preset of PLUMAGE_PRESETS) {
      const unlocked = state.unlockedPresets.includes(preset.id);
      const selected = state.selectedPresetId === preset.id;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'cabinet-preset-card';
      if (selected) card.classList.add('is-selected');
      const canAfford = unlocked || state.stars >= preset.priceStars;
      if (!canAfford) card.disabled = true;

      const dots = document.createElement('div');
      dots.className = 'cabinet-preset-dots';
      const dotHexes = [
        preset.colors.crown ?? speciesDef.palette.crown,
        preset.colors.mantle ?? speciesDef.palette.mantle,
        preset.colors.breast ?? speciesDef.palette.breast,
        preset.colors.wingBar ?? speciesDef.palette.wingBar,
      ];
      for (const h of dotHexes) {
        const dot = document.createElement('span');
        dot.className = 'cabinet-color-dot';
        dot.style.backgroundColor = hexToCss(h);
        dots.appendChild(dot);
      }

      const name = document.createElement('div');
      name.className = 'cabinet-preset-name';
      name.textContent = tPresetName(preset.id, preset.nameRu);

      const price = document.createElement('div');
      price.className = 'cabinet-preset-price';
      price.textContent = selected
        ? t('activeLabel')
        : unlocked
          ? t('chooseShort')
          : `${preset.priceStars} ★`;

      card.appendChild(dots);
      card.appendChild(name);
      card.appendChild(price);

      card.addEventListener('click', () => {
        if (this.store.unlockOrApplyPreset(preset.id)) {
          this.onPurchaseSuccess?.();
        }
      });

      presetsGrid.appendChild(card);
    }
    studioCol.appendChild(presetsGrid);

    // 2. Zone-by-Zone Painter
    const zoneHeading = document.createElement('div');
    zoneHeading.className = 'cabinet-sub-heading';
    zoneHeading.textContent = t('zonePaintHeading');
    studioCol.appendChild(zoneHeading);

    const zoneTabs = document.createElement('div');
    zoneTabs.className = 'cabinet-zone-tabs';
    for (const z of PAINT_ZONES) {
      const zBtn = document.createElement('button');
      zBtn.type = 'button';
      zBtn.className = 'cabinet-zone-btn';
      if (z.id === this.activeZone) zBtn.classList.add('is-active');
      zBtn.textContent = tZoneLabel(z.id, z.labelRu);
      zBtn.addEventListener('click', () => {
        this.activeZone = z.id;
        this.render();
      });
      zoneTabs.appendChild(zBtn);
    }
    studioCol.appendChild(zoneTabs);

    // Paint Packs + Swatches
    for (const pack of PAINT_PACKS) {
      const packUnlocked = state.unlockedPaintPacks.includes(pack.id);
      const packName = tPackName(pack.id, pack.nameRu);
      const packBlock = document.createElement('div');
      packBlock.className = 'cabinet-pack-row';

      const packTop = document.createElement('div');
      packTop.className = 'cabinet-pack-top';
      const packTitle = document.createElement('span');
      packTitle.className = 'cabinet-pack-title';
      packTitle.textContent = packName;
      packTop.appendChild(packTitle);

      if (!packUnlocked) {
        const buyPackBtn = document.createElement('button');
        buyPackBtn.type = 'button';
        buyPackBtn.className = 'cabinet-mini-buy-btn';
        const canAfford = state.stars >= pack.priceStars;
        buyPackBtn.disabled = !canAfford;
        buyPackBtn.textContent = `${t('unlockPackBtn')} · ${pack.priceStars} ★`;
        buyPackBtn.addEventListener('click', () => {
          if (this.store.unlockPaintPack(pack.id)) {
            this.onPurchaseSuccess?.();
            this.flashFeedback(`${t('unlockedPackToast')}: ${packName}!`);
          }
        });
        packTop.appendChild(buyPackBtn);
      }
      packBlock.appendChild(packTop);

      const swatchesWrap = document.createElement('div');
      swatchesWrap.className = 'cabinet-swatches-row';
      const currentZoneHex =
        (state.customPlumage[this.activeZone] as number | undefined) ??
        (speciesDef.palette[this.activeZone] as number);

      for (const sw of PAINT_SWATCHES.filter((s) => s.packId === pack.id)) {
        const swLabel = tSwatchName(sw.id, sw.nameRu);
        const swBtn = document.createElement('button');
        swBtn.type = 'button';
        swBtn.className = 'cabinet-swatch-btn';
        if (!packUnlocked) swBtn.classList.add('is-locked');
        if (currentZoneHex === sw.hex) swBtn.classList.add('is-selected');
        swBtn.disabled = !packUnlocked;
        swBtn.title = swLabel;
        swBtn.setAttribute('aria-label', swLabel);

        const circle = document.createElement('span');
        circle.className = 'cabinet-swatch-circle';
        circle.style.backgroundColor = hexToCss(sw.hex);

        const label = document.createElement('span');
        label.className = 'cabinet-swatch-label';
        label.textContent = swLabel;

        swBtn.appendChild(circle);
        swBtn.appendChild(label);
        swBtn.addEventListener('click', () => {
          this.store.setZoneColor(this.activeZone, sw.hex);
          this.onPurchaseSuccess?.();
        });
        swatchesWrap.appendChild(swBtn);
      }

      packBlock.appendChild(swatchesWrap);
      studioCol.appendChild(packBlock);
    }

    layout.appendChild(previewCol);
    layout.appendChild(studioCol);
    this.bodyEl.appendChild(layout);
  }

  private renderTrailsTab(state: PlayerProfileState): void {
    const hint = document.createElement('div');
    hint.className = 'cabinet-section-hint';
    hint.textContent = t('trailsHint');
    this.bodyEl.appendChild(hint);

    const grid = document.createElement('div');
    grid.className = 'cabinet-trails-grid';

    for (const trail of WING_TRAIL_CATALOG) {
      const unlocked = state.unlockedTrails.includes(trail.id);
      const selected = state.selectedTrail === trail.id;
      const trailDisplay = tTrailName(trail.id, trail.nameRu);

      const card = document.createElement('div');
      card.className = 'cabinet-trail-card';
      if (selected) card.classList.add('is-selected');

      const previewRibbon = document.createElement('div');
      previewRibbon.className = 'cabinet-trail-ribbon';
      previewRibbon.style.background = `linear-gradient(90deg, transparent 0%, ${hexToCss(trail.colorHex)} 60%, ${hexToCss(trail.sparkleHex ?? trail.colorHex)} 100%)`;

      const name = document.createElement('div');
      name.className = 'cabinet-bird-name';
      name.textContent = trailDisplay;

      const sub = document.createElement('div');
      sub.className = 'cabinet-bird-desc';
      sub.textContent = tTrailSub(trail.id, trail.subtitleRu);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cabinet-action-btn';
      if (selected) {
        btn.classList.add('is-equipped');
        btn.textContent = t('activeTrail');
        btn.disabled = true;
      } else if (unlocked) {
        btn.classList.add('is-ready');
        btn.textContent = t('equipTrail');
        btn.addEventListener('click', () => {
          this.store.unlockOrSelectTrail(trail.id as WingTrailId);
          this.onPurchaseSuccess?.();
        });
      } else {
        const canBuy = state.stars >= trail.priceStars;
        btn.classList.add(canBuy ? 'is-buy' : 'is-cant-afford');
        btn.textContent = `${t('unlockBtn')} · ${trail.priceStars} ★`;
        btn.disabled = !canBuy;
        btn.addEventListener('click', () => {
          if (this.store.unlockOrSelectTrail(trail.id as WingTrailId)) {
            this.onPurchaseSuccess?.();
            this.flashFeedback(`${t('activatedTrailToast')}: ${trailDisplay}!`);
          }
        });
      }

      card.appendChild(previewRibbon);
      card.appendChild(name);
      card.appendChild(sub);
      card.appendChild(btn);
      grid.appendChild(card);
    }

    // Royal Crown Card
    const crownCard = document.createElement('div');
    crownCard.className = 'cabinet-trail-card is-crown-card';
    if (state.crownEquipped) crownCard.classList.add('is-selected');

    const crownArt = document.createElement('div');
    crownArt.className = 'cabinet-crown-emblem';
    crownArt.textContent = '♛';

    const crownName = document.createElement('div');
    crownName.className = 'cabinet-bird-name';
    crownName.textContent = t('crownTitle');

    const crownSub = document.createElement('div');
    crownSub.className = 'cabinet-bird-desc';
    crownSub.textContent = state.crownUnlocked
      ? t('crownDescUnlocked')
      : t('crownDescLocked');

    const crownBtn = document.createElement('button');
    crownBtn.type = 'button';
    crownBtn.className = 'cabinet-action-btn';
    if (!state.crownUnlocked) {
      const canBuy = state.stars >= PlayerProfileStore.EARLY_CROWN_PRICE;
      crownBtn.classList.add(canBuy ? 'is-buy' : 'is-cant-afford');
      crownBtn.textContent = `${t('unlockEarlyCrown')} · ${PlayerProfileStore.EARLY_CROWN_PRICE} ★`;
      crownBtn.disabled = !canBuy;
    } else {
      crownBtn.classList.add(state.crownEquipped ? 'is-equipped' : 'is-ready');
      crownBtn.textContent = state.crownEquipped ? t('removeCrown') : t('wearCrown');
    }
    crownBtn.addEventListener('click', () => {
      if (this.store.unlockOrToggleCrown()) {
        this.onPurchaseSuccess?.();
      }
    });

    crownCard.appendChild(crownArt);
    crownCard.appendChild(crownName);
    crownCard.appendChild(crownSub);
    crownCard.appendChild(crownBtn);
    grid.appendChild(crownCard);

    this.bodyEl.appendChild(grid);
  }

  private renderLeadersTab(state: PlayerProfileState): void {
    const rankInfo = getLeaderRankInfo(state.stats.leaderPower);
    const tapInfo = this.store.getCurrentTapBreakdown();
    const speciesDef = BIRD_SPECIES_MAP.get(state.selectedSpecies) ?? BIRD_SPECIES_CATALOG[0];
    const currentRankTitle = tRankTitle(rankInfo.current.id, rankInfo.current.titleRu);
    const nextRankTitle = rankInfo.next
      ? tRankTitle(rankInfo.next.id, rankInfo.next.titleRu)
      : '';

    const grid = document.createElement('div');
    grid.className = 'cabinet-profile-grid';

    // Left Card: Leader Power, Rank Bar & Tap Upgrade
    const rankCard = document.createElement('div');
    rankCard.className = 'cabinet-profile-card';

    const rankHead = document.createElement('div');
    rankHead.className = 'cabinet-sub-heading';
    rankHead.textContent = `${t('leaderRankLabel')}: ${currentRankTitle}`;

    const rankMeta = document.createElement('div');
    rankMeta.className = 'cabinet-leader-power-row';
    rankMeta.textContent = rankInfo.next
      ? `${t('powerLabel')}: ${state.stats.leaderPower} · ${t('untilRank')} «${nextRankTitle}»: ${rankInfo.next.minPower - state.stats.leaderPower}`
      : `${t('powerLabel')}: ${state.stats.leaderPower} · ${t('maxRankReached')}`;

    const progressTrack = document.createElement('div');
    progressTrack.className = 'cabinet-progress-track';
    const progressFill = document.createElement('div');
    progressFill.className = 'cabinet-progress-fill';
    progressFill.style.width = `${Math.round(rankInfo.progress * 100)}%`;
    progressFill.style.backgroundColor = rankInfo.current.powerBadgeColor;
    progressTrack.appendChild(progressFill);

    const tapStats = document.createElement('div');
    tapStats.className = 'cabinet-stats-list';
    const tapRows: Array<[string, string]> = [
      [t('currentBirdLabel'), tBirdName(speciesDef.id, speciesDef.nameRu)],
      [t('skyTapIncomeLabel'), `+${tapInfo.effectiveStarsPerTap} ★ (${t('comboUpTo')})`],
      [t('powerPerTapLabel'), `+${tapInfo.effectivePowerPerTap}`],
      [t('totalTapsLabel'), `${state.stats.totalTaps}`],
      [t('bestComboLabel'), `×${state.stats.bestCombo}`],
    ];
    for (const [label, val] of tapRows) {
      const row = document.createElement('div');
      row.className = 'cabinet-stat-row';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('strong');
      v.textContent = val;
      row.appendChild(l);
      row.appendChild(v);
      tapStats.appendChild(row);
    }

    const upgradeBtn = document.createElement('button');
    upgradeBtn.type = 'button';
    upgradeBtn.className = 'cabinet-action-btn';
    if (tapInfo.nextUpgradeCost === null) {
      upgradeBtn.classList.add('is-equipped');
      upgradeBtn.disabled = true;
      upgradeBtn.textContent = t('wingPowerMax');
    } else {
      const canBuy = state.stars >= tapInfo.nextUpgradeCost;
      upgradeBtn.classList.add(canBuy ? 'is-buy' : 'is-cant-afford');
      upgradeBtn.disabled = !canBuy;
      upgradeBtn.textContent = `${t('upgradeTapBtn')} (${t('lvShort')} ${tapInfo.upgradeLevel} → ${tapInfo.upgradeLevel + 1}) · ${tapInfo.nextUpgradeCost} ★`;
      upgradeBtn.addEventListener('click', () => {
        if (this.store.upgradeTapPower()) {
          this.onPurchaseSuccess?.();
          this.flashFeedback(`${t('tapUpgradedToast')} ${this.store.getState().tapUpgradeLevel}!`);
        }
      });
    }

    const tapHint = document.createElement('div');
    tapHint.className = 'cabinet-earn-guide';
    tapHint.textContent = t('tapGuideText');

    rankCard.appendChild(rankHead);
    rankCard.appendChild(rankMeta);
    rankCard.appendChild(progressTrack);
    rankCard.appendChild(tapStats);
    rankCard.appendChild(upgradeBtn);
    rankCard.appendChild(tapHint);

    // Right Card: Neighborhood / Cloud Leaderboard
    const boardCard = document.createElement('div');
    boardCard.className = 'cabinet-profile-card';

    const boardHead = document.createElement('div');
    boardHead.className = 'cabinet-sub-heading';
    boardHead.textContent = this.cloudLeaders
      ? t('leaderboardCloudTitle')
      : t('leaderboardLocalTitle');
    boardCard.appendChild(boardHead);

    type LeaderBoardRow = {
      name: string;
      species: BirdSpecies;
      power: number;
      taps: number;
      isPlayer: boolean;
    };

    const merged: LeaderBoardRow[] = RIVAL_LEADERS.map((r) => ({
      name: r.nameRu,
      species: r.species,
      power: r.leaderPower,
      taps: r.taps,
      isPlayer: false,
    }));
    if (this.cloudLeaders) {
      for (const c of this.cloudLeaders) {
        if (c.playerName === state.playerName) continue;
        merged.push({
          name: c.isVerified ? `${c.playerName} ✓` : c.playerName,
          species: c.species,
          power: c.leaderPower,
          taps: c.totalTaps,
          isPlayer: false,
        });
      }
    }
    merged.push({
      name: `${state.playerName} ${t('youMarker')}`,
      species: state.selectedSpecies,
      power: state.stats.leaderPower,
      taps: state.stats.totalTaps,
      isPlayer: true,
    });
    merged.sort((a, b) => b.power - a.power);

    const listWrap = document.createElement('div');
    listWrap.className = 'cabinet-leaderboard-list';
    merged.forEach((entry, idx) => {
      const sp = BIRD_SPECIES_MAP.get(entry.species);
      const row = document.createElement('div');
      row.className = entry.isPlayer
        ? 'cabinet-leader-row is-player'
        : 'cabinet-leader-row';

      const place = document.createElement('span');
      place.className = 'cabinet-leader-place';
      place.textContent = `#${idx + 1}`;

      const info = document.createElement('div');
      info.className = 'cabinet-leader-info';
      const title = document.createElement('div');
      title.className = 'cabinet-leader-name';
      title.textContent = entry.name;
      const sub = document.createElement('div');
      sub.className = 'cabinet-leader-sub';
      const birdName = sp ? tBirdName(sp.id, sp.nameRu) : t('birdFallback');
      sub.textContent = `${birdName} · ${entry.taps} ${t('tapsPlural')}`;
      info.appendChild(title);
      info.appendChild(sub);

      const score = document.createElement('strong');
      score.className = 'cabinet-leader-score';
      score.textContent = `${entry.power}`;

      row.appendChild(place);
      row.appendChild(info);
      row.appendChild(score);
      listWrap.appendChild(row);
    });
    boardCard.appendChild(listWrap);

    grid.appendChild(rankCard);
    grid.appendChild(boardCard);
    this.bodyEl.appendChild(grid);
  }

  private renderProfileTab(state: PlayerProfileState): void {
    const profileGrid = document.createElement('div');
    profileGrid.className = 'cabinet-profile-grid';

    // Identity + Daily Bonus Card
    const idCard = document.createElement('div');
    idCard.className = 'cabinet-profile-card';

    const nameTitle = document.createElement('div');
    nameTitle.className = 'cabinet-sub-heading';
    nameTitle.textContent = t('pilotNameAndBonus');

    const nameRow = document.createElement('div');
    nameRow.className = 'cabinet-name-form';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 24;
    nameInput.value = state.playerName;
    nameInput.className = 'cabinet-text-input';
    nameInput.setAttribute('aria-label', t('pilotNameAria'));

    const saveNameBtn = document.createElement('button');
    saveNameBtn.type = 'button';
    saveNameBtn.className = 'cabinet-action-btn is-ready';
    saveNameBtn.textContent = t('saveBtn');
    saveNameBtn.addEventListener('click', () => {
      this.store.setPlayerName(nameInput.value);
      this.flashFeedback(t('nameSavedToast'));
    });
    nameInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Enter') {
        this.store.setPlayerName(nameInput.value);
        this.flashFeedback(t('nameSavedToast'));
      }
    });

    nameRow.appendChild(nameInput);
    nameRow.appendChild(saveNameBtn);

    const dailyBtn = document.createElement('button');
    dailyBtn.type = 'button';
    dailyBtn.className = 'cabinet-action-btn';
    const canClaim = this.store.canClaimDailyBonus();
    if (canClaim) {
      dailyBtn.classList.add('is-buy');
      dailyBtn.textContent = `${t('claimDailyBtn')} (+${PlayerProfileStore.DAILY_BONUS_STARS} ★)`;
      dailyBtn.addEventListener('click', () => {
        if (this.store.claimDailyBonus()) {
          this.onPurchaseSuccess?.();
          this.flashFeedback(`${t('claimedDailyToast')} +${PlayerProfileStore.DAILY_BONUS_STARS} ★!`);
        }
      });
    } else {
      dailyBtn.classList.add('is-equipped');
      dailyBtn.disabled = true;
      dailyBtn.textContent = t('dailyAlreadyClaimed');
    }

    const earnGuide = document.createElement('div');
    earnGuide.className = 'cabinet-earn-guide';
    earnGuide.textContent = t('earnGuide');

    idCard.appendChild(nameTitle);
    idCard.appendChild(nameRow);
    idCard.appendChild(dailyBtn);
    idCard.appendChild(earnGuide);

    // Stats Card
    const statsCard = document.createElement('div');
    statsCard.className = 'cabinet-profile-card';

    const statsTitle = document.createElement('div');
    statsTitle.className = 'cabinet-sub-heading';
    statsTitle.textContent = t('flightLogHeading');
    statsCard.appendChild(statsTitle);

    const statRows: Array<[string, string]> = [
      [t('statTotalEarned'), `${state.totalStarsEarned} ★`],
      [t('statTotalSpent'), `${state.totalStarsSpent} ★`],
      [t('statUnlockedBirds'), `${state.unlockedSpecies.length} / ${BIRD_SPECIES_CATALOG.length}`],
      [t('statDistance'), `${Math.round(state.stats.flightMeters)} ${t('unitMeters')}`],
      [t('statFlightTime'), `${Math.round(state.stats.flightSeconds)} ${t('unitSeconds')}`],
      [t('statMaxSpeed'), `${Math.round(state.stats.maxSpeedKmh)} ${t('unitKmh')}`],
      [t('statMaxAlt'), `${Math.round(state.stats.maxAltitudeM)} ${t('unitMeters')}`],
      [t('statSeeds'), `${state.stats.seedsEaten}`],
      [t('statDeeds'), `${state.stats.deedsCompleted}`],
    ];

    const statsList = document.createElement('div');
    statsList.className = 'cabinet-stats-list';
    for (const [label, val] of statRows) {
      const row = document.createElement('div');
      row.className = 'cabinet-stat-row';
      const l = document.createElement('span');
      l.textContent = label;
      const v = document.createElement('strong');
      v.textContent = val;
      row.appendChild(l);
      row.appendChild(v);
      statsList.appendChild(row);
    }
    statsCard.appendChild(statsList);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'cabinet-danger-btn';
    resetBtn.textContent = this.resetConfirmArmed
      ? t('resetConfirmArm')
      : t('resetProfileBtn');
    resetBtn.addEventListener('click', () => {
      if (!this.resetConfirmArmed) {
        this.resetConfirmArmed = true;
        this.render();
        return;
      }
      this.resetConfirmArmed = false;
      this.store.resetProfile();
      this.onProfileReset?.();
      this.onPurchaseSuccess?.();
      this.flashFeedback(t('resetProfileToast'));
    });
    statsCard.appendChild(resetBtn);

    profileGrid.appendChild(idCard);
    profileGrid.appendChild(statsCard);
    this.bodyEl.appendChild(profileGrid);
  }

  private renderDonorsTab(state: PlayerProfileState): void {
    const grid = document.createElement('div');
    grid.className = 'cabinet-profile-grid';

    // Left Card: Donate Telegram Stars & Post-Payment Thank-You Card
    const donateCard = document.createElement('div');
    donateCard.className = 'cabinet-profile-card';

    if (this.thankYouInfo) {
      const thankBox = document.createElement('div');
      thankBox.className = 'cabinet-thankyou-card';

      const thankEmblem = document.createElement('div');
      thankEmblem.className = 'cabinet-thankyou-emblem';
      thankEmblem.textContent = '🌟';

      const thankTitle = document.createElement('div');
      thankTitle.className = 'cabinet-thankyou-title';
      thankTitle.textContent = `${t('donateThankTitle')} (+${this.thankYouInfo.starsAmount} 🌟)`;

      const thankBody = document.createElement('div');
      thankBody.className = 'cabinet-thankyou-body';
      thankBody.textContent = `${this.thankYouInfo.donorName}: ${t('donateThankBody')} (+${this.thankYouInfo.bonusGameStars} ★)`;

      const thankBtn = document.createElement('button');
      thankBtn.type = 'button';
      thankBtn.className = 'cabinet-action-btn is-ready';
      thankBtn.textContent = t('donateThankAnother');
      thankBtn.addEventListener('click', () => {
        this.thankYouInfo = null;
        this.render();
      });

      thankBox.appendChild(thankEmblem);
      thankBox.appendChild(thankTitle);
      thankBox.appendChild(thankBody);
      thankBox.appendChild(thankBtn);
      donateCard.appendChild(thankBox);
    }

    const donateHead = document.createElement('div');
    donateHead.className = 'cabinet-sub-heading';
    donateHead.textContent = t('donateCardTitle');

    const donateDesc = document.createElement('div');
    donateDesc.className = 'cabinet-section-hint cabinet-donate-desc';
    donateDesc.textContent = t('donateCardDesc');

    donateCard.appendChild(donateHead);
    donateCard.appendChild(donateDesc);

    const tiersGrid = document.createElement('div');
    tiersGrid.className = 'cabinet-donate-tiers';
    for (const tier of DONATION_TIER_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        this.selectedTierId === tier.id
          ? 'cabinet-donate-tier-btn is-selected'
          : 'cabinet-donate-tier-btn';

      const starsLine = document.createElement('span');
      starsLine.className = 'cabinet-donate-tier-stars';
      starsLine.textContent = `${tier.stars} 🌟`;

      const nameLine = document.createElement('span');
      nameLine.className = 'cabinet-donate-tier-name';
      nameLine.textContent = t(tier.i18nKey);

      const bonusLine = document.createElement('span');
      bonusLine.className = 'cabinet-donate-tier-bonus';
      bonusLine.textContent = `+${tier.bonusGameStars} ★`;

      btn.appendChild(starsLine);
      btn.appendChild(nameLine);
      btn.appendChild(bonusLine);
      btn.addEventListener('click', () => {
        this.selectedTierId = tier.id;
        this.render();
      });
      tiersGrid.appendChild(btn);
    }
    donateCard.appendChild(tiersGrid);

    const activeTier =
      DONATION_TIER_OPTIONS.find((item) => item.id === this.selectedTierId) ??
      DONATION_TIER_OPTIONS[1];
    const inAppSupported = this.canPayInApp?.() ?? false;

    if (inAppSupported) {
      const payBtn = document.createElement('button');
      payBtn.type = 'button';
      payBtn.className = 'cabinet-action-btn is-buy cabinet-donate-cta';
      payBtn.disabled = this.donatingInFlight;
      payBtn.textContent = this.donatingInFlight
        ? t('donateOpeningBtn')
        : `${t('donatePayBtnPrefix')} ${activeTier.stars} 🌟`;
      payBtn.addEventListener('click', () => {
        if (this.donatingInFlight || !this.onDonateTier) return;
        this.donatingInFlight = true;
        this.render();
        void this.onDonateTier(activeTier.id, state.selectedSpecies)
          .then((outcome) => {
            this.donatingInFlight = false;
            if (outcome.status === 'paid') {
              this.thankYouInfo = {
                starsAmount: outcome.starsAmount,
                bonusGameStars: outcome.bonusGameStars,
                donorName: this.store.getState().playerName,
              };
              // Refresh donors leaderboard after webhook writes D1
              this.loadDonorsLeaderboard();
              window.setTimeout(() => {
                if (this.isOpen && this.activeTab === 'donors') this.loadDonorsLeaderboard();
              }, 950);
              window.setTimeout(() => {
                if (this.isOpen && this.activeTab === 'donors') this.loadDonorsLeaderboard();
              }, 2400);
            } else if (outcome.status === 'cancelled') {
              this.flashFeedback(t('donateCancelledToast'));
            } else {
              this.flashFeedback(outcome.errorMessage || t('donateErrorToast'));
            }
            if (this.isOpen) this.render();
          })
          .catch(() => {
            this.donatingInFlight = false;
            this.flashFeedback(t('donateErrorToast'));
            if (this.isOpen) this.render();
          });
      });
      donateCard.appendChild(payBtn);
    } else {
      const browserHint = document.createElement('div');
      browserHint.className = 'cabinet-earn-guide';
      browserHint.textContent = t('donateBrowserHint');
      donateCard.appendChild(browserHint);

      const openTgBtn = document.createElement('button');
      openTgBtn.type = 'button';
      openTgBtn.className = 'cabinet-action-btn is-buy cabinet-donate-cta';
      openTgBtn.textContent = t('donateOpenTelegramBtn');
      openTgBtn.addEventListener('click', () => {
        this.onOpenBotDonate?.(this.donorsData?.botUsername);
      });
      donateCard.appendChild(openTgBtn);
    }

    // Right Card: Star Donors Leaderboard (Кто донатил звёзды 🌟)
    const hallCard = document.createElement('div');
    hallCard.className = 'cabinet-profile-card';

    const hallTop = document.createElement('div');
    hallTop.className = 'cabinet-donors-header';

    const hallHead = document.createElement('div');
    hallHead.className = 'cabinet-sub-heading';
    hallHead.textContent = t('donorsHallTitle');
    hallTop.appendChild(hallHead);

    const totalStarsDonated = this.donorsData?.totalStarsDonated ?? 0;
    if (totalStarsDonated > 0) {
      const totalMeta = document.createElement('span');
      totalMeta.className = 'cabinet-donors-total';
      totalMeta.textContent = `${t('donorsTotalCollected')}: ${totalStarsDonated} 🌟`;
      hallTop.appendChild(totalMeta);
    }
    hallCard.appendChild(hallTop);

    const donors = this.donorsData?.donors ?? [];
    if (this.donorsLoading && donors.length === 0) {
      const loadingMsg = document.createElement('div');
      loadingMsg.className = 'cabinet-earn-guide';
      loadingMsg.textContent = t('donorsLoadingText');
      hallCard.appendChild(loadingMsg);
    } else if (donors.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'cabinet-earn-guide';
      emptyMsg.textContent = t('donorsEmptyText');
      hallCard.appendChild(emptyMsg);
    } else {
      const myPlayerId = this.getVerifiedPlayerId?.() ?? '';
      const listWrap = document.createElement('div');
      listWrap.className = 'cabinet-leaderboard-list';
      donors.forEach((donor, idx) => {
        const sp = BIRD_SPECIES_MAP.get(donor.species);
        const isMe = Boolean(myPlayerId && donor.playerId === myPlayerId);
        const row = document.createElement('div');
        row.className = isMe ? 'cabinet-leader-row is-player' : 'cabinet-leader-row';

        const place = document.createElement('span');
        place.className = 'cabinet-leader-place';
        place.textContent = `#${idx + 1}`;

        const info = document.createElement('div');
        info.className = 'cabinet-leader-info';

        const title = document.createElement('div');
        title.className = 'cabinet-leader-name';
        title.textContent = isMe ? `${donor.playerName} ${t('youMarker')}` : donor.playerName;

        const sub = document.createElement('div');
        sub.className = 'cabinet-leader-sub';
        const birdName = sp ? tBirdName(sp.id, sp.nameRu) : t('birdFallback');
        sub.textContent = `${birdName} · ${donor.donationCount} ${t('giftsPlural')}`;

        info.appendChild(title);
        info.appendChild(sub);

        const score = document.createElement('strong');
        score.className = 'cabinet-leader-score';
        score.textContent = `${donor.totalStars} 🌟`;

        row.appendChild(place);
        row.appendChild(info);
        row.appendChild(score);
        listWrap.appendChild(row);
      });
      hallCard.appendChild(listWrap);
    }

    grid.appendChild(donateCard);
    grid.appendChild(hallCard);
    this.bodyEl.appendChild(grid);
  }
}
