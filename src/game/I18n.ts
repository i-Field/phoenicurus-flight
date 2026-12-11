export type AppLanguage = 'ru' | 'uk' | 'en' | 'es' | 'de' | 'fr' | 'zh';

export interface LanguageOption {
  code: AppLanguage;
  shortLabel: string;
  nativeName: string;
  flag: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'ru', shortLabel: 'RU', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'uk', shortLabel: 'UK', nativeName: 'Українська', flag: '🇺🇦' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', flag: '🇬🇧' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'zh', shortLabel: 'ZH', nativeName: '中文', flag: '🇨🇳' },
];

const LANG_STORAGE_KEY = 'phoenicurus_lang_v1';
const VALID_LANG_SET = new Set<AppLanguage>(SUPPORTED_LANGUAGES.map((l) => l.code));

type LocalizedRecord = Record<AppLanguage, string>;

function detectInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'ru';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && VALID_LANG_SET.has(saved as AppLanguage)) {
      return saved as AppLanguage;
    }
  } catch {
    // Ignore storage access errors
  }

  const tgLang = (
    window.Telegram as { WebApp?: { initDataUnsafe?: { user?: { language_code?: string } } } } | undefined
  )?.WebApp?.initDataUnsafe?.user?.language_code;
  const raw = (tgLang || (typeof navigator !== 'undefined' ? navigator.language : '') || 'ru')
    .toLowerCase()
    .slice(0, 2);
  if (raw === 'ua') return 'uk';
  if (VALID_LANG_SET.has(raw as AppLanguage)) {
    return raw as AppLanguage;
  }
  return 'ru';
}

let currentLanguage: AppLanguage = detectInitialLanguage();
const langListeners = new Set<(lang: AppLanguage) => void>();

export function getLanguage(): AppLanguage {
  return currentLanguage;
}

export function getLanguageOption(lang: AppLanguage = currentLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0];
}

export function setLanguage(lang: AppLanguage): void {
  if (!VALID_LANG_SET.has(lang) || lang === currentLanguage) return;
  currentLanguage = lang;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage access errors
  }
  syncDocumentMeta(lang);
  for (const cb of langListeners) {
    cb(lang);
  }
}

export function subscribeLanguage(cb: (lang: AppLanguage) => void): () => void {
  langListeners.add(cb);
  return () => {
    langListeners.delete(cb);
  };
}

export function syncDocumentMeta(lang: AppLanguage = currentLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = UI_STRINGS.docTitle[lang];
}

export function pickText(rec: Partial<LocalizedRecord>, fallbackEn?: string): string {
  return rec[currentLanguage] ?? rec.en ?? rec.ru ?? fallbackEn ?? '';
}

