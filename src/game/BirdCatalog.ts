export type BirdSpecies =
  | 'redstart'
  | 'sparrow'
  | 'blue_tit'
  | 'robin'
  | 'goldfinch'
  | 'warbler'
  | 'finch'
  | 'great_tit'
  | 'bullfinch'
  | 'kingfisher'
  | 'swallow'
  | 'canary'
  | 'waxwing'
  | 'magpie'
  | 'pigeon';

export type WingTrailId = 'air' | 'gold_dust' | 'sakura' | 'azure_wind' | 'starlight';

export interface CustomPlumageColors {
  crown?: number;
  mantle?: number;
  scapular?: number;
  breast?: number;
  belly?: number;
  cheek?: number;
  bib?: number | null;
  faceBlaze?: number | null;
  wingBar?: number;
  wingPrimary?: number;
  tailMain?: number;
  tailOuter?: number;
  beakUpper?: number;
  beakLower?: number;
  leg?: number;
}

export interface BirdSpeciesDef {
  id: BirdSpecies;
  nameRu: string;
  nameEn: string;
  taglineRu: string;
  priceStars: number;
  tapPower: number;
  tapStars: number;
  hasCrest?: boolean;
  hasWhiteForehead?: boolean;
  tailQuiver?: boolean;
  outerTailMajority?: boolean;
  beakLengthScale?: number;
  tailLengthScale?: number;
  tailSpreadScale?: number;
  defaultIridescence?: number;
  eyeRingHex?: number;
  irisHex?: number;
  palette: {
    crown: number;
    mantle: number;
    scapular: number;
    breast: number;
    belly: number;
    cheek: number;
    bib: number | null;
    faceBlaze: number | null;
    wingBar: number;
    wingPrimary: number;
    tailMain: number;
    tailOuter: number;
    beakUpper: number;
    beakLower: number;
    leg: number;
    bodyScale: [number, number, number];
    headScale: number;
    isPigeon: boolean;
  };
}

export interface PlumagePresetDef {
  id: string;
  nameRu: string;
  subtitleRu: string;
  priceStars: number;
  iridescence?: number;
  colors: CustomPlumageColors;
}

export interface WingTrailDef {
  id: WingTrailId;
  nameRu: string;
  subtitleRu: string;
  priceStars: number;
  colorHex: number;
  opacity: number;
  sparkleHex?: number;
}

export interface PaintSwatchDef {
  id: string;
  nameRu: string;
  hex: number;
  packId: 'classic' | 'royal' | 'tropical' | 'celestial';
}

export interface PaintPackDef {
  id: 'classic' | 'royal' | 'tropical' | 'celestial';
  nameRu: string;
  priceStars: number;
}

