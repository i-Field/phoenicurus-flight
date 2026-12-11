import type { BirdMode } from '../entities/SparrowController.ts';
import { subscribeLanguage, t, tDeedLabel } from '../game/I18n.ts';
import { LanguageSwitcher } from './LanguageSwitcher.ts';

export type SparrowDeedId =
  | 'croissant_heist'
  | 'coffee_bowling'
  | 'sleepy_sugar'
  | 'pigeon_scatter'
  | 'picnic_raid'
  | 'busker_coins'
  | 'canal_prank'
  | 'painter_muse'
  | 'apple_avalanche'
  | 'music_box'
  | 'belfry_bell'
  | 'sky_sanctuary';

export interface SparrowDeedDef {
  id: SparrowDeedId;
  label: string;
}

export const SPARROW_DEEDS: readonly SparrowDeedDef[] = [
  {
    id: 'croissant_heist',
    label: 'Snatch a warm croissant from the boulangerie',
  },
  {
    id: 'coffee_bowling',
    label: 'Bowl a giant to-go coffee cup off a bistro table',
  },
  {
    id: 'sleepy_sugar',
    label: "Drop a sugar cube into the drowsy commuter's mug",
  },
  {
    id: 'pigeon_scatter',
    label: 'Swoop or chirp to scatter the fountain pigeon flock',
  },
  {
    id: 'picnic_raid',
    label: 'Peck open the wicker picnic basket in the gazebo',
  },
  {
    id: 'busker_coins',
    label: "Toss 3 shiny coins into the busker's guitar case",
  },
  {
    id: 'canal_prank',
    label: 'Ring a vintage bicycle bell or topple a gelato cone',
  },
  {
    id: 'painter_muse',
    label: 'Bring glasses & 2 blossoms to the balcony painter',
  },
  {
    id: 'apple_avalanche',
    label: "Topple the fruit vendor's stacked apple pyramid",
  },
  {
    id: 'music_box',
    label: 'Wind the bookshop music box with the brass key',
  },
  {
    id: 'belfry_bell',
    label: 'Peck the great bronze bell atop the clocktower',
  },
  {
    id: 'sky_sanctuary',
    label: 'Weave 4 treasures into the Clocktower Sky Nest',
  },
];

interface CachedDeedRow {
  li: HTMLLIElement;
  check: HTMLSpanElement;
  labelEl: HTMLSpanElement;
}

/**
 * Compact French-postcard Mischief & Deeds HUD + Star Balance Cabinet Button + Flight Telemetry.
 * Built with safe DOM APIs (createElement, textContent; no innerHTML).
 */
export class SparrowJournalHUD {
  private readonly root: HTMLDivElement;
  private readonly pillBtn: HTMLButtonElement;
  private readonly cabinetBtn: HTMLButtonElement;
  private readonly cabinetLabelEl: HTMLSpanElement;
  private readonly donateBtn: HTMLButtonElement;
  private readonly donateLabelEl: HTMLSpanElement;
  private readonly langSwitcher: LanguageSwitcher;
  private readonly starCountEl: HTMLSpanElement;
  private readonly seedCountEl: HTMLSpanElement;
  private readonly deedCountEl: HTMLSpanElement;
  private readonly keyCapEl: HTMLElement;
  private readonly cabinetKeyCapEl: HTMLElement;
  private readonly cardEl: HTMLDivElement;
  private readonly toastHost: HTMLDivElement;
  private readonly telemetryEl: HTMLDivElement;
  private readonly telemetrySpeciesEl: HTMLSpanElement;
  private readonly telemetryMetricsEl: HTMLSpanElement;
  private readonly tapperHudEl: HTMLDivElement;
  private readonly tapperBtn: HTMLButtonElement;
  private readonly tapperTitleEl: HTMLSpanElement;
  private readonly tapperValueEl: HTMLSpanElement;
  private readonly tapperLeaderEl: HTMLDivElement;
  private readonly tapperPopupsEl: HTMLDivElement;