export const UI_STRINGS = {
  docTitle: {
    ru: 'Полёт Горихвостки — 3D симулятор полёта и тапалка',
    uk: 'Політ Горихвістки — 3D симулятор польоту і тапалка',
    en: 'Redstart Flight — 3D Bird Flight & Sky Tapper',
    es: 'Vuelo del Colirrojo — Simulador 3D de Vuelo',
    de: 'Rotschwanz-Flug — 3D-Vogelflug & Himmels-Tapper',
    fr: 'Vol du Rougequeue — Simulateur de Vol 3D',
    zh: '红尾鸲飞翔 — 3D 飞鸟模拟与点击游戏',
  },
  brandTitle: {
    ru: 'ПОЛЁТ ГОРИХВОСТКИ',
    uk: 'ПОЛІТ ГОРИХВІСТКИ',
    en: 'REDSTART FLIGHT',
    es: 'VUELO DEL COLIRROJO',
    de: 'ROTSCHWANZ-FLUG',
    fr: 'VOL DU ROUGEQUEUE',
    zh: '红尾鸲飞翔',
  },
  loadingStatus: {
    ru: 'ЗАГРУЗКА',
    uk: 'ЗАВАНТАЖЕННЯ',
    en: 'LOADING',
    es: 'CARGANDO',
    de: 'LADEN',
    fr: 'CHARGEMENT',
    zh: '加载中',
  },
  startFlightBtn: {
    ru: 'НАЧАТЬ ПОЛЁТ',
    uk: 'РОЗПОЧАТИ ПОЛІТ',
    en: 'TAKE FLIGHT',
    es: 'DESPEGAR',
    de: 'LOSFLIEGEN',
    fr: 'PRENDRE SON ENVOL',
    zh: '开始飞翔',
  },
  openCabinetStartBtn: {
    ru: 'ЛИЧНЫЙ КАБИНЕТ · ПТИЦЫ',
    uk: 'ОСОБИСТИЙ КАБІНЕТ · ПТАХИ',
    en: 'PERSONAL CABINET · BIRDS',
    es: 'ESTUDIO · AVES',
    de: 'KABINETT · VÖGEL',
    fr: 'ATELIER · OISEAUX',
    zh: '个人中心 · 鸟类图鉴',
  },
  langButtonAria: {
    ru: 'Выбрать язык',
    uk: 'Обрати мову',
    en: 'Choose language',
    es: 'Elegir idioma',
    de: 'Sprache wählen',
    fr: 'Choisir la langue',
    zh: '选择语言',
  },
  cabinetLabel: {
    ru: 'Кабинет',
    uk: 'Кабінет',
    en: 'Cabinet',
    es: 'Estudio',
    de: 'Kabinett',
    fr: 'Atelier',
    zh: '个人中心',
  },
  cabinetBtnAria: {
    ru: 'Личный кабинет и раскраска (P)',
    uk: 'Особистий кабінет і розфарбування (P)',
    en: 'Personal cabinet and customization (P)',
    es: 'Estudio personal y colores (P)',
    de: 'Persönliches Kabinett & Farben (P)',
    fr: 'Atelier personnel et couleurs (P)',
    zh: '个人中心与羽色定制 (P)',
  },
  cabinetModalAria: {
    ru: 'Личный кабинет пилота',
    uk: 'Особистий кабінет пілота',
    en: 'Pilot Personal Cabinet',
    es: 'Estudio del piloto',
    de: 'Piloten-Kabinett',
    fr: 'Atelier du pilote',
    zh: '飞行员个人中心',
  },
  cabinetCloseAria: {
    ru: 'Закрыть личный кабинет',
    uk: 'Закрити особистий кабінет',
    en: 'Close personal cabinet',
    es: 'Cerrar estudio personal',
    de: 'Kabinett schließen',
    fr: "Fermer l'atelier",
    zh: '关闭个人中心',
  },
  deedsToggleAria: {
    ru: 'Список городских дел',
    uk: 'Список міських справ',
    en: 'Toggle Deeds List',
    es: 'Lista de hazañas',
    de: 'Aufgabenliste',
    fr: 'Liste des exploits',
    zh: '城市任务列表',
  },
  tapInFlightBtn: {
    ru: 'ТАП В ПОЛЁТЕ',
    uk: 'ТАП У ПОЛЬОТІ',
    en: 'SKY TAP',
    es: 'TOQUE AÉREO',
    de: 'HIMMELS-TAP',
    fr: 'TAP EN VOL',
    zh: '空中点击',
  },
  tapBtnAria: {
    ru: 'Тапнуть в полёте (T или Space)',
    uk: 'Тапнути у польоті (T або Space)',
    en: 'Tap in flight (T or Space)',
    es: 'Tocar en vuelo (T o Space)',
    de: 'Im Flug tappen (T oder Space)',
    fr: 'Tapper en vol (T ou Space)',
    zh: '空中点击（T 或 空格）',
  },
  powerLabel: {
    ru: 'Сила',
    uk: 'Сила',
    en: 'Power',
    es: 'Poder',
    de: 'Kraft',
    fr: 'Force',
    zh: '力量',
  },
  comboLabel: {
    ru: 'Комбо',
    uk: 'Комбо',
    en: 'Combo',
    es: 'Combo',
    de: 'Kombo',
    fr: 'Combo',
    zh: '连击',
  },
  skyWord: {
    ru: 'небо!',
    uk: 'небо!',
    en: 'sky!',
    es: 'cielo!',
    de: 'Himmel!',
    fr: 'ciel!',
    zh: '高空!',
  },
  modeFlying: {
    ru: 'Полёт',
    uk: 'Політ',
    en: 'Flying',
    es: 'Volando',
    de: 'Flug',
    fr: 'En vol',
    zh: '飞行中',
  },
  modePerched: {
    ru: 'На жёрдочке',
    uk: 'На жердинці',
    en: 'Perched',
    es: 'Posado',
    de: 'Auf Sitzstange',
    fr: 'Perché',
    zh: '栖息中',
  },
  modeGround: {
    ru: 'На земле',
    uk: 'На землі',
    en: 'On ground',
    es: 'En tierra',
    de: 'Am Boden',
    fr: 'Au sol',
    zh: '在地面',
  },
  unitKmh: {
    ru: 'км/ч',
    uk: 'км/год',
    en: 'km/h',
    es: 'km/h',
    de: 'km/h',
    fr: 'km/h',
    zh: 'km/h',
  },
  unitMeters: {
    ru: 'м',
    uk: 'м',
    en: 'm',
    es: 'm',
    de: 'm',
    fr: 'm',
    zh: '米',
  },
  unitSeconds: {
    ru: 'сек',
    uk: 'сек',
    en: 's',
    es: 's',
    de: 's',
    fr: 's',
    zh: '秒',
  },
  coronationToast: {
    ru: 'Корона Квартала получена!',
    uk: 'Корону Кварталу здобуто!',
    en: 'Neighborhood Crown unlocked!',
    es: '¡Corona del Barrio desbloqueada!',
    de: 'Viertelskrone freigeschaltet!',
    fr: 'Couronne du Quartier débloquée !',
    zh: '已解锁街区皇冠！',
  },
  defaultPlayerName: {
    ru: 'Огненная Горихвостка',
    uk: 'Вогняна Горихвістка',
    en: 'Fiery Redstart',
    es: 'Colirrojo Ardiente',
    de: 'Feuer-Rotschwanz',
    fr: 'Rougequeue Ardent',
    zh: '炽焰红尾鸲',
  },
  reasonDaily: {
    ru: 'Ежедневный подарок',
    uk: 'Щоденний подарунок',
    en: 'Daily gift',
    es: 'Regalo diario',
    de: 'Tagesgeschenk',
    fr: 'Cadeau quotidien',
    zh: '每日奖励',
  },
  reasonSeed: {
    ru: 'Зёрнышко',
    uk: 'Зернятко',
    en: 'Seed',
    es: 'Semilla',
    de: 'Körnchen',
    fr: 'Graine',
    zh: '谷粒',
  },
  reasonDeed: {
    ru: 'Дело выполнено!',
    uk: 'Справу виконано!',
    en: 'Deed completed!',
    es: '¡Hazaña cumplida!',
    de: 'Aufgabe erledigt!',
    fr: 'Exploit accompli !',
    zh: '城市任务完成！',
  },
  reasonDistance: {
    ru: 'Дистанция полёта (+150 м)',
    uk: 'Дистанція польоту (+150 м)',
    en: 'Flight distance (+150 m)',
    es: 'Distancia de vuelo (+150 m)',
    de: 'Flugstrecke (+150 m)',
    fr: 'Distance de vol (+150 m)',
    zh: '飞行里程 (+150 米)',
  },
  reasonFreedom: {
    ru: 'Свобода в небе!',
    uk: 'Свобода в небі!',
    en: 'Freedom in the sky!',
    es: '¡Libertad en el cielo!',
    de: 'Freiheit am Himmel!',
    fr: 'Liberté dans le ciel !',
    zh: '冲出天窗，自由翱翔！',
  },
  reasonCoronation: {
    ru: 'Коронация квартала!',
    uk: 'Коронація кварталу!',
    en: 'Neighborhood coronation!',
    es: '¡Coronación del barrio!',
    de: 'Krönung des Viertels!',
    fr: 'Couronnement du quartier !',
    zh: '街区加冕礼！',
  },
  rankUpPrefix: {
    ru: 'Новый ранг',
    uk: 'Новий ранг',
    en: 'New rank',
    es: 'Nuevo rango',
    de: 'Neuer Rang',
    fr: 'Nouveau rang',
    zh: '新军衔',
  },
  // Mobile Tutorial Chips
  tutDrag: { ru: 'ТЯНИ', uk: 'ТЯГНИ', en: 'DRAG', es: 'ARRASTRA', de: 'ZIEHEN', fr: 'GLISSER', zh: '拖动' },
  tutMove: { ru: 'Движение', uk: 'Рух', en: 'Move', es: 'Mover', de: 'Bewegen', fr: 'Bouger', zh: '移动' },
  tutTap: { ru: 'ТАП', uk: 'ТАП', en: 'TAP', es: 'TOCA', de: 'TIPPEN', fr: 'TAPER', zh: '轻点' },
  tutHop: { ru: 'Прыжок', uk: 'Стрибок', en: 'Hop', es: 'Saltar', de: 'Hüpfen', fr: 'Sauter', zh: '跳跃' },
  tutToDoor: { ru: 'К дверце', uk: 'До дверцят', en: 'To Cage Door', es: 'A la puerta', de: 'Zur Käfigtür', fr: 'Vers la porte', zh: '前往笼门' },
  tutDoubleTap: { ru: 'ДВОЙНОЙ ТАП', uk: 'ПОДВІЙНИЙ ТАП', en: 'DOUBLE-TAP', es: 'DOBLE TOQUE', de: 'DOPPEL-TIPP', fr: 'DOUBLE-TAP', zh: '双击' },
  tutFly: { ru: 'Взлёт', uk: 'Зліт', en: 'Fly', es: 'Volar', de: 'Fliegen', fr: 'Voler', zh: '起飞' },
  tutSteer: { ru: 'Полёт', uk: 'Керування', en: 'Steer', es: 'Dirigir', de: 'Steuern', fr: 'Diriger', zh: '转向' },
  tutFlyBadge: { ru: 'ЛЕТИ', uk: 'ЛЕТИ', en: 'FLY', es: 'VUELA', de: 'FLIEG', fr: 'VOLE', zh: '飞向' },
  tutToWindow: { ru: 'В окно', uk: 'У вікно', en: 'To Window', es: 'A la ventana', de: 'Zum Fenster', fr: 'Vers la fenêtre', zh: '飞向窗户' },
  // Personal Cabinet Tabs & Labels
  tabBirds: { ru: 'Птицы', uk: 'Птахи', en: 'Birds', es: 'Aves', de: 'Vögel', fr: 'Oiseaux', zh: '鸟类' },
  tabPaint: { ru: 'Раскраска', uk: 'Розфарбування', en: 'Plumage', es: 'Plumaje', de: 'Gefieder', fr: 'Plumage', zh: '羽色涂装' },
  tabTrails: { ru: 'Шлейф и корона', uk: 'Шлейф і корона', en: 'Trails & Crown', es: 'Estelas y Corona', de: 'Schweif & Krone', fr: 'Traînées & Couronne', zh: '尾迹与皇冠' },
  tabLeaders: { ru: 'Тапы и лидеры', uk: 'Тапи та лідери', en: 'Taps & Leaders', es: 'Toques y Líderes', de: 'Taps & Rangliste', fr: 'Taps & Classement', zh: '点击与排行榜' },
  tabProfile: { ru: 'Профиль', uk: 'Профіль', en: 'Profile', es: 'Perfil', de: 'Profil', fr: 'Profil', zh: '个人资料' },
  unlockedSpeciesCount: {
    ru: 'Открыто видов',
    uk: 'Відкрито видів',
    en: 'Unlocked',
    es: 'Desbloqueadas',
    de: 'Freigeschaltet',
    fr: 'Débloquées',
    zh: '已解锁物种',
  },
  birdsHint: {
    ru: 'Выберите птицу для полёта. Чем дороже птица, тем больше звёзд даёт каждый тап в полёте!',
    uk: 'Оберіть птаха для польоту. Чим дорожчий птах, тим більше зірок приносить кожен тап у польоті!',
    en: 'Choose a bird for flight. Rarer birds yield more ★ stars and power on every sky tap!',
    es: 'Elige un ave para volar. ¡Cuanto más rara sea el ave, más estrellas ★ ganarás por toque!',
    de: 'Wähle deinen Vogel. Seltene Vögel bringen pro Tap im Flug deutlich mehr ★ Sterne!',
    fr: 'Choisissez un oiseau. Plus il est rare, plus chaque tap en vol rapporte de ★ !',
    zh: '选择你的飞鸟。越珍稀的鸟儿，每次空中点击获得的 ★ 星星越多！',
  },
  tapWord: { ru: 'тап', uk: 'тап', en: 'tap', es: 'toque', de: 'Tap', fr: 'tap', zh: '次点击' },
  tapsPlural: { ru: 'тапов', uk: 'тапів', en: 'taps', es: 'toques', de: 'Taps', fr: 'taps', zh: '次点击' },
  powerSuffix: { ru: 'силы', uk: 'сили', en: 'power', es: 'poder', de: 'Kraft', fr: 'force', zh: '力量' },
  selectedBtn: { ru: 'Выбрано', uk: 'Обрано', en: 'Selected', es: 'Elegido', de: 'Gewählt', fr: 'Sélectionné', zh: '已选择' },
  chooseBirdBtn: { ru: 'Выбрать птицу', uk: 'Обрати птаха', en: 'Select bird', es: 'Elegir ave', de: 'Vogel wählen', fr: 'Choisir', zh: '选择此鸟' },
  unlockBtn: { ru: 'Открыть', uk: 'Відкрити', en: 'Unlock', es: 'Abrir', de: 'Freischalten', fr: 'Débloquer', zh: '解锁' },
  unlockedBirdToast: {
    ru: 'Открыта новая птица',
    uk: 'Відкрито нового птаха',
    en: 'New bird unlocked',
    es: 'Nueva ave desbloqueada',
    de: 'Neuer Vogel freigeschaltet',
    fr: 'Nouvel oiseau débloqué',
    zh: '解锁新鸟类',
  },
  iridescenceBuy: {
    ru: 'Перламутровый блеск',
    uk: 'Перламутровий блиск',
    en: 'Iridescent shimmer',
    es: 'Brillo iridiscente',
    de: 'Perlmuttschimmer',
    fr: 'Éclat irisé',
    zh: '虹彩光泽',
  },
  iridescenceOn: {
    ru: 'Перламутр: ВКЛ',
    uk: 'Перламутр: УВІМК',
    en: 'Iridescence: ON',
    es: 'Iridiscencia: SÍ',
    de: 'Schimmer: AN',
    fr: 'Irisé : OUI',
    zh: '虹彩光泽：开',
  },
  iridescenceOff: {
    ru: 'Перламутр: ВЫКЛ',
    uk: 'Перламутр: ВИМК',
    en: 'Iridescence: OFF',
    es: 'Iridiscencia: NO',
    de: 'Schimmer: AUS',
    fr: 'Irisé : NON',
    zh: '虹彩光泽：关',
  },
  resetNaturalBtn: {
    ru: 'Сбросить в природный окрас',
    uk: 'Скинути у природний окрас',
    en: 'Reset to natural plumage',
    es: 'Restaurar plumaje natural',
    de: 'Auf Naturfarben zurücksetzen',
    fr: 'Couleurs naturelles',
    zh: '恢复自然羽色',
  },
  presetsHeading: {
    ru: 'Готовые раскраски оперения',
    uk: 'Готові розфарбування пір’я',
    en: 'Plumage Presets',
    es: 'Estilos de plumaje',
    de: 'Gefieder-Vorlagen',
    fr: 'Styles de plumage',
    zh: '预设羽色方案',
  },
  activeLabel: { ru: 'Активно', uk: 'Активно', en: 'Active', es: 'Activo', de: 'Aktiv', fr: 'Actif', zh: '当前使用' },
  chooseShort: { ru: 'Выбрать', uk: 'Обрати', en: 'Apply', es: 'Elegir', de: 'Wählen', fr: 'Appliquer', zh: '使用' },
  zonePaintHeading: {
    ru: 'Покраска отдельных зон птицы',
    uk: 'Фарбування окремих зон птаха',
    en: 'Zone-by-Zone Painter',
    es: 'Pintar por zonas',
    de: 'Zonen-Färbung',
    fr: 'Peinture par zone',
    zh: '分区域自由染色',
  },
  unlockPackBtn: { ru: 'Открыть набор', uk: 'Відкрити набір', en: 'Unlock pack', es: 'Desbloquear', de: 'Freischalten', fr: 'Débloquer', zh: '解锁色板' },
  unlockedPackToast: { ru: 'Открыта палитра', uk: 'Відкрито палітру', en: 'Unlocked palette', es: 'Paleta abierta', de: 'Palette freigeschaltet', fr: 'Palette débloquée', zh: '已解锁色板' },
  trailsHint: {
    ru: 'Шлейфы крыльев появляются во время скоростного полёта и пикирования, а королевская корона украшает любую выбранную птицу.',
    uk: 'Шлейфи крил з’являються під час швидкісного польоту та пікірування, а королівська корона прикрашає будь-якого обраного птаха.',
    en: 'Wing trails shimmer during fast flight and dives, and the Royal Crown adorns any bird you pick.',
    es: 'Las estelas brillan al volar rápido y la Corona Real adorna a cualquier ave que elijas.',
    de: 'Flügelschweife leuchten bei schnellen Flügen und die Königskrone ziert jeden Vogel.',
    fr: 'Les traînées brillent en plein vol rapide et la Couronne Royale pare n’importe quel oiseau.',
    zh: '高速飞行与俯冲时会绽放翼尖尾迹，皇家皇冠可佩戴在任意小鸟头顶。',
  },
  activeTrail: { ru: 'Активен', uk: 'Активний', en: 'Active', es: 'Activa', de: 'Aktiv', fr: 'Active', zh: '已装备' },
  equipTrail: { ru: 'Надеть шлейф', uk: 'Одягти шлейф', en: 'Equip trail', es: 'Equipar estela', de: 'Anlegen', fr: 'Équiper', zh: '装备尾迹' },
  activatedTrailToast: { ru: 'Активирован шлейф', uk: 'Активовано шлейф', en: 'Trail equipped', es: 'Estela activada', de: 'Schweif aktiviert', fr: 'Traînée activée', zh: '已启用尾迹' },
  crownTitle: {
    ru: 'Корона Квартала',
    uk: 'Корона Кварталу',
    en: 'Neighborhood Crown',
    es: 'Corona del Barrio',
    de: 'Viertelskrone',
    fr: 'Couronne du Quartier',
    zh: '街区皇冠',
  },
  crownDescUnlocked: {
    ru: 'Королевский венец подходит для любой вашей птицы',
    uk: 'Королівський вінець пасує до будь-якого вашого птаха',
    en: 'Fits majestically atop every bird in your collection',
    es: 'Queda genial sobre cualquiera de tus aves',
    de: 'Passt majestätisch auf jeden Vogel deiner Sammlung',
    fr: 'S’adapte majestueusement à tous vos oiseaux',
    zh: '可优雅地佩戴在你的每一只小鸟头顶',
  },
  crownDescLocked: {
    ru: 'Откройте сразу за звёзды ★ или выполните все 12 дел в городе',
    uk: 'Відкрийте одразу за зірки ★ або виконайте всі 12 справ у місті',
    en: 'Unlock early with ★ stars or complete all 12 city deeds',
    es: 'Desbloquéala con ★ o completa las 12 hazañas urbanas',
    de: 'Mit ★ freischalten oder alle 12 Stadtaufgaben lösen',
    fr: 'Débloquez avec des ★ ou accomplissez les 12 exploits',
    zh: '使用 ★ 提前解锁，或完成全部 12 项城市任务',
  },
  unlockEarlyCrown: { ru: 'Открыть досрочно', uk: 'Відкрити достроково', en: 'Unlock early', es: 'Abrir ahora', de: 'Vorab öffnen', fr: 'Débloquer', zh: '提前解锁' },
  removeCrown: { ru: 'Снять корону', uk: 'Зняти корону', en: 'Remove crown', es: 'Quitar corona', de: 'Krone abnehmen', fr: 'Retirer', zh: '摘下皇冠' },
  wearCrown: { ru: 'Надеть корону', uk: 'Одягти корону', en: 'Equip crown', es: 'Poner corona', de: 'Krone aufsetzen', fr: 'Porter', zh: '戴上皇冠' },
  leaderRankLabel: { ru: 'Ранг лидера', uk: 'Ранг лідера', en: 'Leader Rank', es: 'Rango de líder', de: 'Anführer-Rang', fr: 'Rang de leader', zh: '领航军衔' },
  untilRank: { ru: 'До', uk: 'До', en: 'Next', es: 'Hasta', de: 'Bis', fr: 'Avant', zh: '距离下一级' },
  maxRankReached: { ru: 'Максимальный ранг!', uk: 'Максимальний ранг!', en: 'Maximum rank!', es: '¡Rango máximo!', de: 'Höchster Rang!', fr: 'Rang maximal !', zh: '已达最高军衔！' },
  currentBirdLabel: { ru: 'Текущая птица', uk: 'Поточний птах', en: 'Current bird', es: 'Ave actual', de: 'Aktueller Vogel', fr: 'Oiseau actuel', zh: '当前小鸟' },
  skyTapIncomeLabel: { ru: 'Доход за тап в небе', uk: 'Дохід за тап у небі', en: 'Sky tap income', es: 'Ingreso por toque', de: 'Einkommen pro Tap', fr: 'Gain par tap', zh: '空中点击收益' },
  comboUpTo: { ru: 'до ×2.5 в комбо', uk: 'до ×2.5 у комбо', en: 'up to ×2.5 combo', es: 'hasta ×2.5 combo', de: 'bis ×2.5 Kombo', fr: 'jusqu’à ×2.5', zh: '最高 ×2.5 连击' },
  powerPerTapLabel: { ru: 'Прирост силы за тап', uk: 'Приріст сили за тап', en: 'Power gain per tap', es: 'Poder por toque', de: 'Kraft pro Tap', fr: 'Force par tap', zh: '每次点击力量' },
  totalTapsLabel: { ru: 'Всего тапов / взмахов', uk: 'Усього тапів / помахів', en: 'Total taps / flaps', es: 'Toques totales', de: 'Taps gesamt', fr: 'Total de taps', zh: '总点击 / 振翅数' },
  bestComboLabel: { ru: 'Лучшее комбо полёта', uk: 'Найкраще комбо польоту', en: 'Best flight combo', es: 'Mejor combo', de: 'Bestes Kombo', fr: 'Meilleur combo', zh: '最佳飞行连击' },
  wingPowerMax: { ru: 'Сила крыльев: Ур. 10 (Максимум)', uk: 'Сила крил: Рів. 10 (Максимум)', en: 'Wing Power: Lv. 10 (Max)', es: 'Fuerza de alas: Nv. 10 (Máx)', de: 'Flügelkraft: St. 10 (Max)', fr: 'Force : Niv. 10 (Max)', zh: '振翅力量：10 级（满级）' },
  upgradeTapBtn: { ru: 'Усилить тап', uk: 'Посилити тап', en: 'Upgrade tap', es: 'Mejorar toque', de: 'Tap verbessern', fr: 'Améliorer tap', zh: '强化点击' },
  lvShort: { ru: 'Ур.', uk: 'Рів.', en: 'Lv.', es: 'Nv.', de: 'St.', fr: 'Niv.', zh: '级' },
  tapUpgradedToast: { ru: 'Уровень тапа повышен до', uk: 'Рівень тапу підвищено до', en: 'Tap power upgraded to Lv.', es: 'Nivel de toque subido a', de: 'Tap-Stufe erhöht auf', fr: 'Niveau du tap augmenté à', zh: '点击等级提升至' },
  tapGuideText: {
    ru: 'Как работает тапалка: во время полёта каждый взмах (Space), тап по экрану или кнопка «Тап в полёте» (T) даёт звёзды ★ и качает Силу лидера. Чем дороже ваша птица, тем дороже каждый тап!',
    uk: 'Як працює тапалка: під час польоту кожен помах (Space), тап по екрану або кнопка «Тап у польоті» (T) дає зірки ★ і качає Силу лідера. Чим дорожчий ваш птах, тим цінніший кожен тап!',
    en: 'How Sky Tap works: while flying, every wingbeat (Space), screen tap, or Sky Tap button (T) earns ★ stars and Leader Power. Rarer birds grant bigger taps!',
    es: 'Cómo funciona: al volar, cada aleteo (Space), toque o botón «Toque aéreo» (T) otorga ★ estrellas y Poder. ¡Las aves más raras dan más por toque!',
    de: 'So funktioniert Himmels-Tap: Jeder Flügelschlag (Space), Tipp oder Himmels-Tap (T) bringt ★ Sterne und Kraft. Seltene Vögel geben mehr!',
    fr: 'Comment ça marche : en vol, chaque battement (Space), tap ou bouton « Tap en vol » (T) donne des ★ et de la Force. Plus l’oiseau est rare, plus ça rapporte !',
    zh: '玩法说明：飞行中每次振翅（空格键）、点击屏幕或“空中点击”（T）都会获得 ★ 星星和领航力量。鸟儿越珍稀，单次点击收益越高！',
  },
  leaderboardCloudTitle: {
    ru: 'Рейтинг лидеров (Cloudflare + квартал)',
    uk: 'Рейтинг лідерів (Cloudflare + квартал)',
    en: 'Leaderboard (Cloudflare + City)',
    es: 'Clasificación (Cloudflare + Ciudad)',
    de: 'Bestenliste (Cloudflare + Viertel)',
    fr: 'Classement (Cloudflare + Quartier)',
    zh: '全球与街区排行榜',
  },
  leaderboardLocalTitle: {
    ru: 'Таблица лидеров квартала',
    uk: 'Таблиця лідерів кварталу',
    en: 'Neighborhood Leaderboard',
    es: 'Clasificación del Barrio',
    de: 'Viertels-Bestenliste',
    fr: 'Classement du Quartier',
    zh: '街区飞行排行榜',
  },
  youMarker: { ru: '(Вы)', uk: '(Ви)', en: '(You)', es: '(Tú)', de: '(Du)', fr: '(Vous)', zh: '(你)' },
  birdFallback: { ru: 'Птица', uk: 'Птах', en: 'Bird', es: 'Ave', de: 'Vogel', fr: 'Oiseau', zh: '小鸟' },
  pilotNameAndBonus: {
    ru: 'Имя пилота и ежедневный бонус',
    uk: 'Ім’я пілота та щоденний бонус',
    en: 'Pilot Name & Daily Gift',
    es: 'Nombre y Regalo Diario',
    de: 'Pilotenname & Tagesbonus',
    fr: 'Nom du pilote & Cadeau',
    zh: '飞行员名称与每日礼包',
  },
  pilotNameAria: { ru: 'Имя пилота', uk: 'Ім’я пілота', en: 'Pilot name', es: 'Nombre del piloto', de: 'Pilotenname', fr: 'Nom du pilote', zh: '飞行员名称' },
  saveBtn: { ru: 'Сохранить', uk: 'Зберегти', en: 'Save', es: 'Guardar', de: 'Speichern', fr: 'Enregistrer', zh: '保存' },
  nameSavedToast: { ru: 'Имя пилота сохранено!', uk: 'Ім’я пілота збережено!', en: 'Pilot name saved!', es: '¡Nombre guardado!', de: 'Pilotenname gespeichert!', fr: 'Nom enregistré !', zh: '飞行员名称已保存！' },
  claimDailyBtn: { ru: 'Получить ежедневный подарок', uk: 'Отримати щоденний подарунок', en: 'Claim daily gift', es: 'Reclamar regalo diario', de: 'Tagesgeschenk holen', fr: 'Réclamer le cadeau', zh: '领取每日礼包' },
  claimedDailyToast: { ru: 'Начислено', uk: 'Нараховано', en: 'Claimed', es: 'Recibido', de: 'Erhalten', fr: 'Reçu', zh: '已领取' },
  dailyAlreadyClaimed: {
    ru: 'Сегодняшний бонус уже получен ✓',
    uk: 'Сьогоднішній бонус уже отримано ✓',
    en: "Today's gift already claimed ✓",
    es: 'Regalo de hoy ya recogido ✓',
    de: 'Heutiges Geschenk abgeholt ✓',
    fr: 'Cadeau du jour déjà reçu ✓',
    zh: '今日礼包已领取 ✓',
  },
  earnGuide: {
    ru: 'Как зарабатывать звёзды ★: собирайте зёрнышки (+2 ★), выполняйте дела в городе (+25 ★), вылетайте из мастерской (+20 ★), пролетайте каждые 150 м (+5 ★).',
    uk: 'Як заробляти зірки ★: збирайте зернятка (+2 ★), виконуйте справи у місті (+25 ★), вилітайте з майстерні (+20 ★), пролітайте кожні 150 м (+5 ★).',
    en: 'How to earn ★: gather seeds (+2 ★), finish city deeds (+25 ★), escape the attic (+20 ★), fly every 150 m (+5 ★).',
    es: 'Cómo ganar ★: recoge semillas (+2 ★), cumple hazañas (+25 ★), sal del ático (+20 ★), vuela cada 150 m (+5 ★).',
    de: 'So verdienst du ★: Körner sammeln (+2 ★), Aufgaben lösen (+25 ★), Dachboden verlassen (+20 ★), alle 150 m (+5 ★).',
    fr: 'Comment gagner des ★ : graines (+2 ★), exploits en ville (+25 ★), sortir de l’atelier (+20 ★), tous les 150 m (+5 ★).',
    zh: '如何获得 ★：拾取谷粒 (+2 ★)、完成城市任务 (+25 ★)、飞出画室 (+20 ★)、每飞行 150 米 (+5 ★)。',
  },
  flightLogHeading: {
    ru: 'Бортовой журнал полётов',
    uk: 'Бортовий журнал польотів',
    en: 'Flight Logbook',
    es: 'Diario de Vuelo',
    de: 'Flug-Logbuch',
    fr: 'Journal de Vol',
    zh: '飞行航行日志',
  },
  statTotalEarned: { ru: 'Всего заработано звёзд', uk: 'Усього зароблено зірок', en: 'Total stars earned', es: 'Estrellas ganadas', de: 'Sterne verdient', fr: 'Étoiles gagnées', zh: '累计获得星星' },
  statTotalSpent: { ru: 'Потрачено в кабинете', uk: 'Витрачено в кабінеті', en: 'Spent in cabinet', es: 'Gastado en estudio', de: 'Im Kabinett ausgegeben', fr: 'Dépensé', zh: '个人中心消费' },
  statUnlockedBirds: { ru: 'Открыто видов птиц', uk: 'Відкрито видів птахів', en: 'Bird species unlocked', es: 'Especies desbloqueadas', de: 'Vogelarten freigeschaltet', fr: 'Espèces débloquées', zh: '已解锁鸟类' },
  statDistance: { ru: 'Дистанция в небе', uk: 'Дистанція в небі', en: 'Sky distance', es: 'Distancia en vuelo', de: 'Flugstrecke', fr: 'Distance en vol', zh: '飞行总里程' },
  statFlightTime: { ru: 'Время в полёте', uk: 'Час у польоті', en: 'Flight time', es: 'Tiempo de vuelo', de: 'Flugzeit', fr: 'Temps de vol', zh: '累计飞行时长' },
  statMaxSpeed: { ru: 'Макс. скорость пикирования', uk: 'Макс. швидкість пікірування', en: 'Top dive speed', es: 'Velocidad máxima', de: 'Max. Sturzflugtempo', fr: 'Vitesse max', zh: '最高俯冲速度' },
  statMaxAlt: { ru: 'Макс. высота над землёй', uk: 'Макс. висота над землею', en: 'Peak altitude', es: 'Altitud máxima', de: 'Max. Flughöhe', fr: 'Altitude max', zh: '最高飞行高度' },
  statSeeds: { ru: 'Собрано зёрнышек', uk: 'Зібрано зерняток', en: 'Seeds gathered', es: 'Semillas recogidas', de: 'Körner gesammelt', fr: 'Graines picorées', zh: '已收集谷粒' },
  statDeeds: { ru: 'Выполнено городских дел', uk: 'Виконано міських справ', en: 'City deeds completed', es: 'Hazañas completadas', de: 'Aufgaben gelöst', fr: 'Exploits accomplis', zh: '已完成城市任务' },
  resetConfirmArm: {
    ru: 'Нажмите ещё раз для сброса профиля',
    uk: 'Натисніть ще раз для скидання профілю',
    en: 'Tap again to confirm profile reset',
    es: 'Toca otra vez para reiniciar perfil',
    de: 'Erneut tippen zum Zurücksetzen',
    fr: 'Cliquez encore pour réinitialiser',
    zh: '再次点击确认重置存档',
  },
  resetProfileBtn: {
    ru: 'Сбросить прогресс кабинета',
    uk: 'Скинути прогрес кабінету',
    en: 'Reset cabinet progress',
    es: 'Reiniciar progreso',
    de: 'Fortschritt zurücksetzen',
    fr: 'Réinitialiser le profil',
    zh: '重置个人进度',
  },
  resetProfileToast: {
    ru: 'Профиль сброшен к стартовой горихвостке.',
    uk: 'Профіль скинуто до стартової горихвістки.',
    en: 'Profile reset to starter Common Redstart.',
    es: 'Perfil reiniciado al Colirrojo inicial.',
    de: 'Profil auf Start-Rotschwanz zurückgesetzt.',
    fr: 'Profil réinitialisé au Rougequeue de départ.',
    zh: '已重置为初始红尾鸲存档。',
  },
  languageRowLabel: {
    ru: 'Язык игры',
    uk: 'Мова гри',
    en: 'Game language',
    es: 'Idioma del juego',
    de: 'Spielsprache',
    fr: 'Langue du jeu',
    zh: '游戏语言',
  },
  landingSubtitle: {
    ru: '3D-полёт над солнечным кварталом · 15 видов птиц · рейтинг в небе',
    uk: '3D-політ над сонячним кварталом · 15 видів птахів · рейтинг у небі',
    en: '3D flight over the sunlit quarter · 15 bird species · sky leaderboard',
    es: 'Vuelo 3D sobre el barrio soleado · 15 especies de aves · ranking en el cielo',
    de: '3D-Flug über das sonnige Viertel · 15 Vogelarten · Himmels-Rangliste',
    fr: 'Vol 3D sur le quartier ensoleillé · 15 espèces d’oiseaux · classement céleste',
    zh: '飞越阳光街区的 3D 体验 · 15 种鸟类 · 云端排行榜',
  },
  donateStartBtn: {
    ru: 'ПОДДЕРЖАТЬ ЗВЁЗДАМИ 🌟',
    uk: 'ПІДТРИМАТИ ЗІРКАМИ 🌟',
    en: 'SUPPORT WITH STARS 🌟',
    es: 'APOYAR CON ESTRELLAS 🌟',
    de: 'MIT STERNEN HELFEN 🌟',
    fr: 'SOUTENIR AVEC ÉTOILES 🌟',
    zh: '用星币支持 🌟',
  },
  donateHudLabel: {
    ru: 'Донат',
    uk: 'Донат',
    en: 'Donate',
    es: 'Donar',
    de: 'Spende',
    fr: 'Don',
    zh: '支持',
  },
  donateBtnAria: {
    ru: 'Поддержать проект и открыть рейтинг меценатов',
    uk: 'Підтримати проєкт і відкрити рейтинг меценатів',
    en: 'Support the project and open Star Donors leaderboard',
    es: 'Apoyar el proyecto y abrir el ranking de mecenas',
    de: 'Projekt unterstützen und Spender-Rangliste öffnen',
    fr: 'Soutenir le projet et ouvrir le classement des mécènes',
    zh: '支持项目并查看赞赏榜单',
  },
  tabDonors: {
    ru: 'Донат 🌟',
    uk: 'Донат 🌟',
    en: 'Donate 🌟',
    es: 'Donar 🌟',
    de: 'Spenden 🌟',
    fr: 'Dons 🌟',
    zh: '赞赏 🌟',
  },
  donateCardTitle: {
    ru: 'Поддержать «Полёт Горихвостки» 🌟',
    uk: 'Підтримати «Політ Горихвістки» 🌟',
    en: 'Support Redstart Flight 🌟',
    es: 'Apoyar Vuelo del Colirrojo 🌟',
    de: 'Rotschwanz-Flug unterstützen 🌟',
    fr: 'Soutenir Vol du Rougequeue 🌟',
    zh: '支持《红尾鸲飞翔》🌟',
  },
  donateCardDesc: {
    ru: 'Подарите Telegram Stars на развитие игры, новых птиц и сервер — после оплаты вы получите тёплую благодарность, бонусные ★ в игру и попадёте в рейтинг меценатов.',
    uk: 'Подаруйте Telegram Stars на розвиток гри, нових птахів і сервер — після оплати ви отримаєте теплу подяку, бонусні ★ у гру та потрапите до рейтингу меценатів.',
    en: 'Gift Telegram Stars to support new birds and servers. After payment you get a thank-you badge, bonus in-game ★ stars, and a spot in the Star Donors hall.',
    es: 'Regala Telegram Stars para apoyar nuevas aves y servidores. Recibirás agradecimiento, ★ extra en el juego y un lugar en el ranking.',
    de: 'Schenke Telegram Stars für neue Vögel und Server. Nach der Zahlung erhältst du Dank, Bonus-★ im Spiel und einen Platz in der Bestenliste.',
    fr: 'Offrez des Telegram Stars pour soutenir le jeu. Après paiement, recevez nos remerciements, des ★ bonus et votre place au classement.',
    zh: '赠送 Telegram Stars 支持新鸟类与服务器运行！支付后即可获得感谢徽章、游戏内 ★ 奖励并登上星币赞赏榜。',
  },
  donatePayBtnPrefix: {
    ru: 'Подарить',
    uk: 'Подарувати',
    en: 'Gift',
    es: 'Regalar',
    de: 'Schenken',
    fr: 'Offrir',
    zh: '赠送',
  },
  donateOpeningBtn: {
    ru: 'Открытие счёта Telegram...',
    uk: 'Відкриття рахунку Telegram...',
    en: 'Opening Telegram Stars invoice...',
    es: 'Abriendo factura de Telegram...',
    de: 'Telegram-Rechnung wird geöffnet...',
    fr: 'Ouverture de la facture Telegram...',
    zh: '正在打开 Telegram 支付...',
  },
  donateBrowserHint: {
    ru: 'Оплата Telegram Stars работает внутри Telegram-бота. Нажмите ниже, чтобы перейти в бот и поддержать игру:',
    uk: 'Оплата Telegram Stars працює всередині Telegram-бота. Натисніть нижче, щоб перейти в бот:',
    en: 'Telegram Stars payments open inside Telegram Mini App. Tap below to open the bot in Telegram:',
    es: 'Los pagos con Telegram Stars se abren en Telegram. Pulsa abajo para abrir el bot:',
    de: 'Telegram Stars funktionieren direkt im Telegram-Bot. Tippe unten, um ihn zu öffnen:',
    fr: 'Le paiement Telegram Stars s’ouvre dans le bot Telegram. Appuyez ci-dessous :',
    zh: 'Telegram Stars 需在 Telegram 内打开支付，请点击下方前往机器人：',
  },
  donateOpenTelegramBtn: {
    ru: 'Открыть бота в Telegram 🌟',
    uk: 'Відкрити бота в Telegram 🌟',
    en: 'Open Bot in Telegram 🌟',
    es: 'Abrir Bot en Telegram 🌟',
    de: 'Bot in Telegram öffnen 🌟',
    fr: 'Ouvrir le Bot Telegram 🌟',
    zh: '在 Telegram 中打开机器人 🌟',
  },
  donateThankTitle: {
    ru: 'Спасибо за вашу поддержку!',
    uk: 'Дякуємо за вашу підтримку!',
    en: 'Thank you for your support!',
    es: '¡Gracias por tu apoyo!',
    de: 'Vielen Dank für deine Unterstützung!',
    fr: 'Merci infiniment pour votre soutien !',
    zh: '衷心感谢您的支持！',
  },
  donateThankBody: {
    ru: 'Мы искренне благодарны вам за подарок! Бонусные ★ зачислены вашей птице, а ваше имя добавлено в рейтинг меценатов.',
    uk: 'Ми щиро вдячні вам за подарунок! Бонусні ★ зараховані вашому птаху, а ваше ім’я додане до рейтингу меценатів.',
    en: 'Your gift means the world to us! Bonus ★ stars are now on your account and your name shines in the Star Donors hall.',
    es: '¡Tu regalo significa mucho! Ya tienes tus ★ extra y tu nombre brilla en el ranking de mecenas.',
    de: 'Dein Geschenk bedeutet uns viel! Bonus-★ wurden gutgeschrieben und dein Name steht in der Spender-Bestenliste.',
    fr: 'Votre soutien compte énormément ! Vos ★ bonus sont créditées et votre nom brille au classement.',
    zh: '非常感谢您的慷慨支持！游戏内 ★ 奖励已到账，您的大名已登上星币赞赏榜。',
  },
  donateThankAnother: {
    ru: 'Отправить ещё или закрыть',
    uk: 'Надіслати ще або закрити',
    en: 'Send another or dismiss',
    es: 'Enviar otro o cerrar',
    de: 'Weiteres Geschenk / schließen',
    fr: 'Offrir encore ou fermer',
    zh: '继续支持或收起',
  },
  donateCancelledToast: {
    ru: 'Оплата отменена — ничего не списалось.',
    uk: 'Оплату скасовано — кошти не списано.',
    en: 'Payment cancelled — nothing was charged.',
    es: 'Pago cancelado — no se realizó ningún cobro.',
    de: 'Zahlung abgebrochen — nichts abgebucht.',
    fr: 'Paiement annulé — aucun montant débité.',
    zh: '已取消支付，未扣款。',
  },
  donateErrorToast: {
    ru: 'Не удалось создать счёт Telegram Stars. Попробуйте ещё раз.',
    uk: 'Не вдалося створити рахунок Telegram Stars. Спробуйте ще раз.',
    en: 'Could not open Telegram Stars invoice. Please try again.',
    es: 'No se pudo abrir la factura de Telegram Stars.',
    de: 'Telegram-Stars-Rechnung konnte nicht geöffnet werden.',
    fr: 'Impossible d’ouvrir la facture Telegram Stars.',
    zh: '无法创建 Telegram Stars 账单，请重试。',
  },
  reasonDonateBonus: {
    ru: 'Благодарность за поддержку 🌟',
    uk: 'Подяка за підтримку 🌟',
    en: 'Supporter thank-you gift 🌟',
    es: 'Regalo de agradecimiento 🌟',
    de: 'Dankeschön-Geschenk 🌟',
    fr: 'Cadeau de remerciement 🌟',
    zh: '赞赏感谢礼 🌟',
  },
  donorsHallTitle: {
    ru: 'Рейтинг меценатов (звёзды 🌟)',
    uk: 'Рейтинг меценатів (зірки 🌟)',
    en: 'Star Donors Leaderboard 🌟',
    es: 'Ranking de Mecenas (Stars 🌟)',
    de: 'Sterne-Spender-Rangliste 🌟',
    fr: 'Classement des Mécènes 🌟',
    zh: '星币赞赏排行榜 🌟',
  },
  donorsEmptyText: {
    ru: 'Здесь появятся пилоты, поддержавшие проект Telegram Stars. Станьте первым меценатом квартала 🌟!',
    uk: 'Тут з’являться пілоти, які підтримали проєкт Telegram Stars. Станьте першим меценатом кварталу 🌟!',
    en: 'Pilots who support the project with Telegram Stars appear here. Be the first Star Donor 🌟!',
    es: 'Aquí aparecerán quienes apoyen con Telegram Stars. ¡Sé el primer mecenas 🌟!',
    de: 'Hier erscheinen Piloten, die mit Telegram Stars helfen. Sei der erste Spender 🌟!',
    fr: 'Les pilotes soutenant le jeu avec des Telegram Stars apparaissent ici. Soyez le premier 🌟 !',
    zh: '使用 Telegram Stars 支持游戏的玩家将展示在此，成为第一位星币赞赏者吧 🌟！',
  },
  donorsLoadingText: {
    ru: 'Загружаем список меценатов...',
    uk: 'Завантажуємо список меценатів...',
    en: 'Loading Star Donors...',
    es: 'Cargando mecenas...',
    de: 'Lade Spender-Liste...',
    fr: 'Chargement des mécènes...',
    zh: '正在加载赞赏榜...',
  },
  donorsTotalCollected: {
    ru: 'Всего подарено',
    uk: 'Усього подаровано',
    en: 'Total gifted',
    es: 'Total donado',
    de: 'Gesamt gespendet',
    fr: 'Total offert',
    zh: '累计获赠',
  },
  giftsPlural: {
    ru: 'поддержек',
    uk: 'підтримок',
    en: 'gifts',
    es: 'regalos',
    de: 'Spenden',
    fr: 'dons',
    zh: '次支持',
  },
  tier10Name: { ru: 'Зёрнышко поддержки', uk: 'Зернятко підтримки', en: 'Seed of Support', es: 'Semilla de apoyo', de: 'Korn der Hilfe', fr: 'Graine de soutien', zh: '支持之籽' },
  tier50Name: { ru: 'Тёплое крыло', uk: 'Тепле крило', en: 'Warm Wing', es: 'Ala cálida', de: 'Warmer Flügel', fr: 'Aile chaleureuse', zh: '温暖之翼' },
  tier100Name: { ru: 'Золотое перо', uk: 'Золоте перо', en: 'Golden Feather', es: 'Pluma dorada', de: 'Goldene Feder', fr: 'Plume dorée', zh: '金色飞羽' },
  tier250Name: { ru: 'Хранитель квартала', uk: 'Охоронець кварталу', en: 'Quarter Guardian', es: 'Guardián del barrio', de: 'Viertelshüter', fr: 'Gardien du quartier', zh: '街区守护者' },
  tier500Name: { ru: 'Король неба', uk: 'Король неба', en: 'King of the Sky', es: 'Rey del cielo', de: 'König des Himmels', fr: 'Roi du ciel', zh: '天空之王' },
} as const;

