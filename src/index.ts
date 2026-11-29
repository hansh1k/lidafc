import {AmbientStage3D} from './scene/AmbientStage3D.ts';
import {TopLeftEmblem3D} from './scene/TopLeftEmblem3D.ts';
import {SiteContentStore} from './services/siteContentStore.ts';
import {AdminPanelController} from './ui/AdminPanelController.ts';
import {CustomCursor} from './ui/CustomCursor.ts';
import {IntroSplashController} from './ui/IntroSplashController.ts';
import {MatchCenterController} from './ui/MatchCenterController.ts';
import {ModalController} from './ui/ModalController.ts';
import {PagesController} from './ui/PagesController.ts';
import {PlayerCarousel} from './ui/PlayerCarousel.ts';
import {
  bindEditorialHoverEffects,
  observeSectionMaskReveals,
  playIntroChoreography,
  setupScrollProgressBar,
} from './ui/animations.ts';
import {
  CUSTOM_LIDA_CREST_PATH,
  CUSTOM_STATION_BG_PATH,
  FALLBACK_LIDA_CREST_URL,
  FALLBACK_STATION_BG_URL,
  resolveImageWithFallback,
} from './utils/clubAssets.ts';

type PortalRoute = 'home' | 'history' | 'dyussh' | 'store' | 'admin';

const ROUTE_TO_PAGE_ID: Record<PortalRoute, string> = {
  home: 'page-home',
  history: 'page-history',
  dyussh: 'page-dyussh',
  store: 'page-store',
  admin: 'page-admin',
};

function parseRouteFromHash(hash: string): {route: PortalRoute; anchor?: string} {
  const clean = hash.replace(/^#/, '').trim();
  if (!clean || clean === '/') return {route: 'home'};
  if (clean.startsWith('/history')) return {route: 'history'};
  if (clean.startsWith('/dyussh')) return {route: 'dyussh'};
  if (clean.startsWith('/store')) return {route: 'store'};
  if (clean.startsWith('/admin')) return {route: 'admin'};
  // Home section anchors (#match-center, #squad, #chronicle-news)
  if (!clean.startsWith('/')) {
    return {route: 'home', anchor: clean};
  }
  return {route: 'home'};
}

async function bootstrapPortal(): Promise<void> {
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;

  // 1. Resolve stadium background (`station.png` -> generated fallback)
  const stadiumImg = document.getElementById('stadium-backdrop-img') as HTMLImageElement | null;
  if (stadiumImg) {
    stadiumImg.src = FALLBACK_STATION_BG_URL;
    void resolveImageWithFallback(CUSTOM_STATION_BG_PATH, FALLBACK_STATION_BG_URL).then(
      (resolved) => {
        stadiumImg.src = resolved;
      }
    );
  }

  // 2. Resolve club emblem (`lida.png` -> crisp heraldic Cyrillic SVG fallback)
  const crestUrl = await resolveImageWithFallback(
    CUSTOM_LIDA_CREST_PATH,
    FALLBACK_LIDA_CREST_URL
  );

  // 3. Mount Top-Left 3D Club Emblem & Lightweight Ambient 3D Particles
  const topLeftEmblemHost = document.getElementById('brand-emblem-3d');
  const emblem3d = topLeftEmblemHost
    ? new TopLeftEmblem3D(topLeftEmblemHost, crestUrl)
    : null;
  emblem3d?.setReducedMotion(reducedMotion);

  const stageHost = document.getElementById('stage');
  const ambientStage = stageHost ? new AmbientStage3D(stageHost) : null;
  ambientStage?.setReducedMotion(reducedMotion);

  const cursor = new CustomCursor();
  cursor.setReducedMotion(reducedMotion);
  setupScrollProgressBar();
  bindEditorialHoverEffects();

  // 4. Initialize Store & All UI Controllers
  const store = new SiteContentStore();
  const modal = new ModalController();

  let navigateToRoute: (route: PortalRoute, anchor?: string) => void = () => {};

  const adminController = new AdminPanelController(store);
  const matchCenterController = new MatchCenterController(store, () => {
    adminController.openTab('standings');
    window.location.hash = '#/admin';
  });
  const playerCarousel = new PlayerCarousel(store);
  playerCarousel.setReducedMotion(reducedMotion);
  const pagesController = new PagesController(store, modal);
  pagesController.setReducedMotion(reducedMotion);

  store.subscribe(() => {
    matchCenterController.renderAll();
    playerCarousel.renderAll();
    pagesController.renderDynamic();
    adminController.onStoreUpdated();
  });

  // 5. SPA Hash Router & Mobile Drawer
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('[data-route]');
  const mobileBtn = document.getElementById('btn-mobile-menu') as HTMLButtonElement | null;
  const mobileDrawer = document.getElementById('mobile-drawer');

  const closeMobileDrawer = () => {
    if (!mobileDrawer || !mobileBtn) return;
    mobileDrawer.hidden = true;
    mobileBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  };

  mobileBtn?.addEventListener('click', () => {
    if (!mobileDrawer) return;
    const willOpen = Boolean(mobileDrawer.hidden);
    mobileDrawer.hidden = !willOpen;
    mobileBtn.setAttribute('aria-expanded', String(willOpen));
    document.body.classList.toggle('drawer-open', willOpen);
  });

  navigateToRoute = (route: PortalRoute, anchor?: string) => {
    (Object.keys(ROUTE_TO_PAGE_ID) as PortalRoute[]).forEach((r) => {
      const pageEl = document.getElementById(ROUTE_TO_PAGE_ID[r]);
      if (pageEl) pageEl.hidden = r !== route;
    });

    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.dataset.route === route);
    });

    pagesController.setStoreActive(route === 'store');
    closeMobileDrawer();

    if (anchor) {
      window.setTimeout(() => {
        document.getElementById(anchor)?.scrollIntoView({behavior: 'smooth'});
      }, 40);
    } else {
      window.scrollTo({top: 0, behavior: 'instant' as ScrollBehavior});
    }
  };

  const applyHashRoute = () => {
    const {route, anchor} = parseRouteFromHash(window.location.hash);
    navigateToRoute(route, anchor);
  };

  window.addEventListener('hashchange', applyHashRoute);
  applyHashRoute();

  // 6. Launch Intro Splash Video (FC Lida) + Replay Trigger
  const introSplash = new IntroSplashController(crestUrl, () => {
    playIntroChoreography(reducedMotion);
    observeSectionMaskReveals(reducedMotion);
  });
  introSplash.setReducedMotion(reducedMotion);

  const replayIntro = () => {
    closeMobileDrawer();
    introSplash.setReducedMotion(false);
    introSplash.play();
  };

  document.getElementById('btn-replay-intro')?.addEventListener('click', replayIntro);
  document.getElementById('btn-mobile-replay-intro')?.addEventListener('click', replayIntro);

  reducedMotionQuery.addEventListener('change', (ev) => {
    reducedMotion = ev.matches;
    emblem3d?.setReducedMotion(reducedMotion);
    ambientStage?.setReducedMotion(reducedMotion);
    cursor.setReducedMotion(reducedMotion);
    playerCarousel.setReducedMotion(reducedMotion);
    pagesController.setReducedMotion(reducedMotion);
    introSplash.setReducedMotion(reducedMotion);
  });

  // Start Firebase data load in parallel while intro splash plays
  void store.init();

  const {route: initialRoute} = parseRouteFromHash(window.location.hash);
  if (initialRoute === 'home' && !reducedMotion) {
    introSplash.play();
  } else {
    playIntroChoreography(reducedMotion);
    observeSectionMaskReveals(reducedMotion);
  }
}

void bootstrapPortal();