  private lastTelemetry: {
    speedKmh: number;
    altitudeM: number;
    mode: BirdMode;
    speciesName: string;
  } = { speedKmh: 0, altitudeM: 12, mode: 'perched', speciesName: '' };
  private lastTapperOpts: {
    starsPerTap: number;
    leaderPower: number;
    rankTitle: string;
    combo: number;
    isFlying: boolean;
  } = { starsPerTap: 1, leaderPower: 0, rankTitle: '', combo: 0, isFlying: false };

  private readonly rowElements = new Map<SparrowDeedId, CachedDeedRow>();
  private readonly completed = new Set<SparrowDeedId>();
  private expanded = false;
  private visible = false;
  private cabinetVisible = false;
  private mobileMode = false;
  public onToggleMute?: () => boolean;
  public onOpenCabinet?: () => void;
  public onOpenDonate?: () => void;
  public onTapAction?: () => void;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'journal-hud is-cabinet-hidden';
    this.root.setAttribute('aria-hidden', 'false');

    const topBar = document.createElement('div');
    topBar.className = 'journal-top-bar';

    // Top-left compact interactive deeds pill (hidden during indoor tutorial)
    this.pillBtn = document.createElement('button');
    this.pillBtn.type = 'button';
    this.pillBtn.className = 'journal-pill is-hidden';
    this.pillBtn.setAttribute('aria-expanded', 'false');
    this.pillBtn.setAttribute('aria-label', 'Toggle Deeds List (Key J)');

    const seedWrap = document.createElement('span');
    seedWrap.className = 'journal-stat';
    const seedDot = document.createElement('span');
    seedDot.className = 'journal-seed-dot';
    seedDot.setAttribute('aria-hidden', 'true');
    this.seedCountEl = document.createElement('span');
    this.seedCountEl.textContent = '0';
    seedWrap.appendChild(seedDot);
    seedWrap.appendChild(this.seedCountEl);

    const divider = document.createElement('span');
    divider.className = 'journal-sep';
    divider.setAttribute('aria-hidden', 'true');
    divider.textContent = '·';

    this.deedCountEl = document.createElement('span');
    this.deedCountEl.className = 'journal-stat';
    this.deedCountEl.textContent = `0 / ${SPARROW_DEEDS.length}`;

    this.keyCapEl = document.createElement('kbd');
    this.keyCapEl.className = 'journal-tab-key';
    this.keyCapEl.textContent = 'J';

    this.pillBtn.appendChild(seedWrap);
    this.pillBtn.appendChild(divider);
    this.pillBtn.appendChild(this.deedCountEl);
    this.pillBtn.appendChild(this.keyCapEl);