export const ZONE_LABELS: Record<string, LocalizedRecord> = {
  crown: { ru: 'Шапочка', uk: 'Шапочка', en: 'Crown', es: 'Corona', de: 'Scheitel', fr: 'Calotte', zh: '头顶' },
  mantle: { ru: 'Спинка', uk: 'Спинка', en: 'Back', es: 'Dorso', de: 'Rücken', fr: 'Dos', zh: '背部' },
  breast: { ru: 'Грудка', uk: 'Грудка', en: 'Breast', es: 'Pecho', de: 'Brust', fr: 'Poitrine', zh: '胸羽' },
  belly: { ru: 'Брюшко', uk: 'Черевце', en: 'Belly', es: 'Vientre', de: 'Bauch', fr: 'Ventre', zh: '腹部' },
  cheek: { ru: 'Щёчки', uk: 'Щічки', en: 'Cheeks', es: 'Mejillas', de: 'Wangen', fr: 'Joues', zh: '脸颊' },
  wingPrimary: { ru: 'Крылья', uk: 'Крила', en: 'Wings', es: 'Alas', de: 'Flügel', fr: 'Ailes', zh: '飞羽' },
  wingBar: { ru: 'Полоса крыла', uk: 'Смуга крила', en: 'Wing bar', es: 'Franja alar', de: 'Flügelbinde', fr: 'Barre alaire', zh: '翼斑' },
  tailMain: { ru: 'Хвост', uk: 'Хвіст', en: 'Tail', es: 'Cola', de: 'Schwanz', fr: 'Queue', zh: '尾羽' },
  beakUpper: { ru: 'Клюв', uk: 'Дзьоб', en: 'Beak', es: 'Pico', de: 'Schnabel', fr: 'Bec', zh: '鸟喙' },
};

