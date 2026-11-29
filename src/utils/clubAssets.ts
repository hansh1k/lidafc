import defaultStationBg from '../assets/images/station_lida_bg_1795984825006.jpg';
import homeKitCutout from '../assets/images/lida_kit_home_cutout.png';
import awayKitCutout from '../assets/images/lida_kit_away_cutout.png';
import thirdKitCutout from '../assets/images/lida_kit_third_cutout.png';

/**
 * Ultra-sharp, faithful high-resolution vector SVG reconstruction of the official
 * FC Lida emblem (`lida_40a97521.png`) on a completely transparent background:
 * - Curved red ribbon «ЛИДА» with notched tails
 * - Deep navy oval ring with white stars & curved Cyrillic «ФУТБОЛЬНЫЙ КЛУБ»
 * - Diagonal red-and-white stripes inside the oval
 * - Central split red/navy shield with white rampant lion & crossed white keys
 * Renders crisply at any resolution (2K/4K/WebGL 1024px) with zero raster blur.
 */
const OFFICIAL_LIDA_CREST_HD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 820" width="1000" height="820" shape-rendering="geometricPrecision" text-rendering="geometricPrecision">
  <defs>
    <clipPath id="innerOvalClip">
      <ellipse cx="500" cy="494" rx="342" ry="236"/>
    </clipPath>
    <clipPath id="shieldClip">
      <path d="M348 214 H652 V436 C652 544 566 606 500 638 C434 606 348 544 348 436 Z"/>
    </clipPath>
    <path id="bottomTextArc" d="M 136,508 A 364,262 0 0,0 864,508"/>
    <path id="topRibbonArc" d="M 270,186 Q 500,122 730,186"/>
    <linearGradient id="lidaRed" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ff202b"/>
      <stop offset="50%" stop-color="#e30613"/>
      <stop offset="100%" stop-color="#b3020d"/>
    </linearGradient>
    <linearGradient id="lidaRibbonGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#cc0410"/>
      <stop offset="22%" stop-color="#f20d1a"/>
      <stop offset="50%" stop-color="#ff242f"/>
      <stop offset="78%" stop-color="#f20d1a"/>
      <stop offset="100%" stop-color="#cc0410"/>
    </linearGradient>
    <linearGradient id="lidaNavy" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#281696"/>
      <stop offset="55%" stop-color="#190b6d"/>
      <stop offset="100%" stop-color="#0f0547"/>
    </linearGradient>
    <linearGradient id="shieldSheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="42%" stop-color="#ffffff" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.1"/>
    </linearGradient>
  </defs>

  <!-- Crisp Outer White Rim around Navy Oval -->
  <ellipse cx="500" cy="494" rx="412" ry="304" fill="#ffffff"/>
  <!-- Deep Royal Navy Outer Ring -->
  <ellipse cx="500" cy="494" rx="400" ry="292" fill="url(#lidaNavy)"/>
  <!-- Subtle Inner Highlight Track on Navy Ring -->
  <ellipse cx="500" cy="494" rx="394" ry="286" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.5"/>
  <!-- Inner White Ring -->
  <ellipse cx="500" cy="494" rx="348" ry="242" fill="#ffffff"/>

  <!-- Diagonal Red & White Stripes inside Oval -->
  <g clip-path="url(#innerOvalClip)">
    <rect x="140" y="240" width="720" height="520" fill="#ffffff"/>
    <g transform="rotate(-17 500 494)" fill="url(#lidaRed)">
      <rect x="40" y="216" width="920" height="56"/>
      <rect x="40" y="328" width="920" height="56"/>
      <rect x="40" y="440" width="920" height="56"/>
      <rect x="40" y="552" width="920" height="56"/>
      <rect x="40" y="664" width="920" height="56"/>
    </g>
  </g>
  <ellipse cx="500" cy="494" rx="342" ry="236" fill="none" stroke="#ffffff" stroke-width="9"/>

  <!-- Sharp Left & Right 5-Point White Stars -->
  <polygon points="150,424 157,443 177,443 161,455 167,474 150,462 133,474 139,455 123,443 143,443" fill="#ffffff"/>
  <polygon points="850,424 857,443 877,443 861,455 867,474 850,462 833,474 839,455 823,443 843,443" fill="#ffffff"/>

  <!-- Bold Crisp Curved Cyrillic Text along Bottom Arc -->
  <text fill="#ffffff" stroke="#ffffff" stroke-width="1.2" font-family="Georgia, 'Times New Roman', serif" font-size="60" font-weight="700" letter-spacing="10">
    <textPath href="#bottomTextArc" startOffset="50%" text-anchor="middle">ФУТБОЛЬНЫЙ КЛУБ</textPath>
  </text>

  <!-- Top Red Ribbon Swallowtail Ends (With Depth Fold Shadow) -->
  <path d="M276 164 L200 194 L244 232 L214 288 L322 242 Z" fill="url(#lidaRed)" stroke="#ffffff" stroke-width="9" stroke-linejoin="round"/>
  <path d="M724 164 L800 194 L756 232 L786 288 L678 242 Z" fill="url(#lidaRed)" stroke="#ffffff" stroke-width="9" stroke-linejoin="round"/>
  <!-- Inner Ribbon Fold Shadows -->
  <path d="M272 222 L318 240 L294 252 Z" fill="#7a020a"/>
  <path d="M728 222 L682 240 L706 252 Z" fill="#7a020a"/>

  <!-- Top Curved Red Banner «ЛИДА» -->
  <path d="M250 152 Q500 68 750 152 L736 250 Q500 174 264 250 Z" fill="url(#lidaRibbonGrad)" stroke="#ffffff" stroke-width="11" stroke-linejoin="round"/>
  <text fill="#ffffff" stroke="#ffffff" stroke-width="1.6" font-family="Georgia, 'Times New Roman', serif" font-size="80" font-weight="700" letter-spacing="20">
    <textPath href="#topRibbonArc" startOffset="50%" text-anchor="middle">ЛИДА</textPath>
  </text>

  <!-- Central Heraldic Split Shield (Red Left / Royal Navy Right) -->
  <path d="M332 200 H668 V438 C668 554 574 622 500 656 C426 622 332 554 332 438 Z" fill="#ffffff"/>
  <g clip-path="url(#shieldClip)">
    <rect x="342" y="208" width="158" height="436" fill="url(#lidaRed)"/>
    <rect x="500" y="208" width="158" height="436" fill="url(#lidaNavy)"/>
    <!-- Subtle Glossy Bevel Sheen -->
    <rect x="342" y="208" width="316" height="436" fill="url(#shieldSheen)"/>
    <!-- Razor-Sharp Center White Vertical Divider -->
    <rect x="494" y="208" width="12" height="436" fill="#ffffff"/>
  </g>
  <path d="M348 214 H652 V436 C652 544 566 606 500 638 C434 606 348 544 348 436 Z" fill="none" stroke="#ffffff" stroke-width="11" stroke-linejoin="round"/>

  <!-- Left Shield Half: Sculpted Heraldic White Rampant Lion (Coat of Arms of Lida) -->
  <g fill="#ffffff" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
    <!-- Crowned Profile Head & Flowing Mane -->
    <path d="M430 248 C448 242 468 250 472 268 C479 276 481 292 473 306 C479 317 474 332 461 339 C448 335 436 325 426 312 L410 307 L415 296 L400 288 L414 277 L406 266 L418 258 Z"/>
    <!-- Upper Raised Front Paw with Claws -->
    <path d="M424 316 L388 286 L372 292 L378 300 L368 308 L382 314 L412 334 Z"/>
    <!-- Lower Extended Front Paw with Claws -->
    <path d="M422 342 L376 346 L362 356 L374 364 L366 372 L382 374 L418 364 Z"/>
    <!-- Athletic Narrow-Waisted Heraldic Torso & Haunch -->
    <path d="M428 324 C458 330 472 358 460 398 C455 418 468 446 476 472 L452 480 C444 456 438 438 424 428 C404 410 404 374 422 344 Z"/>
    <!-- Forward Stepped Rear Leg & Claws -->
    <path d="M418 416 L374 448 L368 468 L388 474 L404 458 L432 436 Z"/>
    <!-- Grounded Rear Leg & Paw -->
    <path d="M446 450 L434 508 L406 532 L418 544 L454 526 L470 470 Z"/>
    <!-- S-Curved Heraldic Tail with Tuft -->
    <path d="M462 396 C484 382 488 350 476 332 C470 322 482 314 488 326 C500 348 494 390 466 410 Z"/>
    <!-- Crimson Eye Detail for Crisp Definition -->
    <circle cx="428" cy="274" r="4" fill="#d90412" stroke="none"/>
  </g>

  <!-- Right Shield Half: Two Ornate Crossed White Keys (Coat of Arms of Lida) -->
  <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
    <!-- Key 1 Shaft: Bottom-Left to Top-Right -->
    <line x1="538" y1="484" x2="620" y2="274" stroke-width="12"/>
    <!-- Key 1 Shaft Collars -->
    <line x1="546" y1="452" x2="562" y2="458" stroke-width="7"/>
    <line x1="596" y1="322" x2="612" y2="328" stroke-width="7"/>
    <!-- Key 1 Gothic Bit (Top-Right) -->
    <path d="M614 288 L642 299 L628 334 L600 323" stroke-width="9"/>
    <line x1="622" y1="306" x2="610" y2="302" stroke-width="7"/>
    <!-- Key 1 Trefoil Ornate Bow (Bottom-Left) -->
    <circle cx="531" cy="500" r="15" stroke-width="9"/>
    <circle cx="516" cy="515" r="13" stroke-width="8"/>
    <circle cx="545" cy="521" r="13" stroke-width="8"/>

    <!-- Key 2 Shaft: Bottom-Right to Top-Left -->
    <line x1="612" y1="484" x2="530" y2="274" stroke-width="12"/>
    <!-- Key 2 Shaft Collars -->
    <line x1="604" y1="452" x2="588" y2="458" stroke-width="7"/>
    <line x1="554" y1="322" x2="538" y2="328" stroke-width="7"/>
    <!-- Key 2 Gothic Bit (Top-Left) -->
    <path d="M536 288 L508 299 L522 334 L550 323" stroke-width="9"/>
    <line x1="528" y1="306" x2="540" y2="302" stroke-width="7"/>
    <!-- Key 2 Trefoil Ornate Bow (Bottom-Right) -->
    <circle cx="619" cy="500" r="15" stroke-width="9"/>
    <circle cx="634" cy="515" r="13" stroke-width="8"/>
    <circle cx="605" cy="521" r="13" stroke-width="8"/>
  </g>