export const BIRD_SPECIES_CATALOG: readonly BirdSpeciesDef[] = [
  {
    id: 'redstart',
    nameRu: 'Горихвостка',
    nameEn: 'Common Redstart',
    taglineRu: 'Огненно-рыжий дрожащий хвост, белая «лысинка» и чёрная маска',
    priceStars: 0,
    tapPower: 3,
    tapStars: 1,
    hasWhiteForehead: true,
    tailQuiver: true,
    outerTailMajority: true,
    tailLengthScale: 1.08,
    tailSpreadScale: 1.12,
    palette: {
      crown: 0x5c6878,
      mantle: 0x556171,
      scapular: 0x4b5563,
      breast: 0xe35f24,
      belly: 0xf6ece0,
      cheek: 0x1c1e26,
      bib: 0x1b1d24,
      faceBlaze: null,
      wingBar: 0xcfb99e,
      wingPrimary: 0x3a3432,
      tailMain: 0x8f3418,
      tailOuter: 0xf26422,
      beakUpper: 0x242228,
      beakLower: 0x35323a,
      leg: 0x4a3f3c,
      bodyScale: [0.97, 0.98, 1.0],
      headScale: 0.99,
      isPigeon: false,
    },
  },
  {
    id: 'sparrow',
    nameRu: 'Домовый воробей',
    nameEn: 'House Sparrow',
    taglineRu: 'Классический городской проказник',
    priceStars: 10,
    tapPower: 3,
    tapStars: 2,
    palette: {
      crown: 0x7a3d24,
      mantle: 0x8c5035,
      scapular: 0x9c5533,
      breast: 0xe3dacb,
      belly: 0xf5efe4,
      cheek: 0xf5efe4,
      bib: 0x242024,
      faceBlaze: null,
      wingBar: 0xf2e8d8,
      wingPrimary: 0x302723,
      tailMain: 0x302723,
      tailOuter: 0x8c5035,
      beakUpper: 0x2d282e,
      beakLower: 0x473e3c,
      leg: 0xad7b58,
      bodyScale: [1, 1, 1],
      headScale: 1.0,
      isPigeon: false,
    },
  },
  {
    id: 'blue_tit',
    nameRu: 'Лазоревка',
    nameEn: 'Eurasian Blue Tit',
    taglineRu: 'Небесная шапочка и лимонная грудка',
    priceStars: 15,
    tapPower: 4,
    tapStars: 2,
    palette: {
      crown: 0x3b7ac4,
      mantle: 0x5c8c58,
      scapular: 0x4a789e,
      breast: 0xf2cb46,
      belly: 0xf7e58e,
      cheek: 0xfaf7f0,
      bib: 0x242836,
      faceBlaze: null,
      wingBar: 0xfaf7f0,
      wingPrimary: 0x2d4866,
      tailMain: 0x355c82,
      tailOuter: 0xf0ece4,
      beakUpper: 0x26262e,
      beakLower: 0x363640,
      leg: 0x627082,
      bodyScale: [0.94, 0.95, 0.92],
      headScale: 0.98,
      isPigeon: false,
    },
  },
  {
    id: 'robin',
    nameRu: 'Зарянка',
    nameEn: 'European Robin',
    taglineRu: 'Тёплое алое оперение садов',
    priceStars: 25,
    tapPower: 6,
    tapStars: 3,
    palette: {
      crown: 0x6e563f,
      mantle: 0x785e46,
      scapular: 0x6b523c,
      breast: 0xd95836,
      belly: 0xede5d8,
      cheek: 0x8a7d70,
      bib: 0xd95836,
      faceBlaze: 0xd95836,
      wingBar: 0xd9bfa0,
      wingPrimary: 0x3b2f26,
      tailMain: 0x4f3e31,
      tailOuter: 0x6e563f,
      beakUpper: 0x2b2526,
      beakLower: 0x3d3332,
      leg: 0x8f6852,
      bodyScale: [1.04, 1.03, 0.97],
      headScale: 1.0,
      isPigeon: false,
    },
  },
  {
    id: 'goldfinch',
    nameRu: 'Щегол',
    nameEn: 'European Goldfinch',
    taglineRu: 'Карминовая маска и золотое крыло',
    priceStars: 35,
    tapPower: 8,
    tapStars: 4,
    palette: {
      crown: 0x262326,
      mantle: 0x8f6848,
      scapular: 0x7d583b,
      breast: 0xebe1d1,
      belly: 0xf7f2e8,
      cheek: 0xfaf6ee,
      bib: null,
      faceBlaze: 0xc93438,
      wingBar: 0xebb234,
      wingPrimary: 0x211f24,
      tailMain: 0x211f24,
      tailOuter: 0xf5efe6,
      beakUpper: 0xd9c6b0,
      beakLower: 0xc4b099,
      leg: 0xa67c63,
      bodyScale: [0.96, 0.96, 0.98],
      headScale: 0.97,
      isPigeon: false,
    },
  },
  {
    id: 'warbler',
    nameRu: 'Пеночка-весничка',
    nameEn: 'Mint Warbler',
    taglineRu: 'Быстрая лесная певунья',
    priceStars: 40,
    tapPower: 10,
    tapStars: 5,
    palette: {
      crown: 0x589462,
      mantle: 0x55875a,
      scapular: 0x4a784f,
      breast: 0xebe6b5,
      belly: 0xf5f2dc,
      cheek: 0xe6e0aa,
      bib: null,
      faceBlaze: null,
      wingBar: 0xe8e2be,
      wingPrimary: 0x334736,
      tailMain: 0x3a523d,
      tailOuter: 0x5c8c62,
      beakUpper: 0x36332e,
      beakLower: 0x595043,
      leg: 0x8c7056,
      bodyScale: [0.93, 0.93, 0.98],
      headScale: 0.96,
      isPigeon: false,
    },
  },
  {
    id: 'finch',
    nameRu: 'Чечевица',
    nameEn: 'Rose Finch',
    taglineRu: 'Малиновый рассвет в перьях',
    priceStars: 45,
    tapPower: 12,
    tapStars: 6,
    palette: {
      crown: 0xc7586b,
      mantle: 0x94525d,
      scapular: 0x854650,
      breast: 0xe39aa4,
      belly: 0xf2dce0,
      cheek: 0xebadb6,
      bib: null,
      faceBlaze: 0xc7586b,
      wingBar: 0xf5e1e4,
      wingPrimary: 0x3b282d,
      tailMain: 0x3b282d,
      tailOuter: 0x94525d,
      beakUpper: 0x473b3e,
      beakLower: 0x5e4f52,
      leg: 0x996e68,
      bodyScale: [0.98, 0.98, 0.98],
      headScale: 0.98,
      isPigeon: false,
    },
  },
  {
    id: 'great_tit',
    nameRu: 'Большая синица',
    nameEn: 'Great Tit',
    taglineRu: 'Чёрный галстук и яркий шафран',
    priceStars: 55,
    tapPower: 15,
    tapStars: 7,
    palette: {
      crown: 0x1e222b,
      mantle: 0x628044,
      scapular: 0x4b6a48,
      breast: 0xf0c93d,
      belly: 0xf5d65b,
      cheek: 0xfaf8f2,
      bib: 0x1b1e26,
      faceBlaze: null,
      wingBar: 0xf2efe6,
      wingPrimary: 0x2c3d4a,
      tailMain: 0x304152,
      tailOuter: 0xf0eee8,
      beakUpper: 0x222228,
      beakLower: 0x32323a,
      leg: 0x5f6b7d,
      bodyScale: [1.0, 1.01, 1.0],
      headScale: 1.0,
      isPigeon: false,
    },
  },
  {
    id: 'bullfinch',
    nameRu: 'Снегирь',
    nameEn: 'Eurasian Bullfinch',
    taglineRu: 'Зимний рубин на пепельном бархате',
    priceStars: 65,
    tapPower: 18,
    tapStars: 9,
    palette: {
      crown: 0x1d1d22,
      mantle: 0x7b8694,
      scapular: 0x687280,
      breast: 0xd93f48,
      belly: 0xf2ece6,
      cheek: 0xd93f48,
      bib: 0x1d1d22,
      faceBlaze: null,
      wingBar: 0xf0ebe4,
      wingPrimary: 0x1e2026,
      tailMain: 0x1c1e24,
      tailOuter: 0x2a2e38,
      beakUpper: 0x212026,
      beakLower: 0x2e2d35,
      leg: 0x6b5650,
      bodyScale: [1.10, 1.08, 1.04],
      headScale: 1.02,
      isPigeon: false,
    },
  },
  {
    id: 'kingfisher',
    nameRu: 'Зимородок',
    nameEn: 'Common Kingfisher',
    taglineRu: 'Стремительный бирюзовый охотник',
    priceStars: 80,
    tapPower: 24,
    tapStars: 12,
    beakLengthScale: 1.52,
    defaultIridescence: 0.45,
    palette: {
      crown: 0x1990a6,
      mantle: 0x1889a8,
      scapular: 0x24b0c9,
      breast: 0xd96e2b,
      belly: 0xe88948,
      cheek: 0xd96e2b,
      bib: 0xf7f2e8,
      faceBlaze: null,
      wingBar: 0x4fd1e0,
      wingPrimary: 0x165e78,
      tailMain: 0x1a7491,
      tailOuter: 0x29a6bf,
      beakUpper: 0x24262c,
      beakLower: 0xc95e3a,
      leg: 0xd9563b,
      bodyScale: [1.02, 0.99, 0.96],
      headScale: 1.04,
      isPigeon: false,
    },
  },
  {
    id: 'swallow',
    nameRu: 'Деревенская ласточка',
    nameEn: 'Barn Swallow',
    taglineRu: 'Стрела кобальтового неба',
    priceStars: 90,
    tapPower: 28,
    tapStars: 14,
    tailLengthScale: 1.38,
    tailSpreadScale: 1.28,
    defaultIridescence: 0.35,
    palette: {
      crown: 0x223666,
      mantle: 0x1f325e,
      scapular: 0x2b4580,
      breast: 0xf7efe0,
      belly: 0xfaf5eb,
      cheek: 0xf7efe0,
      bib: 0xa8382c,
      faceBlaze: 0xa8382c,
      wingBar: 0x3b5998,
      wingPrimary: 0x1a2645,
      tailMain: 0x182340,
      tailOuter: 0x24355e,
      beakUpper: 0x222228,
      beakLower: 0x33333d,
      leg: 0x5c4742,
      bodyScale: [0.92, 0.88, 1.08],
      headScale: 0.94,
      isPigeon: false,
    },
  },
  {
    id: 'canary',
    nameRu: 'Канарейка',
    nameEn: 'Golden Canary',
    taglineRu: 'Солнечный луч в клетке и на воле',
    priceStars: 100,
    tapPower: 34,
    tapStars: 16,
    palette: {
      crown: 0xf5c831,
      mantle: 0xe6b525,
      scapular: 0xf2c938,
      breast: 0xfce058,
      belly: 0xfff099,
      cheek: 0xfce058,
      bib: null,
      faceBlaze: null,
      wingBar: 0xfff3ad,
      wingPrimary: 0xd99e1e,
      tailMain: 0xe0aa26,
      tailOuter: 0xf7d85e,
      beakUpper: 0xe8bfa0,
      beakLower: 0xd9ad8f,
      leg: 0xd98f7c,
      bodyScale: [0.95, 0.96, 0.98],
      headScale: 0.98,
      isPigeon: false,
    },
  },
  {
    id: 'waxwing',
    nameRu: 'Свиристель',
    nameEn: 'Bohemian Waxwing',
    taglineRu: 'Благородный хохолок и алые капли',
    priceStars: 120,
    tapPower: 42,
    tapStars: 20,
    hasCrest: true,
    palette: {
      crown: 0xc2936b,
      mantle: 0x9c7356,
      scapular: 0xb08261,
      breast: 0xc79e7d,
      belly: 0xe0c5aa,
      cheek: 0xc9966f,
      bib: 0x211e22,
      faceBlaze: null,
      wingBar: 0xd93842,
      wingPrimary: 0x34323b,
      tailMain: 0x4c4d59,
      tailOuter: 0xf0be32,
      beakUpper: 0x26242a,
      beakLower: 0x3a3740,
      leg: 0x3d3638,
      bodyScale: [1.05, 1.04, 1.04],
      headScale: 1.0,
      isPigeon: false,
    },
  },
  {
    id: 'magpie',
    nameRu: 'Сорока',
    nameEn: 'Eurasian Magpie',
    taglineRu: 'Фрак из оникса с изумрудным отливом',
    priceStars: 140,
    tapPower: 52,
    tapStars: 25,
    tailLengthScale: 1.48,
    defaultIridescence: 0.52,
    palette: {
      crown: 0x1d2029,
      mantle: 0x1f2430,
      scapular: 0xf7f5f0,
      breast: 0x1d2029,
      belly: 0xf7f5f0,
      cheek: 0x1d2029,
      bib: 0x1d2029,
      faceBlaze: null,
      wingBar: 0xf7f5f0,
      wingPrimary: 0x224a52,
      tailMain: 0x1c3840,
      tailOuter: 0x244c54,
      beakUpper: 0x222228,
      beakLower: 0x2b2b33,
      leg: 0x2d2c33,
      bodyScale: [1.14, 1.12, 1.16],
      headScale: 1.0,
      isPigeon: false,
    },
  },
  {
    id: 'pigeon',
    nameRu: 'Городской голубь',
    nameEn: 'City Pigeon',
    taglineRu: 'Важный хозяин фонтанной площади',
    priceStars: 160,
    tapPower: 68,
    tapStars: 32,
    defaultIridescence: 0.65,
    irisHex: 0xf2a144,
    palette: {
      crown: 0x6f7a8a,
      mantle: 0x9aa4b2,
      scapular: 0x9aa4b2,
      breast: 0x788294,
      belly: 0x8d98aa,
      cheek: 0x6f7a8a,
      bib: 0x784b73,
      faceBlaze: null,
      wingBar: 0x262930,
      wingPrimary: 0x3e4452,
      tailMain: 0x4c5463,
      tailOuter: 0x292d36,
      beakUpper: 0x383a42,
      beakLower: 0x484b54,
      leg: 0xc9656b,
      bodyScale: [1.32, 1.26, 1.3],
      headScale: 1.04,
      isPigeon: true,
    },
  },
];

