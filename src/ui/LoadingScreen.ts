import { subscribeLanguage, syncDocumentMeta, t } from '../game/I18n.ts';
import { LanguageSwitcher } from './LanguageSwitcher.ts';

/**
 * Safe DOM controller for the minimalist translucent Sparrow Silhouette Loading Screen
 * and post-load "Press Start" gate.
 * Uses safe DOM property/attribute/class manipulation (no innerHTML/outerHTML).
 */
export class LoadingScreen {
  private static readonly FILL_SPAN_W = 194;

  private readonly root: HTMLElement | null;
  private readonly progressRoot: HTMLElement | null;
  private readonly fillRect: SVGRectElement | null;
  private readonly brandTitleEl: HTMLElement | null;
  private readonly subtitleEl: HTMLElement | null;
  private readonly statusEl: HTMLElement | null;
  private readonly startBtn: HTMLButtonElement | null;
  private readonly cabinetBtn: HTMLButtonElement | null;
  private readonly donateBtn: HTMLButtonElement | null;
  private readonly langSwitcher: LanguageSwitcher | null = null;

  private targetProgress = 0;
  private visualProgress = 0;
  private started = false;
  private hasError = false;
  private rafId = 0;
  private lastTickMs = 0;

  public onOpenCabinet?: () => void;
  public onOpenDonate?: () => void;

  constructor() {
    syncDocumentMeta();
    this.root = document.getElementById('loading-screen');
    this.progressRoot = document.getElementById('sparrow-progress');
    this.fillRect = document.getElementById('sparrow-fill-rect') as SVGRectElement | null;
    this.brandTitleEl = this.root?.querySelector('.loading-brand-title') ?? null;
    this.subtitleEl = document.getElementById('loading-subtitle');
    this.statusEl = document.getElementById('loading-status');
    this.startBtn = document.getElementById('press-start-btn') as HTMLButtonElement | null;
    this.cabinetBtn = document.getElementById('open-cabinet-start-btn') as HTMLButtonElement | null;
    this.donateBtn = document.getElementById('open-donate-start-btn') as HTMLButtonElement | null;
    if (this.root) {
      this.langSwitcher = new LanguageSwitcher('loading');
      this.root.appendChild(this.langSwitcher.root);
    }
    document.body.dataset.state = 'title';
    this.syncLocalizedTexts();
    subscribeLanguage(() => this.syncLocalizedTexts());
    this.applyVisualFill(0);
  }

  private syncLocalizedTexts(): void {
    if (this.brandTitleEl) {
      this.brandTitleEl.textContent = t('brandTitle');
    }
    if (this.subtitleEl) {
      this.subtitleEl.textContent = t('landingSubtitle');
    }
    if (this.statusEl && !this.hasError) {
      this.statusEl.textContent = t('loadingStatus');
    }
    if (this.startBtn) {
      this.startBtn.textContent = t('startFlightBtn');
    }
    if (this.cabinetBtn) {
      this.cabinetBtn.textContent = t('openCabinetStartBtn');
    }
    if (this.donateBtn) {
      this.donateBtn.textContent = t('donateStartBtn');
    }
  }

  private applyVisualFill(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    const width = (clamped / 100) * LoadingScreen.FILL_SPAN_W;
    if (this.fillRect) {
      this.fillRect.setAttribute('width', width.toFixed(2));
    }
    if (this.progressRoot) {
      this.progressRoot.setAttribute('aria-valuenow', String(Math.round(clamped)));
    }
  }