export const DEED_TRANSLATIONS: Record<string, LocalizedRecord> = {
  croissant_heist: {
    ru: 'Утащить тёплый круассан из булочной',
    uk: 'Поцупити теплий круасан із пекарні',
    en: 'Snatch a warm croissant from the boulangerie',
    es: 'Robar un cruasán caliente de la panadería',
    de: 'Ein warmes Croissant aus der Bäckerei stibitzen',
    fr: 'Chiper un croissant chaud à la boulangerie',
    zh: '从面包房叼走一只温热牛角包',
  },
  coffee_bowling: {
    ru: 'Сбить стакан кофе навынос со столика бистро',
    uk: 'Збити склянку кави зі столика бістро',
    en: 'Bowl a giant to-go coffee cup off a bistro table',
    es: 'Tirar un café para llevar de la mesa del bistró',
    de: 'Einen großen Coffee-to-go-Becher vom Bistrotisch stoßen',
    fr: 'Renverser un grand café de la table du bistrot',
    zh: '撞翻露天咖啡馆桌上的外带咖啡杯',
  },
  sleepy_sugar: {
    ru: 'Уронить кубик сахара в кружку сонного прохожего',
    uk: 'Впустити кубик цукру в кухлик сонного перехожого',
    en: "Drop a sugar cube into the drowsy commuter's mug",
    es: 'Soltar un terrón de azúcar en la taza del vecino dormido',
    de: 'Einen Zuckerwürfel in die Tasse des schläfrigen Gastes werfen',
    fr: 'Lâcher un sucre dans la tasse du passant endormi',
    zh: '把方糖投进瞌睡路人的咖啡杯里',
  },
  pigeon_scatter: {
    ru: 'Спикировать или чирикнуть и разогнать голубей у фонтана',
    uk: 'Спікірувати або цвірінькнути й розігнати голубів біля фонтана',
    en: 'Swoop or chirp to scatter the fountain pigeon flock',
    es: 'Bajar en picado o piar para dispersar las palomas',
    de: 'Mit Sturzflug oder Zwitschern die Tauben am Brunnen aufscheuchen',
    fr: 'Piquer ou pépier pour disperser les pigeons de la fontaine',
    zh: '俯冲或鸣叫惊散喷泉旁的鸽群',
  },
  picnic_raid: {
    ru: 'Расклевать плетёную корзину для пикника в беседке',
    uk: 'Розклювати плетений кошик для пікніка в альтанці',
    en: 'Peck open the wicker picnic basket in the gazebo',
    es: 'Picar y abrir la cesta de pícnic en el cenador',
    de: 'Den Picknickkorb im Pavillon aufpicken',
    fr: 'Ouvrir à coups de bec le panier de pique-nique du kiosque',
    zh: '啄开凉亭里的柳条野餐篮',
  },
  busker_coins: {
    ru: 'Бросить 3 блестящие монетки в футляр уличного музыканта',
    uk: 'Кинути 3 блискучі монетки у футляр вуличного музиканта',
    en: "Toss 3 shiny coins into the busker's guitar case",
    es: 'Lanzar 3 monedas brillantes al estuche del músico',
    de: '3 glänzende Münzen in den Gitarrenkoffer des Musikers werfen',
    fr: 'Lancer 3 pièces brillantes dans l’étui du musicien',
    zh: '向街头艺人的吉他盒里投入 3 枚亮晶晶的硬币',
  },
  canal_prank: {
    ru: 'Позвонить в велосипедный звонок или уронить рожок мороженого',
    uk: 'Подзвонити у велосипедний дзвінок або впустити ріжок морозива',
    en: 'Ring a vintage bicycle bell or topple a gelato cone',
    es: 'Tocar un timbre de bici clásico o tirar un helado',
    de: 'Eine Fahrradklingel läuten oder eine Eiswaffel umstoßen',
    fr: 'Sonner une clochette de vélo ou renverser une glace',
    zh: '敲响复古自行车铃或撞翻冰淇淋甜筒',
  },
  painter_muse: {
    ru: 'Принести очки и 2 цветка художнице на балкон',
    uk: 'Принести окуляри та 2 квітки художниці на балкон',
    en: 'Bring glasses & 2 blossoms to the balcony painter',
    es: 'Llevar gafas y 2 flores a la pintora del balcón',
    de: 'Brille und 2 Blüten zur Malerin auf den Balkon bringen',
    fr: 'Apporter lunettes et 2 fleurs à la peintre du balcon',
    zh: '把眼镜和 2 朵鲜花送到阳台画家的身边',
  },
  apple_avalanche: {
    ru: 'Обрушить пирамиду из яблок на прилавке фруктовой лавки',
    uk: 'Обвалити піраміду з яблук на прилавку фруктової крамниці',
    en: "Topple the fruit vendor's stacked apple pyramid",
    es: 'Derribar la pirámide de manzanas del frutero',
    de: 'Die gestapelte Apfelpyramide beim Obststand umwerfen',
    fr: 'Faire crouler la pyramide de pommes du marchand',
    zh: '撞倒水果摊上堆叠的苹果金字塔',
  },
  music_box: {
    ru: 'Завести музыкальную шкатулку в книжном латунным ключом',
    uk: 'Завести музичну скриньку в книгарні латунним ключем',
    en: 'Wind the bookshop music box with the brass key',
    es: 'Dar cuerda a la caja de música con la llave de latón',
    de: 'Die Spieluhr im Buchladen mit dem Messingschlüssel aufziehen',
    fr: 'Remonter la boîte à musique de la librairie avec la clé',
    zh: '用黄铜钥匙给书店里的八音盒上发条',
  },
  belfry_bell: {
    ru: 'Клюнуть большой бронзовый колокол на вершине башни с часами',
    uk: 'Клюнути великий бронзовий дзвін на вершині вежі з годинником',
    en: 'Peck the great bronze bell atop the clocktower',
    es: 'Picar la gran campana de bronce de la torre del reloj',
    de: 'Die große Bronzeglocke auf dem Uhrenturm anpicken',
    fr: 'Piquer la grande cloche de bronze en haut du beffroi',
    zh: '轻啄钟楼顶端的巨大青铜钟',
  },
  sky_sanctuary: {
    ru: 'Сплести 4 сокровища в Небесном гнезде на часовой башне',
    uk: 'Вплести 4 скарби в Небесному гнізді на годинниковій вежі',
    en: 'Weave 4 treasures into the Clocktower Sky Nest',
    es: 'Tejer 4 tesoros en el Nido Celestial de la torre',
    de: '4 Schätze ins Himmelsnest auf dem Uhrenturm flechten',
    fr: 'Tisser 4 trésors dans le Nid Céleste du beffroi',
    zh: '将 4 件宝物织入钟楼高空鸟巢',
  },
};

