import {CLUB_META, COACHING_STAFF, HERO_HIGHLIGHTS} from '../data/clubData.ts';
import {
  CLUB_HONORS,
  CLUB_NAME_TIMELINE,
  DYUSSH_PROGRAMS,
  HISTORY_ERAS,
  type NewsArticle,
} from '../data/pagesData.ts';
import type {StoreKitItem} from '../data/storeData.ts';
import {KitRing3D} from '../scene/KitRing3D.ts';
import type {SiteContentStore} from '../services/siteContentStore.ts';
import {resolveKitThumbnail} from '../utils/clubAssets.ts';
import {esc, safeHttpUrl, safeImageSrc} from '../utils/sanitize.ts';
import type {ModalController} from './ModalController.ts';

/**
 * Manages the Home overview/chronicle cards (6 eras), History page,
 * DYuSSh academy page, and Official Store assortment showcase (with 3D KitRing3D).
 * Enforces strict HTML escaping and empty editorial photo frames on news/history/DYuSSh.
 */
export class PagesController {
  private readonly store: SiteContentStore;
  private readonly modal: ModalController;

  private readonly heroHighlightsHost: HTMLElement | null;
  private readonly coachingStaffHost: HTMLElement | null;
  private readonly homeChronicleHost: HTMLElement | null;
  private readonly homeNewsHost: HTMLElement | null;
  private readonly historyTimelineHost: HTMLElement | null;
  private readonly historyHonorsHost: HTMLElement | null;
  private readonly historyErasHost: HTMLElement | null;
  private readonly dyusshProgramsHost: HTMLElement | null;
  private readonly dyusshNewsHost: HTMLElement | null;
  private readonly dyusshContactsHost: HTMLElement | null;

  private readonly storeStageHost: HTMLElement | null;
  private readonly storeInfoHost: HTMLElement | null;
  private readonly storeSelectorHost: HTMLElement | null;
  private readonly storeShopInfoHost: HTMLElement | null;
  private readonly footerContactsHost: HTMLElement | null;
  private readonly footerSocialsHost: HTMLElement | null;

  private kitRing: KitRing3D | null = null;
  private storeActive = false;
  private selectedKitIndex = 0;
  private kitsSignature = '';
  private reducedMotion = false;

  constructor(store: SiteContentStore, modal: ModalController) {
    this.store = store;
    this.modal = modal;

    this.heroHighlightsHost = document.getElementById('hero-highlights-grid');
    this.coachingStaffHost = document.getElementById('coaching-staff-grid');
    this.homeChronicleHost = document.getElementById('home-history-facts');
    this.homeNewsHost = document.getElementById('home-news-grid');

    this.historyTimelineHost = document.getElementById('history-name-timeline');
    this.historyHonorsHost = document.getElementById('history-honors-grid');
    this.historyErasHost = document.getElementById('history-eras-list');

    this.dyusshProgramsHost = document.getElementById('dyussh-programs-grid');
    this.dyusshNewsHost = document.getElementById('dyussh-news-grid');
    this.dyusshContactsHost = document.getElementById('dyussh-contacts-box');

    this.storeStageHost = document.getElementById('store-3d-stage');
    this.storeInfoHost = document.getElementById('store-kit-inspector');
    this.storeSelectorHost = document.getElementById('store-kit-selector');
    this.storeShopInfoHost = document.getElementById('store-shop-meta');

    this.footerContactsHost = document.getElementById('footer-contacts');
    this.footerSocialsHost = document.getElementById('footer-socials');

    this.bindStaticInteractions();
    this.renderStaticSections();
    this.renderDynamic();
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.kitRing?.setReducedMotion(reduced);
  }

  public setStoreActive(active: boolean): void {
    this.storeActive = active;
    if (active) {
      this.ensureKitRing();
    } else if (this.kitRing) {
      this.kitRing.dispose();
      this.kitRing = null;
      this.kitsSignature = '';
    }
  }

  public renderDynamic(): void {
    this.renderHomeNews();
    this.renderDyusshNews();
    this.renderDyusshContacts();
    this.renderStoreShopInfo();
    this.renderStoreInspector();
    this.renderStoreSelector();
    this.renderFooter();

    if (this.storeActive) {
      this.ensureKitRing();
    }
  }