  private ensureSmoothTick(): void {
    if (this.rafId !== 0 || this.hasError) return;
    this.lastTickMs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastTickMs) * 0.001));
      this.lastTickMs = now;
      const diff = this.targetProgress - this.visualProgress;
      if (Math.abs(diff) <= 0.25) {
        this.visualProgress = this.targetProgress;
        this.applyVisualFill(this.visualProgress);
        this.rafId = 0;
        return;
      }
      // Smooth continuous fill rate so the silhouette steadily fills up
      const maxRate = this.targetProgress >= 100 ? 220 : 145;
      const delta = Math.min(diff, Math.max(diff * Math.min(1, dt * 9.5), maxRate * dt * 0.35));
      this.visualProgress = Math.min(this.targetProgress, this.visualProgress + delta);
      this.applyVisualFill(this.visualProgress);
      this.rafId = window.requestAnimationFrame(step);
    };
    this.rafId = window.requestAnimationFrame(step);
  }

  public setProgress(percent: number): void {
    if (this.started || this.hasError) return;
    const clamped = Math.max(this.targetProgress, Math.min(100, Math.round(percent)));
    this.targetProgress = clamped;
    this.ensureSmoothTick();
  }

  /**
   * Advances loading progress and yields a single animation frame so the sparrow
   * silhouette fill visibly paints between world build stages.
   */
  public async advance(percent: number): Promise<void> {
    this.setProgress(percent);
    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };
      const fallback = window.setTimeout(done, 22);
      window.requestAnimationFrame(() => {
        window.clearTimeout(fallback);
        done();
      });
    });
  }

  public showError(message: string): void {
    this.hasError = true;
    if (this.rafId !== 0) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.statusEl) {
      this.statusEl.textContent = message;
      this.statusEl.classList.remove('is-hidden');
      this.statusEl.classList.add('is-error');
    }
    if (this.startBtn) {
      this.startBtn.classList.add('is-hidden');
    }
    if (this.cabinetBtn) {
      this.cabinetBtn.classList.add('is-hidden');
    }
    if (this.donateBtn) {
      this.donateBtn.classList.add('is-hidden');
    }
  }

  private isCabinetTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        '[data-cabinet], [data-donate], [data-lang-ui], .lang-switcher, .cabinet-overlay, .start-cabinet-btn, .start-donate-btn'
      )
    );
  }

  private isCabinetOpenInDom(): boolean {
    return Boolean(document.querySelector('.cabinet-overlay:not(.is-hidden)'));
  }

  /**
   * Finishes filling the sparrow silhouette to 100%, replaces "Loading" with "Press Start",
   * and resolves once the user clicks Press Start (or presses Enter/Space).
   */
  public async waitForStart(): Promise<void> {
    if (this.started) return;
    this.setProgress(100);

    if (new URLSearchParams(window.location.search).get('autostart') === '1') {
      this.dismiss();
      return;
    }

    // Wait briefly until visual fill reaches 100%
    await new Promise<void>((resolve) => {
      const startWait = performance.now();
      const poll = () => {
        if (this.visualProgress >= 99.8 || performance.now() - startWait > 420) {
          this.visualProgress = 100;
          this.applyVisualFill(100);
          resolve();
          return;
        }
        window.requestAnimationFrame(poll);
      };
      window.requestAnimationFrame(poll);
    });

    if (this.statusEl) {
      this.statusEl.classList.add('is-hidden');
    }
    if (this.startBtn) {
      this.startBtn.classList.remove('is-hidden');
      this.startBtn.focus({ preventScroll: true });
    }
    if (this.cabinetBtn) {
      this.cabinetBtn.classList.remove('is-hidden');
    }
    if (this.donateBtn) {
      this.donateBtn.classList.remove('is-hidden');
    }

    await new Promise<void>((resolve) => {
      const triggerStart = (e?: Event) => {
        if (this.started || this.isCabinetOpenInDom()) return;
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        cleanup();
        this.dismiss();
        resolve();
      };

      const onCabinetClick = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        this.onOpenCabinet?.();
      };

      const onDonateClick = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        this.onOpenDonate?.();
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (this.isCabinetOpenInDom()) return;
        if (e.code === 'Enter' || e.code === 'Space') {
          triggerStart(e);
        }
      };

      const onRootClick = (e: MouseEvent) => {
        if (this.isCabinetTarget(e.target) || this.isCabinetOpenInDom()) return;
        if (e.button === 0) {
          triggerStart(e);
        }
      };

      const onRootTouchEnd = (e: TouchEvent) => {
        if (this.isCabinetTarget(e.target) || this.isCabinetOpenInDom()) return;
        triggerStart(e);
      };

      const cleanup = () => {
        this.startBtn?.removeEventListener('click', triggerStart);
        this.startBtn?.removeEventListener('touchend', onRootTouchEnd);
        this.cabinetBtn?.removeEventListener('click', onCabinetClick);
        this.cabinetBtn?.removeEventListener('touchend', onCabinetClick);
        this.donateBtn?.removeEventListener('click', onDonateClick);
        this.donateBtn?.removeEventListener('touchend', onDonateClick);
        this.root?.removeEventListener('click', onRootClick);
        this.root?.removeEventListener('touchend', onRootTouchEnd);
        window.removeEventListener('keydown', onKeyDown, true);
      };

      this.startBtn?.addEventListener('click', triggerStart);
      this.startBtn?.addEventListener('touchend', onRootTouchEnd, { passive: false });
      this.cabinetBtn?.addEventListener('click', onCabinetClick);
      this.cabinetBtn?.addEventListener('touchend', onCabinetClick, { passive: false });
      this.donateBtn?.addEventListener('click', onDonateClick);
      this.donateBtn?.addEventListener('touchend', onDonateClick, { passive: false });
      this.root?.addEventListener('click', onRootClick);
      this.root?.addEventListener('touchend', onRootTouchEnd, { passive: false });
      window.addEventListener('keydown', onKeyDown, true);
    });
  }

  public dismiss(): void {
    if (this.started) return;
    this.started = true;
    document.body.dataset.state = 'playing';
    this.targetProgress = 100;
    this.visualProgress = 100;
    this.applyVisualFill(100);
    if (this.rafId !== 0) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.root) {
      this.root.classList.add('is-loaded');
      window.setTimeout(() => {
        if (this.root && this.root.parentElement) {
          this.root.style.display = 'none';
        }
      }, 620);
    }
  }
}