export const BIRD_TRANSLATIONS: Record<
  string,
  { name: Partial<LocalizedRecord>; tagline: Partial<LocalizedRecord> }
> = {
  redstart: {
    name: {
      ru: 'Горихвостка',
      uk: 'Горихвістка',
      en: 'Common Redstart',
      es: 'Colirrojo real',
      de: 'Gartenrotschwanz',
      fr: 'Rougequeue à front blanc',
      zh: '欧亚红尾鸲',
    },
    tagline: {
      ru: 'Огненно-рыжий дрожащий хвост, белая «лысинка» и чёрная маска',
      uk: 'Вогняно-рудий тремтячий хвіст, біла «лисинка» і чорна маска',
      en: 'Blazing rufous quivering tail, snow-white forehead & black mask',
      es: 'Cola rojiza vibrante, frente blanca y máscara negra',
      de: 'Feuerroter zitternder Schwanz, weiße Stirn & schwarze Maske',
      fr: 'Queue rousse frémissante, front blanc et masque noir',
      zh: '火红颤动的尾羽、雪白额斑与乌黑面罩',
    },
  },
  sparrow: {
    name: {
      ru: 'Домовый воробей',
      uk: 'Хатній горобець',
      en: 'House Sparrow',
      es: 'Gorrión común',
      de: 'Haussperling',
      fr: 'Moineau domestique',
      zh: '家麻雀',
    },
    tagline: {
      ru: 'Классический городской проказник',
      uk: 'Класичний міський бешкетник',
      en: 'Classic cobblestone city rascal',
      es: 'Clásico pícaro de las plazas urbanas',
      de: 'Klassischer Stadt-Schelm',
      fr: 'Le classique polisson des rues pavées',
      zh: '经典的街头小精灵',
    },
  },
  blue_tit: {
    name: {
      ru: 'Лазоревка',
      uk: 'Синиця блакитна',
      en: 'Eurasian Blue Tit',
      es: 'Herrerillo común',
      de: 'Blaumeise',
      fr: 'Mésange bleue',
      zh: '青山雀',
    },
    tagline: {
      ru: 'Небесная шапочка и лимонная грудка',
      uk: 'Небесна шапочка і лимонна грудка',
      en: 'Azure cap and sunlit lemon breast',
      es: 'Gorrito azul cielo y pecho amarillo limón',
      de: 'Himmelblaue Kappe und zitronengelbe Brust',
      fr: 'Calotte azur et poitrine citron',
      zh: '湛蓝头冠与柠檬黄胸羽',
    },
  },
  robin: {
    name: {
      ru: 'Зарянка',
      uk: 'Вільшанка',
      en: 'European Robin',
      es: 'Petirrojo europeo',
      de: 'Rotkehlchen',
      fr: 'Rougegorge familier',
      zh: '欧亚鸲',
    },
    tagline: {
      ru: 'Тёплое алое оперение садов',
      uk: 'Тепле яскраво-руде пір’я садів',
      en: 'Warm russet spirit of morning gardens',
      es: 'Cálido pecho escarlata de los jardines',
      de: 'Warmes Rot der Morgengärten',
      fr: 'Douce lueur orangée des jardins',
      zh: '花园里温暖的橘红精灵',
    },
  },
  goldfinch: {
    name: {
      ru: 'Щегол',
      uk: 'Щиглик',
      en: 'European Goldfinch',
      es: 'Jilguero europeo',
      de: 'Stieglitz',
      fr: 'Chardonneret élégant',
      zh: '红额金翅雀',
    },
    tagline: {
      ru: 'Карминовая маска и золотое крыло',
      uk: 'Кармінова маска і золоте крило',
      en: 'Crimson face mask and golden wingbar',
      es: 'Máscara carmesí y ala dorada',
      de: 'Karminrote Maske und goldener Flügel',
      fr: 'Masque cramoisi et miroir d’or',
      zh: '绯红面颊与金色翼带',
    },
  },
  warbler: {
    name: {
      ru: 'Пеночка-весничка',
      uk: 'Вівчарик весняний',
      en: 'Mint Warbler',
      es: 'Mosquitero musical',
      de: 'Fitis',
      fr: 'Pouillot fitis',
      zh: '柳莺',
    },
    tagline: {
      ru: 'Быстрая лесная певунья',
      uk: 'Прудка лісова співачка',
      en: 'Agile emerald woodland songbird',
      es: 'Ágil cantora verde del bosque',
      de: 'Flinke Waldsängerin in Moosgrün',
      fr: 'Vive chanteuse des frondaisons',
      zh: '敏捷的林间绿叶歌者',
    },
  },
  finch: {
    name: {
      ru: 'Чечевица',
      uk: 'Чечевиця',
      en: 'Rose Finch',
      es: 'Camachuelo carminoso',
      de: 'Karmingimpel',
      fr: 'Roselin cramoisi',
      zh: '普通朱雀',
    },
    tagline: {
      ru: 'Малиновый рассвет в перьях',
      uk: 'Малиновий світанок у пір’ї',
      en: 'Raspberry sunrise painted across feathers',
      es: 'Amanecer frambuesa en sus plumas',
      de: 'Himbeerroter Sonnenaufgang im Gefieder',
      fr: 'Aurore framboise sur les plumes',
      zh: '羽毛上染着玫瑰色的晨曦',
    },
  },
  great_tit: {
    name: {
      ru: 'Большая синица',
      uk: 'Велика синиця',
      en: 'Great Tit',
      es: 'Carbonero común',
      de: 'Kohlmeise',
      fr: 'Mésange charbonnière',
      zh: '大山雀',
    },
    tagline: {
      ru: 'Чёрный галстук и яркий шафран',
      uk: 'Чорна краватка і яскравий шафран',
      en: 'Velvet black tie & bright saffron breast',
      es: 'Corbata negra y pecho azafrán',
      de: 'Schwarze Krawatte & leuchtender Safran',
      fr: 'Cravate noire et safran éclatant',
      zh: '黑领带与明黄色胸羽',
    },
  },
  bullfinch: {
    name: {
      ru: 'Снегирь',
      uk: 'Снігур',
      en: 'Eurasian Bullfinch',
      es: 'Camachuelo común',
      de: 'Gimpel (Dompfaff)',
      fr: 'Bouvreuil pivoine',
      zh: '红腹灰雀',
    },
    tagline: {
      ru: 'Зимний рубин на пепельном бархате',
      uk: 'Зимовий рубін на попелястому оксамиті',
      en: 'Winter ruby glow on ash-grey velvet',
      es: 'Rubí invernal sobre terciopelo ceniza',
      de: 'Winterlicher Rubin auf aschgrauem Samt',
      fr: 'Rubis d’hiver sur velours cendré',
      zh: '灰绒羽衬托的冬日红宝石',
    },
  },
  kingfisher: {
    name: {
      ru: 'Зимородок',
      uk: 'Рибалочка',
      en: 'Common Kingfisher',
      es: 'Martín pescador',
      de: 'Eisvogel',
      fr: 'Martin-pêcheur',
      zh: '普通翠鸟',
    },
    tagline: {
      ru: 'Стремительный бирюзовый охотник',
      uk: 'Стрімкий бірюзовий мисливець',
      en: 'Darting turquoise jewel over the canal',
      es: 'Veloz cazador turquesa sobre el canal',
      de: 'Pfeilschneller türkiser Juwel über dem Kanal',
      fr: 'Éclair turquoise au-dessus du canal',
      zh: '掠过运河的翡翠闪电',
    },
  },
  swallow: {
    name: {
      ru: 'Деревенская ласточка',
      uk: 'Сільська ластівка',
      en: 'Barn Swallow',
      es: 'Golondrina común',
      de: 'Rauchschwalbe',
      fr: 'Hirondelle rustique',
      zh: '家燕',
    },
    tagline: {
      ru: 'Стрела кобальтового неба',
      uk: 'Стріла кобальтового неба',
      en: 'Swift fork-tailed arrow of cobalt skies',
      es: 'Flecha azul cobalto de cola ahorquillada',
      de: 'Pfeilschneller Gabelschwanz am Kobalthimmel',
      fr: 'Flèche cobalt à queue fourchue',
      zh: '湛蓝长空中的剪尾箭',
    },
  },
  canary: {
    name: {
      ru: 'Канарейка',
      uk: 'Канарка',
      en: 'Golden Canary',
      es: 'Canario dorado',
      de: 'Goldkanarienvogel',
      fr: 'Canari doré',
      zh: '金丝雀',
    },
    tagline: {
      ru: 'Солнечный луч в клетке и на воле',
      uk: 'Сонячний промінь у клітці й на волі',
      en: 'Pure sunbeam in song and flight',
      es: 'Rayo de sol en libertad y en canto',
      de: 'Reiner Sonnenstrahl in Lied und Flug',
      fr: 'Rayon de soleil en plein ciel',
      zh: '金色阳光般的灵动歌喉',
    },
  },
  waxwing: {
    name: {
      ru: 'Свиристель',
      uk: 'Омелюх',
      en: 'Bohemian Waxwing',
      es: 'Ampelis europeo',
      de: 'Seidenschwanz',
      fr: 'Jaseur boréal',
      zh: '太平鸟',
    },
    tagline: {
      ru: 'Благородный хохолок и алые капли',
      uk: 'Шляхетний чубчик і яскраво-червоні краплі',
      en: 'Silky crest & scarlet waxwing tips',
      es: 'Cresta sedosa y gotas escarlata',
      de: 'Seidige Haube & scharlachrote Tropfen',
      fr: 'Huppe soyeuse et gouttes écarlates',
      zh: '丝滑羽冠与绯红翼尖',
    },
  },
  magpie: {
    name: {
      ru: 'Сорока',
      uk: 'Сорока',
      en: 'Eurasian Magpie',
      es: 'Urraca común',
      de: 'Elster',
      fr: 'Pie bavarde',
      zh: '喜鹊',
    },
    tagline: {
      ru: 'Фрак из оникса с изумрудным отливом',
      uk: 'Фрак із оніксу зі смарагдовим полиском',
      en: 'Onyx tailcoat with emerald iridescence',
      es: 'Frac de ónix con reflejos esmeralda',
      de: 'Onyx-Frack mit Smaragdschimmer',
      fr: 'Habit d’onyx aux reflets émeraude',
      zh: '黑曜礼服闪耀翡翠虹彩',
    },
  },
  pigeon: {
    name: {
      ru: 'Городской голубь',
      uk: 'Міський голуб',
      en: 'City Pigeon',
      es: 'Paloma urbana',
      de: 'Stadttaube',
      fr: 'Pigeon des villes',
      zh: '城市鸽',
    },
    tagline: {
      ru: 'Важный хозяин фонтанной площади',
      uk: 'Поважний господар фонтанної площі',
      en: 'Proud monarch of the fountain plaza',
      es: 'Soberano orgulloso de la plaza',
      de: 'Stolzer Herrscher des Brunnenplatzes',
      fr: 'Fier seigneur de la place',
      zh: '喷泉广场的威风霸主',
    },
  },
};