  private renderStaticSections(): void {
    if (this.heroHighlightsHost) {
      this.heroHighlightsHost.innerHTML = HERO_HIGHLIGHTS.map(
        (h) => `
          <article class="highlight-card reveal-card">
            <span class="card-index mono-num">${esc(h.index)}</span>
            <h3 class="highlight-title">${esc(h.title)}</h3>
            <p class="highlight-detail">${esc(h.detail)}</p>
          </article>
        `
      ).join('');
    }

    if (this.coachingStaffHost) {
      this.coachingStaffHost.innerHTML = COACHING_STAFF.map(
        (c) => `
          <div class="staff-card">
            <div class="staff-role">${esc(c.role)}</div>
            <div class="staff-name">${esc(c.name)}</div>
          </div>
        `
      ).join('');
    }

    if (this.homeChronicleHost) {
      this.homeChronicleHost.innerHTML = HISTORY_ERAS.map(
        (era) => `
          <article class="chronicle-fact-card" data-era-id="${esc(era.id)}" data-cursor="hover" tabindex="0" role="button">
            <div class="chronicle-years mono-num">${esc(era.years)}</div>
            <h3 class="chronicle-title">${esc(era.title)}</h3>
            <p class="chronicle-summary">${esc(era.summary)}</p>
            <span class="text-link-cta">Читать главу →</span>
          </article>
        `
      ).join('');
    }

    if (this.historyTimelineHost) {
      this.historyTimelineHost.innerHTML = CLUB_NAME_TIMELINE.map(
        (item) => `
          <div class="name-step">
            <span class="name-step-years mono-num">${esc(item.years)}</span>
            <span class="name-step-title">${esc(item.name)}</span>
          </div>
        `
      ).join('');
    }

    if (this.historyHonorsHost) {
      this.historyHonorsHost.innerHTML = CLUB_HONORS.map(
        (h) => `
          <article class="honor-card">
            <div class="honor-years mono-num">${esc(h.years)}</div>
            <h3 class="honor-title">${esc(h.title)}</h3>
            <p class="honor-detail">${esc(h.detail)}</p>
          </article>
        `
      ).join('');
    }

    if (this.historyErasHost) {
      this.historyErasHost.innerHTML = HISTORY_ERAS.map(
        (era, idx) => `
          <article class="era-chapter-card">
            <div class="era-chapter-copy">
              <div class="era-chapter-meta">
                <span class="mono-num">0${idx + 1}</span>
                <span aria-hidden="true">·</span>
                <span class="mono-num">${esc(era.years)}</span>
              </div>
              <h2 class="era-chapter-title">${esc(era.title)}</h2>
              <p class="era-chapter-subtitle">${esc(era.subtitle)}</p>
              ${era.paragraphs
                .map((p) => `<p class="era-chapter-text">${esc(p)}</p>`)
                .join('')}
              <ul class="era-milestones">
                ${era.milestones.map((m) => `<li>${esc(m)}</li>`).join('')}
              </ul>
            </div>
            <div class="era-chapter-media">
              <div class="empty-photo-frame era-empty-frame" aria-label="${esc(era.frameCaption)}">
                <span class="empty-frame-code mono-num">${esc(era.years)}</span>
                <span class="empty-frame-hint">${esc(era.frameCaption)}</span>
              </div>
            </div>
          </article>
        `
      ).join('');
    }

    if (this.dyusshProgramsHost) {
      this.dyusshProgramsHost.innerHTML = DYUSSH_PROGRAMS.map(
        (p) => `
          <article class="highlight-card">
            <span class="card-index mono-num">${esc(p.index)}</span>
            <h3 class="highlight-title">${esc(p.title)}</h3>
            <p class="highlight-detail">${esc(p.detail)}</p>
          </article>
        `
      ).join('');
    }
  }

  private renderNewsCard(article: NewsArticle): string {
    const imgSrc = safeImageSrc(article.imageSrc);
    const mediaHtml = imgSrc
      ? `<div class="news-card-media">
           <img src="${esc(imgSrc)}" alt="${esc(article.title)}" loading="lazy" referrerpolicy="no-referrer" />
         </div>`
      : `<div class="empty-photo-frame news-empty-frame" aria-label="Пустая рамка для фотографии">
           <span class="empty-frame-code">${esc(article.section === 'dyussh' ? 'ДЮСШ · ФОТО' : 'ФК ЛИДА · ФОТО')}</span>
           <span class="empty-frame-hint">Рамка для фотографии</span>
         </div>`;

    return `
      <article
        class="news-card ${article.featured ? 'is-featured' : ''}"
        data-news-id="${esc(article.id)}"
        data-cursor="hover"
        tabindex="0"
        role="button"
      >
        ${mediaHtml}
        <div class="news-card-body">
          <div class="news-card-meta">
            <span>${esc(article.categoryLabel)}</span>
            <span aria-hidden="true">·</span>
            <span class="mono-num">${esc(article.date)}</span>
          </div>
          <h3 class="news-card-title">${esc(article.title)}</h3>
          <p class="news-card-lead">${esc(article.lead)}</p>
          <span class="text-link-cta">Подробнее →</span>
        </div>
      </article>
    `;
  }