export const BIRD_SPECIES_MAP = new Map<BirdSpecies, BirdSpeciesDef>(
  BIRD_SPECIES_CATALOG.map((b) => [b.id, b])
);

export const PLUMAGE_PRESETS: readonly PlumagePresetDef[] = [
  {
    id: 'natural',
    nameRu: 'Природный',
    subtitleRu: 'Чистый окрас выбранного вида',
    priceStars: 0,
    colors: {},
  },
  {
    id: 'royal_sapphire',
    nameRu: 'Королевский сапфир',
    subtitleRu: 'Лазурный бархат и жемчужная грудка',
    priceStars: 20,
    iridescence: 0.35,
    colors: {
      crown: 0x1d4e89,
      mantle: 0x2866a8,
      scapular: 0x3b82c4,
      breast: 0xf4efe4,
      belly: 0xffffff,
      cheek: 0xe6f0fa,
      wingBar: 0xf5be49,
      wingPrimary: 0x142c4f,
      tailMain: 0x183966,
      tailOuter: 0x6fb1e8,
    },
  },
  {
    id: 'sunset_amber',
    nameRu: 'Закатный янтарь',
    subtitleRu: 'Медное золото и тёплая корица',
    priceStars: 25,
    colors: {
      crown: 0xc94a29,
      mantle: 0xd96b27,
      scapular: 0xe89038,
      breast: 0xf7cf72,
      belly: 0xfae8b4,
      cheek: 0xf7dfc2,
      bib: 0x6e2416,
      wingBar: 0xfff3d1,
      wingPrimary: 0x4a1d14,
      tailMain: 0x5c261a,
      tailOuter: 0xe89038,
    },
  },
  {
    id: 'sakura_cream',
    nameRu: 'Сакура и сливки',
    subtitleRu: 'Нежные лепестки весеннего парка',
    priceStars: 30,
    colors: {
      crown: 0xd9687a,
      mantle: 0xe08493,
      scapular: 0xeba2ae,
      breast: 0xfcf2f4,
      belly: 0xffffff,
      cheek: 0xfce6ea,
      bib: 0x9c3d4f,
      wingBar: 0xffffff,
      wingPrimary: 0x733240,
      tailMain: 0x853b4b,
      tailOuter: 0xf5c4cc,
    },
  },
  {
    id: 'emerald_forest',
    nameRu: 'Изумрудный лес',
    subtitleRu: 'Малахит и утренний мох',
    priceStars: 35,
    iridescence: 0.45,
    colors: {
      crown: 0x1f6e52,
      mantle: 0x2b8562,
      scapular: 0x48a87b,
      breast: 0xd9f0c7,
      belly: 0xf0fae8,
      cheek: 0xe0f5d3,
      bib: 0x133d2e,
      wingBar: 0xf2d15b,
      wingPrimary: 0x14382b,
      tailMain: 0x194a38,
      tailOuter: 0x78c99a,
    },
  },
  {
    id: 'snow_albino',
    nameRu: 'Белоснежный ангел',
    subtitleRu: 'Жемчужно-белое перо и золотой клюв',
    priceStars: 40,
    colors: {
      crown: 0xfaf8f5,
      mantle: 0xf2efe9,
      scapular: 0xe8e4dc,
      breast: 0xffffff,
      belly: 0xffffff,
      cheek: 0xffffff,
      bib: null,
      faceBlaze: null,
      wingBar: 0xf7e3b0,
      wingPrimary: 0xded9cf,
      tailMain: 0xe6e1d8,
      tailOuter: 0xffffff,
      beakUpper: 0xe3a84f,
      beakLower: 0xd4963b,
      leg: 0xd99082,
    },
  },
  {
    id: 'midnight_raven',
    nameRu: 'Полуночный оникс',
    subtitleRu: 'Угольный бархат с фиолетовым переливом',
    priceStars: 45,
    iridescence: 0.72,
    colors: {
      crown: 0x1c1d26,
      mantle: 0x222430,
      scapular: 0x2c2f40,
      breast: 0x252733,
      belly: 0x333647,
      cheek: 0x1e202b,
      bib: 0x14151c,
      wingBar: 0x6b5fa8,
      wingPrimary: 0x14151c,
      tailMain: 0x14151c,
      tailOuter: 0x3d3a59,
    },
  },
  {
    id: 'aurora_prism',
    nameRu: 'Северное сияние',
    subtitleRu: 'Бирюза, аметист и золото',
    priceStars: 60,
    iridescence: 0.85,
    colors: {
      crown: 0x2499a8,
      mantle: 0x5c4ea6,
      scapular: 0x2ec4b6,
      breast: 0xf5c956,
      belly: 0xfae7a5,
      cheek: 0xc2f2ec,
      bib: 0x2c1d59,
      wingBar: 0xf77f8e,
      wingPrimary: 0x261d4f,
      tailMain: 0x1b7a85,
      tailOuter: 0x9b6bd9,
    },
  },
];