export const PRESET_TRANSLATIONS: Record<
  string,
  { name: LocalizedRecord; subtitle: LocalizedRecord }
> = {
  natural: {
    name: { ru: 'Природный', uk: 'Природний', en: 'Natural', es: 'Natural', de: 'Natürlich', fr: 'Naturel', zh: '自然原色' },
    subtitle: { ru: 'Чистый окрас выбранного вида', uk: 'Чистий окрас обраного виду', en: 'True species colors', es: 'Colores originales de la especie', de: 'Echte Artenfarben', fr: 'Couleurs d’origine', zh: '还原物种天然羽色' },
  },
  royal_sapphire: {
    name: { ru: 'Королевский сапфир', uk: 'Королівський сапфір', en: 'Royal Sapphire', es: 'Zafiro Real', de: 'Königssaphir', fr: 'Saphir Royal', zh: '皇家蓝宝石' },
    subtitle: { ru: 'Лазурный бархат и жемчужная грудка', uk: 'Лазуровий оксамит і перлинна грудка', en: 'Azure velvet & pearl breast', es: 'Terciopelo azul y pecho perla', de: 'Azursamt & Perlbrust', fr: 'Velours azur & poitrine perle', zh: '天鹅绒蓝与珍珠白胸羽' },
  },
  sunset_amber: {
    name: { ru: 'Закатный янтарь', uk: 'Західний бурштин', en: 'Sunset Amber', es: 'Ámbar Ocaso', de: 'Abend-Bernstein', fr: 'Ambre du Soir', zh: '落日琥珀' },
    subtitle: { ru: 'Медное золото и тёплая корица', uk: 'Мідне золото й тепла кориця', en: 'Copper gold & warm cinnamon', es: 'Oro cobrizo y canela cálida', de: 'Kupfergold & warmer Zimt', fr: 'Or cuivré & cannelle douce', zh: '古铜金与暖肉桂色' },
  },
  sakura_cream: {
    name: { ru: 'Сакура и сливки', uk: 'Сакура та вершки', en: 'Sakura Cream', es: 'Sakura y Crema', de: 'Sakura-Creme', fr: 'Sakura & Crème', zh: '樱花奶油' },
    subtitle: { ru: 'Нежные лепестки весеннего парка', uk: 'Ніжні пелюстки весняного парку', en: 'Soft spring blossom petals', es: 'Pétalos suaves de primavera', de: 'Zarte Frühlingsblüten', fr: 'Pétales doux de printemps', zh: '春日公园的粉嫩花瓣' },
  },
  emerald_forest: {
    name: { ru: 'Изумрудный лес', uk: 'Смарагдовий ліс', en: 'Emerald Forest', es: 'Bosque Esmeralda', de: 'Smaragdwald', fr: 'Forêt Émeraude', zh: '翡翠森林' },
    subtitle: { ru: 'Малахит и утренний мох', uk: 'Малахіт і ранковий мох', en: 'Malachite & morning moss', es: 'Malaquita y musgo fresco', de: 'Malachit & Morgenmoos', fr: 'Malachite & mousse matinale', zh: '孔雀石绿与晨露苔藓' },
  },
  snow_albino: {
    name: { ru: 'Белоснежный ангел', uk: 'Білосніжний янгол', en: 'Snow Angel', es: 'Ángel Blanco', de: 'Schnee-Engel', fr: 'Ange de Neige', zh: '雪白天使' },
    subtitle: { ru: 'Жемчужно-белое перо и золотой клюв', uk: 'Перлинно-біле пір’я і золотий дзьоб', en: 'Pearl-white plumage & gold beak', es: 'Plumas blanco perla y pico dorado', de: 'Perlweißes Gefieder & Goldschnabel', fr: 'Plumes blanc perle & bec doré', zh: '珍珠白羽与金色鸟喙' },
  },
  midnight_raven: {
    name: { ru: 'Полуночный оникс', uk: 'Опівнічний онікс', en: 'Midnight Onyx', es: 'Ónix Nocturno', de: 'Mitternachts-Onyx', fr: 'Onyx de Minuit', zh: '午夜黑曜' },
    subtitle: { ru: 'Угольный бархат с фиолетовым переливом', uk: 'Вугільний оксамит з фіолетовим полиском', en: 'Charcoal velvet & violet sheen', es: 'Terciopelo carbón y brillo violeta', de: 'Kohlensamt mit Violettschimmer', fr: 'Velours charbon & reflets violets', zh: '炭黑天鹅绒泛紫光' },
  },
  aurora_prism: {
    name: { ru: 'Северное сияние', uk: 'Північне сяйво', en: 'Aurora Prism', es: 'Aurora Boreal', de: 'Nordlicht-Prisma', fr: 'Aurore Boréale', zh: '极光棱镜' },
    subtitle: { ru: 'Бирюза, аметист и золото', uk: 'Бірюза, аметист і золото', en: 'Turquoise, amethyst & gold', es: 'Turquesa, amatista y oro', de: 'Türkis, Amethyst & Gold', fr: 'Turquoise, améthyste & or', zh: '绿松石、紫水晶与流金' },
  },
};