</svg>`;

export const OFFICIAL_LIDA_CREST_HD_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  OFFICIAL_LIDA_CREST_HD_SVG
)}`;

/**
 * Official user-uploaded FC Lida assets:
 * - lida.png -> crisp HD vector version of /assets/aistudio/lida_40a97521.png
 * - station.png -> /assets/aistudio/station_50efc716.png
 * - Ивановский Вадим.png -> /assets/aistudio/_________________c4bac4f4.png
 * - Тымонюк Игорь.png -> /assets/aistudio/______________2a492f1c.png
 */
export const CUSTOM_LIDA_CREST_PATH = OFFICIAL_LIDA_CREST_HD_URL;
export const FALLBACK_LIDA_CREST_URL = OFFICIAL_LIDA_CREST_HD_URL;

export const CUSTOM_STATION_BG_PATH = './assets/aistudio/station_50efc716.png';
export const FALLBACK_STATION_BG_URL = defaultStationBg;

export const CUSTOM_PLAYER_IVANOVSKY_PATH = './assets/aistudio/_________________c4bac4f4.png';
export const CUSTOM_PLAYER_TYMONYUK_PATH = './assets/aistudio/______________2a492f1c.png';

export const STORE_KIT_IMAGES = {
  home: homeKitCutout,
  away: awayKitCutout,
  third: thirdKitCutout,
  merch: homeKitCutout,
};

/**
 * Resolves Store kit imagery to our high-resolution transparent-background cutout PNGs
 * so neither the 3D showcase nor selector cards ever display legacy white-background JPG boxes.
 */
export function resolveKitThumbnail(
  kitType: 'home' | 'away' | 'third' | 'merch',
  imageSrc?: string
): string {
  const clean = (imageSrc ?? '').trim();
  if (
    !clean ||
    clean.includes('lida_kit_') ||
    clean.startsWith('/assets/lida_kit') ||
    clean.startsWith('data:image/svg+xml')
  ) {
    return STORE_KIT_IMAGES[kitType] ?? STORE_KIT_IMAGES.home;
  }
  return clean;
}

/**
 * Probes whether a custom static asset exists and loads cleanly in the browser;
 * otherwise resolves immediately to the provided fallback URL.
 */
export function resolveImageWithFallback(
  primaryUrl: string,
  fallbackUrl: string
): Promise<string> {
  if (primaryUrl.startsWith('data:')) {
    return Promise.resolve(primaryUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0) resolve(primaryUrl);
      else resolve(fallbackUrl);
    };
    img.onerror = () => resolve(fallbackUrl);
    img.src = primaryUrl;
  });
}