export const WING_TRAIL_CATALOG: readonly WingTrailDef[] = [
  {
    id: 'air',
    nameRu: 'Воздушный поток',
    subtitleRu: 'Лёгкий белый след крыльев',
    priceStars: 0,
    colorHex: 0xf4eee4,
    opacity: 0.38,
  },
  {
    id: 'gold_dust',
    nameRu: 'Золотая пыльца',
    subtitleRu: 'Тёплый солнечный шлейф при пикировании',
    priceStars: 20,
    colorHex: 0xffd25a,
    opacity: 0.56,
    sparkleHex: 0xf5be49,
  },
  {
    id: 'sakura',
    nameRu: 'Шлейф сакуры',
    subtitleRu: 'Нежно-розовый поток весны',
    priceStars: 30,
    colorHex: 0xf29aa8,
    opacity: 0.54,
    sparkleHex: 0xeb9b88,
  },
  {
    id: 'azure_wind',
    nameRu: 'Небесная лазурь',
    subtitleRu: 'Яркие бирюзовые ленты ветра',
    priceStars: 35,
    colorHex: 0x45c7d9,
    opacity: 0.56,
    sparkleHex: 0x76aed6,
  },
  {
    id: 'starlight',
    nameRu: 'Звёздный шлейф',
    subtitleRu: 'Искристый королевский свет',
    priceStars: 50,
    colorHex: 0xfff1a8,
    opacity: 0.68,
    sparkleHex: 0xfff9e6,
  },
];