export const TRAIL_TRANSLATIONS: Record<
  string,
  { name: LocalizedRecord; subtitle: LocalizedRecord }
> = {
  air: {
    name: { ru: 'Воздушный поток', uk: 'Повітряний потік', en: 'Air Stream', es: 'Brisa de Aire', de: 'Luftstrom', fr: 'Souffle d’Air', zh: '清风尾流' },
    subtitle: { ru: 'Лёгкий белый след крыльев', uk: 'Легкий білий слід крил', en: 'Light white slipstream', es: 'Estela blanca ligera', de: 'Zarter weißer Luftschweif', fr: 'Sillage blanc léger', zh: '轻盈纯白的振翅气流' },
  },
  gold_dust: {
    name: { ru: 'Золотая пыльца', uk: 'Золотий пилок', en: 'Golden Dust', es: 'Polvo de Oro', de: 'Goldstaub', fr: 'Poussière d’Or', zh: '金色星尘' },
    subtitle: { ru: 'Тёплый солнечный шлейф при пикировании', uk: 'Теплий сонячний шлейф при пікіруванні', en: 'Warm sunlit trail on dives', es: 'Estela solar al picar', de: 'Warmer Sonnenschweif', fr: 'Sillage solaire doré', zh: '俯冲时绽放的暖阳金粉' },
  },
  sakura: {
    name: { ru: 'Шлейф сакуры', uk: 'Шлейф сакури', en: 'Sakura Drift', es: 'Estela Sakura', de: 'Sakura-Hauch', fr: 'Brise Sakura', zh: '落樱飞舞' },
    subtitle: { ru: 'Нежно-розовый поток весны', uk: 'Ніжно-рожевий потік весни', en: 'Soft rose spring breeze', es: 'Brisa rosa primaveral', de: 'Zartrosa Frühlingshauch', fr: 'Flux rose printanier', zh: '春风中的柔粉樱花流' },
  },
  azure_wind: {
    name: { ru: 'Небесная лазурь', uk: 'Небесна лазур', en: 'Azure Wind', es: 'Viento Azur', de: 'Azurwind', fr: 'Vent d’Azur', zh: '碧空青风' },
    subtitle: { ru: 'Яркие бирюзовые ленты ветра', uk: 'Яскраві бірюзові стрічки вітру', en: 'Vivid turquoise wind ribbons', es: 'Cintas turquesas brillantes', de: 'Leuchtende Türkisbänder', fr: 'Rubans turquoise vifs', zh: '明艳的绿松石风带' },
  },
  starlight: {
    name: { ru: 'Звёздный шлейф', uk: 'Зоряний шлейф', en: 'Starlight Ribbon', es: 'Estela Estelar', de: 'Sternenlicht', fr: 'Sillage Stellaire', zh: '星光银河' },
    subtitle: { ru: 'Искристый королевский свет', uk: 'Іскристий королівський світ', en: 'Sparkling royal radiance', es: 'Resplandor real chispeante', de: 'Funkelnder Königsglanz', fr: 'Éclat royal étincelant', zh: '璀璨夺目的皇家星辉' },
  },
};

