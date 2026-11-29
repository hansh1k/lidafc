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
    heroMasks.forEach((el) => {
      el.classList.add('is-revealed');
      el.closest('.mask-clip')?.classList.add('is-settled');
    });
    bigLetters.forEach((el) => el.classList.add('is-revealed'));
    return;
  }

  heroMasks.forEach((el, idx) => {
    window.setTimeout(() => {
      el.classList.add('is-revealed');
    }, 60 + idx * 65);
    window.setTimeout(() => {
      el.closest('.mask-clip')?.classList.add('is-settled');
    }, 920 + idx * 65);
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

/**
 * Splits the main hero headline «Футбольный клуб «Лида»» into interactive 3D
 * per-letter spans: hovering each letter scales it up smoothly, applies subtle
 * cursor-tracked 3D tilt, lifts immediate neighbor letters in a wave, and
 * transitions its color between crisp stadium white and FC Lida crimson.
 */
export function initHeroHeadlineLetterFX(): void {
  const headline = document.querySelector<HTMLElement>('#hero .hero-headline');
  if (!headline || headline.dataset.lettersInit === 'true') return;
  headline.dataset.lettersInit = 'true';

  const fullText = (headline.textContent || '').replace(/\s+/g, ' ').trim();
  if (fullText) {
    headline.setAttribute('aria-label', fullText);
  }

  const lines = headline.querySelectorAll<HTMLElement>('.mask-inner');
  lines.forEach((line) => {
    const raw = (line.textContent || '').trim();
    if (!raw) return;
    const isCrimsonLine = line.classList.contains('accent-crimson');
    line.textContent = '';

    const lettersInLine: HTMLSpanElement[] = [];
    const words = raw.split(/\s+/);

    words.forEach((word, wordIdx) => {
      const wordWrap = document.createElement('span');
      wordWrap.className = 'hero-word';
      wordWrap.setAttribute('aria-hidden', 'true');

      for (const ch of Array.from(word)) {
        const span = document.createElement('span');
        span.className = isCrimsonLine ? 'hero-letter is-crimson-letter' : 'hero-letter';
        span.textContent = ch;
        wordWrap.appendChild(span);
        lettersInLine.push(span);
      }

      line.appendChild(wordWrap);
      if (wordIdx < words.length - 1) {
        const space = document.createElement('span');
        space.className = 'hero-letter-space';
        space.setAttribute('aria-hidden', 'true');
        space.innerHTML = '&nbsp;';
        line.appendChild(space);
      }
    });

    const clearLineState = () => {
      for (const item of lettersInLine) {
        item.classList.remove('is-hovered', 'is-neighbor');
        item.style.removeProperty('--lx');
        item.style.removeProperty('--ly');
      }
    };

    lettersInLine.forEach((letter, idx) => {
      letter.addEventListener('pointerenter', () => {
        clearLineState();
        letter.classList.add('is-hovered');
        lettersInLine[idx - 1]?.classList.add('is-neighbor');
        lettersInLine[idx + 1]?.classList.add('is-neighbor');
      });

      letter.addEventListener(
        'pointermove',
        (e: PointerEvent) => {
          if (e.pointerType !== 'mouse') return;
          const rect = letter.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
          const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
          letter.style.setProperty('--ly', `${(nx * 14).toFixed(1)}deg`);
          letter.style.setProperty('--lx', `${(-ny * 12).toFixed(1)}deg`);
        },
        {passive: true}
      );

      letter.addEventListener('pointerleave', () => {
        letter.classList.remove('is-hovered');
        lettersInLine[idx - 1]?.classList.remove('is-neighbor');
        lettersInLine[idx + 1]?.classList.remove('is-neighbor');
        letter.style.removeProperty('--lx');
        letter.style.removeProperty('--ly');
      });
    });

    line.addEventListener('pointerleave', clearLineState);
  });
}