export const PAINT_PACKS: readonly PaintPackDef[] = [
  { id: 'classic', nameRu: 'Базовая палитра', priceStars: 0 },
  { id: 'royal', nameRu: 'Королевские пигменты', priceStars: 15 },
  { id: 'tropical', nameRu: 'Тропические краски', priceStars: 20 },
  { id: 'celestial', nameRu: 'Небесный перламутр', priceStars: 25 },
];

export const PAINT_SWATCHES: readonly PaintSwatchDef[] = [
  // Classic (Free)
  { id: 'chestnut', nameRu: 'Каштан', hex: 0x7a3d24, packId: 'classic' },
  { id: 'cream', nameRu: 'Сливки', hex: 0xf5efe4, packId: 'classic' },
  { id: 'charcoal', nameRu: 'Уголь', hex: 0x242228, packId: 'classic' },
  { id: 'warm_ochre', nameRu: 'Охра', hex: 0xd4a459, packId: 'classic' },
  { id: 'sage', nameRu: 'Шалфей', hex: 0x5c8c58, packId: 'classic' },
  { id: 'slate', nameRu: 'Графит', hex: 0x6f7a8a, packId: 'classic' },
  // Royal (15 ★)
  { id: 'cobalt', nameRu: 'Кобальт', hex: 0x2458a6, packId: 'royal' },
  { id: 'crimson', nameRu: 'Рубин', hex: 0xc9343d, packId: 'royal' },
  { id: 'gold', nameRu: 'Золото', hex: 0xf0be32, packId: 'royal' },
  { id: 'plum', nameRu: 'Пурпур', hex: 0x784378, packId: 'royal' },
  // Tropical (20 ★)
  { id: 'turquoise', nameRu: 'Бирюза', hex: 0x1ca3b8, packId: 'tropical' },
  { id: 'coral', nameRu: 'Коралл', hex: 0xe8684a, packId: 'tropical' },
  { id: 'emerald', nameRu: 'Изумруд', hex: 0x269968, packId: 'tropical' },
  { id: 'lemon', nameRu: 'Лимон', hex: 0xf7d848, packId: 'tropical' },
  // Celestial (25 ★)
  { id: 'sakura', nameRu: 'Сакура', hex: 0xeb8c9b, packId: 'celestial' },
  { id: 'lavender', nameRu: 'Лаванда', hex: 0x9b7ed9, packId: 'celestial' },
  { id: 'pearl', nameRu: 'Жемчуг', hex: 0xffffff, packId: 'celestial' },
  { id: 'midnight', nameRu: 'Полночь', hex: 0x161a2b, packId: 'celestial' },
  { id: 'fire_redstart', nameRu: 'Огонь горихвостки', hex: 0xf26422, packId: 'classic' },
];

