/**
 * Masked editorial typography reveals, staggered monumental masthead letters,
 * cursor-tracking photo glare, and metallic light-sweep hover interactions
 * preserved from the reference `fcsm` motion language.
 */

export function playIntroChoreography(reducedMotion: boolean): void {
  const stage = document.getElementById('stage');
  if (stage) {
    stage.classList.remove('pre');
    stage.classList.add('is-live');
  }

  const heroMasks = document.querySelectorAll<HTMLElement>(
    '#hero .mask-inner, .topbar .nav-link'
  );
  const bigLetters = document.querySelectorAll<HTMLElement>('#big-word i');

  if (reducedMotion) {
    heroMasks.forEach((el) => el.classList.add('is-revealed'));
    bigLetters.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  heroMasks.forEach((el, idx) => {
    window.setTimeout(() => {
      el.classList.add('is-revealed');
    }, 60 + idx * 65);
  });

  const letterOrder = [0, 2, 1, 3];
  bigLetters.forEach((el, idx) => {
    const order = letterOrder[idx] ?? idx;
    window.setTimeout(() => {
      el.classList.add('is-revealed');
    }, 260 + order * 110);
  });
}

export function observeSectionMaskReveals(
  reducedMotion: boolean
): IntersectionObserver | null {
  const targets = document.querySelectorAll<HTMLElement>(
    '.section-title .mask-inner, .reveal-card'
  );
  if (reducedMotion || typeof IntersectionObserver === 'undefined') {
    targets.forEach((el) => el.classList.add('is-revealed'));
    return null;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      }
    },
    {threshold: 0.14}
  );

  targets.forEach((el) => observer.observe(el));
  return observer;
}

export function setupScrollProgressBar(): () => void {
  const bar = document.getElementById('scroll-progress-bar');
  if (!bar) return () => {};

  const update = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - doc.clientHeight, 1);
    const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
    bar.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
  };

  window.addEventListener('scroll', update, {passive: true});
  window.addEventListener('resize', update, {passive: true});
  update();

  return () => {
    window.removeEventListener('scroll', update);
    window.removeEventListener('resize', update);
  };
}

/**
 * Wires cursor-tracking glare & subtle parallax (--mx, --my, --px, --py) on photos,
 * empty photo frames, news cards, and chronicle cards, matching `fcsm`'s tactile hover choreography.
 */
export function bindEditorialHoverEffects(): void {
  const SELECTOR =
    '.news-card, .chronicle-fact-card, .highlight-card, .dossier-card, .era-chapter-card, .empty-photo-frame, .kit-thumb-btn, .honor-card, .staff-card';

  document.addEventListener(
    'pointermove',
    (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(SELECTOR);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const rx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
      const ry = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
      const px = (((rx - 50) / 50) * -6).toFixed(2);
      const py = (((ry - 50) / 50) * -6).toFixed(2);
      target.style.setProperty('--mx', `${rx.toFixed(1)}%`);
      target.style.setProperty('--my', `${ry.toFixed(1)}%`);
      target.style.setProperty('--px', `${px}px`);
      target.style.setProperty('--py', `${py}px`);
    },
    {passive: true}
  );
}
