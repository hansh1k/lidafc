import type {PlayerData, PlayerRole} from '../data/clubData.ts';
import type {SiteContentStore} from '../services/siteContentStore.ts';
import {esc, safeImageSrc} from '../utils/sanitize.ts';

type RoleFilter = 'all' | PlayerRole;

/**
 * Interactive 3D Card-Flip ("перегартывание") Player Carousel for FC Lida.
 * Preserves the tactile spring-physics drag, 3D mouse hover tilt, dynamic specular sheen,
 * stacked 3D deck cards, autoplay toggle, keyboard arrows, and masked editorial dossier
 * from the reference architecture — styled in crisp red-and-white with strict XSS escaping.
 */
export class PlayerCarousel {
  private readonly store: SiteContentStore;

  private readonly viewportEl: HTMLElement;
  private readonly card3dEl: HTMLElement;
  private readonly sheenEl: HTMLElement;
  private readonly plateEl: HTMLElement;
  private readonly ghostPrevEl: HTMLButtonElement;
  private readonly ghostNextEl: HTMLButtonElement;

  private readonly dossierNumberEl: HTMLElement;
  private readonly dossierRoleEl: HTMLElement;
  private readonly dossierNameInnerEl: HTMLElement;
  private readonly dossierCardsEl: HTMLElement;

  private readonly currentCounterEl: HTMLElement;
  private readonly totalCounterEl: HTMLElement;
  private readonly progressFillEl: HTMLElement;
  private readonly dotsContainerEl: HTMLElement;

  private readonly btnPrev: HTMLButtonElement;
  private readonly btnNext: HTMLButtonElement;
  private readonly btnDossierPrev: HTMLButtonElement;
  private readonly btnDossierNext: HTMLButtonElement;
  private readonly btnFlipInline: HTMLButtonElement;
  private readonly btnAutoplay: HTMLButtonElement;
  private readonly autoplayLabelEl: HTMLElement;
  private readonly filterButtons: NodeListOf<HTMLButtonElement>;

  private roleFilter: RoleFilter = 'all';
  private filteredPlayers: PlayerData[] = [];
  private currentIndex = 0;
  private brokenPhotos = new Set<string>();

  // 3D spring physics & pointer tilt state
  private dragging = false;
  private pointerId: number | null = null;
  private dragStartX = 0;
  private springX = 0;
  private springVelX = 0;
  private flipAngle = 0;
  private flipVel = 0;
  private tiltX = 0;
  private tiltY = 0;
  private targetTiltX = 0;
  private targetTiltY = 0;

  // Autoplay & lifecycle
  private autoplayEnabled = true;
  private autoplayPausedByInteraction = false;
  private autoplayElapsed = 0;
  private readonly autoplayIntervalMs = 5400;
  private reducedMotion = false;
  private disposed = false;
  private rafId: number | null = null;
  private lastFrameMs = performance.now();
  private activeAnimations: Animation[] = [];

  constructor(store: SiteContentStore) {
    this.store = store;

    this.viewportEl = document.getElementById('player-viewport')!;
    this.card3dEl = document.getElementById('player-card-3d')!;
    this.sheenEl = document.getElementById('player-card-sheen')!;
    this.plateEl = document.getElementById('player-plate')!;
    this.ghostPrevEl = document.getElementById('deck-card-prev') as HTMLButtonElement;
    this.ghostNextEl = document.getElementById('deck-card-next') as HTMLButtonElement;

    this.dossierNumberEl = document.getElementById('dossier-number')!;
    this.dossierRoleEl = document.getElementById('dossier-role')!;
    this.dossierNameInnerEl = document.querySelector('#dossier-name .mask-inner')!;
    this.dossierCardsEl = document.getElementById('dossier-cards')!;

    this.currentCounterEl = document.getElementById('carousel-current')!;
    this.totalCounterEl = document.getElementById('carousel-total')!;
    this.progressFillEl = document.getElementById('carousel-progress-fill')!;
    this.dotsContainerEl = document.getElementById('carousel-dots')!;

    this.btnPrev = document.getElementById('btn-prev-player') as HTMLButtonElement;
    this.btnNext = document.getElementById('btn-next-player') as HTMLButtonElement;
    this.btnDossierPrev = document.getElementById('btn-dossier-prev') as HTMLButtonElement;
    this.btnDossierNext = document.getElementById('btn-dossier-next') as HTMLButtonElement;
    this.btnFlipInline = document.getElementById('btn-flip-next-inline') as HTMLButtonElement;
    this.btnAutoplay = document.getElementById('btn-autoplay') as HTMLButtonElement;
    this.autoplayLabelEl = document.getElementById('autoplay-label')!;
    this.filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-squad-filter]');