export interface LeaderRankDef {
  id: string;
  titleRu: string;
  minPower: number;
  powerBadgeColor: string;
}

export const LEADER_RANKS: readonly LeaderRankDef[] = [
  { id: 'chick', titleRu: 'Птенец двора', minPower: 0, powerBadgeColor: '#8f7d6e' },
  { id: 'scout', titleRu: 'Разведчик крыш', minPower: 150, powerBadgeColor: '#3f9154' },
  { id: 'glider', titleRu: 'Мастер виражей', minPower: 600, powerBadgeColor: '#2f78a8' },
  { id: 'ace', titleRu: 'Небесный ас', minPower: 1800, powerBadgeColor: '#8d56b8' },
  { id: 'baron', titleRu: 'Барон квартала', minPower: 4500, powerBadgeColor: '#d98718' },
  { id: 'legend', titleRu: 'Легенда неба', minPower: 10000, powerBadgeColor: '#c94338' },
  { id: 'emperor', titleRu: 'Император стаи', minPower: 25000, powerBadgeColor: '#b57410' },
];

export function getLeaderRankInfo(leaderPower: number): {
  current: LeaderRankDef;
  next: LeaderRankDef | null;
  progress: number;
} {
  let current = LEADER_RANKS[0];
  let next: LeaderRankDef | null = LEADER_RANKS[1] ?? null;
  for (let i = 0; i < LEADER_RANKS.length; i++) {
    if (leaderPower >= LEADER_RANKS[i].minPower) {
      current = LEADER_RANKS[i];
      next = LEADER_RANKS[i + 1] ?? null;
    }
  }
  if (!next) {
    return { current, next: null, progress: 1 };
  }
  const span = Math.max(1, next.minPower - current.minPower);
  const progress = Math.max(0, Math.min(1, (leaderPower - current.minPower) / span));
  return { current, next, progress };
}

