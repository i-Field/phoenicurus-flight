import {
  SUPPORTED_LANGUAGES,
  getLanguage,
  getLanguageOption,
  setLanguage,
  subscribeLanguage,
  t,
  type AppLanguage,
} from '../game/I18n.ts';

/**
 * Compact storybook-styled language switcher pill + popover menu (7 languages).
 * Safe DOM APIs only; mobile touch events isolated from 3D flight controls.
 */
export class LanguageSwitcher {
  public readonly root: HTMLDivElement;
  private readonly triggerBtn: HTMLButtonElement;
  private readonly triggerCodeEl: HTMLSpanElement;
  private readonly triggerFlagEl: HTMLSpanElement;
  private readonly menuEl: HTMLDivElement;
  private readonly optionButtons = new Map<AppLanguage, HTMLButtonElement>();
  private open = false;
  private readonly unsubscribeLang: () => void;

  constructor(variant: 'loading' | 'hud' | 'cabinet' = 'hud') {
    this.root = document.createElement('div');
    this.root.className = `lang-switcher is-${variant}`;
    this.root.setAttribute('data-lang-ui', 'true');

    this.triggerBtn = document.createElement('button');
    this.triggerBtn.type = 'button';
    this.triggerBtn.className = 'lang-trigger-btn';
    this.triggerBtn.setAttribute('aria-haspopup', 'listbox');
    this.triggerBtn.setAttribute('aria-expanded', 'false');
    this.triggerBtn.setAttribute('data-lang-ui', 'true');

    this.triggerFlagEl = document.createElement('span');
    this.triggerFlagEl.className = 'lang-flag';
    this.triggerFlagEl.setAttribute('aria-hidden', 'true');

    this.triggerCodeEl = document.createElement('span');
    this.triggerCodeEl.className = 'lang-code';

    const chevron = document.createElement('span');
    chevron.className = 'lang-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '▾';

    this.triggerBtn.appendChild(this.triggerFlagEl);
    this.triggerBtn.appendChild(this.triggerCodeEl);
    this.triggerBtn.appendChild(chevron);

    this.menuEl = document.createElement('div');
    this.menuEl.className = 'lang-menu is-hidden';
    this.menuEl.setAttribute('role', 'listbox');
    this.menuEl.setAttribute('data-lang-ui', 'true');

    for (const langOpt of SUPPORTED_LANGUAGES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-option-btn';
      btn.setAttribute('role', 'option');
      btn.setAttribute('data-lang-ui', 'true');

      const left = document.createElement('span');
      left.className = 'lang-option-left';

      const flag = document.createElement('span');
      flag.className = 'lang-flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.textContent = langOpt.flag;

      const label = document.createElement('span');
      label.className = 'lang-option-name';
      label.textContent = langOpt.nativeName;

      left.appendChild(flag);
      left.appendChild(label);

      const code = document.createElement('span');
      code.className = 'lang-option-code';
      code.textContent = langOpt.shortLabel;

      btn.appendChild(left);
      btn.appendChild(code);

      let lastTouchMs = 0;
      btn.addEventListener(
        'touchend',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouchMs = performance.now();
          setLanguage(langOpt.code);
          this.setOpen(false);
        },
        { passive: false }
      );
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - lastTouchMs < 450) return;
        setLanguage(langOpt.code);
        this.setOpen(false);
      });

      this.menuEl.appendChild(btn);
      this.optionButtons.set(langOpt.code, btn);
    }

    this.root.appendChild(this.triggerBtn);
    this.root.appendChild(this.menuEl);

    let lastTriggerTouchMs = 0;
    this.triggerBtn.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        lastTriggerTouchMs = performance.now();
        this.setOpen(!this.open);
      },
      { passive: false }
    );
    this.triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - lastTriggerTouchMs < 450) return;
      this.setOpen(!this.open);
    });

    const stopTouch = (e: Event) => e.stopPropagation();
    this.root.addEventListener('touchstart', stopTouch, { passive: true });
    this.root.addEventListener('mousedown', stopTouch);

    window.addEventListener('pointerdown', (e) => {
      if (!this.open) return;
      if (e.target instanceof Node && this.root.contains(e.target)) return;
      this.setOpen(false);
    });

    this.syncUI();
    this.unsubscribeLang = subscribeLanguage(() => this.syncUI());
  }

  public setOpen(open: boolean): void {
    this.open = open;
    if (open) {
      const rect = this.root.getBoundingClientRect();
      const menuWidth = 184;
      const vw = window.innerWidth;
      const fitsLeftAligned = rect.left + menuWidth <= vw - 10;
      const fitsRightAligned = rect.right - menuWidth >= 10;
      this.menuEl.classList.toggle('is-align-left', fitsLeftAligned || !fitsRightAligned);
      this.menuEl.classList.toggle('is-align-right', !fitsLeftAligned && fitsRightAligned);
    }
    this.menuEl.classList.toggle('is-hidden', !open);
    this.triggerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    this.root.classList.toggle('is-open', open);
  }

  private syncUI(): void {
    const active = getLanguage();
    const opt = getLanguageOption(active);
    this.triggerFlagEl.textContent = opt.flag;
    this.triggerCodeEl.textContent = opt.shortLabel;
    this.triggerBtn.setAttribute('aria-label', `${t('langButtonAria')}: ${opt.nativeName}`);
    for (const [code, btn] of this.optionButtons.entries()) {
      const isSelected = code === active;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    }
  }

  public destroy(): void {
    this.unsubscribeLang();
    this.root.remove();
  }
}
