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
import {signInWithGooglePopup} from '../services/firebase.ts';
import type {
  OrderStatus,
  SiteContentStore,
  StoreOrderLine,
} from '../services/siteContentStore.ts';
import {resolveKitThumbnail} from '../utils/clubAssets.ts';
import {esc, safeHttpUrl, safeImageSrc} from '../utils/sanitize.ts';
import type {ModalController} from './ModalController.ts';

interface CartEntry {
  kitId: string;
  name: string;
  size: string;
  qty: number;
  priceByn: number;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новая заявка',
  confirmed: 'Подтверждена',
  ready: 'Готова к выдаче',
  completed: 'Выдана',
  cancelled: 'Отменена',
};

/**
 * Manages the Home overview/chronicle cards, History page (6 eras),
 * DYuSSh academy page, and Official Store page (with 3D KitRing3D + Firebase reservations).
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
  private readonly storeCartHost: HTMLElement | null;
  private readonly storeMyOrdersHost: HTMLElement | null;
  private readonly storeShopInfoHost: HTMLElement | null;
  private readonly footerContactsHost: HTMLElement | null;
  private readonly footerSocialsHost: HTMLElement | null;

  private kitRing: KitRing3D | null = null;
  private storeActive = false;
  private selectedKitIndex = 0;
  private selectedSize = 'L';
  private cart: CartEntry[] = [];
  private kitsSignature = '';
  private reducedMotion = false;
  private storeMessage = '';
  private storeMessageKind: 'ok' | 'err' | '' = '';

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
    this.storeCartHost = document.getElementById('store-cart-panel');
    this.storeMyOrdersHost = document.getElementById('store-my-orders');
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
    this.renderStoreCart();
    this.renderMyOrders();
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
      this.homeChronicleHost.innerHTML = HISTORY_ERAS.slice(0, 4)
        .map(
          (era) => `
            <article class="chronicle-fact-card" data-era-id="${esc(era.id)}" data-cursor="hover" tabindex="0" role="button">
              <div class="chronicle-years mono-num">${esc(era.years)}</div>
              <h3 class="chronicle-title">${esc(era.title)}</h3>
              <p class="chronicle-summary">${esc(era.summary)}</p>
              <span class="text-link-cta">Читать главу →</span>
            </article>
          `
        )
        .join('');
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
          <span class="contact-label">Точка выдачи атрибутики</span>
          <strong>${esc(c.shopAddress)}</strong>
        </div>
        <div>
          <span class="contact-label">График работы</span>
          <strong>${esc(c.shopSchedule)}</strong>
        </div>
        <div>
          <span class="contact-label">Справка по заказам</span>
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
      onSelect: (kit, idx) => {
        this.selectedKitIndex = idx;
        if (!kit.sizes.includes(this.selectedSize)) {
          this.selectedSize = kit.sizes[0] || 'L';
        }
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

    if (!kit.sizes.includes(this.selectedSize)) {
      this.selectedSize = kit.sizes[0] || 'L';
    }

    const sizesHtml = kit.sizes
      .map(
        (s) => `
          <button
            type="button"
            class="size-btn ${s === this.selectedSize ? 'is-active' : ''}"
            data-kit-size="${esc(s)}"
            data-cursor="hover"
          >${esc(s)}</button>
        `
      )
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
          <div class="kit-sizes-label">Выберите размер</div>
          <div class="kit-sizes-row">${sizesHtml}</div>
        </div>
        <div class="kit-actions-row">
          <button
            type="button"
            class="btn-primary"
            id="btn-add-to-cart"
            data-cursor="hover"
            ${kit.inStock ? '' : 'disabled'}
          >Добавить в корзину</button>
          <div class="kit-orbit-arrows">
            <button type="button" class="btn-outline" data-ring-step="-1" data-cursor="hover" aria-label="Предыдущий комплект">←</button>
            <button type="button" class="btn-outline" data-ring-step="1" data-cursor="hover" aria-label="Следующий комплект">→</button>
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

  private renderStoreCart(): void {
    if (!this.storeCartHost) return;
    const total = this.cart.reduce((sum, item) => sum + item.priceByn * item.qty, 0);
    const user = this.store.currentUser;

    const linesHtml =
      this.cart.length === 0
        ? `<p class="cart-empty">Корзина пуста. Выберите комплект на 3D-витрине выше и нажмите «Добавить в корзину».</p>`
        : `<ul class="cart-list">
             ${this.cart
               .map(
                 (item, idx) => `
                   <li class="cart-item">
                     <div>
                       <div class="cart-item-name">${esc(item.name)}</div>
                       <div class="cart-item-meta">Размер ${esc(item.size)} · ${esc(item.qty)} шт. · <span class="mono-num">${esc(item.priceByn * item.qty)} BYN</span></div>
                     </div>
                     <button type="button" class="btn-text-danger" data-remove-cart="${idx}" data-cursor="hover">Убрать</button>
                   </li>
                 `
               )
               .join('')}
           </ul>
           <div class="cart-total-row">
             <span>Итого к оплате при получении</span>
             <strong class="mono-num">${esc(total)} BYN</strong>
           </div>`;

    const authOrFormHtml = !user
      ? `<div class="store-auth-prompt">
           <p>Для защиты заявок оформление брони доступно после входа через аккаунт Google.</p>
           <button type="button" class="btn-primary" id="btn-store-google-signin" data-cursor="hover">
             Войти через Google
           </button>
         </div>`
      : `<form id="store-checkout-form" class="checkout-form">
           <div class="form-row">
             <label for="order-name">Ваше имя</label>
             <input id="order-name" name="customerName" type="text" required maxlength="100" value="${esc(user.displayName || '')}" placeholder="Иван Петров" />
           </div>
           <div class="form-row">
             <label for="order-phone">Телефон для связи</label>
             <input id="order-phone" name="phone" type="tel" required maxlength="36" placeholder="+375 (29) 000-00-00" />
           </div>
           <div class="form-row">
             <label for="order-comment">Комментарий (необязательно)</label>
             <input id="order-comment" name="comment" type="text" maxlength="260" placeholder="Самовывоз со стадиона «Старт»" />
           </div>
           <button type="submit" class="btn-primary" data-cursor="hover" ${this.cart.length === 0 ? 'disabled' : ''}>
             Оформить бронь в магазине
           </button>
         </form>`;

    const statusHtml = this.storeMessage
      ? `<div class="inline-notice is-${esc(this.storeMessageKind)}">${esc(this.storeMessage)}</div>`
      : '';

    this.storeCartHost.innerHTML = `
      <div class="store-panel-card">
        <h3 class="panel-heading">Корзина и бронирование</h3>
        ${linesHtml}
        ${statusHtml}
        ${authOrFormHtml}
      </div>
    `;
  }

  private renderMyOrders(): void {
    if (!this.storeMyOrdersHost) return;
    if (!this.store.currentUser) {
      this.storeMyOrdersHost.innerHTML = '';
      return;
    }
    if (this.store.myOrders.length === 0) {
      this.storeMyOrdersHost.innerHTML = `
        <div class="store-panel-card">
          <h3 class="panel-heading">Мои бронирования</h3>
          <p class="cart-empty">У вас пока нет оформленных заявок.</p>
        </div>
      `;
      return;
    }

    this.storeMyOrdersHost.innerHTML = `
      <div class="store-panel-card">
        <h3 class="panel-heading">Мои бронирования</h3>
        <div class="orders-mini-list">
          ${this.store.myOrders
            .map((ord) => {
              const itemsStr = ord.items
                .map((i) => `${i.name} (${i.size}) ×${i.qty}`)
                .join(', ');
              return `
                <div class="order-mini-row">
                  <div>
                    <div class="order-mini-head">
                      <span class="mono-num">#${esc(ord.id.slice(-6).toUpperCase())}</span>
                      <span aria-hidden="true">·</span>
                      <span class="order-status-text is-${esc(ord.status)}">${esc(ORDER_STATUS_LABELS[ord.status] || ord.status)}</span>
                      <span aria-hidden="true">·</span>
                      <strong class="mono-num">${esc(ord.totalByn)} BYN</strong>
                    </div>
                    <div class="order-mini-items">${esc(itemsStr)}</div>
                  </div>
                  ${
                    ord.status === 'new'
                      ? `<button type="button" class="btn-text-danger" data-cancel-my-order="${esc(ord.id)}" data-cursor="hover">Отменить</button>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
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
      this.footerSocialsHost.innerHTML = this.store.socials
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
      const sizeBtn = target.closest<HTMLButtonElement>('[data-kit-size]');
      if (sizeBtn && sizeBtn.dataset.kitSize) {
        this.selectedSize = sizeBtn.dataset.kitSize;
        this.renderStoreInspector();
        return;
      }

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
        return;
      }

      if (target.closest('#btn-add-to-cart')) {
        const kit = this.getCurrentKit();
        if (!kit || !kit.inStock) return;
        const existing = this.cart.find(
          (i) => i.kitId === kit.id && i.size === this.selectedSize
        );
        if (existing) {
          existing.qty = Math.min(10, existing.qty + 1);
        } else {
          this.cart.push({
            kitId: kit.id,
            name: kit.name,
            size: this.selectedSize,
            qty: 1,
            priceByn: kit.priceByn,
          });
        }
        this.storeMessage = `Добавлено в корзину: ${kit.shortTitle} (${this.selectedSize}).`;
        this.storeMessageKind = 'ok';
        this.renderStoreCart();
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

    this.storeCartHost?.addEventListener('click', async (e) => {
      const target = e.target as HTMLElement;
      const remBtn = target.closest<HTMLButtonElement>('[data-remove-cart]');
      if (remBtn) {
        const idx = Number(remBtn.dataset.removeCart);
        if (Number.isFinite(idx)) {
          this.cart.splice(idx, 1);
          this.renderStoreCart();
        }
        return;
      }

      if (target.closest('#btn-store-google-signin')) {
        try {
          await signInWithGooglePopup();
          this.storeMessage = '';
          this.storeMessageKind = '';
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.storeMessage = msg.includes('unauthorized-domain')
            ? 'Домен не добавлен в Firebase Auth Authorized Domains.'
            : 'Не удалось выполнить вход через Google.';
          this.storeMessageKind = 'err';
          this.renderStoreCart();
        }
      }
    });

    this.storeCartHost?.addEventListener('submit', async (e) => {
      const form = (e.target as HTMLElement).closest<HTMLFormElement>(
        '#store-checkout-form'
      );
      if (!form) return;
      e.preventDefault();
      const fd = new FormData(form);
      const customerName = String(fd.get('customerName') || '').trim();
      const phone = String(fd.get('phone') || '').trim();
      const comment = String(fd.get('comment') || '').trim();

      if (!customerName || !phone) {
        this.storeMessage = 'Заполните имя и номер телефона.';
        this.storeMessageKind = 'err';
        this.renderStoreCart();
        return;
      }

      const items: StoreOrderLine[] = this.cart.map((c) => ({...c}));
      try {
        const created = await this.store.createStoreOrder({
          customerName,
          phone,
          comment,
          items,
        });
        this.cart = [];
        this.storeMessage = `Бронь #${created.id.slice(-6).toUpperCase()} оформлена! Менеджер клуба свяжется с вами.`;
        this.storeMessageKind = 'ok';
        this.renderStoreCart();
        this.renderMyOrders();
      } catch (err) {
        this.storeMessage =
          err instanceof Error ? err.message : 'Ошибка оформления заявки.';
        this.storeMessageKind = 'err';
        this.renderStoreCart();
      }
    });

    this.storeMyOrdersHost?.addEventListener('click', async (e) => {
      const cancelBtn = (e.target as HTMLElement).closest<HTMLButtonElement>(
        '[data-cancel-my-order]'
      );
      if (!cancelBtn || !cancelBtn.dataset.cancelMyOrder) return;
      try {
        await this.store.updateOrderStatus(cancelBtn.dataset.cancelMyOrder, 'cancelled');
      } catch {
        this.storeMessage = 'Не удалось отменить заявку.';
        this.storeMessageKind = 'err';
        this.renderStoreCart();
      }
    });
  }
}