export const MAX_TAP_UPGRADE_LEVEL = 10;

export function getTapUpgradeCost(currentLevel: number): number {
  return Math.round(20 * Math.pow(1.55, Math.max(0, currentLevel - 1)));
}

export interface RivalLeaderEntry {
  nameRu: string;
  species: BirdSpecies;
  leaderPower: number;
  taps: number;
}

export const RIVAL_LEADERS: readonly RivalLeaderEntry[] = [
  { nameRu: 'Горихвостка Искра', species: 'redstart', leaderPower: 95, taps: 34 },
  { nameRu: 'Воробей Чирик', species: 'sparrow', leaderPower: 180, taps: 64 },
  { nameRu: 'Лазоревка Мила', species: 'blue_tit', leaderPower: 480, taps: 115 },
  { nameRu: 'Щегол Маэстро', species: 'goldfinch', leaderPower: 1250, taps: 240 },
  { nameRu: 'Снегирь Борис', species: 'bullfinch', leaderPower: 2900, taps: 410 },
  { nameRu: 'Зимородок Рио', species: 'kingfisher', leaderPower: 6400, taps: 720 },
  { nameRu: 'Сорока Графиня', species: 'magpie', leaderPower: 14500, taps: 1180 },
  { nameRu: 'Голубь Цезарь', species: 'pigeon', leaderPower: 28000, taps: 1850 },
];