  private renderHomeNews(): void {
    if (!this.homeNewsHost) return;
    const clubNews = this.store.news.filter((n) => n.section === 'club');
    if (clubNews.length === 0) {
      this.homeNewsHost.innerHTML = `<div class="empty-state-box">Новостей пока нет.</div>`;
      return;
    }
    this.homeNewsHost.innerHTML = clubNews.map((n) => this.renderNewsCard(n)).join('');
  }

  private renderDyusshNews(): void {
    if (!this.dyusshNewsHost) return;
    const dyusshNews = this.store.news.filter((n) => n.section === 'dyussh');
    if (dyusshNews.length === 0) {
      this.dyusshNewsHost.innerHTML = `<div class="empty-state-box">Новостей ДЮСШ пока нет.</div>`;
      return;
    }
    this.dyusshNewsHost.innerHTML = dyusshNews.map((n) => this.renderNewsCard(n)).join('');
  }

  private renderDyusshContacts(): void {
    if (!this.dyusshContactsHost) return;
    const c = this.store.contacts;
    this.dyusshContactsHost.innerHTML = `
      <div class="contact-strip">
        <div>
          <span class="contact-label">Основная база</span>
          <strong>${esc(c.stadiumName)} · ${esc(c.stadiumAddress)}</strong>
        </div>
        <div>
          <span class="contact-label">Дополнительная арена</span>
          <strong>${esc(CLUB_META.secondaryArena)}</strong>
        </div>
        <div>
          <span class="contact-label">Телефон и почта</span>
          <strong class="mono-num">${esc(c.phone)} · ${esc(c.email)}</strong>
        </div>
      </div>
    `;
  }

  private renderStoreShopInfo(): void {
    if (!this.storeShopInfoHost) return;
    const c = this.store.contacts;
    this.storeShopInfoHost.innerHTML = `
      <div class="store-shop-meta-grid">
        <div>
          <span class="contact-label">Клубная точка продаж</span>
          <strong>${esc(c.shopAddress)}</strong>
        </div>
        <div>
          <span class="contact-label">График работы</span>
          <strong>${esc(c.shopSchedule)}</strong>
        </div>
        <div>
          <span class="contact-label">Справка по наличию</span>
          <strong class="mono-num">${esc(c.phone)}</strong>
        </div>
      </div>
    `;
  }

  private ensureKitRing(): void {
    if (!this.storeStageHost) return;
    const kits = this.store.storeKits;
    const sig = kits.map((k) => `${k.id}:${k.imageSrc}`).join('|');
    if (this.kitRing && sig === this.kitsSignature) return;

    this.kitRing?.dispose();
    this.kitRing = null;
    this.kitsSignature = sig;

    if (kits.length === 0) return;
    if (this.selectedKitIndex >= kits.length) this.selectedKitIndex = 0;

    this.kitRing = new KitRing3D(this.storeStageHost, kits, {
      onSelect: (_kit, idx) => {
        this.selectedKitIndex = idx;
        this.renderStoreInspector();
        this.renderStoreSelector();
      },
    });
    this.kitRing.setReducedMotion(this.reducedMotion);
    this.kitRing.selectIndex(this.selectedKitIndex, false);
  }

  private getCurrentKit(): StoreKitItem | null {
    const kits = this.store.storeKits;
    if (kits.length === 0) return null;
    return kits[this.selectedKitIndex] ?? kits[0];
  }

