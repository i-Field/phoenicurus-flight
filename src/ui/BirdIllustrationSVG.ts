import {
  BIRD_SPECIES_MAP,
  type BirdSpecies,
  type CustomPlumageColors,
} from '../game/BirdCatalog.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

function hexToCss(hex: number): string {
  return `#${Math.max(0, Math.min(0xffffff, Math.floor(hex))).toString(16).padStart(6, '0')}`;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

export interface BirdIllustrationOptions {
  species: BirdSpecies;
  customPlumage?: CustomPlumageColors | null;
  iridescence?: number;
  showCrown?: boolean;
  sizePx?: number;
}

/**
 * Generates an anatomical, storybook-gouache vector portrait of any bird species
 * with custom plumage colors, feathered crest, long kingfisher beak, forked swallow tail,
 * iridescence sheen, and optional royal crown — built strictly with safe DOM SVG nodes.
 */
export function createBirdIllustrationSVG(opts: BirdIllustrationOptions): SVGSVGElement {
  const def = BIRD_SPECIES_MAP.get(opts.species) ?? BIRD_SPECIES_MAP.get('redstart')!;
  const base = def.palette;
  const c = opts.customPlumage ?? {};

  const crown = c.crown ?? base.crown;
  const mantle = c.mantle ?? base.mantle;
  const scapular = c.scapular ?? base.scapular;
  const breast = c.breast ?? base.breast;
  const belly = c.belly ?? base.belly;
  const cheek = c.cheek ?? base.cheek;
  const bib = c.bib !== undefined ? c.bib : base.bib;
  const faceBlaze = c.faceBlaze !== undefined ? c.faceBlaze : base.faceBlaze;
  const wingBar = c.wingBar ?? base.wingBar;
  const wingPrimary = c.wingPrimary ?? base.wingPrimary;
  const tailMain = c.tailMain ?? base.tailMain;
  const tailOuter = c.tailOuter ?? base.tailOuter;
  const beakUpper = c.beakUpper ?? base.beakUpper;
  const beakLower = c.beakLower ?? base.beakLower;
  const leg = c.leg ?? base.leg;
  const irisHex = def.irisHex ?? (base.isPigeon ? 0xf2a144 : 0x462b1c);
  const irid = opts.iridescence ?? def.defaultIridescence ?? 0;

  const beakScale = def.beakLengthScale ?? 1.0;
  const tailScale = def.tailLengthScale ?? 1.0;
  const isForkedTail = (def.tailSpreadScale ?? 1.0) > 1.15;
  const isPigeon = base.isPigeon;

  const svg = svgEl('svg', {
    viewBox: '0 0 180 132',
    width: opts.sizePx ?? 160,
    height: Math.round(((opts.sizePx ?? 160) * 132) / 180),
    class: 'bird-svg-portrait',
    'aria-hidden': 'true',
  });

  // Soft ground shadow oval
  svg.appendChild(
    svgEl('ellipse', {
      cx: 92,
      cy: 117,
      rx: isPigeon ? 42 : 34,
      ry: 5.5,
      fill: 'rgba(58, 44, 34, 0.14)',
    })
  );

  // Articulated legs + feet
  const legGroup = svgEl('g', {
    stroke: hexToCss(leg),
    'stroke-width': isPigeon ? 3.2 : 2.5,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    fill: 'none',
  });
  legGroup.appendChild(svgEl('path', { d: 'M 83 89 L 78 103 L 82 114 M 82 114 L 93 115 M 82 114 L 74 115' }));
  legGroup.appendChild(svgEl('path', { d: 'M 97 89 L 94 103 L 98 114 M 98 114 L 110 115 M 98 114 L 90 115' }));
  svg.appendChild(legGroup);

  // Tail feathers (scaled for Swallow / Magpie / Pigeon / fiery-orange Redstart fan)
  const tailTipX = Math.max(8, 56 - 38 * tailScale);
  const tailTipY = isForkedTail ? 78 : 73 - (tailScale - 1) * 8;
  svg.appendChild(
    svgEl('path', {
      d: isForkedTail
        ? `M 56 76 L ${tailTipX - 4} ${tailTipY + 12} L 40 77 L ${tailTipX + 4} ${tailTipY - 4} L 62 67 Z`
        : def.outerTailMajority
          ? `M 59 81 L ${tailTipX - 5} ${tailTipY + 11} L ${tailTipX - 7} ${tailTipY - 3} L 64 63 Z`
          : `M 58 79 L ${tailTipX} ${tailTipY + 9} L ${tailTipX - 4} ${tailTipY + 1} L 62 65 Z`,
      fill: hexToCss(tailOuter),
      stroke: 'rgba(34, 28, 24, 0.25)',
      'stroke-width': 1.1,
    })
  );
  svg.appendChild(
    svgEl('path', {
      d: def.outerTailMajority
        ? `M 60 73 L ${tailTipX + 5} ${tailTipY + 2} L ${tailTipX + 4} ${tailTipY - 1} L 63 67 Z`
        : `M 59 75 L ${tailTipX + 4} ${tailTipY + 3} L ${tailTipX + 2} ${tailTipY - 4} L 64 64 Z`,
      fill: hexToCss(tailMain),
      stroke: 'rgba(34, 28, 24, 0.2)',
      'stroke-width': 0.9,
    })
  );

  // Main rounded body hull (chest, belly, mantle)
  const bodyRx = isPigeon ? 1.1 : 1.0;
  const bodyGroup = svgEl('g', {
    transform: `translate(90, 72) scale(${bodyRx}, ${isPigeon ? 1.08 : 1.0}) translate(-90, -72)`,
  });

  // Underbelly & breast base
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 54 68 C 56 49, 78 40, 106 42 C 122 44, 130 56, 126 74 C 120 91, 95 96, 72 89 C 60 85, 53 78, 54 68 Z',
      fill: hexToCss(breast),
      stroke: 'rgba(38, 30, 24, 0.28)',
      'stroke-width': 1.4,
    })
  );

  // Soft lower belly highlight
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 65 80 C 78 92, 108 92, 120 76 C 110 85, 83 86, 65 80 Z',
      fill: hexToCss(belly),
      opacity: 0.9,
    })
  );

  // Dorsal mantle saddle
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 55 68 C 60 49, 82 40, 107 43 C 102 54, 88 64, 62 72 Z',
      fill: hexToCss(mantle),
    })
  );

  // Redstart fiery-orange rump leading into the tail
  if (def.outerTailMajority && !isPigeon) {
    bodyGroup.appendChild(
      svgEl('path', {
        d: 'M 53 69 C 56 59, 64 53, 73 53 C 70 62, 65 68, 56 72 Z',
        fill: hexToCss(tailOuter),
      })
    );
  }

  // Redstart fiery-orange rump leading into the tail
  if (def.outerTailMajority && !isPigeon) {
    bodyGroup.appendChild(
      svgEl('path', {
        d: 'M 53 69 C 56 59, 64 53, 73 53 C 70 62, 65 68, 56 72 Z',
        fill: hexToCss(tailOuter),
      })
    );
  }

  // Bib or robin-orange throat breast
  if (bib !== null && !isPigeon) {
    const isRobinStyle = faceBlaze !== null && faceBlaze === bib;
    bodyGroup.appendChild(
      svgEl('path', {
        d: isRobinStyle
          ? 'M 103 44 C 123 47, 130 62, 120 79 C 109 82, 100 72, 101 58 Z'
          : 'M 108 43 C 119 46, 125 54, 121 63 C 114 64, 108 56, 108 43 Z',
        fill: hexToCss(bib),
      })
    );
  } else if (isPigeon && bib !== null) {
    bodyGroup.appendChild(
      svgEl('path', {
        d: 'M 102 44 C 115 44, 123 50, 122 57 C 114 59, 104 55, 102 44 Z',
        fill: hexToCss(bib),
      })
    );
  }

  // Folded wing covert + primary + wing-bar
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 64 56 C 78 49, 101 51, 105 63 C 99 74, 72 78, 52 75 C 55 67, 58 60, 64 56 Z',
      fill: hexToCss(wingPrimary),
      stroke: 'rgba(34, 28, 24, 0.25)',
      'stroke-width': 1.1,
    })
  );
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 65 55 C 79 49, 98 51, 102 60 C 92 63, 75 64, 61 63 Z',
      fill: hexToCss(scapular),
    })
  );
  bodyGroup.appendChild(
    svgEl('path', {
      d: 'M 66 63 L 96 60 L 92 64.5 L 63 67 Z',
      fill: hexToCss(wingBar),
    })
  );

  // Iridescence shimmer overlay if unlocked/active
  if (irid > 0.08) {
    bodyGroup.appendChild(
      svgEl('path', {
        d: 'M 72 47 C 88 43, 108 45, 118 53 C 107 57, 86 58, 70 54 Z',
        fill: '#3ad4df',
        opacity: Math.min(0.42, irid * 0.45),
      })
    );
  }

  svg.appendChild(bodyGroup);

  // Head group
  const headCenterX = isPigeon ? 118 : 116;
  const headCenterY = isPigeon ? 37 : 40;
  const headGroup = svgEl('g', {});

  // Feathered crest for Waxwing / crested birds
  if (def.hasCrest) {
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX - 3} ${headCenterY - 14} Q ${headCenterX - 16} ${headCenterY - 29} ${headCenterX - 28} ${headCenterY - 26} Q ${headCenterX - 18} ${headCenterY - 15} ${headCenterX - 11} ${headCenterY - 10} Z`,
        fill: hexToCss(crown),
        stroke: 'rgba(34, 28, 24, 0.25)',
        'stroke-width': 1,
      })
    );
  }

  // Skull base
  headGroup.appendChild(
    svgEl('circle', {
      cx: headCenterX,
      cy: headCenterY,
      r: isPigeon ? 17.5 : 18.5,
      fill: hexToCss(isPigeon ? crown : breast),
      stroke: 'rgba(38, 30, 24, 0.28)',
      'stroke-width': 1.4,
    })
  );

  // Cheek patch
  if (!isPigeon) {
    headGroup.appendChild(
      svgEl('ellipse', {
        cx: headCenterX + 3,
        cy: headCenterY + 4,
        rx: 10.5,
        ry: 8.5,
        fill: hexToCss(cheek),
      })
    );
  }

  // Crown & nape cap
  headGroup.appendChild(
    svgEl('path', {
      d: `M ${headCenterX - 16} ${headCenterY + 5} C ${headCenterX - 18} ${headCenterY - 14}, ${headCenterX + 2} ${headCenterY - 22}, ${headCenterX + 16} ${headCenterY - 7} C ${headCenterX + 6} ${headCenterY - 7}, ${headCenterX - 6} ${headCenterY - 4}, ${headCenterX - 16} ${headCenterY + 5} Z`,
      fill: hexToCss(crown),
    })
  );

  // Face blaze (Goldfinch crimson mask / Robin orange face / Rose finch)
  if (faceBlaze !== null) {
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX + 5} ${headCenterY - 9} C ${headCenterX + 16} ${headCenterY - 7}, ${headCenterX + 18} ${headCenterY + 7}, ${headCenterX + 6} ${headCenterY + 12} C ${headCenterX + 3} ${headCenterY + 4}, ${headCenterX + 3} ${headCenterY - 3}, ${headCenterX + 5} ${headCenterY - 9} Z`,
        fill: hexToCss(faceBlaze),
      })
    );
  }

  // Common Redstart face mask & crisp white forehead ("лысинка")
  if (def.hasWhiteForehead && !isPigeon) {
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX - 2} ${headCenterY - 6} C ${headCenterX + 8} ${headCenterY - 7}, ${headCenterX + 17} ${headCenterY - 2}, ${headCenterX + 15} ${headCenterY + 13} C ${headCenterX + 6} ${headCenterY + 17}, ${headCenterX - 5} ${headCenterY + 12}, ${headCenterX - 2} ${headCenterY - 6} Z`,
        fill: hexToCss(bib ?? cheek),
      })
    );
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX + 2} ${headCenterY - 12} C ${headCenterX + 10} ${headCenterY - 13}, ${headCenterX + 17} ${headCenterY - 8}, ${headCenterX + 16} ${headCenterY - 3} C ${headCenterX + 10} ${headCenterY - 4}, ${headCenterX + 4} ${headCenterY - 6}, ${headCenterX + 2} ${headCenterY - 12} Z`,
        fill: '#fffaf2',
      })
    );
  }

  // Common Redstart face mask & crisp white forehead ("лысинка")
  if (def.hasWhiteForehead && !isPigeon) {
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX - 2} ${headCenterY - 6} C ${headCenterX + 8} ${headCenterY - 7}, ${headCenterX + 17} ${headCenterY - 2}, ${headCenterX + 15} ${headCenterY + 13} C ${headCenterX + 6} ${headCenterY + 17}, ${headCenterX - 5} ${headCenterY + 12}, ${headCenterX - 2} ${headCenterY - 6} Z`,
        fill: hexToCss(bib ?? cheek),
      })
    );
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${headCenterX + 2} ${headCenterY - 12} C ${headCenterX + 10} ${headCenterY - 13}, ${headCenterX + 17} ${headCenterY - 8}, ${headCenterX + 16} ${headCenterY - 3} C ${headCenterX + 10} ${headCenterY - 4}, ${headCenterX + 4} ${headCenterY - 6}, ${headCenterX + 2} ${headCenterY - 12} Z`,
        fill: '#fffaf2',
      })
    );
  }

  // Beak (upper + lower mandible, scaled by beakLengthScale for Kingfisher!)
  const tipX = headCenterX + 16 + 15 * beakScale;
  headGroup.appendChild(
    svgEl('path', {
      d: `M ${headCenterX + 15} ${headCenterY - 4.5} L ${tipX} ${headCenterY + 0.5} L ${headCenterX + 15} ${headCenterY + 1.5} Z`,
      fill: hexToCss(beakUpper),
      stroke: 'rgba(34, 28, 24, 0.24)',
      'stroke-width': 0.9,
      'stroke-linejoin': 'round',
    })
  );
  headGroup.appendChild(
    svgEl('path', {
      d: `M ${headCenterX + 15} ${headCenterY + 1.2} L ${tipX - 2} ${headCenterY + 1.0} L ${headCenterX + 14} ${headCenterY + 4.5} Z`,
      fill: hexToCss(beakLower),
    })
  );

  // Pigeon white cere
  if (isPigeon) {
    headGroup.appendChild(
      svgEl('ellipse', {
        cx: headCenterX + 16,
        cy: headCenterY - 2,
        rx: 3.4,
        ry: 2.3,
        fill: '#f4f0e8',
      })
    );
  }

  // Eye + iris + pupil + dual storybook catchlight
  const eyeX = headCenterX + 7;
  const eyeY = headCenterY - 2.5;
  headGroup.appendChild(
    svgEl('circle', {
      cx: eyeX,
      cy: eyeY,
      r: 4.5,
      fill: hexToCss(irisHex),
    })
  );
  headGroup.appendChild(
    svgEl('circle', {
      cx: eyeX,
      cy: eyeY,
      r: 3.4,
      fill: '#131117',
    })
  );
  headGroup.appendChild(
    svgEl('circle', {
      cx: eyeX + 1.2,
      cy: eyeY - 1.2,
      r: 1.25,
      fill: '#ffffff',
    })
  );
  headGroup.appendChild(
    svgEl('circle', {
      cx: eyeX - 1.0,
      cy: eyeY + 1.0,
      r: 0.58,
      fill: '#ffffff',
    })
  );

  // Optional Royal Golden Crown
  if (opts.showCrown) {
    const cy = headCenterY - (def.hasCrest ? 22 : 18);
    const cx = headCenterX - 1;
    headGroup.appendChild(
      svgEl('path', {
        d: `M ${cx - 10} ${cy + 5} L ${cx - 12} ${cy - 6} L ${cx - 5} ${cy} L ${cx} ${cy - 9} L ${cx + 5} ${cy} L ${cx + 12} ${cy - 6} L ${cx + 10} ${cy + 5} Z`,
        fill: '#f5be49',
        stroke: '#946113',
        'stroke-width': 1.2,
        'stroke-linejoin': 'round',
      })
    );
    headGroup.appendChild(
      svgEl('circle', {
        cx,
        cy: cy + 2,
        r: 1.7,
        fill: '#e3554b',
      })
    );
  }

  svg.appendChild(headGroup);
  return svg;
}