    this.bindEvents();
    this.renderAll();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.autoplayEnabled = false;
      this.updateAutoplayUI();
      this.card3dEl.style.transform = 'none';
      this.springX = 0;
      this.springVelX = 0;
      this.flipAngle = 0;
      this.flipVel = 0;
    }
  }

  public renderAll(): void {
    const prevId = this.filteredPlayers[this.currentIndex]?.id;
    this.filteredPlayers = this.store.players.filter((p) =>
      this.roleFilter === 'all' ? true : p.role === this.roleFilter
    );
    if (this.filteredPlayers.length === 0) {
      this.filteredPlayers = [...this.store.players];
    }

    const retainedIdx = prevId
      ? this.filteredPlayers.findIndex((p) => p.id === prevId)
      : -1;
    this.currentIndex = retainedIdx >= 0 ? retainedIdx : 0;

    this.totalCounterEl.textContent = String(this.filteredPlayers.length).padStart(2, '0');
    this.buildDots();
    this.renderPlayer(this.currentIndex, 0, true);
  }

  public next(): void {
    if (this.filteredPlayers.length === 0) return;
    this.goTo((this.currentIndex + 1) % this.filteredPlayers.length, 1);
  }

  public prev(): void {
    if (this.filteredPlayers.length === 0) return;
    this.goTo(
      (this.currentIndex - 1 + this.filteredPlayers.length) % this.filteredPlayers.length,
      -1
    );
  }

  public goTo(index: number, direction?: number): void {
    if (this.filteredPlayers.length === 0) return;
    const total = this.filteredPlayers.length;
    const normalized = ((index % total) + total) % total;
    if (normalized === this.currentIndex && direction === undefined) return;

    const dir = direction ?? (normalized > this.currentIndex ? 1 : -1);
    this.currentIndex = normalized;
    this.autoplayElapsed = 0;

    if (!this.reducedMotion) {
      // 3D page-turn / card-flip spring impulse
      this.springX = dir * 58;
      this.springVelX = -dir * 310;
      this.flipAngle = dir * 24;
      this.flipVel = -dir * 130;
    }

    this.renderPlayer(normalized, dir, false);
  }

  private cancelAnimations(): void {
    for (const anim of this.activeAnimations) {
      try {
        anim.cancel();
      } catch {
        // Ignore already-finished animations
      }
    }
    this.activeAnimations = [];
  }

  private runAnim(
    el: HTMLElement,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions
  ): void {
    if (this.reducedMotion || typeof el.animate !== 'function') return;
    const anim = el.animate(keyframes, {fill: 'both', ...options});
    this.activeAnimations.push(anim);
  }

  private buildDots(): void {
    this.dotsContainerEl.innerHTML = '';
    this.filteredPlayers.forEach((player, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'carousel-dot';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('data-cursor', 'hover');
      btn.setAttribute('aria-label', `${player.fullName}, номер ${player.number}`);
      btn.innerHTML = `<span class="dot-num mono-num">${esc(player.number)}</span><span class="dot-surname">${esc(player.lastName)}</span>`;
      btn.addEventListener('click', () => this.goTo(idx));
      this.dotsContainerEl.appendChild(btn);
    });
  }

  private bindEvents(): void {
    this.btnPrev.addEventListener('click', () => this.prev());
    this.btnNext.addEventListener('click', () => this.next());
    this.btnDossierPrev.addEventListener('click', () => this.prev());
    this.btnDossierNext.addEventListener('click', () => this.next());
    this.btnFlipInline.addEventListener('click', (e) => {
      e.stopPropagation();
      this.next();
    });
    this.ghostPrevEl.addEventListener('click', () => this.prev());
    this.ghostNextEl.addEventListener('click', () => this.next());

    this.btnAutoplay.addEventListener('click', () => {
      this.autoplayEnabled = !this.autoplayEnabled;
      this.autoplayElapsed = 0;
      this.updateAutoplayUI();
    });

    this.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextRole = (btn.dataset.squadFilter as RoleFilter) || 'all';
        this.roleFilter = nextRole;
        this.filterButtons.forEach((b) =>
          b.classList.toggle('is-active', b.dataset.squadFilter === nextRole)
        );
        this.currentIndex = 0;
        this.renderAll();
      });
    });

    const squadSection = document.getElementById('squad');
    squadSection?.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.autoplayPausedByInteraction = true;
    });
    squadSection?.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.autoplayPausedByInteraction = false;
    });

    // Pointer drag-to-flip with 3D turn preview
    this.viewportEl.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button')) return;
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.autoplayElapsed = 0;
      this.viewportEl.classList.add('is-dragging');
      try {
        this.viewportEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    });

    this.viewportEl.addEventListener('pointermove', (e) => {
      const rect = this.card3dEl.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;

      if (!this.reducedMotion) {
        this.targetTiltY = Math.max(-11, Math.min(11, nx * 9));
        this.targetTiltX = Math.max(-8, Math.min(8, -ny * 6.5));
        const sheenX = ((nx + 1) * 50).toFixed(1);
        const sheenY = ((ny + 1) * 50).toFixed(1);
        this.sheenEl.style.background = `radial-gradient(circle at ${sheenX}% ${sheenY}%, rgba(255, 255, 255, 0.32) 0%, rgba(200, 16, 46, 0.08) 38%, transparent 72%)`;
      }

      if (this.dragging && e.pointerId === this.pointerId) {
        const dx = e.clientX - this.dragStartX;
        this.springX = Math.max(-170, Math.min(170, dx * 0.72));
        this.flipAngle = Math.max(-28, Math.min(28, dx * 0.16));
      }
    });

    const releaseDrag = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.dragStartX;
      this.dragging = false;
      this.pointerId = null;
      this.viewportEl.classList.remove('is-dragging');
      try {
        this.viewportEl.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      if (dx <= -52) {
        this.next();
      } else if (dx >= 52) {
        this.prev();
      }
    };

    this.viewportEl.addEventListener('pointerup', releaseDrag);
    this.viewportEl.addEventListener('pointercancel', releaseDrag);
    this.viewportEl.addEventListener('pointerleave', () => {
      this.targetTiltX = 0;
      this.targetTiltY = 0;
      this.sheenEl.style.background = 'none';
    });

    // Keyboard ← / → support when viewport is focused
    this.viewportEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
      }
    });
  }

  private updateAutoplayUI(): void {
    this.btnAutoplay.setAttribute('aria-pressed', String(this.autoplayEnabled));
    this.btnAutoplay.setAttribute(
      'aria-label',
      this.autoplayEnabled
        ? 'Пауза автопрокрутки карусели'
        : 'Возобновить автопрокрутку карусели'
    );
    this.autoplayLabelEl.textContent = this.autoplayEnabled ? 'Авто: вкл' : 'Авто: пауза';
  }

  private createPlayerPlateMarkup(player: PlayerData): string {
    const src = safeImageSrc(player.photoSrc);
    const hasPhoto = Boolean(src) && !this.brokenPhotos.has(player.id);
    const initials = `${player.lastName.slice(0, 1)}${player.firstName.slice(0, 1)}`.toUpperCase();

    if (hasPhoto) {
      return `
        <div class="plate-backdrop has-photo">
          <img
            class="plate-photo"
            src="${esc(src)}"
            alt="${esc(player.fullName)} — ФК «Лида», № ${esc(player.number)}"
            data-player-photo-id="${esc(player.id)}"
            referrerpolicy="no-referrer"
          />
          <div class="plate-scrim" aria-hidden="true"></div>
          <div class="plate-frame-meta">
            <div class="plate-corner-id">
              <span class="plate-jersey-num mono-num">${esc(player.number)}</span>
              <span class="plate-jersey-surname">${esc(player.lastName)}</span>
            </div>
            <div class="plate-meta-bar">
              <span>${esc(player.role)}</span>
              <span aria-hidden="true">·</span>
              <span class="mono-num">Род. ${esc(player.birthDate)}</span>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="plate-backdrop is-empty-slot">
        <div class="empty-photo-frame carousel-empty-frame" aria-label="Пустая рамка для фото ${esc(player.fullName)}">
          <span class="empty-frame-number mono-num">№ ${esc(player.number)}</span>
          <span class="empty-frame-initials">${esc(initials)}</span>
          <span class="empty-frame-hint">Рамка для фото игрока</span>
        </div>
        <div class="plate-frame-meta is-light-meta">
          <div class="plate-corner-id">
            <span class="plate-jersey-num mono-num">${esc(player.number)}</span>
            <span class="plate-jersey-surname">${esc(player.lastName)}</span>
          </div>
          <div class="plate-meta-bar">
            <span>${esc(player.role)}</span>
            <span aria-hidden="true">·</span>
            <span class="mono-num">Род. ${esc(player.birthDate)}</span>
          </div>
        </div>
      </div>
    `;
  }

  private renderDeckGhosts(): void {
    const total = this.filteredPlayers.length;
    if (total <= 1) {
      this.ghostPrevEl.hidden = true;
      this.ghostNextEl.hidden = true;
      return;
    }
    this.ghostPrevEl.hidden = false;
    this.ghostNextEl.hidden = false;

    const prevPlayer = this.filteredPlayers[(this.currentIndex - 1 + total) % total];
    const nextPlayer = this.filteredPlayers[(this.currentIndex + 1) % total];

    this.ghostPrevEl.innerHTML = `
      <span class="ghost-num mono-num">№ ${esc(prevPlayer.number)}</span>
      <span class="ghost-name">${esc(prevPlayer.lastName)}</span>
    `;
    this.ghostNextEl.innerHTML = `
      <span class="ghost-num mono-num">№ ${esc(nextPlayer.number)}</span>
      <span class="ghost-name">${esc(nextPlayer.lastName)}</span>
    `;
  }

  private renderPlayer(index: number, dir: number, initial: boolean): void {
    const player = this.filteredPlayers[index] ?? this.filteredPlayers[0];
    if (!player) return;

    this.cancelAnimations();

    // Update counter & progress track
    this.currentCounterEl.textContent = String(index + 1).padStart(2, '0');
    const progressPct = ((index + 1) / this.filteredPlayers.length) * 100;
    this.progressFillEl.style.width = `${progressPct}%`;

    // Sync active dot and scroll horizontally inside the strip without jumping page
    const dots = this.dotsContainerEl.querySelectorAll<HTMLButtonElement>('.carousel-dot');
    dots.forEach((dot, i) => {
      const isCurrent = i === index;
      dot.classList.toggle('is-active', isCurrent);
      dot.setAttribute('aria-selected', String(isCurrent));
      if (
        isCurrent &&
        this.dotsContainerEl.scrollWidth > this.dotsContainerEl.clientWidth + 4
      ) {
        const targetLeft =
          dot.offsetLeft - (this.dotsContainerEl.clientWidth - dot.offsetWidth) / 2;
        this.dotsContainerEl.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: this.reducedMotion || initial ? 'auto' : 'smooth',
        });
      }
    });

    // Render 3D card face & adjacent deck cards
    this.plateEl.innerHTML = this.createPlayerPlateMarkup(player);
    this.renderDeckGhosts();

    const img = this.plateEl.querySelector<HTMLImageElement>('img[data-player-photo-id]');
    img?.addEventListener('error', () => {
      if (!this.brokenPhotos.has(player.id)) {
        this.brokenPhotos.add(player.id);
        this.renderPlayer(this.currentIndex, 0, true);
      }
    });

    // Update dossier header
    this.dossierNumberEl.textContent = player.number;
    this.dossierRoleEl.textContent = player.role;
    this.dossierNameInnerEl.textContent = `${player.lastName} ${player.firstName}`;
    this.dossierNameInnerEl.classList.add('is-revealed');

    const hasPhoto = Boolean(safeImageSrc(player.photoSrc)) && !this.brokenPhotos.has(player.id);
    const dossierRows = [
      {label: 'Игровой номер', value: `№ ${player.number}`},
      {label: 'Амплуа', value: player.role},
      {label: 'Дата рождения', value: player.birthDate},
      {label: 'Команда', value: 'ФК «Лида» · Основной состав'},
      {label: 'Фотография', value: hasPhoto ? 'Официальный портрет' : 'Рамка готова к загрузке'},
    ];

    this.dossierCardsEl.innerHTML = dossierRows
      .map(
        (row) => `
          <article class="dossier-card">
            <span class="dossier-card-label">${esc(row.label)}</span>
            <span class="dossier-card-val">${esc(row.value)}</span>
          </article>
        `
      )
      .join('');

    if (!initial) {
      const sign = dir >= 0 ? 1 : -1;

      // Masked typography vertical sweep on surname
      this.runAnim(
        this.dossierNameInnerEl,
        [
          {transform: `translateY(${sign * 105}%)`, opacity: 0},
          {transform: 'translateY(0%)', opacity: 1},
        ],
        {duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)'}
      );

      // 3D page-turn / card-flip reveal on the portrait plate
      this.runAnim(
        this.plateEl,
        [
          {
            opacity: 0.18,
            transform: `perspective(1100px) translateX(${sign * 46}px) rotateY(${-sign * 34}deg) scale(0.93)`,
          },
          {
            opacity: 1,
            transform: 'perspective(1100px) translateX(0px) rotateY(0deg) scale(1)',
          },
        ],
        {duration: 540, easing: 'cubic-bezier(0.22, 1, 0.36, 1)'}
      );

      // Staggered dossier ledger entrance
      const cards = this.dossierCardsEl.querySelectorAll<HTMLElement>('.dossier-card');
      cards.forEach((card, bIdx) => {
        this.runAnim(
          card,
          [
            {opacity: 0, transform: 'translateY(12px)'},
            {opacity: 1, transform: 'translateY(0)'},
          ],
          {
            duration: 380,
            delay: 60 + bIdx * 45,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }
        );
      });
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(Math.max((now - this.lastFrameMs) / 1000, 0.001), 0.05);
    this.lastFrameMs = now;

    const homeHidden = Boolean(document.getElementById('page-home')?.hidden);
    const modalOpen = document.body.classList.contains('modal-open');

    if (
      this.autoplayEnabled &&
      !this.autoplayPausedByInteraction &&
      !this.dragging &&
      !this.reducedMotion &&
      !homeHidden &&
      !modalOpen
    ) {
      this.autoplayElapsed += dt * 1000;
      if (this.autoplayElapsed >= this.autoplayIntervalMs) {
        this.autoplayElapsed = 0;
        this.next();
      }
    }

    if (!this.reducedMotion) {
      if (!this.dragging) {
        const stiffness = 175;
        const damping = 18;
        const forceX = -stiffness * this.springX - damping * this.springVelX;
        this.springVelX += forceX * dt;
        this.springX += this.springVelX * dt;
        if (Math.abs(this.springX) < 0.05 && Math.abs(this.springVelX) < 0.2) {
          this.springX = 0;
          this.springVelX = 0;
        }

        const forceR = -165 * this.flipAngle - 17 * this.flipVel;
        this.flipVel += forceR * dt;
        this.flipAngle += this.flipVel * dt;
        if (Math.abs(this.flipAngle) < 0.05 && Math.abs(this.flipVel) < 0.2) {
          this.flipAngle = 0;
          this.flipVel = 0;
        }
      }

      const tiltDamp = 1 - Math.exp(-9 * dt);
      this.tiltX += (this.targetTiltX - this.tiltX) * tiltDamp;
      this.tiltY += (this.targetTiltY - this.tiltY) * tiltDamp;

      const combinedRotY = this.tiltY + this.flipAngle;
      this.card3dEl.style.transform = `perspective(1150px) translate3d(${this.springX.toFixed(2)}px, 0, 0) rotateX(${this.tiltX.toFixed(2)}deg) rotateY(${combinedRotY.toFixed(2)}deg)`;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cancelAnimations();
  }
}