export const PACK_TRANSLATIONS: Record<string, LocalizedRecord> = {
  classic: { ru: 'Базовая палитра', uk: 'Базова палітра', en: 'Classic Palette', es: 'Paleta Clásica', de: 'Klassik-Palette', fr: 'Palette Classique', zh: '经典色板' },
  royal: { ru: 'Королевские пигменты', uk: 'Королівські пігменти', en: 'Royal Pigments', es: 'Pigmentos Reales', de: 'Königspigmente', fr: 'Pigments Royaux', zh: '皇家颜料' },
  tropical: { ru: 'Тропические краски', uk: 'Тропічні барви', en: 'Tropical Hues', es: 'Tonos Tropicales', de: 'Tropenfarben', fr: 'Teintes Tropicales', zh: '热带鲜彩' },
  celestial: { ru: 'Небесный перламутр', uk: 'Небесний перламутр', en: 'Celestial Pearl', es: 'Perla Celestial', de: 'Himmelsperlmutt', fr: 'Nacre Céleste', zh: '天界珠光' },
};

export const RANK_TRANSLATIONS: Record<string, LocalizedRecord> = {
  chick: { ru: 'Птенец двора', uk: 'Пташеня двору', en: 'Courtyard Fledgling', es: 'Polluelo del Patio', de: 'Hof-Küken', fr: 'Oisillon de la Cour', zh: '庭院雏鸟' },
  scout: { ru: 'Разведчик крыш', uk: 'Розвідник дахів', en: 'Rooftop Scout', es: 'Explorador de Tejados', de: 'Dach-Späher', fr: 'Éclaireur des Toits', zh: '屋脊斥候' },
  glider: { ru: 'Мастер виражей', uk: 'Майстер віражів', en: 'Wind Glider', es: 'Maestro del Viento', de: 'Kurvenmeister', fr: 'Maître des Virages', zh: '乘风高手' },
  ace: { ru: 'Небесный ас', uk: 'Небесний ас', en: 'Sky Ace', es: 'As del Cielo', de: 'Himmels-Ass', fr: 'As du Ciel', zh: '长空王牌' },
  baron: { ru: 'Барон квартала', uk: 'Барон кварталу', en: 'Quarter Baron', es: 'Barón del Barrio', de: 'Viertels-Baron', fr: 'Baron du Quartier', zh: '街区男爵' },
  legend: { ru: 'Легенда неба', uk: 'Легенда неба', en: 'Sky Legend', es: 'Leyenda del Cielo', de: 'Himmelslegende', fr: 'Légende du Ciel', zh: '苍穹传奇' },
  emperor: { ru: 'Император стаи', uk: 'Імператор зграї', en: 'Flock Emperor', es: 'Emperador de la Bandada', de: 'Schwarm-Kaiser', fr: 'Empereur de la Nuée', zh: '群鸟之皇' },
};

export const SWATCH_TRANSLATIONS: Record<string, LocalizedRecord> = {
  chestnut: { ru: 'Каштан', uk: 'Каштан', en: 'Chestnut', es: 'Castaño', de: 'Kastanie', fr: 'Châtaigne', zh: '栗棕' },
  cream: { ru: 'Сливки', uk: 'Вершки', en: 'Cream', es: 'Crema', de: 'Creme', fr: 'Crème', zh: '奶油白' },
  charcoal: { ru: 'Уголь', uk: 'Вугілля', en: 'Charcoal', es: 'Carbón', de: 'Kohle', fr: 'Charbon', zh: '炭黑' },
  warm_ochre: { ru: 'Охра', uk: 'Вохра', en: 'Ochre', es: 'Ocre', de: 'Ocker', fr: 'Ocre', zh: '赭黄' },
  sage: { ru: 'Шалфей', uk: 'Шавлія', en: 'Sage', es: 'Salvia', de: 'Salbei', fr: 'Sauge', zh: '鼠尾草绿' },
  slate: { ru: 'Графит', uk: 'Графіт', en: 'Slate', es: 'Pizarra', de: 'Schiefer', fr: 'Ardoise', zh: '石板灰' },
  fire_redstart: { ru: 'Огонь горихвостки', uk: 'Вогонь горихвістки', en: 'Redstart Fire', es: 'Fuego Colirrojo', de: 'Rotschwanz-Feuer', fr: 'Feu Rougequeue', zh: '红尾焰橙' },
  cobalt: { ru: 'Кобальт', uk: 'Кобальт', en: 'Cobalt', es: 'Cobalto', de: 'Kobalt', fr: 'Cobalt', zh: '钴蓝' },
  crimson: { ru: 'Рубин', uk: 'Рубін', en: 'Crimson', es: 'Carmesí', de: 'Karmin', fr: 'Cramoisi', zh: '绯红' },
  gold: { ru: 'Золото', uk: 'Золото', en: 'Gold', es: 'Oro', de: 'Gold', fr: 'Or', zh: '鎏金' },
  plum: { ru: 'Пурпур', uk: 'Пурпур', en: 'Plum', es: 'Ciruela', de: 'Pflaume', fr: 'Prune', zh: '梅紫' },
  turquoise: { ru: 'Бирюза', uk: 'Бірюза', en: 'Turquoise', es: 'Turquesa', de: 'Türkis', fr: 'Turquoise', zh: '松石青' },
  coral: { ru: 'Коралл', uk: 'Корал', en: 'Coral', es: 'Coral', de: 'Koralle', fr: 'Corail', zh: '珊瑚红' },
  emerald: { ru: 'Изумруд', uk: 'Смарагд', en: 'Emerald', es: 'Esmeralda', de: 'Smaragd', fr: 'Émeraude', zh: '翡翠绿' },
  lemon: { ru: 'Лимон', uk: 'Лимон', en: 'Lemon', es: 'Limón', de: 'Zitrone', fr: 'Citron', zh: '柠檬黄' },
  sakura: { ru: 'Сакура', uk: 'Сакура', en: 'Sakura', es: 'Sakura', de: 'Sakura', fr: 'Sakura', zh: '樱花粉' },
  lavender: { ru: 'Лаванда', uk: 'Лаванда', en: 'Lavender', es: 'Lavanda', de: 'Lavendel', fr: 'Lavande', zh: '薰衣草紫' },
  pearl: { ru: 'Жемчуг', uk: 'Перли', en: 'Pearl', es: 'Perla', de: 'Perle', fr: 'Perle', zh: '珍珠白' },
  midnight: { ru: 'Полночь', uk: 'Північ', en: 'Midnight', es: 'Medianoche', de: 'Mitternacht', fr: 'Minuit', zh: '午夜蓝' },
};

export function t(key: keyof typeof UI_STRINGS): string {
  return UI_STRINGS[key][currentLanguage];
}

export function tBirdName(id: string, fallbackRu: string): string {
  return BIRD_TRANSLATIONS[id]?.name[currentLanguage] ?? fallbackRu;
}

export function tBirdTagline(id: string, fallbackRu: string): string {
  return BIRD_TRANSLATIONS[id]?.tagline[currentLanguage] ?? fallbackRu;
}

export function tDeedLabel(id: string, fallback: string): string {
  return DEED_TRANSLATIONS[id]?.[currentLanguage] ?? fallback;
}

export function tRankTitle(id: string, fallbackRu: string): string {
  return RANK_TRANSLATIONS[id]?.[currentLanguage] ?? fallbackRu;
}

export function tPresetName(id: string, fallbackRu: string): string {
  return PRESET_TRANSLATIONS[id]?.name[currentLanguage] ?? fallbackRu;
}

export function tTrailName(id: string, fallbackRu: string): string {
  return TRAIL_TRANSLATIONS[id]?.name[currentLanguage] ?? fallbackRu;
}

export function tTrailSub(id: string, fallbackRu: string): string {
  return TRAIL_TRANSLATIONS[id]?.subtitle[currentLanguage] ?? fallbackRu;
}

export function tPackName(id: string, fallbackRu: string): string {
  return PACK_TRANSLATIONS[id]?.[currentLanguage] ?? fallbackRu;
}

export function tSwatchName(id: string, fallbackRu: string): string {
  return SWATCH_TRANSLATIONS[id]?.[currentLanguage] ?? fallbackRu;
}

export function tZoneLabel(zoneId: string, fallbackRu: string): string {
  return ZONE_LABELS[zoneId]?.[currentLanguage] ?? fallbackRu;
}