  private renderStoreInspector(): void {
    if (!this.storeInfoHost) return;
    const kit = this.getCurrentKit();
    if (!kit) {
      this.storeInfoHost.innerHTML = `<div class="empty-state-box">Каталог формы пуст.</div>`;
      return;
    }

    const sizesHtml = kit.sizes
      .map((s) => `<span class="size-chip">${esc(s)}</span>`)
      .join('');

    this.storeInfoHost.innerHTML = `
      <div class="kit-inspector-card">
        <div class="kit-kicker">
          <span>${esc(kit.shortTitle)}</span>
          <span aria-hidden="true">·</span>
          <span>${kit.inStock ? 'В наличии' : 'Под заказ'}</span>
        </div>
        <h2 class="kit-name">${esc(kit.name)}</h2>
        <div class="kit-price mono-num">${esc(kit.priceByn)} BYN</div>
        <p class="kit-desc">${esc(kit.description)}</p>
        <div class="kit-sizes-group">
          <div class="kit-sizes-label">Размерная сетка</div>
          <div class="kit-sizes-row">${sizesHtml}</div>
        </div>
        <p class="kit-catalog-note">
          Ассортимент представлен для ознакомления. Приобрести форму можно в клубной точке продаж
          на стадионе «Старт» в дни матчей и по графику работы.
        </p>
        <div class="kit-actions-row">
          <div class="kit-orbit-arrows">
            <button type="button" class="btn-outline" data-ring-step="-1" data-cursor="hover" aria-label="Предыдущий комплект">← Предыдущая</button>
            <button type="button" class="btn-outline" data-ring-step="1" data-cursor="hover" aria-label="Следующий комплект">Следующая →</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderStoreSelector(): void {
    if (!this.storeSelectorHost) return;
    this.storeSelectorHost.innerHTML = this.store.storeKits
      .map((kit, idx) => {
        const img = resolveKitThumbnail(kit.kitType, safeImageSrc(kit.imageSrc));
        return `
          <button
            type="button"
            class="kit-thumb-btn ${idx === this.selectedKitIndex ? 'is-active' : ''}"
            data-select-kit-idx="${idx}"
            data-cursor="hover"
          >
            <img src="${esc(img)}" alt="${esc(kit.shortTitle)}" />
            <span class="kit-thumb-caption">${esc(kit.shortTitle)}</span>
            <span class="kit-thumb-price mono-num">${esc(kit.priceByn)} BYN</span>
          </button>
        `;
      })
      .join('');
  }

  private renderFooter(): void {
    const c = this.store.contacts;
    if (this.footerContactsHost) {
      this.footerContactsHost.innerHTML = `
        <p>${esc(c.stadiumName)} · ${esc(c.stadiumAddress)}</p>
        <p class="mono-num">${esc(c.phone)} · ${esc(c.email)}</p>
      `;
    }
    if (this.footerSocialsHost) {
      const visibleSocials = this.store.socials.filter((s) => {
        const id = (s.id || '').toLowerCase();
        const url = (s.url || '').toLowerCase();
        const label = (s.label || '').toLowerCase();
        if (id === 'wiki' || id === 'site') return false;
        if (url.includes('wikipedia.org') || url.includes('fclida.by')) return false;
        if (label.includes('википед') || label.includes('официальный сайт')) return false;
        return true;
      });
      this.footerSocialsHost.innerHTML = visibleSocials
        .map(
          (s) => `
            <a href="${esc(safeHttpUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="footer-social-link" data-cursor="hover">
              ${esc(s.label)}
            </a>
          `
        )
        .join('');
    }
  }

  private bindStaticInteractions(): void {
    const openNewsFromEvent = (e: Event) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-news-id]');
      if (!card) return;
      const article = this.store.news.find((n) => n.id === card.dataset.newsId);
      if (article) this.modal.openNews(article);
    };

    const openEraFromEvent = (e: Event) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-era-id]');
      if (!card) return;
      const era = HISTORY_ERAS.find((item) => item.id === card.dataset.eraId);
      if (era) this.modal.openEra(era);
    };

    this.homeNewsHost?.addEventListener('click', openNewsFromEvent);
    this.dyusshNewsHost?.addEventListener('click', openNewsFromEvent);
    this.homeChronicleHost?.addEventListener('click', openEraFromEvent);

    const handleKeyActivate = (handler: (e: Event) => void) => (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handler(e);
      }
    };
    this.homeNewsHost?.addEventListener('keydown', handleKeyActivate(openNewsFromEvent));
    this.dyusshNewsHost?.addEventListener('keydown', handleKeyActivate(openNewsFromEvent));
    this.homeChronicleHost?.addEventListener('keydown', handleKeyActivate(openEraFromEvent));

    this.storeInfoHost?.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const stepBtn = target.closest<HTMLButtonElement>('[data-ring-step]');
      if (stepBtn) {
        const dir = Number(stepBtn.dataset.ringStep) >= 0 ? 1 : -1;
        if (this.kitRing) {
          this.kitRing.step(dir);
        } else if (this.store.storeKits.length > 0) {
          this.selectedKitIndex =
            (this.selectedKitIndex + dir + this.store.storeKits.length) %
            this.store.storeKits.length;
          this.renderStoreInspector();
          this.renderStoreSelector();
        }
      }
    });

    this.storeSelectorHost?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(
        '[data-select-kit-idx]'
      );
      if (!btn) return;
      const idx = Number(btn.dataset.selectKitIdx);
      if (!Number.isFinite(idx)) return;
      this.selectedKitIndex = idx;
      if (this.kitRing) {
        this.kitRing.selectIndex(idx, true);
      } else {
        this.renderStoreInspector();
        this.renderStoreSelector();
      }
    });
  }
}