    let lastPillTouchToggleMs = 0;
    this.pillBtn.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastPillTouchToggleMs = performance.now();
        this.setExpanded(!this.expanded);
      },
      { passive: false }
    );
    this.pillBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastPillTouchToggleMs < 450) return;
      this.setExpanded(!this.expanded);
    });

    // Personal Cabinet Button + Star Balance
    this.cabinetBtn = document.createElement('button');
    this.cabinetBtn.type = 'button';
    this.cabinetBtn.className = 'journal-pill cabinet-btn is-hidden';
    this.cabinetBtn.setAttribute('aria-label', 'Личный кабинет и раскраска (P)');

    const starGlyph = document.createElement('span');
    starGlyph.className = 'cabinet-hud-star';
    starGlyph.setAttribute('aria-hidden', 'true');
    starGlyph.textContent = '★';

    this.starCountEl = document.createElement('span');
    this.starCountEl.className = 'cabinet-hud-star-num';
    this.starCountEl.textContent = '30';

    const cabSep = document.createElement('span');
    cabSep.className = 'journal-sep';
    cabSep.setAttribute('aria-hidden', 'true');
    cabSep.textContent = '·';

    this.cabinetLabelEl = document.createElement('span');
    this.cabinetLabelEl.textContent = t('cabinetLabel');

    this.cabinetKeyCapEl = document.createElement('kbd');
    this.cabinetKeyCapEl.className = 'journal-tab-key';
    this.cabinetKeyCapEl.textContent = 'P';

    this.cabinetBtn.appendChild(starGlyph);
    this.cabinetBtn.appendChild(this.starCountEl);
    this.cabinetBtn.appendChild(cabSep);
    this.cabinetBtn.appendChild(this.cabinetLabelEl);
    this.cabinetBtn.appendChild(this.cabinetKeyCapEl);

    let lastCabTouchMs = 0;
    this.cabinetBtn.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastCabTouchMs = performance.now();
        this.onOpenCabinet?.();
      },
      { passive: false }
    );
    this.cabinetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastCabTouchMs < 450) return;
      this.onOpenCabinet?.();
    });

    // Compact Donate / Star Donors Button
    this.donateBtn = document.createElement('button');
    this.donateBtn.type = 'button';
    this.donateBtn.className = 'journal-pill donate-hud-btn is-hidden';
    this.donateBtn.setAttribute('data-donate', 'true');
    this.donateBtn.setAttribute('aria-label', t('donateBtnAria'));

    const donateStar = document.createElement('span');
    donateStar.className = 'donate-hud-star';
    donateStar.setAttribute('aria-hidden', 'true');
    donateStar.textContent = '🌟';

    this.donateLabelEl = document.createElement('span');
    this.donateLabelEl.textContent = t('donateHudLabel');

    this.donateBtn.appendChild(donateStar);
    this.donateBtn.appendChild(this.donateLabelEl);

    let lastDonateTouchMs = 0;
    this.donateBtn.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastDonateTouchMs = performance.now();
        this.onOpenDonate?.();
      },
      { passive: false }
    );
    this.donateBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastDonateTouchMs < 450) return;
      this.onOpenDonate?.();
    });

    this.langSwitcher = new LanguageSwitcher('hud');
    this.langSwitcher.root.classList.add('is-hidden');

    topBar.appendChild(this.pillBtn);
    topBar.appendChild(this.cabinetBtn);
    topBar.appendChild(this.donateBtn);
    topBar.appendChild(this.langSwitcher.root);

    // Expandable Postcard Checklist (one row per deed)
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'journal-card';
    this.cardEl.setAttribute('aria-hidden', 'true');
    this.cardEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.cardEl.addEventListener('click', (e) => e.stopPropagation());

    const list = document.createElement('ul');
    list.className = 'journal-list';

    for (const deed of SPARROW_DEEDS) {
      const li = document.createElement('li');
      li.className = 'journal-item';

      const check = document.createElement('span');
      check.className = 'journal-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '';

      const text = document.createElement('span');
      text.className = 'journal-label';
      text.textContent = tDeedLabel(deed.id, deed.label);

      li.appendChild(check);
      li.appendChild(text);
      list.appendChild(li);
      this.rowElements.set(deed.id, { li, check, labelEl: text });
    }

    this.cardEl.appendChild(list);
    this.root.appendChild(topBar);
    this.root.appendChild(this.cardEl);
    parent.appendChild(this.root);

    // Celebratory completion toast container (top-right, screen-reader polite live region)
    this.toastHost = document.createElement('div');
    this.toastHost.className = 'journal-toast-host';
    this.toastHost.setAttribute('role', 'status');
    this.toastHost.setAttribute('aria-live', 'polite');
    parent.appendChild(this.toastHost);

    // Bottom-right compact Flight Telemetry indicator
    this.telemetryEl = document.createElement('div');
    this.telemetryEl.className = 'flight-telemetry is-hidden';
    this.telemetryEl.setAttribute('aria-hidden', 'true');

    this.telemetrySpeciesEl = document.createElement('span');
    this.telemetrySpeciesEl.className = 'flight-telemetry-species';
    this.telemetrySpeciesEl.textContent = 'Горихвостка';

    const tSep = document.createElement('span');
    tSep.className = 'journal-sep';
    tSep.textContent = '·';

    this.telemetryMetricsEl = document.createElement('span');
    this.telemetryMetricsEl.className = 'flight-telemetry-metrics';
    this.telemetryMetricsEl.textContent = '0 км/ч · 12 м · На жёрдочке';

    this.telemetryEl.appendChild(this.telemetrySpeciesEl);
    this.telemetryEl.appendChild(tSep);
    this.telemetryEl.appendChild(this.telemetryMetricsEl);
    parent.appendChild(this.telemetryEl);

    // Bottom-left Flight Tapper & Leader Power HUD
    this.tapperHudEl = document.createElement('div');
    this.tapperHudEl.className = 'tapper-hud is-hidden';

    this.tapperPopupsEl = document.createElement('div');
    this.tapperPopupsEl.className = 'tapper-popups';
    this.tapperPopupsEl.setAttribute('aria-hidden', 'true');

    this.tapperLeaderEl = document.createElement('div');
    this.tapperLeaderEl.className = 'tapper-leader-line';
    this.tapperLeaderEl.textContent = 'Птенец двора · Сила: 0';

    this.tapperBtn = document.createElement('button');
    this.tapperBtn.type = 'button';
    this.tapperBtn.className = 'tapper-btn';
    this.tapperBtn.setAttribute('aria-label', t('tapBtnAria'));

    this.tapperTitleEl = document.createElement('span');
    this.tapperTitleEl.className = 'tapper-btn-title';
    this.tapperTitleEl.textContent = t('tapInFlightBtn');

    this.tapperValueEl = document.createElement('span');
    this.tapperValueEl.className = 'tapper-btn-value';
    this.tapperValueEl.textContent = '+1 ★';

    const tapKey = document.createElement('kbd');
    tapKey.className = 'journal-tab-key';
    tapKey.textContent = 'T';

    this.tapperBtn.appendChild(this.tapperTitleEl);
    this.tapperBtn.appendChild(this.tapperValueEl);
    this.tapperBtn.appendChild(tapKey);

    let lastTapTouchMs = 0;
    this.tapperBtn.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastTapTouchMs = performance.now();
        this.onTapAction?.();
      },
      { passive: false }
    );
    this.tapperBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastTapTouchMs < 450) return;
      this.onTapAction?.();
    });

    this.tapperHudEl.appendChild(this.tapperPopupsEl);
    this.tapperHudEl.appendChild(this.tapperLeaderEl);
    this.tapperHudEl.appendChild(this.tapperBtn);
    parent.appendChild(this.tapperHudEl);

    window.addEventListener('pointerdown', (e) => {
      if (!this.expanded) return;
      if (e.target instanceof Element && e.target.closest('.journal-hud')) return;
      this.setExpanded(false);
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyJ' && this.visible) {
        e.preventDefault();
        this.setExpanded(!this.expanded);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        this.onToggleMute?.();
      } else if (e.code === 'KeyP' && this.cabinetVisible) {
        e.preventDefault();
        this.onOpenCabinet?.();
      }
    });

    subscribeLanguage(() => this.refreshLocalization());
    this.refreshLocalization();
  }

  private refreshLocalization(): void {
    this.pillBtn.setAttribute('aria-label', t('deedsToggleAria'));
    this.cabinetBtn.setAttribute('aria-label', t('cabinetBtnAria'));
    this.cabinetLabelEl.textContent = t('cabinetLabel');
    this.donateBtn.setAttribute('aria-label', t('donateBtnAria'));
    this.donateLabelEl.textContent = t('donateHudLabel');
    this.tapperBtn.setAttribute('aria-label', t('tapBtnAria'));
    this.tapperTitleEl.textContent = t('tapInFlightBtn');
    for (const deed of SPARROW_DEEDS) {
      const row = this.rowElements.get(deed.id);
      if (row) {
        row.labelEl.textContent = tDeedLabel(deed.id, deed.label);
      }
    }
    this.renderFlightTelemetry();
    this.renderTapperStatus();
  }

  public setMobileMode(isMobile: boolean): void {
    this.mobileMode = isMobile;
    this.root.classList.toggle('is-mobile', isMobile);
    this.keyCapEl.style.display = isMobile ? 'none' : '';
    this.cabinetKeyCapEl.style.display = isMobile ? 'none' : '';
    this.pillBtn.setAttribute('aria-label', t('deedsToggleAria'));
  }

  public isMobileMode(): boolean {
    return this.mobileMode;
  }

  public setCabinetButtonVisible(visible: boolean): void {
    this.cabinetVisible = visible;
    this.cabinetBtn.classList.toggle('is-hidden', !visible);
    this.donateBtn.classList.toggle('is-hidden', !visible);
    this.langSwitcher.root.classList.toggle('is-hidden', !visible);
    this.root.classList.toggle('is-cabinet-hidden', !visible && !this.visible);
    this.telemetryEl.classList.toggle('is-hidden', !visible);
    this.tapperHudEl.classList.toggle('is-hidden', !visible);
  }

  public setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.pillBtn.classList.toggle('is-hidden', !visible);
    this.root.classList.toggle('is-cabinet-hidden', !visible && !this.cabinetVisible);
    if (!visible && this.expanded) {
      this.setExpanded(false);
    }
  }

  public setExpanded(expanded: boolean): void {
    this.expanded = expanded;
    this.root.classList.toggle('is-expanded', expanded);
    this.pillBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    this.cardEl.setAttribute('aria-hidden', expanded ? 'false' : 'true');
  }

  public setSeedsCount(count: number): void {
    this.seedCountEl.textContent = String(count);
  }

  public setStarsCount(count: number): void {
    this.starCountEl.textContent = String(count);
  }

  private renderFlightTelemetry(): void {
    const { speedKmh, altitudeM, mode, speciesName } = this.lastTelemetry;
    if (speciesName) {
      this.telemetrySpeciesEl.textContent = speciesName;
    }
    const modeLabel =
      mode === 'flying'
        ? t('modeFlying')
        : mode === 'perched'
          ? t('modePerched')
          : t('modeGround');
    this.telemetryMetricsEl.textContent = `${Math.round(speedKmh)} ${t('unitKmh')} · ${Math.round(altitudeM)} ${t('unitMeters')} · ${modeLabel}`;
  }

  public updateFlightTelemetry(
    speedKmh: number,
    altitudeM: number,
    mode: BirdMode,
    speciesName: string
  ): void {
    this.lastTelemetry = { speedKmh, altitudeM, mode, speciesName };
    this.renderFlightTelemetry();
  }

  private renderTapperStatus(): void {
    const opts = this.lastTapperOpts;
    this.tapperValueEl.textContent = opts.combo > 1
      ? `+${opts.starsPerTap} ★ · ×${Math.min(2.5, 1 + Math.floor(opts.combo / 5) * 0.25).toFixed(1)}`
      : `+${opts.starsPerTap} ★`;
    this.tapperBtn.classList.toggle('is-flying-ready', opts.isFlying);
    const comboText = opts.combo > 1 ? ` · ${t('comboLabel')} ${opts.combo}` : '';
    const rankStr = opts.rankTitle || '—';
    this.tapperLeaderEl.textContent = `${rankStr} · ${t('powerLabel')}: ${opts.leaderPower}${comboText}`;
  }

  public updateTapperStatus(opts: {
    starsPerTap: number;
    leaderPower: number;
    rankTitleRu: string;
    combo: number;
    isFlying: boolean;
  }): void {
    this.lastTapperOpts = {
      starsPerTap: opts.starsPerTap,
      leaderPower: opts.leaderPower,
      rankTitle: opts.rankTitleRu,
      combo: opts.combo,
      isFlying: opts.isFlying,
    };
    this.renderTapperStatus();
  }

  public spawnTapPopup(starsGained: number, powerGained: number, skyBonus: boolean): void {
    if (!this.cabinetVisible) return;
    while (this.tapperPopupsEl.children.length > 5) {
      this.tapperPopupsEl.firstElementChild?.remove();
    }
    const pop = document.createElement('div');
    pop.className = skyBonus ? 'tapper-popup is-sky' : 'tapper-popup';
    pop.textContent = skyBonus
      ? `+${starsGained} ★ · +${powerGained} (${t('skyWord')})`
      : `+${starsGained} ★ · +${powerGained}`;
    this.tapperPopupsEl.appendChild(pop);

    this.tapperBtn.classList.remove('is-popped');
    void this.tapperBtn.offsetWidth;
    this.tapperBtn.classList.add('is-popped');

    window.setTimeout(() => {
      pop.remove();
    }, 850);
  }

  public getCompletedCount(): number {
    return this.completed.size;
  }

  public getTotalCount(): number {
    return SPARROW_DEEDS.length;
  }

  public isDeedCompleted(id: SparrowDeedId): boolean {
    return this.completed.has(id);
  }

  public completeDeed(id: SparrowDeedId): boolean {
    if (this.completed.has(id)) return false;
    this.completed.add(id);

    const row = this.rowElements.get(id);
    if (row) {
      row.li.classList.add('is-done');
      row.check.textContent = '✓';
    }

    this.deedCountEl.textContent = `${this.completed.size} / ${SPARROW_DEEDS.length}`;

    const def = SPARROW_DEEDS.find((d) => d.id === id);
    if (def && this.visible) {
      this.spawnStampToast(def);
    }
    return true;
  }

  public spawnStarToast(delta: number, reason: string): void {
    if (!this.cabinetVisible) return;
    const toast = document.createElement('div');
    toast.className = 'journal-toast is-star';

    const stamp = document.createElement('span');
    stamp.className = 'journal-toast-stamp';
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = '★';

    const title = document.createElement('span');
    title.className = 'journal-toast-label';
    title.textContent = `+${delta} ★ · ${reason}`;

    toast.appendChild(stamp);
    toast.appendChild(title);
    this.toastHost.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => {
        toast.remove();
      }, 420);
    }, 2600);
  }

  public spawnThankYouToast(starsAmount: number): void {
    const toast = document.createElement('div');
    toast.className = 'journal-toast is-royal';

    const stamp = document.createElement('span');
    stamp.className = 'journal-toast-stamp';
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = '🌟';

    const title = document.createElement('span');
    title.className = 'journal-toast-label';
    title.textContent = `${t('donateThankTitle')} (+${starsAmount} 🌟)`;

    toast.appendChild(stamp);
    toast.appendChild(title);
    this.toastHost.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => {
        toast.remove();
      }, 420);
    }, 4200);
  }

  public spawnCoronationToast(): void {
    if (!this.visible) return;
    const toast = document.createElement('div');
    toast.className = 'journal-toast is-royal';

    const stamp = document.createElement('span');
    stamp.className = 'journal-toast-stamp';
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = '♛';

    const title = document.createElement('span');
    title.className = 'journal-toast-label';
    title.textContent = t('coronationToast');

    toast.appendChild(stamp);
    toast.appendChild(title);
    this.toastHost.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => {
        toast.remove();
      }, 420);
    }, 3800);
  }

  private spawnStampToast(def: SparrowDeedDef): void {
    const toast = document.createElement('div');
    toast.className = 'journal-toast';

    const stamp = document.createElement('span');
    stamp.className = 'journal-toast-stamp';
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = '✓';

    const title = document.createElement('span');
    title.className = 'journal-toast-label';
    title.textContent = tDeedLabel(def.id, def.label);

    toast.appendChild(stamp);
    toast.appendChild(title);
    this.toastHost.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => {
        toast.remove();
      }, 420);
    }, 3100);
  }
}

